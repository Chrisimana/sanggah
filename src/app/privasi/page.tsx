import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privasi dan data",
  description: "Apa yang disimpan Sanggah, ke mana data dikirim, berapa lama disimpan, dan cara menghapusnya.",
};

/**
 * Hanya fakta yang bisa dibuktikan dari kode dan dokumentasi resmi penyedia (dicek 23 Desember 2026):
 * - Neon, riwayat pemulihan database: https://neon.com/docs/postgres/backup-restore/history-window
 * - Neon Object Storage, DeleteObject "soft-deletes", versioning dan lifecycle tidak dijalankan, lama simpan tidak
 *   disebut: https://neon.com/docs/storage/s3-compatibility
 * Karena lama simpan salinan di penyedia tidak bisa dipastikan, halaman ini menyebut bahwa salinan itu bisa bertahan
 * lebih lama. Jangan menambah klaim yang belum dicek.
 *
 * Pasangan kalimat dan kodenya (dicocokkan ulang setelah tahap 7B):
 * - foto asli dan nama berkas: src/components/unggah/pengunggah-foto.tsx dan penutup-foto.tsx (hanya hasil kanvas yang dikirim)
 * - penyamaran: src/lib/samarkan.ts lewat src/lib/server/aksi-kasus.ts (teks bebas, chat, catatan keputusan, teks argumen)
 * - data ke Google: susunDataPesanan di src/lib/agen/koordinator.ts; foto hanya dikirim pembaca foto (periksa-foto.ts);
 *   "Lanjutkan uji argumen" hanya teks (argumen.ts); "Lanjutkan pemeriksaan" (lanjutkanPemeriksaan di
 *   src/lib/server/pemeriksaan-ai.ts) memakai persetujuan pemeriksaan asal, tidak mengirim foto (bacaFotoTersimpan di
 *   koordinator.ts), mengirim susunDataPesanan lagi beserta hasil baca foto tersimpan (isiAlatFoto), lalu Pembela/Penguji
 * - model foto cadangan: panggilModel di src/lib/agen/pemanggil.ts (sekali, hanya bila model foto utama sibuk,
 *   kuota/gilirannya habis, atau tidak menjawab dalam 90 detik; permintaan sama, hanya nama model diganti), MODEL_FOTO_CADANGAN_DISETUJUI di konfigurasi.ts
 * - hasil baca foto tersimpan: pemeriksaan.pengamatan_foto (simpanBacaFotoDb), ikut terhapus bersama kasus
 * - catatan pembersihan: tabel log_pembersihan (migrasi 0006), hanya waktu, sumber, jadwal, jumlah, kode galat
 * - wilayah: vercel.json (sin1); Neon dan bucket di ap-southeast-1
 * - lama simpan: kedaluwarsa 24 jam, cron /api/bersihkan tiga kali sehari (vercel.json; umur terlama <= 48 jam walau
 *   satu putaran terlewat, src/lib/jadwal-bersih.ts); sesi dan hitungan kuota tidak ikut terhapus bersama kasus
 */
export default function HalamanPrivasi() {
  return (
    // Lebar kolom sama dengan halaman Riwayat (60rem), di tengah; teks rata kiri.
    <div className="mx-auto max-w-[60rem] px-[var(--spacing-halaman)] py-8">
      <article className="space-y-6">
        <header className="border-b-2 border-tinta pb-4">
          <h1 className="text-judul">Privasi dan data</h1>
          <p className="mt-2 text-tinta-lembut">
            Sanggah tidak memakai akun, iklan, atau alat analitik. Halaman ini menjelaskan apa yang disimpan, ke mana
            data dikirim, dan kapan data dihapus.
          </p>
        </header>

        <section aria-labelledby="judul-ringkas" className="lembar p-[var(--spacing-panel)]" data-ringkasan-privasi>
          <h2 id="judul-ringkas" className="text-sedang">Ringkasnya</h2>
          <dl className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Poin judul="Tidak pernah keluar dari perangkat Anda">
              Foto asli yang belum ditutup dan nama berkasnya. Yang diunggah hanya foto setelah ditutup.
            </Poin>
            <Poin judul="Disimpan di Sanggah, tidak dikirim ke Google">
              Nomor pesanan dan tanggal yang Anda isi. Harga hanya dikirim untuk kategori jumlah barang atau dana yang salah.
            </Poin>
            <Poin judul="Nomor telepon dan email">
              Sampai ke server saat kasus disimpan, lalu diganti [disamarkan] sebelum masuk database dan sebelum dikirim ke
              Google.
            </Poin>
            <Poin judul="Kapan dikirim ke Google">
              Saat Anda menekan &ldquo;Periksa bukti&rdquo; setelah mencentang persetujuan, dan saat menekan
              &ldquo;Lanjutkan pemeriksaan&rdquo; atau &ldquo;Lanjutkan uji argumen&rdquo; setelah pemeriksaan itu
              berhenti di tengah jalan. Lanjutan tidak mengirim foto lagi.
            </Poin>
            <Poin judul="Berapa lama disimpan">
              Tidak bisa dibuka lagi setelah 24 jam, dihapus permanen paling lambat 48 jam. Salinan cadangan penyedia bisa
              lebih lama.
            </Poin>
            <Poin judul="Cara menghapus">
              Pilih &ldquo;Hapus kasus ini sekarang&rdquo; di bagian bawah Ruang sidang.
            </Poin>
          </dl>
        </section>

        <Bagian judul="Yang Anda masukkan">
          <p>
            Saat membuat kasus, Anda mengisi data pesanan (nomor pesanan, produk, varian, jumlah, harga, tanggal), alasan
            dan tuntutan pembeli, chat yang Anda salin, klaim Anda, dan foto bukti. Jangan masukkan data pribadi pembeli:
            nama, alamat, nomor telepon, atau email.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Nomor telepon dan alamat email di teks bebas (produk, varian, alasan, tuntutan, klaim), chat, catatan keputusan,
              dan kalimat argumen yang Anda ubah sampai ke server saat disimpan, lalu diganti menjadi [disamarkan] sebelum
              masuk database. Teks aslinya tidak disimpan. Nomor pesanan tidak diubah.
            </li>
            <li>
              Foto ditutup di browser Anda sebelum diunggah. Bagian yang Anda tutup dilukis hitam langsung ke foto, lalu
              foto dikecilkan dan disimpan ulang tanpa metadata seperti lokasi. Hanya hasil itu yang diunggah; foto asli dan
              nama berkasnya tidak pernah keluar dari perangkat Anda.
            </li>
            <li>
              Foto label resi tertutup seluruhnya dari awal. Anda membuka bagian yang perlu terlihat, cukup nomor resi.
              Foto resi lengkap Anda lampirkan langsung di Shopee, bukan di Sanggah.
            </li>
          </ul>
        </Bagian>

        <Bagian judul="Yang disimpan">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Isian kasus (termasuk nomor pesanan dan tanggal), foto yang sudah ditutup, hasil pemeriksaan AI, keputusan
              Anda, dan riwayat kasus.
            </li>
            <li>
              Hasil baca foto dari layanan AI: apa yang terlihat di setiap foto dan perbandingannya. Hasil ini disimpan
              begitu foto selesai dibaca, juga bila pemeriksaan lalu berhenti, supaya &ldquo;Lanjutkan pemeriksaan&rdquo;
              tidak perlu mengirim foto lagi. Hasil ini ikut terhapus bersama kasus.
            </li>
            <li>Catatan teknis setiap panggilan AI: model, lama, dan jumlah token, tanpa isi.</li>
            <li>
              Satu cookie, <strong>sanggah_sesi</strong>, berisi kode acak untuk mengenali kasus milik browser ini (berlaku
              30 hari). Database hanya menyimpan hash kode itu.
            </li>
            <li>Hitungan pemakaian kuota pemeriksaan AI per sesi dan per hari, tanpa isi kasus.</li>
            <li>
              Catatan setiap putaran pembersihan otomatis: waktu, jumlah kasus dan foto yang dihapus, atau kode galat.
              Catatan ini tidak memuat isi kasus, sesi, atau nomor pesanan, dan tidak dihapus.
            </li>
            <li>
              Saat terjadi galat, server mencatat jenis dan pesan galat teknis beserta kode acak, bukan isi foto, chat, atau
              jawaban AI.
            </li>
          </ul>
        </Bagian>

        <Bagian judul="Ke mana data dikirim">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Layanan AI Google (Gemini)</strong>, saat Anda menekan &ldquo;Periksa bukti&rdquo; setelah
              mencentang persetujuan. Yang dikirim: foto yang sudah ditutup, kategori, produk dan varian, jumlah, alasan dan
              tuntutan pembeli, klaim Anda, isi chat tanpa waktunya, dan jenis setiap foto. Nomor pesanan dan tanggal tidak
              dikirim; harga hanya dikirim untuk kategori jumlah barang atau dana yang salah. Google dapat memakai data ini
              untuk mengembangkan produknya.
            </li>
            <li>
              Bila model Gemini utama untuk membaca foto sedang sibuk, kuotanya hari ini habis, atau tidak menjawab dalam
              90 detik, foto dan data yang sama
              dikirim satu kali ke model Gemini cadangan, juga milik Google. Tidak ada data tambahan yang dikirim. Model yang
              membaca foto tercatat di hasil pemeriksaan.
            </li>
            <li>
              &ldquo;Lanjutkan pemeriksaan&rdquo; muncul bila pemeriksaan berhenti setelah foto selesai dibaca, misalnya
              karena layanan AI sibuk. Bisa dipakai satu kali dan memakai persetujuan yang Anda centang saat menekan
              &ldquo;Periksa bukti&rdquo;. Yang dikirim lagi ke Google: data teks kasus yang sama seperti di atas (tanpa nomor
              pesanan dan tanggal; harga hanya untuk kategori jumlah barang atau dana yang salah) dan hasil baca foto yang
              tersimpan. Foto tidak dikirim lagi.
            </li>
            <li>
              &ldquo;Lanjutkan uji argumen&rdquo; pada pemeriksaan yang sama mengirim lagi data teks kasus dan hasil
              pemeriksaan sebelumnya ke Google, tanpa foto, harga, nomor pesanan, dan tanggal.
            </li>
            <li>
              <strong>Neon</strong> menyimpan database dan foto di wilayah Singapura. <strong>Vercel</strong> menjalankan
              server situs ini di wilayah Singapura.
            </li>
            <li>Sanggah tidak mengirim apa pun ke Shopee.</li>
          </ul>
        </Bagian>

        <Bagian judul="Berapa lama disimpan">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Kasus Anda tidak bisa dibuka lagi setelah 24 jam, dan dihapus permanen paling lambat 48 jam, beserta foto,
              hasil pemeriksaan (termasuk hasil baca foto), keputusan, dan riwayatnya. Pembersihan otomatis berjalan tiga
              kali sehari, jadi batas 48 jam tetap terpenuhi walau satu putaran terlewat.
            </li>
            <li>
              Catatan sesi (hanya hash kode cookie) dan hitungan kuota tidak memuat isi kasus dan tidak ikut terhapus
              bersama kasus.
            </li>
            <li>
              Penyedia menyimpan salinan untuk pemulihan. Neon menyimpan riwayat perubahan database untuk pemulihan, dan
              menyebut penghapusan foto sebagai penghapusan lunak tanpa menyebut berapa lama salinannya bertahan. Jadi
              salinan cadangan di penyedia bisa bertahan lebih lama dari jadwal di atas.
            </li>
            <li>
              Data yang sudah dikirim ke Google mengikuti ketentuan Google dan tidak ikut terhapus saat kasus dihapus di
              Sanggah.
            </li>
          </ul>
        </Bagian>

        <Bagian judul="Cara menghapus lebih cepat">
          <p>
            Buka kasus Anda, lalu pilih <strong>Hapus kasus ini sekarang</strong> di bagian bawah Ruang sidang. Kasus,
            foto, hasil pemeriksaan, dan riwayatnya langsung dihapus dari Sanggah. Selama pemeriksaan AI berjalan, tunggu
            sampai selesai dulu. Kasus contoh disediakan tim Sanggah dengan data pesanan buatan dan tidak bisa dihapus.
          </p>
          <p>
            <Link href="/kasus" className="underline">
              Buka daftar kasus
            </Link>
          </p>
        </Bagian>

        <Bagian judul="Batas Sanggah">
          <p>
            Hasil AI bisa keliru. Sanggah membantu menilai bukti, tetapi keputusan banding tetap di tangan Shopee.
            Sanggah tidak berafiliasi dengan Shopee dan ditujukan untuk pengguna 18 tahun ke atas.
          </p>
        </Bagian>
      </article>
    </div>
  );
}

function Poin({ judul, children }: { judul: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-bold">{judul}</dt>
      <dd className="mt-0.5 text-tinta-lembut">{children}</dd>
    </div>
  );
}

function Bagian({ judul, children }: { judul: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-sedang">{judul}</h2>
      {children}
    </section>
  );
}
