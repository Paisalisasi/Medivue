import type { BpjsPreference } from '@/types/triage';

export const BPJS_OPTIONS: { value: BpjsPreference; label: string; description: string }[] = [
  { value: 'ya', label: 'Ya, saya menggunakan BPJS', description: 'Saya menggunakan BPJS untuk mengakses layanan kesehatan.' },
  { value: 'lewati', label: 'Memilih untuk tidak menjawab', description: 'Saya ingin melanjutkan tanpa memberikan informasi BPJS.' },
  { value: 'tidak', label: 'Tidak menggunakan BPJS', description: 'Saya menggunakan layanan umum atau asuransi lainnya.' },
];

export const BPJS_GUIDE_URL = 'https://www.bpjs-kesehatan.go.id/uploads/information/4bd28c6ea8f022040f6eb93cfcd6e723.pdf';
export const BPJS_FACILITY_URL = 'https://bpjs-kesehatan.go.id/user-manual-mobile-jkn/mobilejkn/melihatlokasifaskes.html';
export const BPJS_QUEUE_URL = 'https://bpjs-kesehatan.go.id/user-manual-mobile-jkn/mobilejkn/antreanfktp.html';

export function getBpjsGuidance(urgency?: string): string[] {
  if (urgency === 'darurat') {
    return [
      'Segera cari pertolongan di IGD terdekat. Dalam keadaan gawat darurat medis, peserta JKN dapat mengakses fasilitas kesehatan tanpa surat rujukan. Jangan menunda pertolongan untuk mengurus administrasi.',
      'Sampaikan kepesertaan JKN kepada petugas ketika memungkinkan. Penjaminan mengikuti status kepesertaan dan kriteria gawat darurat yang dinilai tenaga medis.',
    ];
  }

  const firstStep = urgency === 'segera'
    ? 'Untuk keluhan ini, periksakan diri dalam 24 jam di FKTP terdaftar (Puskesmas, klinik pratama, atau dokter). Jika layanan tidak tersedia tepat waktu, cari fasilitas kesehatan yang dapat menangani keluhanmu dan konfirmasi ketentuan JKN.'
    : urgency === 'terjadwal'
      ? 'Jika peserta JKN aktif, kamu bisa memulai pemeriksaan sesuai jadwal triase di FKTP terdaftar, seperti Puskesmas atau klinik pratama.'
      : 'Jika kamu perlu memeriksakan keluhan ini atau gejala tidak membaik, mulai dari FKTP terdaftar, seperti Puskesmas atau klinik pratama.';

  return [
    firstStep,
    'Pemeriksaan awal keluhan dapat menggunakan JKN apabila kepesertaan aktif dan pelayanan sesuai ketentuan. Cek status dan FKTP terdaftar di Mobile JKN, ambil antrean jika tersedia, lalu tunjukkan NIK/KTP atau kartu JKN/KIS digital saat berobat.',
    'Dokter di FKTP akan menilai kebutuhan pemeriksaan dan merujuk ke rumah sakit bila diperlukan. Cakupan layanan mengikuti indikasi medis dan ketentuan JKN, serta perlu dikonfirmasi ke faskes.',
    'Jika muncul tanda gawat darurat, langsung cari pertolongan di IGD tanpa menunggu surat rujukan.',
  ];
}
