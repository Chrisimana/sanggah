"use client";

import { createContext, useContext } from "react";
import type { Bukti, IdBukti } from "@/lib/types";

export interface Rujukan {
  label: string;
  /** id elemen tujuan, untuk tautan balik dari bukti ke argumen/syarat */
  target: string;
}

export interface NilaiSorot {
  terpilih: IdBukti | null;
  pilih: (id: IdBukti, opsi?: { gulir?: boolean }) => void;
  bukti: Record<string, Bukti>;
  rujukan: Record<string, Rujukan[]>;
}

export const KonteksSorot = createContext<NilaiSorot | null>(null);

export function useSorot(): NilaiSorot {
  const nilai = useContext(KonteksSorot);
  if (!nilai) throw new Error("useSorot harus dipakai di dalam RuangSidang");
  return nilai;
}
