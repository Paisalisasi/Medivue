import Link from 'next/link';

const sections = [
  ['Data yang kamu berikan', 'Medivue menggunakan email dan profil untuk mengelola akun. Jawaban cek gejala, percakapan, dan catatan harian digunakan untuk menampilkan hasil, riwayat, dan ringkasan konsultasi. Isi hanya informasi yang relevan. Hindari menulis NIK, nomor kartu BPJS, atau alamat lengkap di chat.'],
  ['Cara Medivue membantu kamu', 'Medivue dapat membagikan keluhan dan bagian percakapan yang relevan kepada penyedia layanan AI untuk membantu menjawab pertanyaan dan menyusun ringkasan. AI bisa keliru. Periksa kembali ringkasan sebelum membagikannya.'],
  ['Di mana data saya disimpan?', 'Medivue menggunakan layanan penyimpanan pihak ketiga untuk menyimpan profil, foto, riwayat, catatan harian, dan surat di akunmu. Perangkatmu juga bisa menyimpan draf dan salinan sementara. Keluar dari akun setelah memakai perangkat bersama.'],
  ['Bagaimana cara menghapus data saya?', 'Buka Riwayat, Catatan harian, atau Surat dokter. Pilih data yang ingin dihapus, tekan “Hapus”, lalu konfirmasi. Kamu bisa menghapus foto dari Profil. Menghapus salinan di perangkat tidak menghapus data di akun. File yang sudah diunduh perlu dihapus secara terpisah.'],
  ['Ketentuan penggunaan', 'Gunakan Medivue untuk memahami langkah awal dan mempersiapkan konsultasi. Hasil cek gejala tidak menggantikan diagnosis atau pemeriksaan tenaga medis. Surat dokter di aplikasi adalah ringkasan keluhan, bukan surat keterangan resmi dari dokter.'],
];

export default function Privacy() {
  return <article className="mx-auto max-w-3xl px-6 py-12 text-[#1b365d]">
    <title>Privasi dan ketentuan penggunaan • Medivue</title>
    <Link href="/" className="underline underline-offset-4">Kembali ke beranda</Link>
    <h1 className="my-8 text-3xl font-semibold">Privasi dan ketentuan penggunaan</h1>
    {sections.map(([title, text]) => <section key={title} className="my-7">
      <h2 className="mb-2 text-xl font-semibold">{title}</h2>
      <p className="leading-7 text-slate-700">{text}</p>
    </section>)}
    <p>Dalam keadaan darurat, jangan menunggu hasil aplikasi. Hubungi 119 atau ke IGD terdekat.</p>
  </article>;
}
