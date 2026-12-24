// Pencatat kasus uji untuk skrip uji tampilan. ID dicatat begitu kasus terbuat, lalu dihapus di akhir,
// juga bila skrip gagal atau dihentikan (Ctrl+C). Kasus yang gagal dihapus dicetak ID-nya agar bisa dihapus
// manual. Bila proses dimatikan paksa (tidak ada kode yang sempat jalan), catatan di berkas sisa dipakai
// putaran berikutnya untuk menghapus kasus itu lebih dulu. Tanpa jaringan sendiri: fungsi hapus diberikan
// pemanggil.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const POLA_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** ID kasus dari URL langkah foto (`/kasus/baru?kasus=<id>`), atau null bila tidak ada atau tidak sah. */
export function idKasusDariUrl(url) {
  try {
    const id = new URL(url).searchParams.get("kasus");
    return id && POLA_ID.test(id) ? id.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** Isi berkas sisa: daftar `{ id, ...info }` yang sah saja. Berkas tidak ada atau rusak berarti kosong. */
export function bacaSisa(berkas) {
  if (!existsSync(berkas)) return [];
  try {
    const isi = JSON.parse(readFileSync(berkas, "utf8"));
    return Array.isArray(isi) ? isi.filter((e) => e && typeof e.id === "string" && POLA_ID.test(e.id)) : [];
  } catch {
    return [];
  }
}

/** Tulis berkas sisa; daftar kosong menghapus berkasnya. */
export function tulisSisa(berkas, daftar) {
  if (daftar.length) writeFileSync(berkas, JSON.stringify(daftar, null, 2));
  else rmSync(berkas, { force: true });
}

/**
 * @param {{
 *   hapus: (id: string, info: object) => Promise<"dihapus" | "tidak_ada">,
 *   cetak?: (teks: string) => void,
 *   simpan?: (daftar: object[]) => void,
 * }} o
 * `hapus` mengembalikan "tidak_ada" bila kasus sudah terhapus (misalnya lewat tombol di uji), dan melempar galat
 * bila gagal. `simpan` dipanggil setiap kali daftar berubah (untuk berkas sisa).
 */
export function buatPembersih({ hapus, cetak = (t) => console.error(t), simpan = () => {} }) {
  const tercatat = new Map();
  let berjalan = null;
  const simpanSekarang = () => simpan([...tercatat].map(([id, info]) => ({ id, ...info })));

  return {
    catat(id, info = {}) {
      if (!id || !POLA_ID.test(id)) throw new Error(`ID kasus uji tidak sah: ${id}`);
      const kunci = id.toLowerCase();
      tercatat.set(kunci, { ...(tercatat.get(kunci) ?? {}), ...info });
      simpanSekarang();
    },
    /** Kasus sudah terhapus dengan cara lain (tombol "Hapus kasus ini sekarang"). */
    lepas(id) {
      tercatat.delete(String(id).toLowerCase());
      simpanSekarang();
    },
    sisa() {
      return [...tercatat.keys()];
    },
    /** Hapus semua kasus yang tercatat. Aman dipanggil berkali-kali; panggilan bersamaan menunggu yang pertama. */
    bersihkan() {
      berjalan ??= (async () => {
        const terhapus = [];
        const gagal = [];
        for (const [id, info] of [...tercatat]) {
          try {
            const h = await hapus(id, info);
            tercatat.delete(id);
            simpanSekarang();
            terhapus.push({ id, hasil: h });
          } catch (e) {
            gagal.push(id);
            cetak(`KASUS UJI BELUM TERHAPUS: ${id} (${e instanceof Error ? e.message : String(e)}). Hapus lewat tombol di /kasus/${id}.`);
          }
        }
        berjalan = null;
        return { terhapus, gagal };
      })();
      return berjalan;
    },
  };
}

/**
 * Jalankan `bersihkan` saat proses dihentikan (SIGINT/SIGTERM), lalu keluar dengan kode 130.
 * Mengembalikan fungsi untuk melepas pemantau.
 */
export function pasangPenghentian(proses, bersihkan, keluar = (k) => proses.exit(k)) {
  let sekali = false;
  const tangani = async (sinyal) => {
    if (sekali) return;
    sekali = true;
    console.error(`\nDihentikan (${sinyal}). Menghapus kasus uji…`);
    try {
      await bersihkan();
    } finally {
      keluar(130);
    }
  };
  proses.on("SIGINT", tangani);
  proses.on("SIGTERM", tangani);
  return () => {
    proses.off("SIGINT", tangani);
    proses.off("SIGTERM", tangani);
  };
}
