"use client";

import { IconBackhoe, IconDownload, IconExternalLink, IconFile, IconMinus, IconPlus } from "@tabler/icons-react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { AGREEMENT_STATUS, AgreementDuration, AgreementStatusPill } from "@/components/AgreementParts";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import {
  GRID_TONES,
  GridFact,
  GridFacts,
  GridMuted,
  GridPill,
  gridLinkClass,
  gridText,
} from "@/components/DataGridParts";
import {
  DialogBlockSkeleton,
  DialogFactsSkeleton,
  DialogFrame,
  DialogIcon,
  DialogLogo,
  DialogMessage,
  DialogNotice,
  DialogRowsSkeleton,
  DialogSection,
  DialogSkeleton,
  type DialogBreadcrumb,
} from "@/components/dialogs/DialogFrame";
import { getAgreementDurationDays, getAgreementTiming } from "@/lib/agreement-status";
import { formatDate } from "@/lib/formatters";
import { getOEMLogo } from "@/lib/get_OEM_logo";
import { isYoutubeUrl } from "@/lib/youtube";

// The popup for one machine: its details, the rental agreements it is on,
// training videos, attachments and where it was last seen.

export type MachineDetails = {
  machineId: number;
  make?: string | null;
  model?: string | null;
  productionYear?: string | null;
  number?: string | null;
  category?: string | null;
  registrationNumber?: string | null;
  serialNumber?: string | null;
  location?: string | null;
  railControlDate?: string | null;
  controlDate?: string | null;
  trainingVideos?: string[] | null;
  documentedTrainingVideoUri?: string | null;
  englishDocumentedTrainingVideoUri?: string | null;
};

type MachineLocation = {
  id: string | number;
  lat: number | null;
  lng: number | null;
  last_pos_reported_at: string | null;
  name?: string | null;
  oem_name?: string | null;
};

type LocationState = {
  status: "idle" | "loading" | "ready" | "error";
  location: MachineLocation | null;
  error: string | null;
};

type MachineAttachment = {
  id: number | string;
  name: string;
  description: string | null;
  filePath: string;
  internal?: boolean;
};

type AttachmentsState = {
  status: "idle" | "loading" | "ready" | "error";
  attachments: MachineAttachment[];
  error: string | null;
};

type VideoMetadata = {
  title: string | null;
  author: string | null;
  provider: string | null;
  thumbnail: string | null;
};

type MachineAgreementSummary = {
  id: string;
  customerId?: string | number | null;
  customerName?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  isActive: boolean;
  comment?: string | null;
  projectNumber?: string | null;
  contactPersonName?: string | null;
  contactPersonTelephoneNumber?: string | null;
  contactPersonEmail?: string | null;
  customerContactPersonId?: string | number | null;
  customerContactPersonName?: string | null;
  customerContactPersonTelephoneNumber?: string | null;
  customerContactPersonEmail?: string | null;
  insuranceIncluded?: boolean | null;
  contractPrice?: boolean | null;
  location?: string | null;
  createdBy?: string | null;
  createdByTelephoneNumber?: string | null;
};

const MAPTILER_KEY = process.env.NEXT_PUBLIC_MAPTILER_KEY;
const OEM_COLORS: Record<string, string> = {
  hydrema: "#000000",
  cat: "#F59E0B",
  default: "#3B82F6",
};

export type MachineDialogState = {
  open: boolean;
  loading: boolean;
  error: string | null;
  machine: MachineDetails | null;
  machineId: number | null;
  machineLabel: string;
  currentRenter?: string | null;
  currentRenterId?: string | number | null;
};

export default function MachineDetailsDialog({
  state,
  onClose,
  onBack,
  onCustomerClick,
  onAgreementClick,
  viewerRole,
  breadcrumbs,
}: {
  state: MachineDialogState;
  onClose: () => void;
  onBack?: () => void;
  onCustomerClick?: (customerId?: string | number | null, customerName?: string | null) => void;
  onAgreementClick?: (agreement: MachineAgreementSummary) => void;
  viewerRole?: string | null;
  breadcrumbs?: DialogBreadcrumb[];
}) {
  const { open, loading, error, machine, machineId, machineLabel } = state;
  const [localMachine, setLocalMachine] = useState<MachineDetails | null>(machine);
  const [localError, setLocalError] = useState<string | null>(error);
  const locationCacheRef = useRef<Record<number, MachineLocation | null>>({});
  const attachmentsCacheRef = useRef<Record<number, MachineAttachment[]>>({});
  const agreementsCacheRef = useRef<Record<number, MachineAgreementSummary[]>>({});
  const [locationState, setLocationState] = useState<LocationState>({
    status: "idle",
    location: null,
    error: null,
  });
  const [attachmentsState, setAttachmentsState] = useState<AttachmentsState>({
    status: "idle",
    attachments: [],
    error: null,
  });
  const [agreementsState, setAgreementsState] = useState<{
    status: "idle" | "loading" | "ready" | "error";
    agreements: MachineAgreementSummary[];
    error: string | null;
  }>({
    status: "idle",
    agreements: [],
    error: null,
  });
  const logoSrc = getOEMLogo(localMachine?.make ?? machineLabel);

  useEffect(() => {
    setLocalMachine(machine);
    setLocalError(error);
  }, [machine, error, open]);

  useEffect(() => {
    if (!open || !machineId) return;
    const currentMachineId = machineId;

    if (currentMachineId in locationCacheRef.current) {
      setLocationState({
        status: "ready",
        location: locationCacheRef.current[currentMachineId],
        error: null,
      });
      return;
    }

    const controller = new AbortController();
    let isCancelled = false;

    async function fetchLocation() {
      setLocationState({ status: "loading", location: null, error: null });

      try {
        const response = await fetch(`/api/machines/${currentMachineId}/location`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = (await response.json().catch(() => ({}))) as {
          location?: MachineLocation;
          error?: string;
        };

        if (isCancelled) return;

        if (!response.ok) {
          setLocationState({
            status: "error",
            location: null,
            error: payload.error ?? "Kunne ikke hente lokasjon",
          });
          return;
        }

        locationCacheRef.current[currentMachineId] = payload.location ?? null;
        setLocationState({
          status: "ready",
          location: payload.location ?? null,
          error: null,
        });
      } catch (err) {
        if (isCancelled) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        const message = err instanceof Error ? err.message : "Kunne ikke hente lokasjon";
        setLocationState({ status: "error", location: null, error: message });
      }
    }

    fetchLocation();

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [open, machineId]);

  useEffect(() => {
    if (!open || !machineId) return;
    const currentMachineId = machineId;

    if (attachmentsCacheRef.current[currentMachineId]) {
      setAttachmentsState({
        status: "ready",
        attachments: attachmentsCacheRef.current[currentMachineId],
        error: null,
      });
      return;
    }

    const controller = new AbortController();
    let isCancelled = false;

    async function fetchAttachments() {
      setAttachmentsState({ status: "loading", attachments: [], error: null });
      try {
        const response = await fetch(`/api/machines/${currentMachineId}/attachments`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = (await response.json().catch(() => ({}))) as {
          attachments?: MachineAttachment[];
          error?: string;
        };

        if (isCancelled) return;

        if (!response.ok) {
          setAttachmentsState({
            status: "error",
            attachments: [],
            error: payload.error ?? "Kunne ikke hente vedlegg",
          });
          return;
        }

        const attachments = (payload.attachments ?? []).sort((a, b) =>
          (a.description || a.name || "").localeCompare(b.description || b.name || "", "nb-NO", {
            sensitivity: "base",
          }),
        );
        attachmentsCacheRef.current[currentMachineId] = attachments;
        setAttachmentsState({
          status: "ready",
          attachments,
          error: null,
        });
      } catch (err) {
        if (isCancelled) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        const message = err instanceof Error ? err.message : "Kunne ikke hente vedlegg";
        setAttachmentsState({ status: "error", attachments: [], error: message });
      }
    }

    fetchAttachments();

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [open, machineId]);

  useEffect(() => {
    if (!open || !machineId) return;
    const currentMachineId = machineId;

    if (agreementsCacheRef.current[currentMachineId]) {
      setAgreementsState({
        status: "ready",
        agreements: agreementsCacheRef.current[currentMachineId],
        error: null,
      });
      return;
    }

    const controller = new AbortController();
    let isCancelled = false;

    async function fetchAgreements() {
      setAgreementsState({ status: "loading", agreements: [], error: null });

      try {
        const response = await fetch("/api/agreements", {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = (await response.json().catch(() => ({}))) as {
          active?: Array<{
            id: string;
            customerId?: number;
            customerName?: string | null;
            startDate?: string | null;
            endDate?: string | null;
            comment?: string | null;
            projectNumber?: string | null;
            contactPersonName?: string | null;
            contactPersonTelephoneNumber?: string | null;
            contactPersonEmail?: string | null;
            customerContactPersonId?: number | null;
            customerContactPersonName?: string | null;
            customerContactPersonTelephoneNumber?: string | null;
            customerContactPersonEmail?: string | null;
            insuranceIncluded?: boolean | null;
            contractPrice?: boolean | null;
            location?: string | null;
            createdBy?: string | null;
            createdByTelephoneNumber?: string | null;
            machines?: Array<{ id?: string; name?: string | null; make?: string | null }>;
          }>;
          historical?: Array<{
            id: string;
            customerId?: number;
            customerName?: string | null;
            startDate?: string | null;
            endDate?: string | null;
            comment?: string | null;
            projectNumber?: string | null;
            contactPersonName?: string | null;
            contactPersonTelephoneNumber?: string | null;
            contactPersonEmail?: string | null;
            customerContactPersonId?: number | null;
            customerContactPersonName?: string | null;
            customerContactPersonTelephoneNumber?: string | null;
            customerContactPersonEmail?: string | null;
            insuranceIncluded?: boolean | null;
            contractPrice?: boolean | null;
            location?: string | null;
            createdBy?: string | null;
            createdByTelephoneNumber?: string | null;
            machines?: Array<{ id?: string; name?: string | null; make?: string | null }>;
          }>;
          error?: string;
        };

        if (isCancelled) return;

        if (!response.ok) {
          setAgreementsState({
            status: "error",
            agreements: [],
            error: payload.error ?? "Kunne ikke hente leieavtaler",
          });
          return;
        }

        const agreements = [
          ...(payload.active ?? []).map((agreement) => ({ ...agreement, isActive: true })),
          ...(payload.historical ?? []).map((agreement) => ({ ...agreement, isActive: false })),
        ]
          .filter((agreement) =>
            (agreement.machines ?? []).some((linkedMachine) => Number(linkedMachine.id) === currentMachineId),
          )
          .map((agreement) => ({
            id: agreement.id,
            customerId: agreement.customerId ?? null,
            customerName: agreement.customerName ?? null,
            startDate: agreement.startDate ?? null,
            endDate: agreement.endDate ?? null,
            isActive: agreement.isActive,
            comment: agreement.comment ?? null,
            projectNumber: agreement.projectNumber ?? null,
            contactPersonName: agreement.contactPersonName ?? null,
            contactPersonTelephoneNumber: agreement.contactPersonTelephoneNumber ?? null,
            contactPersonEmail: agreement.contactPersonEmail ?? null,
            customerContactPersonId: agreement.customerContactPersonId ?? null,
            customerContactPersonName: agreement.customerContactPersonName ?? null,
            customerContactPersonTelephoneNumber: agreement.customerContactPersonTelephoneNumber ?? null,
            customerContactPersonEmail: agreement.customerContactPersonEmail ?? null,
            insuranceIncluded: agreement.insuranceIncluded ?? null,
            contractPrice: agreement.contractPrice ?? null,
            location: agreement.location ?? null,
            createdBy: agreement.createdBy ?? null,
            createdByTelephoneNumber: agreement.createdByTelephoneNumber ?? null,
          }));

        const sortedAgreements = agreements.sort(compareMachineAgreements);
        agreementsCacheRef.current[currentMachineId] = sortedAgreements;
        setAgreementsState({
          status: "ready",
          agreements: sortedAgreements,
          error: null,
        });
      } catch (err) {
        if (isCancelled) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        const message = err instanceof Error ? err.message : "Kunne ikke hente leieavtaler";
        setAgreementsState({ status: "error", agreements: [], error: message });
      }
    }

    fetchAgreements();

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [open, machineId]);

  if (!open) return null;

  const isAdmin = viewerRole === "super_admin";
  // The machine is on rent when one of its agreements runs today.
  const onRent =
    agreementsState.status === "ready" &&
    agreementsState.agreements.some((agreement) => {
      const status = timingOf(agreement).status;
      return status === "ACTIVE" || status === "ENDING";
    });

  return (
    <DialogFrame
      kind="Maskin"
      title={machineLabel || "Maskin"}
      subtitle={machineId ? `ID ${machineId}` : null}
      lead={
        logoSrc ? (
          <DialogLogo src={logoSrc} alt={`${localMachine?.make ?? machineLabel ?? "OEM"} logo`} />
        ) : (
          <DialogIcon icon={IconBackhoe} />
        )
      }
      status={!loading && !localError && onRent ? <GridPill tone="emerald">På leie</GridPill> : null}
      breadcrumbs={breadcrumbs}
      onBack={onBack}
      onClose={onClose}
    >
      {loading ? (
        <DialogSkeleton label="Laster maskindetaljer">
          <DialogSection title="Generelt">
            <DialogFactsSkeleton count={10} />
          </DialogSection>
          <DialogSection title="Tilknyttede leieavtaler">
            <DialogRowsSkeleton rows={2} />
          </DialogSection>
          <DialogSection title="Opplæringsvideoer">
            <DialogRowsSkeleton rows={2} header={false} rowClassName={VIDEO_ROW_HEIGHT} />
          </DialogSection>
          <DialogSection title="Vedlegg">
            <DialogRowsSkeleton rows={2} />
          </DialogSection>
          <DialogSection title="Lokasjon">
            <DialogBlockSkeleton className={MAP_HEIGHT} />
          </DialogSection>
        </DialogSkeleton>
      ) : localError ? (
        <DialogNotice tone="error">{localError}</DialogNotice>
      ) : localMachine ? (
        <>
          <MachineOverview machine={localMachine} />
          <MachineAgreementsSection
            state={agreementsState}
            isAdmin={isAdmin}
            onCustomerClick={onCustomerClick}
            onAgreementClick={onAgreementClick}
          />
          <TrainingVideosSection machine={localMachine} />
          <AttachmentsSection state={attachmentsState} />
          <LocationMap machineLabel={machineLabel} state={locationState} />
        </>
      ) : (
        <DialogNotice>Fant ikke maskindetaljer.</DialogNotice>
      )}
    </DialogFrame>
  );
}

/** Row height of the video list and height of the map, shared with their loading placeholders. */
const VIDEO_ROW_HEIGHT = "h-[4.25rem]";
const MAP_HEIGHT = "h-64";

function MachineOverview({ machine }: { machine: MachineDetails }) {
  return (
    <DialogSection title="Generelt">
      <GridFacts>
        <GridFact label="Merke">{gridText(machine.make)}</GridFact>
        <GridFact label="Modell">{gridText(machine.model)}</GridFact>
        <GridFact label="Årsmodell">{gridText(machine.productionYear, "tabular-nums")}</GridFact>
        <GridFact label="Kategori">{gridText(machine.category)}</GridFact>
        <GridFact label="Maskinnummer">{gridText(machine.number, "font-mono")}</GridFact>
        <GridFact label="Registreringsnummer">{gridText(machine.registrationNumber, "font-mono")}</GridFact>
        <GridFact label="Serienummer">{gridText(machine.serialNumber, "font-mono")}</GridFact>
        <GridFact label="Lokasjon (tekst)">{gridText(machine.location)}</GridFact>
        <GridFact label="Siste jernbanekontroll">{dateTime(machine.railControlDate)}</GridFact>
        <GridFact label="Kontrolldato">{dateTime(machine.controlDate)}</GridFact>
      </GridFacts>
    </DialogSection>
  );
}

function MachineAgreementsSection({
  state,
  isAdmin,
  onCustomerClick,
  onAgreementClick,
}: {
  state: { status: "idle" | "loading" | "ready" | "error"; agreements: MachineAgreementSummary[]; error: string | null };
  isAdmin: boolean;
  onCustomerClick?: (customerId?: string | number | null, customerName?: string | null) => void;
  onAgreementClick?: (agreement: MachineAgreementSummary) => void;
}) {
  // Customers only see the agreement that runs now; administrators see the history too.
  const agreements = isAdmin
    ? state.agreements
    : state.agreements.filter((agreement) => agreement.isActive).slice(0, 1);

  const columns: GridColumn<MachineAgreementSummary>[] = [
    {
      id: "id",
      header: "Avtale",
      sortValue: (agreement) => agreement.id,
      className: "whitespace-nowrap",
      cell: (agreement) =>
        onAgreementClick ? (
          <button
            type="button"
            onClick={() => onAgreementClick(agreement)}
            className={`${gridLinkClass} font-mono text-[12.5px] font-semibold`}
          >
            {agreement.id}
          </button>
        ) : (
          <span className="font-mono text-[12.5px] font-semibold text-slate-900">{agreement.id}</span>
        ),
    },
    {
      id: "customer",
      header: "Leietaker",
      sortValue: (agreement) => agreement.customerName ?? null,
      className: "max-w-[18rem]",
      cell: (agreement) =>
        !agreement.customerName ? (
          <GridMuted>-</GridMuted>
        ) : agreement.customerId !== null && agreement.customerId !== undefined && onCustomerClick ? (
          <button
            type="button"
            onClick={() => onCustomerClick(agreement.customerId, agreement.customerName)}
            title={agreement.customerName}
            className={`${gridLinkClass} block`}
          >
            {agreement.customerName}
          </button>
        ) : (
          <span className="block truncate text-slate-900">{agreement.customerName}</span>
        ),
    },
    {
      id: "status",
      header: "Status",
      sortValue: (agreement) => AGREEMENT_STATUS[timingOf(agreement).status].label,
      cell: (agreement) => <AgreementStatusPill status={timingOf(agreement).status} />,
    },
    {
      id: "startDate",
      header: "Start",
      align: "right",
      sortValue: (agreement) => toTimestamp(agreement.startDate, "start"),
      className: "whitespace-nowrap",
      cell: (agreement) => formatDate(agreement.startDate, { showTime: false }) ?? <GridMuted>-</GridMuted>,
    },
    {
      id: "endDate",
      header: "Slutt",
      align: "right",
      sortValue: (agreement) => toTimestamp(agreement.endDate, "end"),
      className: "whitespace-nowrap",
      cell: (agreement) => formatDate(agreement.endDate, { showTime: false }) ?? <GridMuted>Åpen</GridMuted>,
    },
    {
      id: "duration",
      header: "Varighet",
      sortValue: (agreement) => getAgreementDurationDays(agreement.startDate, agreement.endDate),
      className: "whitespace-nowrap",
      cell: (agreement) => (
        <AgreementDuration
          timing={timingOf(agreement)}
          durationDays={getAgreementDurationDays(agreement.startDate, agreement.endDate)}
        />
      ),
    },
  ];

  return (
    <DialogSection title="Tilknyttede leieavtaler" count={state.status === "ready" ? agreements.length : undefined}>
      {state.status === "loading" || state.status === "idle" ? (
        <DialogRowsSkeleton rows={2} />
      ) : state.status === "error" ? (
        <DialogMessage tone="error">{state.error ?? "Kunne ikke hente leieavtaler"}</DialogMessage>
      ) : agreements.length === 0 ? (
        <DialogMessage>
          {isAdmin ? "Ingen leieavtaler funnet for denne maskinen." : "Ingen aktiv leieavtale funnet for denne maskinen."}
        </DialogMessage>
      ) : (
        // No default sort: the list arrives with running agreements first, newest on top.
        <DataGrid
          embedded
          rows={agreements}
          columns={columns}
          getRowId={(agreement) => agreement.id}
          rowAccent={(agreement) => GRID_TONES[AGREEMENT_STATUS[timingOf(agreement).status].tone].accent}
          pageSizeOptions={[5, 10, 25]}
          rowNoun="avtaler"
        />
      )}
    </DialogSection>
  );
}

function TrainingVideosSection({ machine }: { machine: MachineDetails }) {
  const trainingVideos = useMemo(
    () =>
      [
        ...(machine.trainingVideos ?? []),
        ...(machine.documentedTrainingVideoUri ? [machine.documentedTrainingVideoUri] : []),
        ...(machine.englishDocumentedTrainingVideoUri ? [machine.englishDocumentedTrainingVideoUri] : []),
      ]
        .filter(Boolean)
        .map(String),
    [
      machine.trainingVideos,
      machine.documentedTrainingVideoUri,
      machine.englishDocumentedTrainingVideoUri,
    ],
  );
  const hasVideos = trainingVideos.length > 0;
  const documentedLinks = useMemo(
    () =>
      new Set(
        [machine.documentedTrainingVideoUri, machine.englishDocumentedTrainingVideoUri]
          .filter(Boolean)
          .map(String),
      ),
    [machine.documentedTrainingVideoUri, machine.englishDocumentedTrainingVideoUri],
  );
  const [videoMetadata, setVideoMetadata] = useState<Record<string, VideoMetadata | null>>({});

  useEffect(() => {
    if (!trainingVideos.length) {
      setVideoMetadata({});
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    async function loadMetadata() {
      const results = await Promise.all(
        trainingVideos.map(async (url) => {
          if (!isYoutubeUrl(url)) return [url, null] as const;
          try {
            const response = await fetch(
              `/api/videos/oembed?url=${encodeURIComponent(url)}`,
              {
                signal: controller.signal,
                cache: "force-cache",
              },
            );
            if (!response.ok) return [url, null] as const;
            const payload = (await response.json()) as {
              title?: string | null;
              author?: string | null;
              provider?: string | null;
              thumbnail?: string | null;
            };
            return [
              url,
              {
                title: payload.title ?? null,
                author: payload.author ?? null,
                provider: payload.provider ?? "YouTube",
                thumbnail: payload.thumbnail ?? null,
              } satisfies VideoMetadata,
            ] as const;
          } catch (error) {
            if (controller.signal.aborted) return [url, null] as const;
            console.error("Failed to fetch video metadata", error);
            return [url, null] as const;
          }
        }),
      );

      if (cancelled) return;
      const mapped: Record<string, VideoMetadata | null> = {};
      for (const [url, meta] of results) {
        mapped[url] = meta;
      }
      setVideoMetadata(mapped);
    }

    loadMetadata();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [trainingVideos]);

  return (
    <DialogSection title="Opplæringsvideoer" count={trainingVideos.length}>
      {hasVideos ? (
        <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
          {trainingVideos.map((link, index) => {
            const meta = videoMetadata[link];
            const displayTitle = meta?.title || link;
            const secondary = meta?.provider || getDisplayHost(link);
            const thumbnail = meta?.thumbnail;
            const isDocumented = documentedLinks.has(link);

            return (
              <li key={`training-${index}`}>
                <a
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                  className={`group flex items-center gap-3 px-5 transition-colors hover:bg-slate-50 ${VIDEO_ROW_HEIGHT}`}
                >
                  <span className="h-12 w-20 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100">
                    {thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbnail}
                        alt=""
                        className="h-full w-full object-cover"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Lenke
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-slate-900 group-hover:text-blue-700 group-hover:underline">
                      {displayTitle}
                    </span>
                    <span className="block truncate text-xs text-slate-500">{secondary}</span>
                  </span>
                  {isDocumented ? <GridPill tone="emerald">Dokumentert</GridPill> : null}
                  <IconExternalLink
                    className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-slate-600"
                    aria-hidden="true"
                  />
                </a>
              </li>
            );
          })}
        </ul>
      ) : (
        <DialogMessage>Ingen opplæringsvideoer tilgjengelig for denne enheten.</DialogMessage>
      )}
    </DialogSection>
  );
}

function AttachmentsSection({ state }: { state: AttachmentsState }) {
  const { status, attachments, error } = state;
  const titleOf = (attachment: MachineAttachment) => attachment.description || attachment.name || "Vedlegg";

  const columns: GridColumn<MachineAttachment>[] = [
    {
      id: "title",
      header: "Vedlegg",
      sortValue: (attachment) => titleOf(attachment),
      className: "max-w-[26rem]",
      cell: (attachment) => (
        <span className="flex items-center gap-2.5">
          <IconFile className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="truncate font-medium text-slate-900" title={titleOf(attachment)}>
            {titleOf(attachment)}
          </span>
          {attachment.internal ? <GridPill tone="slate">Intern</GridPill> : null}
        </span>
      ),
    },
    {
      id: "name",
      header: "Filnavn",
      sortValue: (attachment) => attachment.name || null,
      className: "max-w-[20rem]",
      cell: (attachment) =>
        attachment.name ? (
          <span className="block truncate text-slate-600" title={attachment.name}>
            {attachment.name}
          </span>
        ) : (
          <GridMuted>-</GridMuted>
        ),
    },
    {
      id: "download",
      header: "",
      align: "right",
      className: "w-px whitespace-nowrap",
      cell: (attachment) => (
        <a
          href={attachment.filePath}
          target="_blank"
          rel="noreferrer"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
        >
          <IconDownload className="h-3.5 w-3.5" aria-hidden="true" />
          Last ned
        </a>
      ),
    },
  ];

  return (
    <DialogSection title="Vedlegg" count={status === "ready" ? attachments.length : undefined}>
      {status === "loading" || status === "idle" ? (
        <DialogRowsSkeleton rows={2} />
      ) : status === "error" ? (
        <DialogMessage>{error ?? "Kunne ikke hente vedlegg"}</DialogMessage>
      ) : attachments.length === 0 ? (
        <DialogMessage>Ingen vedlegg tilgjengelig.</DialogMessage>
      ) : (
        // No default sort: the list arrives sorted by title.
        <DataGrid
          embedded
          rows={attachments}
          columns={columns}
          getRowId={(attachment) => String(attachment.id)}
          pageSizeOptions={[5, 10, 25]}
          rowNoun="vedlegg"
        />
      )}
    </DialogSection>
  );
}

function LocationMap({
  machineLabel,
  state,
}: {
  machineLabel?: string;
  state: LocationState;
}) {
  const { status, location, error } = state;
  const lat = location?.lat ?? null;
  const lng = location?.lng ?? null;
  const hasCoords =
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng);
  const effectiveError =
    error === "Maskin ikke funnet"
      ? "Lokasjon ikke tilgjengelig for denne enheten."
      : error ?? "Kunne ikke hente lokasjon";
  const lastReported =
    status === "ready" && hasCoords && location?.last_pos_reported_at
      ? formatDateTime(location.last_pos_reported_at)
      : "-";

  return (
    <DialogSection
      title="Lokasjon"
      aside={
        lastReported !== "-" ? (
          <span className="text-xs tabular-nums text-slate-500">Sist rapportert {lastReported}</span>
        ) : undefined
      }
    >
      {status === "loading" || status === "idle" ? (
        <DialogBlockSkeleton className={MAP_HEIGHT} />
      ) : status === "error" ? (
        <DialogMessage>{effectiveError}</DialogMessage>
      ) : hasCoords ? (
        <div className={MAP_HEIGHT}>
          <LocationMiniMap
            lat={lat}
            lng={lng}
            label={machineLabel || location?.name || "Maskin"}
            lastReported={location?.last_pos_reported_at}
            oemName={location?.oem_name}
            machineId={location?.id}
          />
        </div>
      ) : (
        <DialogMessage>
          {location
            ? "Ingen gyldige koordinater funnet for denne maskinen."
            : "Koordinater ikke tilgjengelig for denne enheten."}
          {machineLabel ? ` (${machineLabel})` : null}
        </DialogMessage>
      )}
    </DialogSection>
  );
}

function LocationMiniMap({
  lat,
  lng,
  label,
  lastReported,
  oemName,
  machineId,
}: {
  lat: number;
  lng: number;
  label?: string;
  lastReported?: string | null;
  oemName?: string | null;
  machineId?: string | number | null;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current || !Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const styleUrl = MAPTILER_KEY
      ? `https://api.maptiler.com/maps/streets-v2/style.json?key=${MAPTILER_KEY}`
      : "https://demotiles.maplibre.org/style.json";

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: styleUrl,
      center: [lng, lat],
      zoom: 12,
      attributionControl: false,
      hash: false,
      pitchWithRotate: false,
      dragRotate: false,
    });
    mapRef.current = map;

    map.scrollZoom.disable();
    map.boxZoom.disable();
    map.doubleClickZoom.disable();
    map.touchZoomRotate.disableRotation();

    const markerEl = document.createElement("div");
    const markerColor = getOemColor(oemName);
    Object.assign(markerEl.style, {
      width: "16px",
      height: "16px",
      borderRadius: "9999px",
      background: markerColor,
      border: "2px solid #F8FAFC",
      boxShadow: "0 3px 8px rgba(15, 23, 42, 0.15)",
    });

    const marker = new maplibregl.Marker({
      element: markerEl,
      anchor: "bottom",
    })
      .setLngLat([lng, lat])
      .addTo(map);

    const popupContent = buildMiniPopupContent({
      id: machineId ? String(machineId) : "-",
      name: label ? String(label) : "Maskin",
      oemName: oemName ?? "N/A",
      logoSrc: getOEMLogo(oemName ?? undefined),
      lastSeen: lastReported ? formatDateTime(lastReported) : "-",
    });

    const popup = new maplibregl.Popup({
      offset: 12,
      closeButton: false,
      closeOnClick: false,
      className: "machine-popup",
      focusAfterOpen: false,
    });
    popup.setDOMContent(popupContent);
    marker.setPopup(popup).togglePopup();

    popupContent
      .querySelector<HTMLButtonElement>("[data-popup-close]")
      ?.addEventListener("click", () => popup.remove());

    return () => {
      marker.remove();
      map.remove();
      mapRef.current = null;
    };
  }, [lat, lng, label, lastReported, oemName, machineId]);

  const zoomIn = () => {
    const map = mapRef.current;
    if (!map) return;
    map.zoomIn({ duration: 200 });
  };

  const zoomOut = () => {
    const map = mapRef.current;
    if (!map) return;
    map.zoomOut({ duration: 200 });
  };

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <button
          type="button"
          onClick={zoomIn}
          className="flex h-9 w-9 items-center justify-center rounded-md bg-white text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50"
          aria-label="Zoom inn"
        >
          <IconPlus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={zoomOut}
          className="flex h-9 w-9 items-center justify-center rounded-md bg-white text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50"
          aria-label="Zoom ut"
        >
          <IconMinus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function getOemColor(oemName?: string | null) {
  if (!oemName) return OEM_COLORS.default;
  const key = oemName.trim().toLowerCase();
  return OEM_COLORS[key] ?? OEM_COLORS.default;
}

function escapeHtml(s: string) {
  const map: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  };
  return s.replace(/[&<>"']/g, (ch) => map[ch]);
}

function buildMiniPopupContent({
  id,
  name,
  oemName,
  logoSrc,
  lastSeen,
}: {
  id: string;
  name: string;
  oemName: string;
  logoSrc?: string | null;
  lastSeen: string;
}) {
  const container = document.createElement("div");
  const logoMarkup = logoSrc
    ? `<img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(oemName)} logo" class="max-h-8 w-auto object-contain" />`
    : `<span class="text-[10px] font-semibold text-slate-400">OEM</span>`;

  container.className = "min-w-[240px] max-w-[320px]";
  container.dataset.machineId = id;
  container.innerHTML = `
    <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
      <div class="flex items-start justify-between gap-2 border-b border-slate-100 px-2.5 py-2">
        <div class="flex min-w-0 items-stretch gap-2">
          <div class="flex w-9 items-center justify-center rounded-lg border border-slate-200 bg-white p-0.5">
            ${logoMarkup}
          </div>
          <div class="min-w-0">
            <div class="truncate text-[13px] font-semibold text-slate-900">${escapeHtml(name)}</div>
            <div class="mt-0.5 text-[10px] font-semibold tracking-wide text-slate-500">
              ${escapeHtml(lastSeen)}
            </div>
          </div>
        </div>
        <button
          type="button"
          data-popup-close
          class="cursor-pointer rounded-full p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Lukk"
        >
          <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round"></path>
          </svg>
        </button>
      </div>
    </div>
  `;

  return container;
}

function getDisplayHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "lenke";
  }
}

function formatDateTime(value?: string | Date | null) {
  if (!value) return "-";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  const pad = (n: number) => n.toString().padStart(2, "0");
  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = date.getFullYear();
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${day}.${month}.${year} kl. ${hours}:${minutes}`;
}

/** A date with time for a fact, or a muted dash when there is none. */
function dateTime(value?: string | Date | null) {
  const shown = formatDateTime(value);
  return shown === "-" ? <GridMuted>-</GridMuted> : <span className="tabular-nums">{shown}</span>;
}

function timingOf(agreement: MachineAgreementSummary) {
  return getAgreementTiming(agreement.startDate, agreement.endDate);
}

function isAgreementCurrent(agreement: MachineAgreementSummary) {
  return agreement.isActive;
}

function compareMachineAgreements(a: MachineAgreementSummary, b: MachineAgreementSummary) {
  const aCurrent = isAgreementCurrent(a);
  const bCurrent = isAgreementCurrent(b);
  if (aCurrent !== bCurrent) return aCurrent ? -1 : 1;

  const byStart = (toTimestamp(b.startDate, "start") ?? 0) - (toTimestamp(a.startDate, "start") ?? 0);
  if (byStart !== 0) return byStart;

  return (toTimestamp(b.endDate, "end") ?? 0) - (toTimestamp(a.endDate, "end") ?? 0);
}

function toTimestamp(value?: string | Date | null, boundary: "start" | "end" = "start") {
  if (!value) return null;
  const date = value instanceof Date ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    if (boundary === "end") {
      date.setHours(23, 59, 59, 999);
    } else {
      date.setHours(0, 0, 0, 0);
    }
  }

  return date.getTime();
}
