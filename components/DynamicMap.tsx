"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
import type { WildfireMapProps } from "./WildfireMap";

const WildfireMapNoSSR = dynamic(() => import("./WildfireMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-100 text-slate-500">
      <Loader2 className="h-6 w-6 animate-spin text-orange-600" />
      <span className="text-xs font-medium">Cargando radar geográfico...</span>
    </div>
  ),
});

export function DynamicMap(props: WildfireMapProps) {
  return <WildfireMapNoSSR {...props} />;
}
