import { ThinkingLevel } from '@google/genai';

/**
 * Konfigurasi Gemini terpusat.
 *
 * Satu model dipakai di seluruh route agar perilaku konsisten. Bisa dioverride
 * lewat GEMINI_MODEL jika ingin memakai model lain tanpa mengubah kode.
 */
export const GEMINI_MODEL =
  process.env.GEMINI_MODEL?.trim() || 'gemini-3.1-flash-lite';

/**
 * Gunakan tingkat penalaran rendah untuk membatasi latensi.
 * Triase tetap memakai structured output sehingga hasilnya stabil.
 */
export const GEMINI_FAST_THINKING = { thinkingLevel: ThinkingLevel.LOW } as const;

/** Batas riwayat yang dikirim ulang supaya prompt tidak membengkak. */
export const MAX_CHAT_HISTORY = 12;
