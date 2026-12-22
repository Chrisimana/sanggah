import type {
  JenisFoto,
  Kekuatan,
  StatusLangkah,
  StatusPemeriksaan,
  StatusSyarat,
} from "@/lib/types";

/** Pemetaan nilai enum database (snake_case) ke label tampilan, dan sebaliknya. */

type KekuatanDb = "kuat" | "perlu_bukti" | "lemah";
type StatusSyaratDb = "terpenuhi" | "kurang" | "tidak_jelas";

const KEKUATAN: Record<KekuatanDb, Kekuatan> = {
  kuat: "Kuat",
  perlu_bukti: "Perlu bukti",
  lemah: "Lemah",
};
const STATUS_SYARAT: Record<StatusSyaratDb, StatusSyarat> = {
  terpenuhi: "Terpenuhi",
  kurang: "Kurang",
  tidak_jelas: "Tidak jelas",
};
const STATUS_LANGKAH: Record<string, StatusLangkah> = {
  menunggu: "Menunggu",
  berjalan: "Berjalan",
  selesai: "Selesai",
  menunggu_seller: "Menunggu seller",
  gagal: "Gagal",
};
const STATUS_PEMERIKSAAN: Record<string, StatusPemeriksaan> = {
  menunggu: "Menunggu",
  berjalan: "Berjalan",
  selesai: "Selesai",
  gagal: "Gagal",
};

export const dariDbKekuatan = (v: KekuatanDb | null): Kekuatan | null => (v ? KEKUATAN[v] : null);
export const keDbKekuatan = (v: Kekuatan): KekuatanDb =>
  (Object.keys(KEKUATAN) as KekuatanDb[]).find((k) => KEKUATAN[k] === v)!;
export const dariDbStatusSyarat = (v: StatusSyaratDb): StatusSyarat => STATUS_SYARAT[v];
export const keDbStatusSyarat = (v: StatusSyarat): StatusSyaratDb =>
  (Object.keys(STATUS_SYARAT) as StatusSyaratDb[]).find((k) => STATUS_SYARAT[k] === v)!;
export const dariDbStatusLangkah = (v: string): StatusLangkah => STATUS_LANGKAH[v] ?? "Menunggu";
export const dariDbStatusPemeriksaan = (v: string): StatusPemeriksaan =>
  STATUS_PEMERIKSAAN[v] ?? "Menunggu";
export const dariDbJenis = (v: string): JenisFoto => v as JenisFoto;
