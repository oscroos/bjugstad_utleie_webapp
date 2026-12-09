"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { IconCheck, IconLoader2, IconPlus, IconX, IconTrash } from "@tabler/icons-react";
import { destructiveIconButtonClass, secondaryButtonClass, standardButtonClass } from "@/lib/buttonStyles";
import {
  CLIENT_TYPE_LABELS,
  CONTRACT_TYPE_LABELS,
  KPI_METRIC_OPTIONS,
  PROJECT_STATUS_LABELS,
  type ClientTypeValue,
  type ContractTypeValue,
  type KpiMetricValue,
  type ProjectStatusValue,
} from "@/lib/project-status";

type FieldTypeValue = "TEXT" | "NUMBER" | "DATE" | "SELECT" | "BOOLEAN";

export type ProjectSetupCustomer = {
  id: number;
  name: string | null;
  organizationNumber: string | null;
};

export type ProjectSetupFieldDefinition = {
  id: string;
  label: string;
  fieldType: FieldTypeValue;
  options: string[];
  required: boolean;
  sortOrder: number;
};

export type ProjectSetupMassType = {
  id: string;
  name: string;
  unit: string;
  defaultClassification: string;
  tonnPerM3: number;
  swellFactor: number;
  sortOrder: number;
};

export type ProjectSetupInitialProject = {
  id: string;
  customerId: number;
  projectNumber: string;
  name: string;
  description: string | null;
  addressLine: string | null;
  postalCode: string | null;
  city: string | null;
  contractType: ContractTypeValue | null;
  contractSizeNok: number | null;
  clientType: ClientTypeValue | null;
  clientName: string | null;
  clientAddress: string | null;
  clientEmail: string | null;
  clientContactName: string | null;
  clientContactEmail: string | null;
  clientContactPhone: string | null;
  status: ProjectStatusValue;
  startDate: string | null;
  endDate: string | null;
  fieldValues: Array<{ definitionId: string; value: string }>;
  massTypes: Array<{ massTypeId: string; plannedIn: number; plannedOut: number }>;
  kpis: Array<{
    id: string;
    metric: KpiMetricValue;
    label: string;
    targetValue: number;
    currentValue: number | null;
    unit: string;
    contractRef: string | null;
  }>;
};

/** The parts of the form. Each is one card. */
export type ProjectSetupSection = "info" | "contract" | "kpis" | "fields" | "masses";

export const ALL_PROJECT_SETUP_SECTIONS: ProjectSetupSection[] = ["info", "contract", "kpis", "fields", "masses"];

/** The heading of each part of the form. Also shown by the edit overlay while the form is loading. */
export const PROJECT_SETUP_SECTION_TITLES: Record<ProjectSetupSection, string> = {
  info: "Prosjektinformasjon",
  contract: "Kontrakt og byggherre",
  kpis: "Kontraktsmål",
  fields: "Egendefinerte felt",
  masses: "Masseoppsett",
};

type ProjectSetupFormProps = {
  mode: "create" | "edit";
  customers: ProjectSetupCustomer[];
  fieldDefinitions: ProjectSetupFieldDefinition[];
  massTypes: ProjectSetupMassType[];
  project?: ProjectSetupInitialProject;
  /**
   * Which cards to show. The hidden ones keep their values and are saved
   * unchanged, so editing one part never clears another. Default: all.
   */
  sections?: ProjectSetupSection[];
  /** Called after a successful save in edit mode, instead of showing the "saved" notice. */
  onSaved?: () => void;
  /** Called by "Avbryt". Default: go back in the browser history. */
  onCancel?: () => void;
  /** Tells the host whether the form has unsaved changes. */
  onDirtyChange?: (dirty: boolean) => void;
  /**
   * For an overlay: the form fills the height it is given, its fields scroll and
   * the buttons stay fixed underneath them. The host must be a flex column.
   */
  stickyFooter?: boolean;
};

type CoreForm = {
  customerId: string;
  projectNumber: string;
  name: string;
  description: string;
  addressLine: string;
  postalCode: string;
  city: string;
  contractType: string;
  contractSizeNok: string;
  clientType: string;
  clientName: string;
  clientAddress: string;
  clientEmail: string;
  clientContactName: string;
  clientContactEmail: string;
  clientContactPhone: string;
  status: ProjectStatusValue;
  startDate: string;
  endDate: string;
};

type MassTypeSelection = {
  selected: boolean;
  plannedIn: string;
  plannedOut: string;
};

type KpiFormRow = {
  id: string;
  metric: KpiMetricValue;
  label: string;
  targetValue: string;
  currentValue: string;
  unit: string;
  contractRef: string;
};

type ApiResponse = {
  ok?: boolean;
  project?: { id: string };
  error?: string;
};

const FIELD_TYPE_LABELS: Record<FieldTypeValue, string> = {
  TEXT: "Tekst",
  NUMBER: "Tall",
  DATE: "Dato",
  SELECT: "Valgliste",
  BOOLEAN: "Ja/nei",
};

// A field's label is small and in capitals, as on the popups. The field sits inside the
// label, so it sets its own text style back to normal.
const labelClass = "block text-[11px] font-semibold uppercase tracking-wider text-slate-500";
const fieldTextClass = "text-[13px] font-normal normal-case tracking-normal text-slate-900";

const inputClass = `h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 ${fieldTextClass} shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50 disabled:text-slate-500`;

const textareaClass = `min-h-24 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 leading-5 ${fieldTextClass} shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20`;

// The two tables (contract goals, mass types) use the same cells as the tables elsewhere.
const tableClass = "min-w-full border-collapse text-[13px] leading-5 text-slate-700";
const headCellClass =
  "h-9 whitespace-nowrap border-b border-slate-200 px-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 first:pl-5 last:pr-5";
const cellClass = "border-b border-slate-100 px-2 py-1.5 align-middle first:pl-5 last:pr-5";

export default function ProjectSetupForm({
  mode,
  customers,
  fieldDefinitions,
  massTypes,
  project,
  sections = ALL_PROJECT_SETUP_SECTIONS,
  onSaved,
  onCancel,
  onDirtyChange,
  stickyFooter = false,
}: ProjectSetupFormProps) {
  const router = useRouter();
  // In the overlay the parts are cards on a grey background, as in the detail popups.
  const sectionClass = `overflow-hidden ${
    stickyFooter ? "rounded-lg" : "rounded-xl"
  } border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]`;
  const visible: Record<ProjectSetupSection, boolean> = {
    info: sections.includes("info"),
    contract: sections.includes("contract"),
    kpis: sections.includes("kpis"),
    fields: sections.includes("fields"),
    masses: sections.includes("masses"),
  };
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState<CoreForm>(() => ({
    customerId: project ? String(project.customerId) : customers[0] ? String(customers[0].id) : "",
    projectNumber: project?.projectNumber ?? "",
    name: project?.name ?? "",
    description: project?.description ?? "",
    addressLine: project?.addressLine ?? "",
    postalCode: project?.postalCode ?? "",
    city: project?.city ?? "",
    contractType: project?.contractType ?? "",
    contractSizeNok: optionalDecimalDisplay(project?.contractSizeNok),
    clientType: project?.clientType ?? "",
    clientName: project?.clientName ?? "",
    clientAddress: project?.clientAddress ?? "",
    clientEmail: project?.clientEmail ?? "",
    clientContactName: project?.clientContactName ?? "",
    clientContactEmail: project?.clientContactEmail ?? "",
    clientContactPhone: project?.clientContactPhone ?? "",
    status: project?.status ?? "ACTIVE",
    startDate: toDateInput(project?.startDate),
    endDate: toDateInput(project?.endDate),
  }));
  const [fieldValues, setFieldValues] = useState<Record<string, string>>(() => {
    const initial = new Map(project?.fieldValues.map((row) => [row.definitionId, row.value]) ?? []);
    return Object.fromEntries(
      fieldDefinitions.map((definition) => [definition.id, initial.get(definition.id) ?? ""]),
    );
  });
  const [massSelections, setMassSelections] = useState<Record<string, MassTypeSelection>>(() => {
    const initial = new Map(project?.massTypes.map((row) => [row.massTypeId, row]) ?? []);
    return Object.fromEntries(
      massTypes.map((massType) => {
        const current = initial.get(massType.id);
        return [
          massType.id,
          {
            selected: Boolean(current),
            plannedIn: current ? String(current.plannedIn) : "0",
            plannedOut: current ? String(current.plannedOut) : "0",
          },
        ];
      }),
    );
  });
  const [kpis, setKpis] = useState<KpiFormRow[]>(() =>
    project?.kpis.map((kpi) => ({
      id: kpi.id,
      metric: kpi.metric,
      label: kpi.label,
      targetValue: optionalDecimalDisplay(kpi.targetValue),
      currentValue: optionalDecimalDisplay(kpi.currentValue),
      unit: kpi.unit,
      contractRef: kpi.contractRef ?? "",
    })) ?? [],
  );

  const requiredFieldsComplete = useMemo(
    () =>
      fieldDefinitions.every(
        (definition) => !definition.required || Boolean((fieldValues[definition.id] ?? "").trim()),
      ),
    [fieldDefinitions, fieldValues],
  );
  const kpisComplete = useMemo(
    () =>
      kpis.every(
        (kpi) =>
          Boolean(kpi.label.trim()) &&
          Boolean(kpi.unit.trim()) &&
          isDecimalInput(kpi.targetValue) &&
          (kpi.currentValue.trim() === "" || isDecimalInput(kpi.currentValue)),
      ),
    [kpis],
  );

  // Unsaved changes: everything the user can edit, compared with how it started.
  const snapshot = JSON.stringify([form, fieldValues, massSelections, kpis]);
  const initialSnapshot = useRef(snapshot);
  const dirty = snapshot !== initialSnapshot.current;
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  // The whole project is validated on save. If the problem sits in a part that is
  // not shown, say so instead of leaving a save button that silently does nothing.
  const blockedByHiddenSection =
    (!requiredFieldsComplete && !visible.fields) ||
    (!kpisComplete && !visible.kpis) ||
    ((!form.projectNumber.trim() || !form.name.trim()) && !visible.info);

  const canSubmit =
    !submitting &&
    Boolean(form.customerId) &&
    Boolean(form.projectNumber.trim()) &&
    Boolean(form.name.trim()) &&
    requiredFieldsComplete &&
    kpisComplete;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setError(null);
    setSaved(false);

    const payload = {
      customerId: Number(form.customerId),
      projectNumber: form.projectNumber,
      name: form.name,
      description: form.description,
      addressLine: form.addressLine,
      postalCode: form.postalCode,
      city: form.city,
      contractType: form.contractType,
      contractSizeNok: optionalDecimalInputValue(form.contractSizeNok),
      clientType: form.clientType,
      clientName: form.clientName,
      clientAddress: form.clientAddress,
      clientEmail: form.clientEmail,
      clientContactName: form.clientContactName,
      clientContactEmail: form.clientContactEmail,
      clientContactPhone: form.clientContactPhone,
      status: form.status,
      startDate: form.startDate,
      endDate: form.endDate,
      fieldValues: fieldDefinitions.map((definition) => ({
        definitionId: definition.id,
        value: fieldValues[definition.id] ?? "",
      })),
      massTypes: Object.entries(massSelections)
        .filter(([, value]) => value.selected)
        .map(([massTypeId, value]) => ({
          massTypeId,
          plannedIn: decimalInputValue(value.plannedIn),
          plannedOut: decimalInputValue(value.plannedOut),
        })),
      kpis: kpis.map((kpi) => ({
        metric: kpi.metric,
        label: kpi.label,
        targetValue: decimalInputValue(kpi.targetValue),
        currentValue: optionalDecimalInputValue(kpi.currentValue),
        unit: kpi.unit,
        contractRef: kpi.contractRef,
      })),
    };

    const url = mode === "create" ? "/api/prosjekter" : `/api/prosjekter/${project?.id}/oppsett`;
    const method = mode === "create" ? "POST" : "PUT";

    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const body = (await response.json().catch(() => ({}))) as ApiResponse;
      if (!response.ok) {
        throw new Error(body.error ?? "Kunne ikke lagre prosjektet");
      }

      if (mode === "create" && body.project?.id) {
        router.push(`/prosjekter/${body.project.id}`);
        router.refresh();
        return;
      }

      // What is saved is the new starting point for "unsaved changes".
      initialSnapshot.current = snapshot;
      onDirtyChange?.(false);
      if (onSaved) {
        onSaved();
        return;
      }
      setSaved(true);
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Kunne ikke lagre prosjektet");
    } finally {
      setSubmitting(false);
    }
  }

  function setCoreValue<K extends keyof CoreForm>(key: K, value: CoreForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function setMassSelection(id: string, patch: Partial<MassTypeSelection>) {
    setMassSelections((current) => {
      const existing = current[id] ?? {
        selected: false,
        plannedIn: "0",
        plannedOut: "0",
      };

      return {
        ...current,
        [id]: {
          ...existing,
          ...patch,
        },
      };
    });
  }

  function setKpiValue(id: string, patch: Partial<KpiFormRow>) {
    setKpis((current) =>
      current.map((kpi) => (kpi.id === id ? { ...kpi, ...patch } : kpi)),
    );
  }

  function addKpi() {
    const metric = KPI_METRIC_OPTIONS[0];
    setKpis((current) => [
      ...current,
      {
        id: `new-${Date.now()}-${current.length}`,
        metric: metric.value,
        label: metric.label,
        targetValue: "",
        currentValue: "",
        unit: metric.defaultUnit,
        contractRef: "",
      },
    ]);
  }

  function removeKpi(id: string) {
    setKpis((current) => current.filter((kpi) => kpi.id !== id));
  }

  function setKpiMetric(id: string, metricValue: KpiMetricValue) {
    const metric = KPI_METRIC_OPTIONS.find((option) => option.value === metricValue);
    setKpis((current) =>
      current.map((kpi) =>
        kpi.id === id
          ? {
              ...kpi,
              metric: metricValue,
              label: kpi.label.trim() ? kpi.label : metric?.label ?? kpi.label,
              unit: kpi.unit.trim() ? kpi.unit : metric?.defaultUnit ?? kpi.unit,
            }
          : kpi,
      ),
    );
  }

  return (
    <form onSubmit={submit} className={stickyFooter ? "flex min-h-0 flex-1 flex-col" : "space-y-4"}>
      {/* In an overlay only this part scrolls; the buttons below it stay put. */}
      <div className={stickyFooter ? "min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-slate-100 p-4" : "space-y-4"}>
        {visible.info ? (
          <section className={sectionClass}>
            <div className="flex min-h-11 items-center border-b border-slate-200 px-5 py-2">
              <h2 className="text-sm font-semibold text-slate-900">{PROJECT_SETUP_SECTION_TITLES.info}</h2>
            </div>
            <div className="grid gap-x-4 gap-y-3 px-5 py-4 md:grid-cols-2">
              <label className={labelClass}>
                Kunde
                <select
                  value={form.customerId}
                  onChange={(event) => setCoreValue("customerId", event.target.value)}
                  disabled={mode === "edit"}
                  required
                  className={`${inputClass} mt-1`}
                >
                  <option value="">Velg kunde</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {formatCustomerLabel(customer)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Prosjektnummer
                <input
                  value={form.projectNumber}
                  onChange={(event) => setCoreValue("projectNumber", event.target.value)}
                  disabled={mode === "edit"}
                  required
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className={`${labelClass} md:col-span-2`}>
                Prosjektnavn
                <input
                  value={form.name}
                  onChange={(event) => setCoreValue("name", event.target.value)}
                  required
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className={`${labelClass} md:col-span-2`}>
                Beskrivelse
                <textarea
                  value={form.description}
                  onChange={(event) => setCoreValue("description", event.target.value)}
                  className={`${textareaClass} mt-1`}
                />
              </label>
              <label className={labelClass}>
                Adresse
                <input
                  value={form.addressLine}
                  onChange={(event) => setCoreValue("addressLine", event.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className={labelClass}>
                Postnummer
                <input
                  value={form.postalCode}
                  onChange={(event) => setCoreValue("postalCode", event.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className={labelClass}>
                Sted
                <input
                  value={form.city}
                  onChange={(event) => setCoreValue("city", event.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className={labelClass}>
                Status
                <select
                  value={form.status}
                  onChange={(event) => setCoreValue("status", event.target.value as ProjectStatusValue)}
                  className={`${inputClass} mt-1`}
                >
                  {Object.entries(PROJECT_STATUS_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-x-4 gap-y-3 md:col-span-2 sm:grid-cols-2">
                <label className={labelClass}>
                  Startdato
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(event) => setCoreValue("startDate", event.target.value)}
                    className={`${inputClass} mt-1`}
                  />
                </label>
                <label className={labelClass}>
                  Sluttdato
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(event) => setCoreValue("endDate", event.target.value)}
                    className={`${inputClass} mt-1`}
                  />
                </label>
              </div>
            </div>
          </section>
        ) : null}

        {visible.contract ? (
          <section className={sectionClass}>
            <div className="flex min-h-11 items-center border-b border-slate-200 px-5 py-2">
              <h2 className="text-sm font-semibold text-slate-900">{PROJECT_SETUP_SECTION_TITLES.contract}</h2>
            </div>
            <div className="grid gap-x-4 gap-y-3 px-5 py-4 md:grid-cols-2">
              <label className={labelClass}>
                Kontraktstype
                <select
                  value={form.contractType}
                  onChange={(event) => setCoreValue("contractType", event.target.value)}
                  className={`${inputClass} mt-1`}
                >
                  <option value="">Velg kontraktstype</option>
                  {Object.entries(CONTRACT_TYPE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Kontraktsstørrelse NOK
                <input
                  value={form.contractSizeNok}
                  onChange={(event) => setCoreValue("contractSizeNok", event.target.value)}
                  inputMode="decimal"
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className={labelClass}>
                Byggherretype
                <select
                  value={form.clientType}
                  onChange={(event) => setCoreValue("clientType", event.target.value)}
                  className={`${inputClass} mt-1`}
                >
                  <option value="">Velg byggherretype</option>
                  {Object.entries(CLIENT_TYPE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Byggherre
                <input
                  value={form.clientName}
                  onChange={(event) => setCoreValue("clientName", event.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className={labelClass}>
                Byggherreadresse
                <input
                  value={form.clientAddress}
                  onChange={(event) => setCoreValue("clientAddress", event.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className={labelClass}>
                Byggherre e-post
                <input
                  type="email"
                  value={form.clientEmail}
                  onChange={(event) => setCoreValue("clientEmail", event.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className={labelClass}>
                Kontaktperson
                <input
                  value={form.clientContactName}
                  onChange={(event) => setCoreValue("clientContactName", event.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className={labelClass}>
                Kontakt e-post
                <input
                  type="email"
                  value={form.clientContactEmail}
                  onChange={(event) => setCoreValue("clientContactEmail", event.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className={labelClass}>
                Kontakt telefon
                <input
                  value={form.clientContactPhone}
                  onChange={(event) => setCoreValue("clientContactPhone", event.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </label>
            </div>
          </section>
        ) : null}

        {visible.kpis ? (
          <section className={sectionClass}>
            <div className="flex min-h-11 items-center border-b border-slate-200 px-5 py-2">
              <h2 className="text-sm font-semibold text-slate-900">{PROJECT_SETUP_SECTION_TITLES.kpis}</h2>
            </div>
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead className="bg-slate-50">
                  <tr>
                    <th scope="col" className={headCellClass}>Type</th>
                    <th scope="col" className={headCellClass}>Navn</th>
                    <th scope="col" className={headCellClass}>Målverdi</th>
                    <th scope="col" className={headCellClass}>Målt verdi</th>
                    <th scope="col" className={headCellClass}>Enhet</th>
                    <th scope="col" className={headCellClass}>Kontraktspunkt</th>
                    {/* The remove column needs no heading. */}
                    <th scope="col" className={`${headCellClass} w-px`} aria-label="Fjern" />
                  </tr>
                </thead>
                <tbody>
                  {kpis.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="border-b border-slate-100 px-5 py-6 text-center text-slate-500">
                        Ingen kontraktsmål er lagt inn.
                      </td>
                    </tr>
                  ) : (
                    kpis.map((kpi) => (
                      <tr key={kpi.id}>
                        <td className={`${cellClass} min-w-44`}>
                          <select
                            value={kpi.metric}
                            onChange={(event) => setKpiMetric(kpi.id, event.target.value as KpiMetricValue)}
                            className={inputClass}
                          >
                            {KPI_METRIC_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className={`${cellClass} min-w-48`}>
                          <input
                            value={kpi.label}
                            onChange={(event) => setKpiValue(kpi.id, { label: event.target.value })}
                            className={inputClass}
                          />
                        </td>
                        <td className={`${cellClass} min-w-32`}>
                          <input
                            value={kpi.targetValue}
                            onChange={(event) => setKpiValue(kpi.id, { targetValue: event.target.value })}
                            inputMode="decimal"
                            className={inputClass}
                          />
                        </td>
                        <td className={`${cellClass} min-w-32`}>
                          <input
                            value={kpi.currentValue}
                            onChange={(event) => setKpiValue(kpi.id, { currentValue: event.target.value })}
                            inputMode="decimal"
                            className={inputClass}
                          />
                        </td>
                        <td className={`${cellClass} min-w-28`}>
                          <input
                            value={kpi.unit}
                            onChange={(event) => setKpiValue(kpi.id, { unit: event.target.value })}
                            className={inputClass}
                          />
                        </td>
                        <td className={`${cellClass} min-w-40`}>
                          <input
                            value={kpi.contractRef}
                            onChange={(event) => setKpiValue(kpi.id, { contractRef: event.target.value })}
                            className={inputClass}
                          />
                        </td>
                        <td className={`${cellClass} text-right`}>
                          <button
                            type="button"
                            onClick={() => removeKpi(kpi.id)}
                            className={destructiveIconButtonClass}
                            aria-label="Fjern"
                            title="Fjern"
                          >
                            <IconTrash className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                  {/*
                    The add button is the table's last row, directly under the last goal,
                    so it is clear that it adds a row. It scrolls with the table.
                    Same look as "Legg til punkt" under the zone table.
                  */}
                  <tr>
                    <td colSpan={7} className="px-5 py-2.5">
                      <button
                        type="button"
                        onClick={addKpi}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900"
                      >
                        <IconPlus className="h-4 w-4" />
                        Legg til mål
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {visible.fields ? (
          <section className={sectionClass}>
            <div className="flex min-h-11 items-center border-b border-slate-200 px-5 py-2">
              <h2 className="text-sm font-semibold text-slate-900">{PROJECT_SETUP_SECTION_TITLES.fields}</h2>
            </div>
            <div className="grid gap-x-4 gap-y-3 px-5 py-4 md:grid-cols-2">
              {fieldDefinitions.length === 0 ? (
                <p className="text-[13px] text-slate-500 md:col-span-2">
                  Ingen egendefinerte prosjektfelt er aktive.
                </p>
              ) : (
                fieldDefinitions.map((definition) => (
                  <CustomFieldControl
                    key={definition.id}
                    definition={definition}
                    value={fieldValues[definition.id] ?? ""}
                    onChange={(value) =>
                      setFieldValues((current) => ({ ...current, [definition.id]: value }))
                    }
                  />
                ))
              )}
            </div>
          </section>
        ) : null}

        {visible.masses ? (
          <section className={sectionClass}>
            <div className="flex min-h-11 items-center border-b border-slate-200 px-5 py-2">
              <h2 className="text-sm font-semibold text-slate-900">{PROJECT_SETUP_SECTION_TITLES.masses}</h2>
            </div>
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead className="bg-slate-50">
                  <tr>
                    <th scope="col" className={headCellClass}>Massetype</th>
                    <th scope="col" className={headCellClass}>Enhet</th>
                    <th scope="col" className={headCellClass}>Tonn/m3</th>
                    <th scope="col" className={headCellClass}>Plan inn</th>
                    <th scope="col" className={headCellClass}>Plan ut</th>
                  </tr>
                </thead>
                <tbody className="[&>tr:last-child>td]:border-b-0">
                  {massTypes.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-6 text-center text-slate-500">
                        Ingen massetyper er aktive.
                      </td>
                    </tr>
                  ) : (
                    massTypes.map((massType) => {
                      const selection = massSelections[massType.id] ?? {
                        selected: false,
                        plannedIn: "0",
                        plannedOut: "0",
                      };
                      return (
                        <tr key={massType.id}>
                          <td className={cellClass}>
                            <label className="flex items-center gap-3 font-medium text-slate-900">
                              <input
                                type="checkbox"
                                checked={selection.selected}
                                onChange={(event) =>
                                  setMassSelection(massType.id, { selected: event.target.checked })
                                }
                                className="h-4 w-4 rounded border-slate-300"
                              />
                              {massType.name}
                            </label>
                          </td>
                          <td className={cellClass}>{massType.unit}</td>
                          <td className={`${cellClass} tabular-nums`}>{massType.tonnPerM3}</td>
                          <td className={`${cellClass} min-w-32`}>
                            <input
                              value={selection.plannedIn}
                              onChange={(event) =>
                                setMassSelection(massType.id, { plannedIn: event.target.value })
                              }
                              disabled={!selection.selected}
                              inputMode="decimal"
                              className={inputClass}
                            />
                          </td>
                          <td className={`${cellClass} min-w-32`}>
                            <input
                              value={selection.plannedOut}
                              onChange={(event) =>
                                setMassSelection(massType.id, { plannedOut: event.target.value })
                              }
                              disabled={!selection.selected}
                              inputMode="decimal"
                              className={inputClass}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-800">
            <span className="flex-1">{error}</span>
            <button type="button" onClick={() => setError(null)} aria-label="Lukk feil">
              <IconX className="h-4 w-4" />
            </button>
          </div>
        )}

        {saved && (
          <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] font-medium text-emerald-800">
            <IconCheck className="h-4 w-4" />
            Prosjektoppsettet er lagret.
          </div>
        )}

        {blockedByHiddenSection ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
            Kan ikke lagre ennå: obligatoriske opplysninger mangler i en annen del av prosjektet. Åpne «Rediger
            prosjekt» for å fylle dem ut.
          </div>
        ) : null}
      </div>

      <div
        className={
          stickyFooter
            ? "flex shrink-0 flex-wrap justify-end gap-3 border-t border-slate-200 bg-white px-5 py-3"
            : "flex flex-wrap gap-3"
        }
      >
        <button
          type="button"
          onClick={() => (onCancel ? onCancel() : router.back())}
          disabled={submitting}
          className={secondaryButtonClass}
        >
          Avbryt
        </button>
        <button type="submit" disabled={!canSubmit} className={standardButtonClass}>
          {submitting ? (
            <>
              <IconLoader2 className="h-4 w-4 animate-spin" />
              Lagrer...
            </>
          ) : mode === "create" ? (
            <>
              <IconPlus className="h-4 w-4" />
              Opprett prosjekt
            </>
          ) : (
            <>
              <IconCheck className="h-4 w-4" />
              Lagre
            </>
          )}
        </button>
      </div>
    </form>
  );
}

function CustomFieldControl({
  definition,
  value,
  onChange,
}: {
  definition: ProjectSetupFieldDefinition;
  value: string;
  onChange: (value: string) => void;
}) {
  const label = (
    <>
      {definition.label}
      {definition.required ? <span className="ml-1 text-red-600">*</span> : null}
    </>
  );

  if (definition.fieldType === "SELECT") {
    return (
      <label className={labelClass}>
        {label}
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required={definition.required}
          className={`${inputClass} mt-1`}
        >
          <option value="">Velg</option>
          {definition.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
    );
  }

  if (definition.fieldType === "BOOLEAN") {
    return (
      <label className={labelClass}>
        {label}
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required={definition.required}
          className={`${inputClass} mt-1`}
        >
          <option value="">Velg</option>
          <option value="true">Ja</option>
          <option value="false">Nei</option>
        </select>
      </label>
    );
  }

  return (
    <label className={labelClass}>
      {label}
      <input
        type={definition.fieldType === "DATE" ? "date" : definition.fieldType === "NUMBER" ? "number" : "text"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={definition.required}
        className={`${inputClass} mt-1`}
      />
      <span className="mt-1 block text-xs font-normal normal-case tracking-normal text-slate-400">
        {FIELD_TYPE_LABELS[definition.fieldType]}
      </span>
    </label>
  );
}

export function toDateInput(value?: string | null) {
  if (!value) return "";
  return value.slice(0, 10);
}

function decimalInputValue(value: string) {
  return value.replace(",", ".").trim() || "0";
}

export function optionalDecimalInputValue(value: string) {
  return value.trim() ? value.replace(",", ".").trim() : "";
}

export function optionalDecimalDisplay(value?: number | null) {
  return value === null || value === undefined ? "" : String(value);
}

export function isDecimalInput(value: string) {
  const normalized = value.replace(",", ".").trim();
  if (!normalized) return false;
  return Number.isFinite(Number(normalized));
}

function formatCustomerLabel(customer: ProjectSetupCustomer) {
  const name = customer.name?.trim() || `Kunde ${customer.id}`;
  return customer.organizationNumber ? `${name} (${customer.organizationNumber})` : name;
}
