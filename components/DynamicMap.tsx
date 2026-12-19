"use client";

import dynamic from "next/dynamic";
import type { WildfireMapProps } from "./WildfireMap";

const WildfireMapNoSSR = dynamic(() => import("./WildfireMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#F2F1EC] font-mono text-xs text-[#6B6B68]">
      CARGANDO CARTOGRAFÍA...
    </div>
  ),
});

export function DynamicMap(props: WildfireMapProps) {
  return <WildfireMapNoSSR {...props} />;
}
