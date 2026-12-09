"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IconPencil, IconX } from "@tabler/icons-react";
import { useDialogs } from "@/components/dialogs/ConfirmDialog";
import { DialogIcon } from "@/components/dialogs/DialogFrame";
import { SkeletonBar, SkeletonRows } from "@/components/SkeletonParts";
import ProjectSetupForm, {
  PROJECT_SETUP_SECTION_TITLES,
  type ProjectSetupCustomer,
  type ProjectSetupFieldDefinition,
  type ProjectSetupInitialProject,
  type ProjectSetupMassType,
  type ProjectSetupSection,
} from "../ProjectSetupForm";

// Editing a project in an overlay on top of the project page, instead of on a
// page of its own. `sections` decides how much of the setup form is shown: the
// whole project, or only the part behind the edit button that was clicked.

type SetupPayload = {
  project: ProjectSetupInitialProject & {
    customer: { customer_id: number; name: string | null; organization_number: string | null };
  };
  fieldDefinitions: ProjectSetupFieldDefinition[];
  massTypes: ProjectSetupMassType[];
};

type LoadedSetup = {
  customer: ProjectSetupCustomer;
  project: ProjectSetupInitialProject;
  fieldDefinitions: ProjectSetupFieldDefinition[];
  massTypes: ProjectSetupMassType[];
};

export default function ProjectEditOverlay({
  projectId,
  title,
  subtitle,
  sections,
  onClose,
  onSaved,
}: {
  projectId: string;
  title: string;
  subtitle: string;
  sections: ProjectSetupSection[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { confirm } = useDialogs();
  const [setup, setSetup] = useState<LoadedSetup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dirtyRef = useRef(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // The form needs the project's current values and the active catalogues.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`/api/prosjekter/${projectId}/oppsett`, { cache: "no-store" });
        const body = (await response.json().catch(() => ({}))) as Partial<SetupPayload> & { error?: string };
        if (!response.ok || !body.project) throw new Error(body.error ?? "Kunne ikke hente prosjektet");
        if (cancelled) return;
        setSetup(toLoadedSetup(body as SetupPayload));
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Kunne ikke hente prosjektet");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // Closing with unsaved changes asks first.
  const requestClose = useCallback(async () => {
    if (dirtyRef.current) {
      const discard = await confirm({
        title: "Forkaste endringene?",
        message: "Du har endringer som ikke er lagret.",
        confirmLabel: "Forkast",
        cancelLabel: "Fortsett å redigere",
        closeInCorner: true,
        tone: "danger",
      });
      if (!discard) return;
    }
    onClose();
  }, [confirm, onClose]);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    // The page behind must not scroll while the overlay is open.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      // The confirm dialog handles its own Escape first (it listens in the capture phase).
      if (event.key === "Escape" && !event.defaultPrevented) void requestClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [requestClose]);

  const onDirtyChange = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 px-4 py-8">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        // Never taller than the window: the form scrolls inside, between the title and the buttons.
        className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl outline-none ring-1 ring-slate-900/10"
      >
        {/* Same header as the detail popups (components/dialogs/DialogFrame.tsx). */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <DialogIcon icon={IconPencil} />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Prosjekt</p>
              <h2 className="truncate text-xl font-semibold leading-7 text-slate-900">{title}</h2>
              <p className="mt-0.5 truncate text-xs text-slate-500">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void requestClose()}
            aria-label="Lukk"
            className="cursor-pointer rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          >
            <IconX className="h-5 w-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          {error ? (
            <div className="min-h-0 flex-1 bg-slate-100 p-4">
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800">
                {error}
              </p>
            </div>
          ) : !setup ? (
            <FormSkeleton sections={sections} />
          ) : (
            <ProjectSetupForm
              mode="edit"
              customers={[setup.customer]}
              fieldDefinitions={setup.fieldDefinitions}
              massTypes={setup.massTypes}
              project={setup.project}
              sections={sections}
              onSaved={onSaved}
              onCancel={() => void requestClose()}
              onDirtyChange={onDirtyChange}
              stickyFooter
            />
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * While the project is being fetched: the parts of the form that are about to
 * appear, with their real headings and grey bars for the fields, and the footer.
 */
function FormSkeleton({ sections }: { sections: ProjectSetupSection[] }) {
  return (
    <div role="status" aria-busy="true" aria-label="Laster prosjektet" className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-100 p-4">
        {sections.map((section) => (
          <section
            key={section}
            className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]"
          >
            <div className="flex min-h-11 items-center border-b border-slate-200 px-5 py-2">
              <h2 className="text-sm font-semibold text-slate-900">{PROJECT_SETUP_SECTION_TITLES[section]}</h2>
            </div>
            {section === "kpis" || section === "masses" ? (
              // These two are tables.
              <>
                <div className="h-9 border-b border-slate-200 bg-slate-50" />
                <SkeletonRows rows={3} className="h-12 px-5" />
              </>
            ) : (
              <div className="grid gap-x-4 gap-y-3 px-5 py-4 md:grid-cols-2">
                {Array.from({ length: section === "fields" ? 2 : 8 }, (_, index) => (
                  <div key={index} className="space-y-1.5">
                    <SkeletonBar className="h-2.5 w-24" />
                    <SkeletonBar className="h-9 w-full rounded-lg" />
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
      <div className="flex shrink-0 justify-end gap-3 border-t border-slate-200 bg-white px-5 py-3">
        <SkeletonBar className="h-9 w-24 rounded-lg" />
        <SkeletonBar className="h-9 w-24 rounded-lg" />
      </div>
    </div>
  );
}

function toLoadedSetup(payload: SetupPayload): LoadedSetup {
  const { customer, ...project } = payload.project;
  return {
    customer: {
      id: customer.customer_id,
      name: customer.name,
      organizationNumber: customer.organization_number,
    },
    project: {
      ...project,
      fieldValues: project.fieldValues.map((row) => ({ definitionId: row.definitionId, value: row.value })),
      massTypes: project.massTypes.map((row) => ({
        massTypeId: row.massTypeId,
        plannedIn: row.plannedIn,
        plannedOut: row.plannedOut,
      })),
      kpis: project.kpis.map((kpi) => ({
        id: kpi.id,
        metric: kpi.metric,
        label: kpi.label,
        targetValue: kpi.targetValue,
        currentValue: kpi.currentValue,
        unit: kpi.unit,
        contractRef: kpi.contractRef,
      })),
    },
    fieldDefinitions: payload.fieldDefinitions,
    massTypes: payload.massTypes,
  };
}
