import { GoogleGenAI } from '@google/genai';

/**
 * Inisialisasi Google GenAI SDK (Server-Side Only)
 * API Key diambil dari environment variable GEMINI_API_KEY
 */
export function normalizeGeminiKey(value = '') {
  // Handle a quoted value or a whole line pasted from .env.
  const key = value.trim().replace(/^GEMINI_API_KEY\s*=\s*/, '');
  return key.replace(/^(['"])(.*)\1$/, '$2').trim();
}

export const getGeminiClient = () => {
  const apiKey = normalizeGeminiKey(process.env.GEMINI_API_KEY);
  if (!apiKey || apiKey === 'your_gemini_api_key_here' || /\s/.test(apiKey)) {
    throw new Error('Invalid Gemini configuration');
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      /**
       * Batasi satu request supaya tidak menggantung. Kalau model lambat /
       * sedang penuh, lebih cepat pindah ke model cadangan.
       */
      timeout: 25_000,
      /**
       * Retry bawaan SDK memakai exponential backoff hingga 5 percobaan dan
       * bisa terasa sangat lama di UI. Retry kita tangani sendiri lewat
       * withModelFallback() di src/lib/gemini/models.ts.
       */
      retryOptions: { attempts: 1 },
    },
  });
};
