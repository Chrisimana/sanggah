"use client";

import { statusDariKeputusan, useSimulasi } from "@/lib/simulasi-store";
import { LabelStatusKasus } from "./status";

/** Status kasus dari keputusan simulasi yang tersimpan di browser. */
export function StatusKasusLive({ id }: { id: string }) {
  const { keputusan } = useSimulasi();
  return <LabelStatusKasus status={statusDariKeputusan(keputusan[id])} />;
}
