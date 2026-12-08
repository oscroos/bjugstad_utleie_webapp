// app/loading.tsx
import { RouteSkeleton } from "@/components/PageSkeleton";

// Shown while the start page loads. Every other page has a loading.tsx of its own.
export default function AppLoading() {
  return <RouteSkeleton href="/" />;
}
