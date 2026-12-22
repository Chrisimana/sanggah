"use client";

import { useSyncExternalStore } from "react";
import type {
  AksiSeller,
  CatatanRiwayat,
  Kekuatan,
  Keputusan,
  StatusKasus,
} from "@/lib/types";

/**
 * Penyimpanan simulasi di browser (localStorage). Tidak ada server, database, atau AI.
 */

const KUNCI = "sanggah:simulasi:v1";
const PERISTIWA = "sanggah:simulasi";

export interface StateSimulasi {
  keputusan: Record<string, Keputusan>;
  riwayat: CatatanRiwayat[];
}

const KOSONG: StateSimulasi = { keputusan: {}, riwayat: [] };

let mentahTerakhir: string | null = null;
let stateTerakhir: StateSimulasi = KOSONG;

function baca(): StateSimulasi {
  let mentah: string | null = null;
  try {
    mentah = window.localStorage.getItem(KUNCI);
  } catch {
    return KOSONG;
  }
  if (mentah === mentahTerakhir) return stateTerakhir;
  mentahTerakhir = mentah;
  try {
    const hasil = mentah ? (JSON.parse(mentah) as StateSimulasi) : KOSONG;
    stateTerakhir = {
      keputusan: hasil.keputusan ?? {},
      riwayat: Array.isArray(hasil.riwayat) ? hasil.riwayat : [],
    };
  } catch {
    stateTerakhir = KOSONG;
  }
  return stateTerakhir;
}

function tulis(state: StateSimulasi) {
  try {
    window.localStorage.setItem(KUNCI, JSON.stringify(state));
  } catch {
    // Penyimpanan penuh atau diblokir: simulasi tetap berjalan tanpa menyimpan.
  }
  window.dispatchEvent(new Event(PERISTIWA));
}

function berlangganan(cb: () => void) {
  window.addEventListener(PERISTIWA, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(PERISTIWA, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useSimulasi(): StateSimulasi {
  return useSyncExternalStore(berlangganan, baca, () => KOSONG);
}

const LABEL_AKSI: Record<AksiSeller, string> = {
  Setujui: "Menyetujui pengajuan banding",
  Ubah: "Mengubah penilaian agen",
  Tolak: "Menolak pengajuan banding",
};

export function catatKeputusan(input: {
  idKasus: string;
  aksi: AksiSeller;
  kekuatanSeller?: Kekuatan;
  catatan?: string;
}) {
  const state = baca();
  const waktu = new Date().toISOString();
  const keputusan: Keputusan = { ...input, waktu };
  let aksi = LABEL_AKSI[input.aksi];
  if (input.aksi === "Ubah" && input.kekuatanSeller) {
    aksi += ` menjadi "${input.kekuatanSeller}"`;
  }
  if (input.catatan) aksi += `. Catatan: ${input.catatan}`;
  tulis({
    keputusan: { ...state.keputusan, [input.idKasus]: keputusan },
    riwayat: [
      ...state.riwayat,
      { id: `${input.idKasus}-seller-${Date.now()}`, idKasus: input.idKasus, waktu, pelaku: "Seller", aksi },
    ],
  });
}

export function batalkanKeputusan(idKasus: string) {
  const state = baca();
  const keputusan = { ...state.keputusan };
  delete keputusan[idKasus];
  const waktu = new Date().toISOString();
  tulis({
    keputusan,
    riwayat: [
      ...state.riwayat,
      { id: `${idKasus}-seller-${Date.now()}`, idKasus, waktu, pelaku: "Seller", aksi: "Membatalkan keputusan" },
    ],
  });
}

export function hapusSimulasi() {
  tulis(KOSONG);
}

export function statusDariKeputusan(k: Keputusan | undefined): StatusKasus {
  if (!k) return "Menunggu keputusan";
  if (k.aksi === "Setujui") return "Disetujui seller";
  if (k.aksi === "Ubah") return "Diubah seller";
  return "Ditolak seller";
}
