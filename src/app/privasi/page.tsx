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

        <section aria-labelledby="judul-ringkas" className="lembar p-[var(--spacing-panel)]">
          <h2 id="judul-ringkas" className="text-sedang">Ringkasnya</h2>
          <dl className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Poin judul="Yang tidak dikirim">
              Foto asli, nama berkas, nomor pesanan, dan tanggal. Nomor telepon dan email diganti [disamarkan].
            </Poin>
            <Poin judul="Kapan dikirim ke Google">
              Hanya saat Anda menekan &ldquo;Periksa bukti&rdquo; setelah mencentang persetujuan.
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
              Nomor telepon dan alamat email di teks bebas dan chat diganti menjadi [disamarkan] oleh server sebelum
              disimpan. Teks aslinya tidak disimpan. Nomor pesanan tidak diubah.
            </li>
            <li>
              Foto ditutup di browser Anda sebelum diunggah. Bagian yang Anda tutup dilukis hitam langsung ke foto, lalu
              foto dikecilkan dan disimpan ulang tanpa metadata lokasi. Foto asli dan nama berkasnya tidak dikirim.
            </li>
            <li>
              Foto label resi tertutup seluruhnya dari awal; Anda hanya membuka nomor resi. Foto resi lengkap Anda
              lampirkan langsung di Shopee, bukan di Sanggah.
            </li>
          </ul>
        </Bagian>

        <Bagian judul="Yang disimpan">
          <ul className="list-disc space-y-1 pl-5">
            <li>Isian kasus, foto yang sudah ditutup, hasil pemeriksaan AI, keputusan Anda, dan riwayat kasus.</li>
            <li>
              Satu cookie, <strong>sanggah_sesi</strong>, berisi kode acak untuk mengenali kasus milik browser ini (berlaku
              30 hari). Database hanya menyimpan hash kode itu.
            </li>
            <li>Hitungan pemakaian kuota pemeriksaan AI per sesi dan per hari, tanpa isi kasus.</li>
            <li>Catatan galat server hanya berisi kode galat, bukan isi foto atau chat.</li>
          </ul>
        </Bagian>

        <Bagian judul="Ke mana data dikirim">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Layanan AI Google (Gemini)</strong>, hanya saat Anda menekan &ldquo;Periksa bukti&rdquo; setelah
              mencentang persetujuan. Yang dikirim: foto yang sudah ditutup, kategori, produk, varian, jumlah, alasan dan
              tuntutan pembeli, chat, dan klaim Anda. Nomor pesanan dan tanggal tidak dikirim; harga hanya dikirim untuk
              kategori jumlah barang atau dana yang salah. Google dapat memakai data ini untuk mengembangkan produknya.
            </li>
            <li>
              <strong>Neon</strong> menyimpan database dan foto (wilayah Singapura). <strong>Vercel</strong> menjalankan
              situs ini (wilayah Singapura).
            </li>
            <li>Sanggah tidak mengirim apa pun ke Shopee.</li>
          </ul>
        </Bagian>

        <Bagian judul="Berapa lama disimpan">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Kasus Anda tidak bisa dibuka lagi setelah 24 jam, dan dihapus permanen paling lambat 48 jam, beserta foto,
              hasil pemeriksaan, keputusan, dan riwayatnya.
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
            foto, hasil pemeriksaan, dan riwayatnya langsung dihapus. Selama pemeriksaan AI berjalan, tunggu sampai
            selesai dulu. Kasus contoh adalah data simulasi dan tidak bisa dihapus.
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
