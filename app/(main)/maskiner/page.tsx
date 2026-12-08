import MachinesDashboard from "./MachinesDashboard";
import { PAGE_HEADERS } from "@/lib/page-headers";

export default function MaskinerPage() {
  return (
    <main className="space-y-6 p-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">{PAGE_HEADERS["/maskiner"].title}</h1>
          <p className="mt-2 text-slate-600">
            {PAGE_HEADERS["/maskiner"].subtitle}
          </p>
        </div>
      </header>
      <MachinesDashboard />
    </main>
  );
}
