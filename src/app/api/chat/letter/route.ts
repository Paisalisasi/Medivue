import { NextResponse } from 'next/server';
import { getGeminiClient } from '@/lib/gemini/client';
import { GEMINI_FAST_THINKING, GEMINI_MODEL } from '@/lib/gemini/config';
import { createDoctorLetter, type LetterRequestBody } from '@/lib/doctorLetter';
import { checkAiAccess } from '@/lib/supabase/aiAccess';

const LETTER_AI_TIMEOUT_MS = 6_500;

function textList(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) return fallback;
  const entries = value.filter((item) => item.trim());
  return entries.length ? entries : fallback;
}

export async function POST(request: Request) {
  try {
    const denied = await checkAiAccess(request);
    if (denied) return denied;
    const body: LetterRequestBody = await request.json();
    if (!Array.isArray(body.messages) || !body.triageContext?.mainSymptom ||
      body.messages.some(message => !message || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string')) {
      return NextResponse.json({ error: 'Data keluhan belum lengkap' }, { status: 400 });
    }

    const letter = createDoctorLetter(body);
    const hasPatientMessages = body.messages.some((message) => message.role === 'user' && message.content.trim());
    const apiKey = process.env.GEMINI_API_KEY;
    const isApiKeyConfigured = apiKey && apiKey !== 'your_gemini_api_key_here' && apiKey.length > 10;

    if (isApiKeyConfigured && hasPatientMessages) {
      const controller = new AbortController();
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        const client = getGeminiClient();
        const transcript = body.messages.slice(-16).map((message) => `${message.role === 'user' ? 'Pasien' : 'Asisten'}: ${message.content.slice(0, 1600)}`).join('\n');
        const prompt = `DATA TRIASE:\n${JSON.stringify(letter.patientOverview)}\nRingkasan awal: ${letter.clinicalSummary}\n\nPERCAKAPAN:\n${transcript}\n\nSusun ringkasan singkat dalam JSON dengan field clinicalSummary (string), chatInsights (array string), homeCareTried (array string), dan suggestedQuestionsForDoctor (array string). Hanya gunakan informasi yang benar-benar dinyatakan pasien. Jangan menyimpulkan bahwa saran asisten telah dilakukan. Jika belum ada tindakan mandiri yang dilaporkan, tuliskan bahwa tindakan tersebut perlu dikonfirmasi kepada pasien. Jangan menambahkan diagnosis atau mengubah klasifikasi urgensi.`;
        const response = await Promise.race([
          client.models.generateContent({
            model: GEMINI_MODEL,
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            config: {
              systemInstruction: 'Susun ringkasan konsultasi awal dalam bahasa Indonesia yang profesional, singkat, dan faktual.',
              responseMimeType: 'application/json',
              temperature: 0.2,
              maxOutputTokens: 800,
              thinkingConfig: GEMINI_FAST_THINKING,
              abortSignal: controller.signal,
            },
          }),
          new Promise<never>((_, reject) => {
            timeout = setTimeout(() => {
              controller.abort();
              reject(new Error('Batas waktu penyusunan surat tercapai'));
            }, LETTER_AI_TIMEOUT_MS);
          }),
        ]);

        const parsed = JSON.parse(response.text || '{}');
        if (typeof parsed.clinicalSummary === 'string' && parsed.clinicalSummary.trim()) {
          letter.clinicalSummary = parsed.clinicalSummary;
        }
        letter.chatInsights = textList(parsed.chatInsights, letter.chatInsights);
        letter.homeCareTried = textList(parsed.homeCareTried, letter.homeCareTried);
        letter.suggestedQuestionsForDoctor = textList(parsed.suggestedQuestionsForDoctor, letter.suggestedQuestionsForDoctor);
      } catch (error) {
        console.warn('Ringkasan tambahan AI belum tersedia; menggunakan ringkasan triase.', error instanceof Error ? error.name : 'ProviderError');
      } finally {
        clearTimeout(timeout);
      }
    }

    return NextResponse.json({ success: true, letter });
  } catch (error) {
    console.error('API /api/chat/letter error:', error instanceof Error ? error.name : 'RequestError');
    return NextResponse.json({ error: 'Gagal membuat surat pengantar dokter' }, { status: 500 });
  }
}
