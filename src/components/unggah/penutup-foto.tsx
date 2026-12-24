"use client";

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { LABEL_JENIS_FOTO, type JENIS_FOTO_UNGGAH } from "@/lib/types";
import { cn } from "@/lib/utils";
import { eksporKanvas, GalatFoto, muatKeKanvas, type HasilFoto } from "./kecilkan-foto";
import {
  bolehLanjut,
  CATATAN_RESI_KE_SHOPEE,
  gambarHasil,
  geserKotak,
  kalimatJumlah,
  keRectPiksel,
  kotakDariSeret,
  kotakTengah,
  LABEL_TAMBAH,
  modeUntukJenis,
  PENGINGAT_SEBELUM_UNGGAH,
  PETUNJUK_SINGKAT,
  ubahUkuranKotak,
  type Kotak,
} from "./tutup-foto";

type JenisUnggah = (typeof JENIS_FOTO_UNGGAH)[number];

interface Seret {
  jenis: "geser" | "ukuran" | "baru";
  id: string;
  ax: number;
  ay: number;
  awal: Kotak | null;
  pindah: boolean;
}

const LANGKAH = 0.01;
const persen = (v: number) => `${Math.round(v * 100)}%`;

/**
 * Alat penutup foto di browser, sebelum unggah. Hasil akhirnya dilukis ke piksel kanvas (hitam solid) dan diekspor
 * ulang; hanya hasil itu yang diserahkan ke pengunggah lewat onSiap. Foto asli tidak pernah dikirim.
 * Mouse dan sentuhan memakai pointer events; keyboard: Tab ke kotak, panah menggeser, Shift + panah mengubah ukuran,
 * Delete menghapus.
 */
/*
  Tata letak dialog per layar (varian di globals.css):
  - lapang (laptop/desktop): tinggi foto mengikuti tinggi layar dikurangi kira-kira 19rem untuk judul, petunjuk,
    status, dan tombol.
  - ringkas (ponsel): dialog setinggi layar yang terlihat (100dvh, sudah memperhitungkan bilah alamat browser)
    dengan bantalan area aman. Judul, petunjuk, status, dan tombol memakai ukuran aslinya; foto mengisi sisa ruang
    (flex-1), lalu lebar bingkai dihitung dari ukuran slot (container query) dan rasio foto, jadi tidak ada yang
    terdorong keluar layar. Bila isi lebih tinggi dari layar (misalnya Bantuan dibuka), dialog yang bergulir.
  - mendatar (ponsel miring): foto di kiri, petunjuk dan tombol di kolom kanan.
*/
const KELAS_DIALOG =
  "m-auto bg-kertas p-0 text-tinta overscroll-contain backdrop:bg-tinta/60 " +
  "ringkas:h-dvh ringkas:max-h-none ringkas:w-full ringkas:max-w-none " +
  "lapang:max-h-[96dvh] lapang:w-[calc(100%-2rem)] lapang:max-w-[64rem] lapang:border lapang:border-garis";
const KELAS_ISI =
  "space-y-3 p-3 lapang:px-6 lapang:py-4 " +
  "ringkas:flex ringkas:h-full ringkas:flex-col ringkas:gap-2 ringkas:space-y-0 " +
  "ringkas:pt-[max(0.75rem,env(safe-area-inset-top))] ringkas:pr-[max(0.75rem,env(safe-area-inset-right))] " +
  "ringkas:pb-[max(0.75rem,env(safe-area-inset-bottom))] ringkas:pl-[max(0.75rem,env(safe-area-inset-left))]";
const KELAS_TAMPILAN =
  "space-y-3 ringkas:flex ringkas:min-h-0 ringkas:flex-1 ringkas:flex-col ringkas:gap-2 ringkas:space-y-0 " +
  "mendatar:grid mendatar:grid-cols-[minmax(0,1fr)_17rem] mendatar:grid-rows-[repeat(4,min-content)_1fr] mendatar:gap-x-4";
// Selain foto, tidak ada yang boleh menyusut di layar ringkas: bila isi melebihi layar (Bantuan dibuka), dialog
// bergulir dan teks tidak tertimpa tombol.
const KOLOM_KANAN = "ringkas:shrink-0 mendatar:col-start-2";
const KELAS_SLOT_FOTO =
  "ringkas:flex ringkas:min-h-32 ringkas:flex-1 ringkas:items-center ringkas:justify-center ringkas:[container-type:size] " +
  "mendatar:col-start-1 mendatar:row-[1/-1]";
const UKURAN_FOTO =
  "lapang:w-[min(100%,calc(max(14rem,calc(96dvh-19rem))*var(--rasio)))] ringkas:w-[min(100cqw,calc(100cqh*var(--rasio)))]";
const KELAS_BINGKAI = `relative mx-auto shrink-0 select-none bg-tinta ${UKURAN_FOTO}`;
const KELAS_PRATINJAU =
  "mx-auto block ring-1 ring-garis lapang:max-h-[max(14rem,calc(96dvh-20rem))] lapang:w-auto lapang:max-w-full " +
  "ringkas:h-auto ringkas:shrink-0 ringkas:w-[min(100cqw,calc(100cqh*var(--rasio)))]";

export function PenutupFoto({
  berkas,
  jenis,
  onBatal,
  onSiap,
}: {
  berkas: File;
  jenis: JenisUnggah;
  onBatal: () => void;
  onSiap: (hasil: HasilFoto) => void;
}) {
  const id = useId();
  const mode = modeUntukJenis(jenis);
  const dialog = useRef<HTMLDialogElement>(null);
  const layar = useRef<HTMLCanvasElement>(null);
  const lapisan = useRef<HTMLDivElement>(null);
  const seret = useRef<Seret | null>(null);
  const elKotak = useRef(new Map<string, HTMLDivElement>());
  const nomorBaru = useRef(0);

  const [sumber, setSumber] = useState<HTMLCanvasElement | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [kotak, setKotak] = useState<Kotak[]>([]);
  const [terpilih, setTerpilih] = useState<string | null>(null);
  const [pratinjau, setPratinjau] = useState<{ url: string; hasil: HasilFoto } | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [alasanTolak, setAlasanTolak] = useState<string | null>(null);

  const kata = mode === "buka" ? "bukaan" : "penutup";
  const Kata = mode === "buka" ? "Bukaan" : "Penutup";

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    // Halaman di belakang dialog tidak ikut bergulir (termasuk gulir sentuh yang "tembus" di ponsel).
    const html = document.documentElement;
    const semula = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = semula;
    };
  }, []);

  // Muat foto ke kanvas sumber (memori browser saja).
  useEffect(() => {
    let batal = false;
    muatKeKanvas(berkas)
      .then((k) => !batal && setSumber(k))
      .catch((e) => !batal && setGalat(e instanceof GalatFoto ? e.message : "Foto tidak bisa dibuka. Coba foto lain."));
    return () => {
      batal = true;
    };
  }, [berkas]);

  // Tampilan sunting. Mode buka: foto diredupkan agar seller bisa melihat letak nomor resi; bagian redup
  // akan menjadi hitam penuh di hasil akhir (lihat pratinjau). Mode tutup: penutup langsung hitam solid.
  useEffect(() => {
    const c = layar.current;
    if (!c || !sumber) return;
    c.width = sumber.width;
    c.height = sumber.height;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const W = sumber.width;
    const H = sumber.height;
    if (mode === "tutup") {
      gambarHasil(ctx, sumber, "tutup", kotak, W, H);
      return;
    }
    ctx.drawImage(sumber, 0, 0, W, H);
    ctx.fillStyle = "rgba(0,0,0,0.78)";
    ctx.fillRect(0, 0, W, H);
    for (const k of kotak) {
      const r = keRectPiksel(k, W, H, "dalam");
      if (r.w > 0 && r.h > 0) ctx.drawImage(sumber, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    }
  }, [sumber, kotak, mode]);

  // Bersihkan URL pratinjau yang tidak diserahkan ke pengunggah.
  const pratinjauRef = useRef(pratinjau);
  useEffect(() => {
    pratinjauRef.current = pratinjau;
  }, [pratinjau]);
  const diserahkan = useRef(false);
  useEffect(
    () => () => {
      if (!diserahkan.current && pratinjauRef.current) URL.revokeObjectURL(pratinjauRef.current.url);
    },
    [],
  );

  const ubahKotak = useCallback((kid: string, f: (k: Kotak) => Kotak) => {
    setKotak((l) => l.map((k) => (k.id === kid ? f(k) : k)));
    setAlasanTolak(null);
  }, []);

  function tambah() {
    const baru = kotakTengah(`k${++nomorBaru.current}`, mode);
    setKotak((l) => [...l, baru]);
    setTerpilih(baru.id);
    setAlasanTolak(null);
    requestAnimationFrame(() => elKotak.current.get(baru.id)?.focus());
  }

  function hapus(kid: string) {
    setKotak((l) => l.filter((k) => k.id !== kid));
    setTerpilih(null);
  }

  function ulangi() {
    setKotak([]);
    setTerpilih(null);
    setAlasanTolak(null);
  }

  function titik(e: React.PointerEvent) {
    const r = lapisan.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  }

  function mulaiSeret(e: React.PointerEvent, jenisSeret: Seret["jenis"], k: Kotak | null) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    e.stopPropagation();
    const p = titik(e);
    const kid = k?.id ?? `k${++nomorBaru.current}`;
    seret.current = { jenis: jenisSeret, id: kid, ax: p.x, ay: p.y, awal: k, pindah: false };
    lapisan.current!.setPointerCapture(e.pointerId);
    setTerpilih(k?.id ?? null);
  }

  function saatGerak(e: React.PointerEvent) {
    const s = seret.current;
    if (!s) return;
    const p = titik(e);
    const dx = p.x - s.ax;
    const dy = p.y - s.ay;
    if (!s.pindah && Math.abs(dx) < 0.005 && Math.abs(dy) < 0.005) return;
    s.pindah = true;
    if (s.jenis === "baru") {
      const k = kotakDariSeret(s.id, s.ax, s.ay, p.x, p.y);
      setKotak((l) => (l.some((x) => x.id === s.id) ? l.map((x) => (x.id === s.id ? k : x)) : [...l, k]));
      setTerpilih(s.id);
      setAlasanTolak(null);
    } else if (s.jenis === "geser" && s.awal) {
      const awal = s.awal;
      ubahKotak(s.id, () => geserKotak(awal, dx, dy));
    } else if (s.jenis === "ukuran" && s.awal) {
      const awal = s.awal;
      ubahKotak(s.id, () => ubahUkuranKotak(awal, dx, dy));
    }
  }

  function selesaiSeret(e: React.PointerEvent) {
    seret.current = null;
    if (lapisan.current?.hasPointerCapture(e.pointerId)) lapisan.current.releasePointerCapture(e.pointerId);
  }

  function tombolKotak(e: React.KeyboardEvent, k: Kotak) {
    const arah: Record<string, [number, number]> = {
      ArrowLeft: [-LANGKAH, 0],
      ArrowRight: [LANGKAH, 0],
      ArrowUp: [0, -LANGKAH],
      ArrowDown: [0, LANGKAH],
    };
    if (e.key in arah) {
      e.preventDefault();
      const [dx, dy] = arah[e.key];
      ubahKotak(k.id, (x) => (e.shiftKey ? ubahUkuranKotak(x, dx, dy) : geserKotak(x, dx, dy)));
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      hapus(k.id);
    }
  }

  async function lihatHasil() {
    if (!sumber) return;
    const cek = bolehLanjut(mode, kotak);
    if (!cek.ok) {
      setAlasanTolak(cek.alasan);
      return;
    }
    setSibuk(true);
    try {
      const c = document.createElement("canvas");
      c.width = sumber.width;
      c.height = sumber.height;
      const ctx = c.getContext("2d");
      if (!ctx) throw new GalatFoto("Browser ini tidak bisa mengolah foto.");
      gambarHasil(ctx, sumber, mode, kotak, c.width, c.height);
      const hasil = await eksporKanvas(c);
      setPratinjau({ url: URL.createObjectURL(hasil.blob), hasil });
    } catch (e) {
      setGalat(e instanceof GalatFoto ? e.message : "Foto gagal diolah. Coba lagi.");
    } finally {
      setSibuk(false);
    }
  }

  function kembaliMenyunting() {
    if (pratinjau) URL.revokeObjectURL(pratinjau.url);
    setPratinjau(null);
  }

  function unggah() {
    if (!pratinjau) return;
    diserahkan.current = true;
    URL.revokeObjectURL(pratinjau.url);
    onSiap(pratinjau.hasil);
  }

  // Varian layar (globals.css): ringkas = ponsel tegak atau miring, lapang = laptop/desktop, mendatar = ponsel miring.
  const rasio = sumber ? sumber.width / sumber.height : 4 / 3;
  const gayaRasio = { aspectRatio: `${rasio}`, "--rasio": `${rasio}` } as CSSProperties;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-judul`}
      aria-describedby={`${id}-petunjuk`}
      onCancel={(e) => {
        e.preventDefault();
        onBatal();
      }}
      className={KELAS_DIALOG}
    >
      <div className={KELAS_ISI}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
            <h2 id={`${id}-judul`} className="text-sedang">
              {mode === "buka" ? "Buka nomor resi saja" : "Tutup data pribadi"}
            </h2>
            <p className="text-kecil text-tinta-lembut">{LABEL_JENIS_FOTO[jenis]}. Foto belum dikirim ke mana pun.</p>
          </div>
          <Button type="button" variant="ghost" size="sm" className="shrink-0" onClick={onBatal}>
            Batal
          </Button>
        </div>

        {galat ? (
          <p role="alert" className="font-bold text-lemah">
            {galat}
          </p>
        ) : !sumber ? (
          <p role="status">Membuka foto…</p>
        ) : pratinjau ? (
          <div className={KELAS_TAMPILAN}>
            <p className={cn("font-bold", KOLOM_KANAN)}>Pratinjau. Inilah foto yang akan diunggah, persis seperti ini.</p>
            <div className={KELAS_SLOT_FOTO}>
              {/* eslint-disable-next-line @next/next/no-img-element -- pratinjau lokal (blob:), bukan aset situs */}
              <img
                src={pratinjau.url}
                alt={`Pratinjau ${LABEL_JENIS_FOTO[jenis].toLowerCase()} setelah ditutup`}
                className={KELAS_PRATINJAU}
                style={gayaRasio}
                data-pratinjau-tutup
              />
            </div>
            <p className={cn("border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil font-bold", KOLOM_KANAN)}>
              {PENGINGAT_SEBELUM_UNGGAH[mode]}
            </p>
            {mode === "buka" && <p className={cn("text-kecil text-tinta-lembut", KOLOM_KANAN)}>{CATATAN_RESI_KE_SHOPEE}</p>}
            <div className={cn("flex flex-wrap gap-2", KOLOM_KANAN)}>
              <Button type="button" onClick={unggah}>
                Unggah foto ini
              </Button>
              <Button type="button" variant="outline" onClick={kembaliMenyunting}>
                Kembali menyunting
              </Button>
            </div>
          </div>
        ) : (
          <div className={KELAS_TAMPILAN}>
            <div className={cn("flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1", KOLOM_KANAN)}>
              <p id={`${id}-petunjuk`} className="font-bold">
                {PETUNJUK_SINGKAT[mode]}
              </p>
              <details className="text-kecil" data-bantuan-tutup>
                <summary className="cursor-pointer underline underline-offset-2">Bantuan</summary>
                <div className="mt-1 max-w-[40rem] space-y-1 text-tinta-lembut">
                  <p>
                    Seret kotak untuk memindahkan. Tarik pegangan kuning di sudut kanan bawah untuk mengubah ukuran.
                    {mode === "buka" && " Boleh lebih dari satu kotak."}
                  </p>
                  <p>
                    Keyboard: tombol &ldquo;{LABEL_TAMBAH[mode]}&rdquo; membuat kotak di tengah foto. Tab ke kotak, panah untuk
                    menggeser, Shift dan panah untuk mengubah ukuran, Delete untuk menghapus.
                  </p>
                  {mode === "buka" && (
                    <p>Foto tampak redup supaya letak nomor resi terlihat. Nama, alamat, nomor telepon, dan barcode biarkan tertutup.</p>
                  )}
                  <p>
                    Penutup dilukis langsung ke foto sebagai warna hitam, bukan lapisan yang bisa dibuka. Foto asli tidak
                    dikirim ke Sanggah, penyimpanan, maupun layanan AI.
                  </p>
                </div>
              </details>
            </div>

            <div className={KELAS_SLOT_FOTO}>
              <div className={KELAS_BINGKAI} style={gayaRasio}>
                <canvas ref={layar} aria-hidden className="absolute inset-0 block h-full w-full" />
                <div
                  ref={lapisan}
                  className="absolute inset-0 cursor-crosshair touch-none"
                  onPointerDown={(e) => mulaiSeret(e, "baru", null)}
                  onPointerMove={saatGerak}
                  onPointerUp={selesaiSeret}
                  onPointerCancel={selesaiSeret}
                  data-lapisan-tutup
                >
                  {kotak.map((k, i) => (
                    <div
                      key={k.id}
                      ref={(el) => {
                        if (el) elKotak.current.set(k.id, el);
                        else elKotak.current.delete(k.id);
                      }}
                      role="group"
                      aria-roledescription={kata}
                      aria-label={`${Kata} ${i + 1}: kiri ${persen(k.x)}, atas ${persen(k.y)}, lebar ${persen(k.w)}, tinggi ${persen(k.h)}`}
                      tabIndex={0}
                      data-kotak-tutup={i + 1}
                      onFocus={() => setTerpilih(k.id)}
                      onKeyDown={(e) => tombolKotak(e, k)}
                      onPointerDown={(e) => mulaiSeret(e, "geser", k)}
                      className={cn(
                        "absolute cursor-move border-2 outline-none",
                        terpilih === k.id ? "border-penanda ring-2 ring-penanda ring-offset-1 ring-offset-tinta" : "border-dashed border-penanda",
                      )}
                      style={{ left: persen(k.x), top: persen(k.y), width: persen(k.w), height: persen(k.h) }}
                    >
                      <span className="pointer-events-none absolute -top-6 left-0 bg-penanda px-1 text-kecil font-bold text-tinta">
                        {i + 1}
                      </span>
                      <span
                        aria-hidden
                        data-pegangan-tutup
                        onPointerDown={(e) => mulaiSeret(e, "ukuran", k)}
                        className="absolute -right-3.5 -bottom-3.5 size-7 cursor-nwse-resize border-2 border-tinta bg-penanda"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <p role="status" aria-live="polite" className={cn("min-h-5 text-kecil", KOLOM_KANAN)} data-status-tutup>
              {kalimatJumlah(mode, kotak.length)}
            </p>
            {alasanTolak && (
              <p role="alert" className={cn("border-l-4 border-lemah bg-lemah-muda px-3 py-2 text-kecil font-bold text-lemah", KOLOM_KANAN)}>
                {alasanTolak}
              </p>
            )}
            <div className={cn("flex flex-wrap gap-2", KOLOM_KANAN)}>
              <Button type="button" variant="outline" onClick={tambah}>
                {LABEL_TAMBAH[mode]}
              </Button>
              {terpilih && kotak.some((k) => k.id === terpilih) && (
                <Button type="button" variant="outline" onClick={() => hapus(terpilih)}>
                  Hapus kotak {kotak.findIndex((k) => k.id === terpilih) + 1}
                </Button>
              )}
              {mode === "buka" && (
                <Button type="button" variant="outline" onClick={ulangi} disabled={!kotak.length}>
                  Tutup semua lagi
                </Button>
              )}
              <Button type="button" variant="outline" onClick={ulangi} disabled={!kotak.length}>
                Ulangi
              </Button>
              <Button type="button" onClick={() => void lihatHasil()} disabled={sibuk}>
                {sibuk ? "Mengolah…" : "Lihat hasil"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
