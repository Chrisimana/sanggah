"use client";

import { labelKasus } from "@/lib/label-kasus";
import { isianKasusDisamarkan, kalimatDisamarkan } from "@/lib/samarkan";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { ATURAN_SHOPEE, namaSyarat } from "@/data/aturan-shopee";
import { LabelStatusKasus } from "@/components/situs/status";
import type { Bukti, IdBukti, Kasus } from "@/lib/types";
import { formatWaktu, sisaWaktu, WAKTU_SIMULASI } from "@/lib/waktu";
import { InfoContohAsli, PemberitahuanSalinan } from "./contoh-asli";
import { KonteksSorot, type NilaiSorot, type Rujukan } from "./konteks-sorot";
import { HapusKasus } from "./hapus-kasus";
import { PanelBukti } from "./panel-bukti";
import { PanelKeputusan } from "./panel-keputusan";
import { PanelPemeriksaan, idArgumen } from "./panel-pemeriksaan";
import { RingkasanHasil } from "./ringkasan-hasil";

function Panel({
  judul,
  id,
  children,
  className,
}: {
  judul: string;
  id: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={`lembar ${className ?? ""}`}>
      <h2 id={id} className="cap border-b border-garis px-[var(--spacing-panel)] py-2 text-kecil text-tinta-lembut">
        {judul}
      </h2>
      <div className="p-[var(--spacing-panel)]">{children}</div>
    </section>
  );
}

export function RuangSidang({
  kasus,
  milikSaya,
  waktuSekarang,
}: {
  kasus: Kasus;
  milikSaya: boolean;
  /** Waktu server saat halaman dirender (ISO), untuk sisa waktu kasus pengunjung. */
  waktuSekarang: string;
}) {
  const [terpilih, setTerpilih] = useState<IdBukti | null>(null);
  const [umumkan, setUmumkan] = useState("");

  const bukti = useMemo(
    () => Object.fromEntries(kasus.bukti.map((b) => [b.id, b])) as Record<string, Bukti>,
    [kasus.bukti],
  );

  const rujukan = useMemo(() => {
    const peta: Record<string, Rujukan[]> = {};
    const tambah = (id: string, r: Rujukan) => (peta[id] ??= []).push(r);
    const p = kasus.pemeriksaan;
    if (!p) return peta;
    for (const s of p.syarat) {
      if (s.status === "Kurang") continue; // syarat Kurang tidak merujuk foto
      for (const b of s.bukti) {
        tambah(b, { label: `syarat "${namaSyarat(kasus.kategori, s.idSyarat)}"`, target: `syarat-${s.idSyarat}` });
      }
    }
    for (const c of p.perbandingan) {
      for (const b of [c.buktiAwal, c.buktiRetur]) {
        if (b) tambah(b, { label: `perbandingan "${c.hal}"`, target: "judul-banding" });
      }
    }
    for (const a of p.argumen) {
      for (const b of a.bukti) {
        tambah(b, {
          label: a.pihak === "Pembela" ? `Pembela ${a.id}` : `Penguji ${a.id}`,
          target: idArgumen(a),
        });
      }
    }
    return peta;
  }, [kasus]);

  const pilih = useCallback<NilaiSorot["pilih"]>(
    (id, opsi) => {
      // Klik ulang pada foto yang sama menghapus sorotan; chip di argumen selalu menyorot.
      const baru = terpilih === id && !opsi?.gulir ? null : id;
      setTerpilih(baru);
      setUmumkan(
        baru
          ? `Bukti ${baru} disorot: ${bukti[baru]?.judul ?? ""}. Dirujuk ${rujukan[baru]?.length ?? 0} kali.`
          : "Sorotan bukti dihapus.",
      );
      if (baru && opsi?.gulir) {
        const kurangiGerak = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        document
          .getElementById(`bukti-${baru}`)
          ?.scrollIntoView({ block: "nearest", behavior: kurangiGerak ? "auto" : "smooth" });
      }
    },
    [terpilih, bukti, rujukan],
  );

  const nilai = useMemo<NilaiSorot>(
    () => ({ terpilih, pilih, bukti, rujukan }),
    [terpilih, pilih, bukti, rujukan],
  );

  // Kasus contoh memakai jam tetap (jam simulasi, atau waktu pemeriksaan asli selesai); kasus pengunjung memakai jam server.
  const asli = kasus.contoh && kasus.jenisContoh === "asli";
  const sisa = sisaWaktu(kasus.batasBanding, kasus.contoh ? (kasus.waktuAcuan ?? WAKTU_SIMULASI) : waktuSekarang);
  const kedaluwarsa = kasus.kedaluwarsaPada ? sisaWaktu(kasus.kedaluwarsaPada, waktuSekarang) : null;
  // Server menyamarkan nomor telepon dan email sebelum menyimpan; beri tahu seller isian mana yang diubah.
  const disamarkan = isianKasusDisamarkan(kasus);

  return (
    <KonteksSorot.Provider value={nilai}>
      <div className="mx-auto max-w-[90rem] px-[var(--spacing-halaman)] py-6">
        <nav aria-label="Remah roti" className="text-kecil">
          <Link href="/kasus" className="underline">Semua kasus</Link>
        </nav>
        <header className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 border-b-2 border-tinta pb-4">
          <div>
            <p className="flex items-center gap-2 text-kecil text-tinta-lembut">
              Ruang sidang
              <span className="border border-tinta-lembut px-1.5 font-bold">
                {labelKasus(kasus.contoh, kasus.jenisContoh)}
              </span>
            </p>
            <h1 className="text-besar sm:text-[2rem]">{kasus.judul}</h1>
            <p className="angka mt-1 text-kecil text-tinta-lembut">
              {kasus.nomorPesanan}. Kategori: {ATURAN_SHOPEE[kasus.kategori].judul}
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-6 gap-y-2 text-kecil">
            <div>
              <dt className="text-tinta-lembut">Status</dt>
              <dd><LabelStatusKasus status={kasus.status} /></dd>
            </div>
            <div>
              <dt className="text-tinta-lembut">
                Sisa waktu banding{asli ? " (saat diperiksa)" : kasus.contoh ? " (jam simulasi)" : ""}
              </dt>
              <dd className={`angka font-bold ${sisa.mendesak ? "text-lemah" : ""}`}>
                {sisa.teks}
                {sisa.mendesak && !sisa.lewat && " (mendesak)"}
              </dd>
            </div>
            {kedaluwarsa && (
              <div>
                <dt className="text-tinta-lembut">Kedaluwarsa</dt>
                <dd className="angka">
                  {kedaluwarsa.lewat ? "Sudah lewat" : `${kedaluwarsa.teks} lagi`}
                  <span className="sr-only">, pada {formatWaktu(kasus.kedaluwarsaPada!)} WIB</span>
                </dd>
              </div>
            )}
            <div>
              <dt className="text-tinta-lembut">Catatan</dt>
              <dd>
                <Link href={`/riwayat?kasus=${kasus.id}`} className="underline">Riwayat kasus ini</Link>
              </dd>
            </div>
          </dl>
        </header>

        {disamarkan.length > 0 && (
          <p className="mt-3 border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil" data-pemberitahuan-samaran>
            {kalimatDisamarkan(disamarkan)}
          </p>
        )}

        <PemberitahuanSalinan kasus={kasus} />
        {asli && <InfoContohAsli kasus={kasus} />}

        <RingkasanHasil kasus={kasus} />

        <p className="sr-only" role="status" aria-live="polite">{umumkan}</p>

        {/*
          Lebar 1024-1279 px: dua kolom (Bukti dan Keputusan di kiri, Pemeriksaan lebar di kanan) agar kolom Pemeriksaan
          tidak menyempit. Mulai 1280 px: tiga kolom. Urutan baca tetap Bukti, Pemeriksaan, Keputusan.
        */}
        <div className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(17rem,21rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] xl:grid-cols-[minmax(17rem,22rem)_minmax(0,1fr)_minmax(16rem,20rem)] xl:grid-rows-none">
          {/* Tanpa gulir di dalam panel: satu halaman, satu gulir. Data pesanan dan chat bisa dilipat. */}
          <Panel judul="Bukti" id="panel-bukti" className="lg:col-start-1 lg:row-start-1 xl:col-auto xl:row-auto">
            <PanelBukti kasus={kasus} milikSaya={milikSaya} />
          </Panel>
          <Panel
            judul="Pemeriksaan"
            id="panel-pemeriksaan"
            className="scroll-mt-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 xl:col-auto xl:row-auto"
          >
            <PanelPemeriksaan kasus={kasus} />
          </Panel>
          <Panel
            judul="Keputusan"
            id="panel-keputusan"
            className="scroll-mt-4 lg:col-start-1 lg:row-start-2 xl:col-auto xl:row-auto"
          >
            <PanelKeputusan kasus={kasus} />
          </Panel>
        </div>
        {milikSaya && !kasus.contoh && (
          <HapusKasus
            kasusId={kasus.uuid}
            berjalan={
              (!!kasus.pemeriksaanBaru && kasus.pemeriksaanBaru.status !== "Gagal") ||
              kasus.pemeriksaan?.status === "Berjalan" ||
              kasus.pemeriksaan?.status === "Menunggu" ||
              kasus.pemeriksaan?.statusArgumen === "berjalan"
            }
          />
        )}
      </div>
    </KonteksSorot.Provider>
  );
}
