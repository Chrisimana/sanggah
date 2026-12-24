import { CATATAN_FOTO_RESI, catatanBerkas, labelKasus } from "@/lib/label-kasus";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { LabelSyarat } from "@/components/situs/status";
import { Penanda } from "@/components/situs/penanda";
import { ATURAN_SHOPEE, namaSyarat, namaSyaratDariKode, SUMBER_ATURAN } from "@/data/aturan-shopee";
import { SARAN_AKHIR } from "@/lib/agen/syarat";
import { argumenDipakai, ringkasanMasalah, susunTeksBanding, syaratBelumTerpenuhi } from "@/lib/berkas-banding";
import { catatanPembelaTampil } from "@/lib/catatan-pembela";
import { kalimatTinjau } from "@/lib/keputusan";
import { LABEL_STATUS_UJI } from "@/lib/pesan-ai";
import { muatBerkas } from "@/lib/server/berkas-repo";
import { bacaAman } from "@/lib/server/galat";
import { ambilSesiId } from "@/lib/server/sesi";
import { namaBukti } from "@/lib/nama-bukti";
import { formatRupiah, formatTanggal, formatWaktu } from "@/lib/waktu";
import { AksiCetak, FotoBerkas, PenyediaFoto, TombolSalin } from "./klien";

const muat = cache(async (id: string) => {
  if (id.length > 64) return null;
  const sesiId = await bacaAman("ambilSesi", ambilSesiId);
  return bacaAman("muatBerkas", () => muatBerkas(sesiId, id));
});

export async function generateMetadata({ params }: PageProps<"/kasus/[id]/berkas">): Promise<Metadata> {
  const { id } = await params;
  const d = await muat(id);
  return { title: d ? `Berkas banding: ${d.kasus.judul}` : "Kasus tidak ditemukan" };
}

function Baris({ label, isi }: { label: string; isi: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[10rem_1fr] gap-3 border-t border-garis py-1.5 first:border-t-0 print:grid-cols-[38mm_1fr]">
      <dt className="text-tinta-lembut">{label}</dt>
      <dd>{isi}</dd>
    </div>
  );
}

export default async function HalamanBerkas({ params }: PageProps<"/kasus/[id]/berkas">) {
  const { id } = await params;
  const d = await muat(id);
  if (!d) notFound();
  const { kasus, pemeriksaan: p, fotoBelumDiperiksa } = d;
  const setuju = kasus.persetujuan;
  const kembali = (
    <nav aria-label="Remah roti" className="text-kecil print:hidden">
      <Link href={`/kasus/${kasus.id}`} className="underline">Kembali ke ruang sidang</Link>
    </nav>
  );

  if (!setuju || !p || !p.kekuatan) {
    return (
      <div className="mx-auto max-w-[50rem] px-[var(--spacing-halaman)] py-8">
        {kembali}
        <h1 className="mt-2 text-judul">Berkas banding belum tersedia</h1>
        <p className="mt-3 max-w-[var(--container-baca)]">
          Berkas banding dibuat setelah Anda menyetujui banding di ruang sidang.{" "}
          {kasus.keputusan?.aksi === "Tolak"
            ? "Kasus ini Anda tolak, jadi tidak ada berkas."
            : kasus.pemeriksaan?.status === "Selesai"
              ? "Tinjau hasil pemeriksaan, lalu pilih Setujui."
              : "Periksa bukti dulu, lalu tinjau hasilnya."}
        </p>
        <Link href={`/kasus/${kasus.id}#panel-keputusan`} className="mt-4 inline-block font-bold underline">
          Ke keputusan
        </Link>
      </div>
    );
  }

  const aturan = ATURAN_SHOPEE[kasus.kategori];
  const usang = setuju.usang;
  const berjalan = !!kasus.pemeriksaanBaru && kasus.pemeriksaanBaru.status !== "Gagal";
  const bolehCetak = !usang && !berjalan;
  const alasanTidakBoleh = usang
    ? "Persetujuan ini perlu ditinjau lagi. Berkas lama bisa dilihat, tetapi tidak bisa dicetak atau disalin sebagai versi terbaru."
    : berjalan
      ? "Pemeriksaan ulang sedang berjalan. Cetak dan salin aktif lagi setelah selesai."
      : undefined;

  const dipakai = argumenDipakai(setuju.keputusan.argumen ?? []);
  const pembela = p.argumen.filter((a) => a.pihak === "Pembela");
  const buktiArg = (kode: string) => pembela.find((a) => a.id === kode)?.bukti ?? [];
  const teksBanding = susunTeksBanding({
    nomorPesanan: kasus.nomorPesanan,
    produk: kasus.pesanan.produk,
    varian: kasus.pesanan.varian,
    jumlah: kasus.pesanan.jumlah,
    kategori: aturan.judul,
    alasanPembeli: kasus.alasanPembeli,
    tuntutan: kasus.pesanan.tuntutan,
    klaimSeller: kasus.klaimSeller,
    argumen: dipakai.map((a) => ({ kode: a.kode, teks: a.teks, bukti: buktiArg(a.kode) })),
    bukti: kasus.bukti.map((b) => ({ id: b.id, jenis: b.jenis, judul: b.judul })),
  });
  const kurang = syaratBelumTerpenuhi(p.syarat).map(
    (s) => `${namaSyarat(kasus.kategori, s.idSyarat)} (${s.status})`,
  );
  const fotoUrl = kasus.bukti.filter((b) => b.url);
  const asli = kasus.contoh && kasus.jenisContoh === "asli";
  const tidakDipakai = (setuju.keputusan.argumen ?? []).filter((a) => !a.dipakai);
  const catatanPembela = p.catatanPembela !== null ? catatanPembelaTampil(p.catatanPembela, pembela.length).teks : null;

  return (
    <PenyediaFoto ids={fotoUrl.map((b) => b.id)} tautan={fotoUrl.map((b) => b.url!)}>
      <div className="mx-auto max-w-[52rem] px-[var(--spacing-halaman)] py-8 print:max-w-none print:p-0">
        {kembali}
        <div className="mt-3 space-y-3 print:hidden">
          {usang && (
            <div className="border-2 border-perlu bg-perlu-muda p-3">
              <p className="font-bold">Bukan versi terbaru: perlu ditinjau lagi</p>
              <p className="mt-1 text-kecil">{kalimatTinjau(setuju.sebab, setuju.fotoBaru)}</p>
              <p className="mt-1 text-kecil">
                <Link href={`/kasus/${kasus.id}#panel-keputusan`} className="underline">Tinjau dan setujui lagi</Link>
                {!kasus.contoh && p.sumber === "ai" && (
                  <>
                    {" "}atau{" "}
                    <Link href={`/kasus/${kasus.id}#judul-periksa`} className="underline">periksa ulang dengan AI</Link>
                  </>
                )}
                .
              </p>
            </div>
          )}
          {berjalan && !usang && (
            <p className="border-l-4 border-tinta bg-kertas px-3 py-2 text-kecil font-bold">
              Pemeriksaan ulang sedang berjalan. Muat ulang halaman ini setelah selesai.
            </p>
          )}
          <AksiCetak bolehCetak={bolehCetak} alasan={alasanTidakBoleh} peringatan={kurang} />
        </div>

        <article
          className={`berkas lembar mt-4 p-[var(--spacing-panel)] sm:p-8 print:border-0 print:p-0 ${kasus.contoh ? "berkas-contoh" : ""} ${asli ? "berkas-asli" : ""} ${usang ? "berkas-usang" : ""}`}
          aria-labelledby="judul-berkas"
        >
          <header className="border-b-2 border-tinta pb-3">
            <p className="cap text-kecil">{asli ? "CONTOH. Hasil AI asli. Bukan dokumen resmi Shopee." : kasus.contoh ? "SIMULASI. Bukan dokumen resmi Shopee." : "Bukan dokumen resmi Shopee."}</p>
            <h1 id="judul-berkas" className="text-besar sm:text-[2rem]">Berkas banding retur</h1>
            <p className="mt-1 text-kecil">
              Disusun Sanggah dari keputusan seller. Berkas ini tidak dikirim otomatis ke Shopee. Sanggah tidak berafiliasi
              dengan Shopee.
            </p>
            <p className="angka mt-1 text-kecil text-tinta-lembut">
              {labelKasus(kasus.contoh, kasus.jenisContoh)}. Disetujui seller{" "}
              {formatWaktu(setuju.keputusan.waktu)} WIB. Pemeriksaan: {p.sumber === "ai" ? "layanan AI Google" : "simulasi contoh"}.
            </p>
            {usang && (
              <p className="mt-2 border-2 border-tinta px-2 py-1 font-bold">
                BUKAN VERSI TERBARU. Persetujuan ini perlu ditinjau lagi sebelum dipakai.
              </p>
            )}
            <p className="berkas-peringatan-foto mt-2 hidden border-2 border-tinta px-2 py-1 font-bold">
              Peringatan: ada foto yang gagal dimuat saat berkas ini dicetak.
            </p>
          </header>

          <section aria-labelledby="b-pesanan" className="berkas-bagian mt-5">
            <h2 id="b-pesanan" className="text-sedang">Data pesanan</h2>
            <dl className="mt-2 text-kecil">
              <Baris label="Nomor pesanan" isi={<span className="angka">{kasus.nomorPesanan}</span>} />
              <Baris label="Produk" isi={kasus.pesanan.varian ? `${kasus.pesanan.produk} (${kasus.pesanan.varian})` : kasus.pesanan.produk} />
              <Baris label="Jumlah" isi={<span className="angka">{kasus.pesanan.jumlah}</span>} />
              {kasus.pesanan.harga !== null && <Baris label="Harga" isi={formatRupiah(kasus.pesanan.harga)} />}
              {kasus.pesanan.dikirim && <Baris label="Dikirim" isi={formatTanggal(kasus.pesanan.dikirim)} />}
              {kasus.pesanan.returDiajukan && <Baris label="Retur diajukan" isi={formatTanggal(kasus.pesanan.returDiajukan)} />}
              {kasus.pesanan.paketReturDiterima && (
                <Baris label="Paket retur tiba" isi={formatTanggal(kasus.pesanan.paketReturDiterima)} />
              )}
              <Baris label="Kategori retur" isi={aturan.judul} />
              <Baris label="Alasan pembeli" isi={kasus.alasanPembeli} />
              <Baris label="Tuntutan pembeli" isi={kasus.pesanan.tuntutan} />
              <Baris
                label="Pernyataan seller"
                isi={kasus.klaimSeller ? `${kasus.klaimSeller} (pernyataan, bukan bukti)` : "Tidak diisi"}
              />
            </dl>
          </section>

          <section aria-labelledby="b-ringkasan" className="berkas-bagian mt-5">
            <h2 id="b-ringkasan" className="text-sedang">Ringkasan masalah</h2>
            <p className="mt-1 max-w-[var(--container-baca)]">
              {ringkasanMasalah({
                kategori: aturan.judul,
                alasanPembeli: kasus.alasanPembeli,
                tuntutan: kasus.pesanan.tuntutan,
                klaimSeller: kasus.klaimSeller,
                syarat: p.syarat,
              })}
            </p>
          </section>

          <section aria-labelledby="b-teks" className="berkas-bagian mt-5">
            <h2 id="b-teks" className="text-sedang">Teks banding</h2>
            <p className="mt-1 text-kecil text-tinta-lembut print:hidden">
              Disusun kode dari argumen yang Anda setujui, tanpa panggilan AI baru. Periksa lagi sebelum menempelkannya di
              Seller Centre.
            </p>
            <pre className="berkas-teks mt-2 border border-garis bg-meja/40 p-3 font-sans text-isi whitespace-pre-wrap print:border-tinta print:bg-transparent">
              {teksBanding}
            </pre>
            <div className="mt-2">
              <TombolSalin teks={teksBanding} aktif={bolehCetak} alasan={alasanTidakBoleh} />
            </div>
          </section>

          <section aria-labelledby="b-argumen" className="berkas-bagian mt-5">
            <h2 id="b-argumen" className="text-sedang">Argumen yang dipilih</h2>
            {dipakai.length === 0 ? (
              <p className="mt-1 text-kecil">
                {pembela.length === 0
                  ? "Pembela tidak menyusun argumen. Berkas ini memuat data pesanan, foto, dan syarat bukti."
                  : "Seller tidak memilih argumen. Berkas ini memuat data pesanan, foto, dan syarat bukti."}
              </p>
            ) : (
              <ol className="mt-2 space-y-2">
                {dipakai.map((a) => (
                  <li key={a.kode} className="berkas-argumen border-l-4 border-tinta py-1 pl-3">
                    <p className="cap text-isi">Argumen {a.kode}</p>
                    <p className="mt-0.5">{a.teks}</p>
                    {buktiArg(a.kode).length > 0 && (
                      <p className="mt-0.5 text-kecil text-tinta-lembut">Bukti: {buktiArg(a.kode).join(", ")}</p>
                    )}
                    {a.diubah && (
                      <p className="mt-1 text-kecil font-bold text-perlu print:hidden">
                        Diubah seller, belum diuji ulang oleh Penguji. Pastikan kalimatnya tetap sesuai bukti.
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section aria-labelledby="b-bukti" className="berkas-bagian mt-5">
            <h2 id="b-bukti" className="text-sedang">Daftar bukti ({kasus.bukti.length})</h2>
            {kasus.bukti.length === 0 ? (
              <p className="mt-1 text-kecil">Tidak ada foto bukti.</p>
            ) : (
              <ul className="berkas-galeri mt-2 grid gap-4 sm:grid-cols-2">
                {kasus.bukti.map((b) => {
                  const belum = fotoBelumDiperiksa.includes(b.id);
                  return (
                    <li key={b.id} className="berkas-figur">
                      <figure>
                        {/* Penanda di atas foto, tidak menimpa isi foto. */}
                        <figcaption className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-kecil">
                          <Penanda id={b.id} ukuran="kecil" />
                          <span className="font-bold">{namaBukti(b.jenis, b.judul)}</span>
                          {b.sumber === "Pembeli" && <span>(dari pembeli)</span>}
                          {belum && <span className="border border-tinta px-1 font-bold">Belum diperiksa AI</span>}
                        </figcaption>
                        <FotoBerkas b={b} />
                        {/* Foto resi kasus pengguna sudah ditutup seller; resi lengkap dilampirkan langsung di Shopee. */}
                        {b.jenis === "label_resi" && !kasus.contoh && (
                          <p className="berkas-catatan-resi mt-1 text-kecil font-bold">{CATATAN_FOTO_RESI}</p>
                        )}
                      </figure>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="b-syarat" className="berkas-bagian mt-5">
            <h2 id="b-syarat" className="text-sedang">Syarat bukti Shopee: {aturan.judul}</h2>
            <table className="mt-2 w-full border-collapse text-left text-kecil">
              <thead>
                <tr className="border-b-2 border-tinta">
                  <th scope="col" className="py-1 pr-2">Syarat</th>
                  <th scope="col" className="py-1 pr-2">Status</th>
                  <th scope="col" className="py-1 pr-2">Bukti</th>
                  <th scope="col" className="py-1">Catatan pemeriksaan</th>
                </tr>
              </thead>
              <tbody>
                {p.syarat.map((s) => (
                  <tr key={s.idSyarat} className="border-b border-garis align-top">
                    <th scope="row" className="py-1.5 pr-2 font-bold">{namaSyarat(kasus.kategori, s.idSyarat)}</th>
                    <td className="py-1.5 pr-2"><LabelSyarat status={s.status} /></td>
                    <td className="angka py-1.5 pr-2">{s.status === "Kurang" || s.bukti.length === 0 ? "-" : s.bukti.join(", ")}</td>
                    <td className="py-1.5">{s.catatan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-kecil text-tinta-lembut">
              Sumber aturan: seller.shopee.co.id/edu/article/24725, per {SUMBER_ATURAN.tanggalTeks}, dicek {SUMBER_ATURAN.dicekPadaTeks}.
            </p>
          </section>

          <footer className="mt-6 border-t-2 border-tinta pt-2 text-kecil">
            {catatanBerkas(kasus.contoh, kasus.jenisContoh)} Tidak berafiliasi dengan Shopee.
          </footer>
        </article>

        <section aria-labelledby="b-internal" className="lembar mt-6 border-dashed p-[var(--spacing-panel)] print:hidden">
          <h2 id="b-internal" className="text-sedang">Catatan internal (tidak dicetak, tidak ikut disalin)</h2>
          <dl className="mt-2 grid grid-cols-2 gap-3 text-kecil sm:grid-cols-4">
            <div>
              <dt className="text-tinta-lembut">Penilaian sistem</dt>
              <dd className="font-bold">{p.kekuatan}</dd>
            </div>
            <div>
              <dt className="text-tinta-lembut">Penilaian Anda</dt>
              <dd className="font-bold">{kasus.penilaianSeller ?? "Belum diubah"}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-tinta-lembut">Saran sistem</dt>
              <dd className="font-bold">{SARAN_AKHIR[p.kekuatan]}</dd>
            </div>
          </dl>
          {dipakai.length > 0 && (
            <ul className="mt-3 space-y-3">
              {dipakai.map((a) => {
                const uji = p.argumen.find((x) => x.pihak === "Penguji" && x.id === a.kode);
                return (
                  <li key={a.kode} className="border-l-4 border-dashed border-tinta-lembut pl-3 text-kecil">
                    <p className="font-bold">
                      {a.kode}
                      {uji?.statusUji ? `: Penguji menilai ${LABEL_STATUS_UJI[uji.statusUji].toLowerCase()}` : ""}
                    </p>
                    {a.diubah && (
                      <>
                        <p className="mt-0.5 font-bold text-perlu">Diubah seller, belum diuji ulang oleh Penguji.</p>
                        <p className="mt-0.5 text-tinta-lembut">Teks AI: {a.teksAi}</p>
                      </>
                    )}
                    {uji?.celah && <p className="mt-0.5">Celah: {uji.celah}</p>}
                    {uji && <p className="mt-0.5">Penilaian Penguji: {uji.isi}</p>}
                    {uji?.keteranganSistem && <p className="mt-0.5 text-tinta-lembut">{uji.keteranganSistem}</p>}
                  </li>
                );
              })}
            </ul>
          )}
          {tidakDipakai.length > 0 && (
            <p className="mt-3 text-kecil">Argumen yang tidak dipakai: {tidakDipakai.map((a) => a.kode).join(", ")}.</p>
          )}
          {p.risikoPenguji && <p className="mt-3 text-kecil">Risiko menurut Penguji: {p.risikoPenguji}</p>}
          {catatanPembela && <p className="mt-1 text-kecil">Catatan Pembela: {catatanPembela}</p>}
          {p.buktiKurang.length > 0 && (
            <p className="mt-1 text-kecil">
              Bukti yang kurang: {p.buktiKurang.map((b) => namaSyaratDariKode(kasus.kategori, b)).join("; ")}.
            </p>
          )}
        </section>
      </div>
    </PenyediaFoto>
  );
}
