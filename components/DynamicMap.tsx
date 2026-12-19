"use client";

import dynamic from "next/dynamic";
import type { WildfireMapProps } from "./WildfireMap";

const WildfireMapNoSSR = dynamic(() => import("./WildfireMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[var(--map-canvas-bg)] font-mono text-xs text-[var(--text-muted)]">
      CARGANDO CARTOGRAFÍA...
    </div>
  ),
});

export function DynamicMap(props: WildfireMapProps) {
  return <WildfireMapNoSSR {...props} />;
}
