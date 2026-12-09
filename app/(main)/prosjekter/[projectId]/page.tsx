import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import ErrorPanel from "@/components/ErrorPanel";
import { requireAuthenticatedUser, requireProjectRole } from "@/lib/access";
import { LAST_PROJECT_COOKIE } from "@/lib/constants";
import { getMachinePositionsByIds } from "@/lib/machines";
import {
  getProjectWorkspace,
  listProjectCustomersForUser,
  listProjectMachines,
  listProjectsForUser,
  type ProjectMachinePosition,
  type ProjectMachinesResult,
  type ProjectWorkspace,
} from "@/lib/projects";
import ProjectWorkspaceClient, { type MapCenter } from "./ProjectWorkspaceClient";

type PageProps = {
  params: Promise<{ projectId: string }>;
};

export default async function ProsjektSide({ params }: PageProps) {
  const { projectId } = await params;
  const session = await requireAuthenticatedUser();
  if (!session) redirect("/login");

  const userId = session.user.id;
  const role = session.user.role;

  // The access check and the data queries run in parallel. Nothing is rendered
  // before access is confirmed below.
  let loaded:
    | {
        access: Awaited<ReturnType<typeof requireProjectRole>>;
        project: ProjectWorkspace | null;
        projects: Awaited<ReturnType<typeof listProjectsForUser>>;
        canCreateProject: boolean;
      }
    | { error: unknown };
  try {
    const [access, project, projects, customers] = await Promise.all([
      requireProjectRole(projectId, "VIEWER"),
      getProjectWorkspace(projectId),
      listProjectsForUser(userId, role),
      listProjectCustomersForUser(userId, role),
    ]);
    loaded = { access, project, projects, canCreateProject: customers.length > 0 };
  } catch (error) {
    loaded = { error };
  }

  if ("error" in loaded) {
    return (
      <main className="p-8">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]">
          <ErrorPanel withSidebar title="Kunne ikke laste prosjekt" error={loaded.error} />
        </section>
      </main>
    );
  }

  const { access, project, projects, canCreateProject } = loaded;

  if (!access || !project) {
    // A remembered project the user can no longer open: fall back to the default
    // project instead of showing a 404 when they click the Prosjekter tab.
    const cookieStore = await cookies();
    if (cookieStore.get(LAST_PROJECT_COOKIE)?.value === projectId) {
      redirect("/prosjekter?nullstill=1");
    }
    notFound();
  }

  // The rental lookup goes to the Bjugstad API and is the slowest part of the page,
  // so it is streamed: the client renders immediately and suspends only where the
  // machines (or the map's fallback centre) are needed.
  const machinesPromise = listProjectMachines(
    { customerId: project.customerId, projectNumber: project.projectNumber },
    role,
  );
  // Where the project's machines are, for the site map.
  const machinePositionsPromise = machinesPromise.then((result) => resolveMachinePositions(result.machines));
  // With no zones to frame, the site map starts on those machines.
  const mapFallbackCenterPromise: Promise<MapCenter | null> =
    project.zones.length === 0 ? machinePositionsPromise.then(centerOf) : Promise.resolve(null);

  return (
    <ProjectWorkspaceClient
      project={project}
      projects={projects}
      machinesPromise={machinesPromise}
      mapFallbackCenterPromise={mapFallbackCenterPromise}
      machinePositionsPromise={machinePositionsPromise}
      viewer={{ id: userId, role }}
      canCreateProject={canCreateProject}
      canEdit={access.role === "OWNER" || access.role === "PROJECT_MANAGER"}
    />
  );
}

// Machines on the project's active rental agreements that have a known position.
// Machines on ended agreements are left out: they are no longer on the project.
async function resolveMachinePositions(
  machines: ProjectMachinesResult["machines"],
): Promise<ProjectMachinePosition[]> {
  const names = new Map<string, string | null>();
  for (const entry of machines) {
    if (entry.isActive && entry.machine.id) names.set(String(entry.machine.id), entry.machine.name);
  }
  if (names.size === 0) return [];
  try {
    const positions = await getMachinePositionsByIds([...names.keys()]);
    return positions.map((position) => ({ ...position, name: names.get(position.id) ?? null }));
  } catch (error) {
    console.error("Failed to resolve machine positions for the site map", error);
    return [];
  }
}

function centerOf(positions: ProjectMachinePosition[]): MapCenter | null {
  if (positions.length === 0) return null;
  return {
    lat: positions.reduce((sum, position) => sum + position.lat, 0) / positions.length,
    lng: positions.reduce((sum, position) => sum + position.lng, 0) / positions.length,
  };
}
