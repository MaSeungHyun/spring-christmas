import { lazy, Suspense } from "react";
import Hud from "@/ui/Hud";
import SceneCanvas from "@/viewport/SceneCanvas";

const GrokGachaPage = lazy(() => import("@/grok/GrokGachaPage"));

function isGrokRoute(): boolean {
  if (typeof window === "undefined") return false;
  const normalized = window.location.pathname.replace(/\/+$/, "");
  return normalized === "/grok";
}

export default function App() {
  if (isGrokRoute()) {
    return (
      <Suspense fallback={<main className="h-dvh bg-surface-0" />}>
        <GrokGachaPage />
      </Suspense>
    );
  }

  return (
    <main className="relative h-dvh overflow-hidden">
      <SceneCanvas />
      <Hud />
    </main>
  );
}
