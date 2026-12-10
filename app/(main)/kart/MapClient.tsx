"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { ProjectZoneOnMap } from "@/lib/projects";
import type { MapMachinesPayload } from "@/types/machines";
import KartLoadingShell from "./KartLoadingShell";
import type { KartLoad } from "./kart-data";

// The map library only runs in the browser, so the view is loaded there.
const KartView = dynamic(() => import("./Map"), {
  ssr: false,
  loading: () => <KartLoadingShell />,
});

type MapClientProps = {
  /** Still being fetched when the page arrives; the map does not wait for them. */
  machines: Promise<KartLoad<MapMachinesPayload>>;
  zones: Promise<KartLoad<ProjectZoneOnMap[]>>;
  viewer: { id: string | null; role: string | null };
};

export default function MapClient({ machines, zones, viewer }: MapClientProps) {
  const router = useRouter();
  const settledMachines = useSettled(machines);
  const settledZones = useSettled(zones);
  return (
    <KartView machines={settledMachines} zones={settledZones} viewer={viewer} onRetry={() => router.refresh()} />
  );
}

/**
 * What a promise from the server came back with, or null while it is still
 * under way. Unlike React's `use`, this does not hold the page back: the map
 * is shown at once, and the list fills in when its rows arrive.
 */
function useSettled<T>(promise: Promise<T>): T | null {
  const [settled, setSettled] = useState<{ promise: Promise<T>; value: T } | null>(null);

  useEffect(() => {
    let current = true;
    promise.then(
      (value) => {
        if (current) setSettled({ promise, value });
      },
      // The server turns every failure into a value, so there is nothing to catch here.
      () => {},
    );
    return () => {
      current = false;
    };
  }, [promise]);

  // After a retry the page hands over new promises; the old answers no longer count.
  return settled?.promise === promise ? settled.value : null;
}
