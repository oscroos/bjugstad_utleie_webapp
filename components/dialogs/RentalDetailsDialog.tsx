"use client";

import { useEffect, useState } from "react";
import { IconFileText } from "@tabler/icons-react";
import { AgreementDuration, AgreementStatusPill } from "@/components/AgreementParts";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import {
  GridAvatar,
  GridFact,
  GridFacts,
  GridMuted,
  GridPill,
  gridLinkClass,
  gridText,
} from "@/components/DataGridParts";
import {
  DialogFactsSkeleton,
  DialogFrame,
  DialogIcon,
  DialogMessage,
  DialogNotice,
  DialogRowsSkeleton,
  DialogSection,
  DialogSkeleton,
  type DialogBreadcrumb,
} from "@/components/dialogs/DialogFrame";
import { getAgreementDurationDays, getAgreementTiming } from "@/lib/agreement-status";
import { formatDate, formatPhone, normalizePhone } from "@/lib/formatters";
import { getOEMLogo } from "@/lib/get_OEM_logo";

// The popup for one rental agreement: its dates and terms, the contact persons
// and the machines on it.

export type RentalDetails = {
  rentalId: string | number | null;
  customerId?: string | number | null;
  customerName?: string | null;
  startDate?: string | Date | null;
  endDate?: string | Date | null;
  createdBy?: string | null;
  createdByTelephoneNumber?: string | null;
  insuranceIncluded?: boolean | null;
  projectNumber?: string | null;
  location?: string | null;
  machineOperator?: string | null;
  comment?: string | null;
  contractPrice?: boolean | null;
  contactPersonName?: string | null;
  contactPersonTelephoneNumber?: string | null;
  contactPersonEmail?: string | null;
  customerContactPersonId?: string | number | null;
  customerContactPersonName?: string | null;
  customerContactPersonTelephoneNumber?: string | null;
  customerContactPersonEmail?: string | null;
  machines?: Array<{ id?: string | number; name?: string | null; make?: string | null }> | null;
};

export type RentalDialogState = {
  open: boolean;
  loading: boolean;
  error: string | null;
  rental: RentalDetails | null;
};

type RentalMachine = NonNullable<RentalDetails["machines"]>[number];

type ContactPerson = {
  kind: string;
  name: string | null | undefined;
  phone: string | null | undefined;
  email: string | null | undefined;
};

export default function RentalDetailsDialog({
  state,
  onClose,
  onBack,
  onCustomerClick,
  onMachineClick,
  breadcrumbs,
}: {
  state: RentalDialogState;
  onClose: () => void;
  onBack?: () => void;
  onCustomerClick?: (customerId?: string | number | null, customerName?: string | null) => void;
  onMachineClick?: (machine: RentalMachine, renter?: string | null, renterId?: string | number | null) => void;
  breadcrumbs?: DialogBreadcrumb[];
}) {
  const { open, loading, error, rental } = state;
  const [localRental, setLocalRental] = useState<RentalDetails | null>(rental);

  useEffect(() => {
    setLocalRental(rental);
  }, [rental, open]);

  if (!open) return null;

  const companyName = localRental?.customerName?.trim() || "Kunde";
  const startLabel = formatDate(localRental?.startDate, { showTime: false });
  const timing = localRental ? getAgreementTiming(localRental.startDate, localRental.endDate) : null;

  return (
    <DialogFrame
      kind="Avtale"
      title={localRental ? (startLabel ? `${companyName} - ${startLabel}` : companyName) : loading ? null : "Avtale"}
      subtitle={localRental?.rentalId ? `ID ${localRental.rentalId}` : null}
      lead={<DialogIcon icon={IconFileText} />}
      status={timing && !loading ? <AgreementStatusPill status={timing.status} /> : null}
      breadcrumbs={breadcrumbs}
      onBack={onBack}
      onClose={onClose}
    >
      {loading ? (
        <DialogSkeleton label="Laster avtaledetaljer">
          <DialogSection title="Generelt">
            <DialogFactsSkeleton count={10} />
          </DialogSection>
          <DialogSection title="Kontaktpersoner">
            <DialogRowsSkeleton rows={2} />
          </DialogSection>
          <DialogSection title="Maskiner inkludert">
            <DialogRowsSkeleton rows={3} />
          </DialogSection>
        </DialogSkeleton>
      ) : error ? (
        <DialogNotice tone="error">{error}</DialogNotice>
      ) : localRental && timing ? (
        <>
          <DialogSection title="Generelt">
            <GridFacts>
              <GridFact label="Kunde">
                {localRental.customerName ? (
                  localRental.customerId !== null && localRental.customerId !== undefined && onCustomerClick ? (
                    <button
                      type="button"
                      onClick={() => onCustomerClick(localRental.customerId, localRental.customerName)}
                      className={`${gridLinkClass} block`}
                    >
                      {localRental.customerName}
                    </button>
                  ) : (
                    localRental.customerName
                  )
                ) : (
                  <GridMuted>-</GridMuted>
                )}
              </GridFact>
              <GridFact label="Startdato">
                {startLabel ? <span className="tabular-nums">{startLabel}</span> : <GridMuted>-</GridMuted>}
              </GridFact>
              <GridFact label="Sluttdato">
                {formatDate(localRental.endDate, { showTime: false }) ? (
                  <span className="tabular-nums">{formatDate(localRental.endDate, { showTime: false })}</span>
                ) : (
                  <GridMuted>Åpen</GridMuted>
                )}
              </GridFact>
              <GridFact label="Varighet">
                <AgreementDuration
                  timing={timing}
                  durationDays={getAgreementDurationDays(localRental.startDate, localRental.endDate)}
                />
              </GridFact>
              <GridFact label="Prosjektnummer">{gridText(localRental.projectNumber, "font-mono")}</GridFact>
              <GridFact label="Plassering">{gridText(localRental.location)}</GridFact>
              <GridFact label="Maskinfører">{gridText(localRental.machineOperator)}</GridFact>
              <GridFact label="Opprettet av">{gridText(localRental.createdBy)}</GridFact>
              <GridFact label="Vi forsikrer">{yesNo(localRental.insuranceIncluded)}</GridFact>
              <GridFact label="Kontraktpris">{yesNo(localRental.contractPrice)}</GridFact>
              <GridFact label="Kommentar" wide>
                {localRental.comment?.trim() ? (
                  <span className="whitespace-pre-wrap">{localRental.comment}</span>
                ) : (
                  <GridMuted>-</GridMuted>
                )}
              </GridFact>
            </GridFacts>
          </DialogSection>

          <ContactPersonsSection rental={localRental} />

          <MachinesSection
            machines={localRental.machines ?? []}
            onMachineClick={
              onMachineClick
                ? (machine) => onMachineClick(machine, localRental.customerName ?? null, localRental.customerId ?? null)
                : undefined
            }
          />
        </>
      ) : (
        <DialogNotice>Fant ikke avtaledetaljer.</DialogNotice>
      )}
    </DialogFrame>
  );
}

function ContactPersonsSection({ rental }: { rental: RentalDetails }) {
  const contactPersons: ContactPerson[] = [
    {
      kind: "Avtalekontakt",
      name: rental.contactPersonName,
      phone: rental.contactPersonTelephoneNumber,
      email: rental.contactPersonEmail,
    },
    {
      kind: "Kundekontakt",
      name: rental.customerContactPersonName,
      phone: rental.customerContactPersonTelephoneNumber,
      email: rental.customerContactPersonEmail,
    },
  ].filter((person) => person.name || person.phone || person.email);

  const columns: GridColumn<ContactPerson>[] = [
    {
      id: "name",
      header: "Navn",
      className: "max-w-[18rem]",
      cell: (person) => (
        <span className="flex items-center gap-2.5">
          <GridAvatar name={person.name} seed={`${person.kind}-${person.name ?? ""}`} />
          <span className="truncate font-medium text-slate-900">{person.name?.trim() || "Ukjent navn"}</span>
        </span>
      ),
    },
    {
      id: "kind",
      header: "Type",
      cell: (person) => <GridPill tone="slate">{person.kind}</GridPill>,
    },
    {
      id: "phone",
      header: "Telefon",
      className: "whitespace-nowrap tabular-nums",
      cell: (person) =>
        person.phone ? formatPhone(normalizePhone(person.phone) ?? person.phone) : <GridMuted>-</GridMuted>,
    },
    {
      id: "email",
      header: "E-post",
      className: "max-w-[18rem]",
      cell: (person) => gridText(person.email, "block truncate"),
    },
  ];

  return (
    <DialogSection title="Kontaktpersoner" count={contactPersons.length}>
      {contactPersons.length === 0 ? (
        <DialogMessage>Ingen avtale- eller kundekontakt registrert.</DialogMessage>
      ) : (
        <DataGrid embedded rows={contactPersons} columns={columns} getRowId={(person) => person.kind} rowNoun="kontakter" />
      )}
    </DialogSection>
  );
}

function MachinesSection({
  machines,
  onMachineClick,
}: {
  machines: RentalMachine[];
  onMachineClick?: (machine: RentalMachine) => void;
}) {
  const label = (machine: RentalMachine) =>
    machine.name?.trim() || (machine.id !== undefined ? `Maskin ${machine.id}` : "Maskin");

  const columns: GridColumn<RentalMachine>[] = [
    {
      id: "name",
      header: "Maskin",
      sortValue: (machine) => label(machine),
      cell: (machine) => {
        const logoSrc = getOEMLogo(machine.make ?? label(machine));
        return (
          <span className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white p-1">
              {logoSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoSrc} alt="" className="h-full w-full object-contain" />
              ) : (
                <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">OEM</span>
              )}
            </span>
            {onMachineClick ? (
              <button type="button" onClick={() => onMachineClick(machine)} className={gridLinkClass}>
                {label(machine)}
              </button>
            ) : (
              <span className="truncate font-medium text-slate-900">{label(machine)}</span>
            )}
          </span>
        );
      },
    },
    {
      id: "make",
      header: "Merke",
      sortValue: (machine) => machine.make ?? null,
      cell: (machine) => gridText(machine.make),
    },
    {
      id: "id",
      header: "Maskin-ID",
      align: "right",
      sortValue: (machine) => (machine.id === undefined ? null : String(machine.id)),
      className: "font-mono text-xs text-slate-600",
      cell: (machine) => (machine.id === undefined ? <GridMuted>-</GridMuted> : String(machine.id)),
    },
  ];

  return (
    <DialogSection title="Maskiner inkludert" count={machines.length}>
      {machines.length === 0 ? (
        <DialogMessage>Ingen maskiner knyttet til avtalen.</DialogMessage>
      ) : (
        <DataGrid
          embedded
          rows={machines}
          columns={columns}
          getRowId={(machine, index) => `${machine.id ?? "maskin"}-${index}`}
          pageSizeOptions={[10, 25, 50]}
          rowNoun="maskiner"
        />
      )}
    </DialogSection>
  );
}

function yesNo(value: boolean | null | undefined) {
  if (value === null || value === undefined) return <GridMuted>-</GridMuted>;
  return value ? "Ja" : "Nei";
}
