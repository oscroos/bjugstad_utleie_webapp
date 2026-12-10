// lib/machine-overview.ts
//
// What the Maskiner tab shows: the machines the viewer may see, the rental
// agreement each is on, and how far each has moved lately.
//
// Which machines a viewer may see is decided in lib/machines.ts, as for the
// Kart tab. This file adds facts to those machines and never widens the list.

import {
  ACTIVITY_DAYS,
  buildActivity,
  newestAgreementPerMachine,
  osloDay,
  shiftDay,
  type ActivityDayRow,
  type MachineOverviewPayload,
  type OverviewActivity,
  type OverviewMachine,
  type OverviewProject,
} from "@/app/(main)/maskiner/machines-data";
import { fetchAgreementsForUser, splitAgreementsByStatus } from "@/lib/agreements";
import { query } from "@/lib/db";
import { getMapMachinesForUser } from "@/lib/machines";
import { listProjectsForUser } from "@/lib/projects";
import type { MachineAgreementSummary } from "@/types/machines";

type Viewer = { id?: string | null; role?: string | null } | null | undefined;

/** What the register holds on a machine beyond what the Kart tab needs. */
type MachineFacts = { registrationNumber?: string; controlDate?: string };

type Details = { facts: Map<string, MachineFacts> | null; activity: OverviewActivity | null };

/** Movement is worth waiting this long for. After that the list is shown without it. */
const ACTIVITY_TIMEOUT_MS = 10_000;

export async function getMachineOverviewForUser(user: Viewer, now: Date = new Date()): Promise<MachineOverviewPayload> {
  const fetchedAt = now.toISOString();
  if (!user?.id) {
    return { machines: [], agreements: [], projects: [], activity: null, agreementsMissing: false, fetchedAt };
  }
  const viewer = { id: user.id, role: user.role };

  // A super admin sees the whole register. The list of machines then comes
  // without rental agreements, and they are fetched here, side by side with it.
  const seesRegister = viewer.role === "super_admin";
  const firstDay = shiftDay(osloDay(now), -(ACTIVITY_DAYS - 1));

  const [visible, rentals, projects, registerDetails] = await Promise.all([
    getMapMachinesForUser(viewer),
    seesRegister ? attempt("leieavtalene", () => fetchAgreementsForUser(viewer.id, viewer.role)) : null,
    attempt("prosjektene", () => listProjectsForUser(viewer.id, viewer.role)),
    // For the whole register nothing has to wait for the list of machines.
    seesRegister ? loadDetails(null, firstDay) : null,
  ]);

  const details = registerDetails ?? (await loadDetails(visible.machines.map((machine) => machine.id), firstDay));

  const agreements = new Map<string, MachineAgreementSummary>(
    visible.agreements.map((agreement) => [agreement.id, agreement]),
  );
  const rentalOf = rentals ? newestAgreementPerMachine(splitAgreementsByStatus(rentals).active) : null;

  const machines = visible.machines.map((machine): OverviewMachine => {
    const entry: OverviewMachine = { id: machine.id, name: machine.name };
    if (machine.oem) entry.oem = machine.oem;
    if (machine.category) entry.category = machine.category;
    if (machine.lat !== undefined && machine.lng !== undefined) {
      entry.tracked = true;
      if (machine.seenAt) entry.seenAt = machine.seenAt;
    }

    const facts = details.facts?.get(machine.id);
    if (facts?.registrationNumber) entry.registrationNumber = facts.registrationNumber;
    if (facts?.controlDate) entry.controlDate = facts.controlDate;

    let agreementId = machine.agreementId;
    if (!agreementId) {
      const rental = rentalOf?.get(machine.id);
      if (rental) {
        agreementId = rental.id;
        if (!agreements.has(rental.id)) agreements.set(rental.id, rental);
      }
    }
    if (agreementId) entry.agreementId = agreementId;
    return entry;
  });

  return {
    machines,
    agreements: [...agreements.values()],
    projects: (projects ?? []).map(
      (project): OverviewProject => ({
        id: project.id,
        customerId: project.customerId,
        projectNumber: project.projectNumber,
        name: project.name,
      }),
    ),
    activity: details.activity,
    agreementsMissing: seesRegister && rentals === null,
    fetchedAt,
  };
}

/** The facts and the movement of the machines with these ids, or of every machine in the register for `null`. */
async function loadDetails(ids: string[] | null, firstDay: string): Promise<Details> {
  if (ids !== null && ids.length === 0) return { facts: new Map(), activity: buildActivity([], firstDay) };
  const [facts, activity] = await Promise.all([
    attempt("maskinopplysningene", () => getMachineFacts(ids)),
    attempt("bevegelsene", () => within(ACTIVITY_TIMEOUT_MS, getMachineActivity(ids, firstDay))),
  ]);
  return { facts, activity };
}

async function getMachineFacts(ids: string[] | null): Promise<Map<string, MachineFacts>> {
  // The control date is a day. It is stored as a time in UTC, so it is turned
  // into the day it is in Norway here, and not by the clock of whoever reads it.
  const select = `
    SELECT
      id,
      registration_number,
      to_char(control_date AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Oslo', 'YYYY-MM-DD') AS control_day
    FROM machines`;
  const { rows } =
    ids === null
      ? await query(`${select} WHERE registration_number IS NOT NULL OR control_date IS NOT NULL;`)
      : await query(`${select} WHERE id = ANY($1::text[]);`, [ids]);

  const facts = new Map<string, MachineFacts>();
  for (const row of rows) {
    const entry: MachineFacts = {};
    const registrationNumber = typeof row.registration_number === "string" ? row.registration_number.trim() : "";
    if (registrationNumber) entry.registrationNumber = registrationNumber;
    if (typeof row.control_day === "string" && row.control_day) entry.controlDate = row.control_day;
    facts.set(String(row.id), entry);
  }
  return facts;
}

/**
 * Per machine and day since `firstDay`: how far the odometer moved, and the
 * box around the positions. The days are days in Norway; the times in the
 * table are in UTC.
 */
async function getMachineActivity(ids: string[] | null, firstDay: string): Promise<OverviewActivity> {
  const select = `
    SELECT machine_id, to_char(day, 'YYYY-MM-DD') AS day, km, lat_min, lat_max, lng_min, lng_max
    FROM (
      SELECT
        machine_id,
        (reported_at AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Oslo')::date AS day,
        max(km) - min(km) AS km,
        min(latitude) AS lat_min,
        max(latitude) AS lat_max,
        min(longitude) AS lng_min,
        max(longitude) AS lng_max
      FROM machine_position_history
      WHERE reported_at >= (($1::date)::timestamp AT TIME ZONE 'Europe/Oslo' AT TIME ZONE 'UTC')`;
  const { rows } =
    ids === null
      ? await query(`${select} GROUP BY 1, 2) per_day;`, [firstDay])
      : await query(`${select} AND machine_id = ANY($2::text[]) GROUP BY 1, 2) per_day;`, [firstDay, ids]);

  return buildActivity(
    rows.map(
      (row): ActivityDayRow => ({
        machineId: String(row.machine_id),
        day: String(row.day),
        km: row.km === null || row.km === undefined ? null : Number(row.km),
        latMin: Number(row.lat_min),
        latMax: Number(row.lat_max),
        lngMin: Number(row.lng_min),
        lngMax: Number(row.lng_max),
      }),
    ),
    firstDay,
  );
}

/**
 * Runs a fetch that the page can do without. A failure is written to the
 * server log and comes back as null, and the rest of the page stands.
 */
async function attempt<T>(what: string, load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    console.error(`Maskiner: kunne ikke hente ${what}`, error);
    return null;
  }
}

/** The promise's answer, or a failure when it takes longer than `ms`. */
function within<T>(ms: number, promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Ga opp etter ${ms} ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
