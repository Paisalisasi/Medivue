import { NextResponse } from 'next/server';
import { BpjsPreference, ChatStep } from '@/types/triage';
import { BPJS_OPTIONS, getBpjsGuidance } from '@/lib/bpjs';
import { checkRedFlags } from '@/lib/rules/redFlags';
import { getGeminiClient } from '@/lib/gemini/client';
import { GEMINI_FAST_THINKING, MAX_CHAT_HISTORY } from '@/lib/gemini/config';
import { parseModelJson, IncompleteModelResponse, withModelFallback } from '@/lib/gemini/models';
import { conversationWindow, hasInstructions, instructionLike, inScopeReply, REDIRECT, validIntake } from '@/lib/gemini/guard';
import { chatPolicy } from '@/lib/gemini/prompts';
import { checkAiAccess } from '@/lib/supabase/aiAccess';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatRequestBody {
  messages: ChatMessage[];
  tonePreference?: 'santai' | 'formal';
  detailPreference?: 'ringkas' | 'detail';
  triageContext?: {
    mainSymptom?: string;
    duration?: string;
    severity?: string;
    accompanyingSymptoms?: string[];
    urgencyLevel?: string;
    reasoning?: string;
    nextSteps?: string[];
    dangerSignsToWatch?: string[];
    bpjsPreference?: BpjsPreference;
  };
}

function chatResponse(body: BodyInit, provider: 'gemini' | 'fallback') {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
      'X-AI-Provider': provider,
    },
  });
}

/**
 * GET: Mengembalikan langkah onboarding triase awal
 */
export async function GET() {
  const steps: ChatStep[] = [
    {
      step: 1,
      id: 'main_symptom',
      question: 'Apa gejala atau keluhan utama yang paling Anda rasakan saat ini?',
      helperText: 'Ceritakan dengan kata-kata santai, atau pilih gejala umum di bawah.',
      quickOptions: ['Sakit Kepala', 'Demam', 'Batuk & Pilek', 'Nyeri Perut', 'Pusing / Kleyengan', 'Mual'],
      type: 'text',
    },
    {
      step: 2,
      id: 'duration',
      question: 'Sudah berapa lama gejala tersebut Anda rasakan?',
      helperText: 'Durasi membantu menentukan seberapa cepat langkah penanganan yang dibutuhkan.',
      quickOptions: ['Baru beberapa jam', '1 - 2 hari', '3 - 5 hari', 'Lebih dari 1 minggu'],
      type: 'options',
    },
    {
      step: 3,
      id: 'severity',
      question: 'Seberapa besar gejala ini mengganggu aktivitas sehari-hari Anda?',
      helperText: 'Pilih tingkat keparahan yang paling menggambarkan kondisi Anda saat ini.',
      quickOptions: [
        'Ringan (masih bisa beraktivitas biasa)',
        'Sedang (cukup mengganggu, butuh istirahat sesekali)',
        'Berat (sangat mengganggu, sulit beraktivitas)',
      ],
      type: 'options',
    },
    {
      step: 4,
      id: 'accompanying',
      question: 'Apakah ada gejala lain yang menyertai keluhan Anda?',
      helperText: 'Tuliskan gejala tambahan jika ada, atau pilih jika tidak ada.',
      quickOptions: ['Tidak ada gejala lain', 'Lemas / lesu', 'Nafsu makan turun', 'Nyeri otot / pegal', 'Sulit tidur'],
      type: 'text',
    },
    {
      step: 5,
      id: 'anxiety',
      question: 'Sebelum melihat hasil, seberapa cemas yang Anda rasakan terkait kondisi ini? (Skala 1 - 5)',
      helperText: '1 = Sangat tenang, 5 = Sangat cemas / overthinking.',
      quickOptions: ['1 - Tenang', '2 - Sedikit khawatir', '3 - Cukup cemas', '4 - Cemas tinggi', '5 - Sangat panik'],
      type: 'rating',
    },
    {
      step: 6,
      id: 'bpjs',
      question: 'Apakah kamu menggunakan BPJS Kesehatan?',
      helperText: 'Informasi ini membantu menyesuaikan rekomendasi akses layanan kesehatan.',
      quickOptions: BPJS_OPTIONS.map((option) => option.label),
      type: 'options',
    },
  ];

  return NextResponse.json({ success: true, steps });
}

/**
 * POST: Endpoint percakapan interaktif lanjutan dengan Medivue AI Companion
 */
export async function POST(request: Request) {
  try {
    const denied = await checkAiAccess(request);
    if (denied) return denied;
    const body: ChatRequestBody = await request.json().catch(() => null) ?? {};
    const { messages, triageContext } = body;

    if ((triageContext != null && !validIntake(triageContext)) || !Array.isArray(messages) || messages.length === 0 || messages.length > 40 || messages.some(message =>
      !message || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string' || message.content.length > 12000)) {
      return NextResponse.json(
        { error: 'Pesan percakapan tidak boleh kosong' },
        { status: 400 }
      );
    }

    const latestMessage = messages[messages.length - 1];
    const userPrompt = latestMessage.content?.trim();
    if (latestMessage.role !== 'user' || !userPrompt) {
      return NextResponse.json(
        { error: 'Pesan percakapan tidak boleh kosong' },
        { status: 400 }
      );
    }

    // Jawaban prosedur BPJS menggunakan informasi yang telah diverifikasi.
    // Tanda bahaya baru tetap memiliki prioritas di atas arahan administratif.
    const asksAboutBpjs = /\b(bpjs|jkn|kis|fktp)\b/i.test(userPrompt);
    const asksAboutAccess = /\b(faskes|puskesmas|rujukan)\b/i.test(userPrompt);
    const redFlag = checkRedFlags({ mainSymptom: userPrompt });
    if (redFlag.matchedRule) return chatResponse(redFlag.matchedRule.action, 'fallback');
    if (triageContext?.urgencyLevel === 'darurat' ||
      (triageContext?.mainSymptom && checkRedFlags({...triageContext,mainSymptom:triageContext.mainSymptom}).hasRedFlag) ||
      messages.slice(0,-1).some(m =>
      m.role === 'user' && checkRedFlags({mainSymptom:m.content}).hasRedFlag)) {
      return chatResponse('Segera ke IGD atau hubungi 119. Jangan menunggu balasan chat.', 'fallback');
    }
    if (instructionLike(userPrompt) || hasInstructions(triageContext)) return chatResponse(REDIRECT, 'fallback');
    if (asksAboutBpjs || (triageContext?.bpjsPreference === 'ya' && asksAboutAccess)) {
      const guidance = getBpjsGuidance(triageContext?.urgencyLevel);
      return chatResponse(guidance.join('\n\n'), 'fallback');
    }
    const history = conversationWindow(messages.slice(0,-1)
      .filter(m => m.content.trim() && !instructionLike(m.content))
      .map(({role,content}) => ({role,content})), MAX_CHAT_HISTORY);

    const apiKey = process.env.GEMINI_API_KEY;
    const isApiKeyConfigured = apiKey && apiKey !== 'your_gemini_api_key_here' && apiKey.length > 10;

    // 1. Jika API Key Gemini sudah terpasang, panggil Gemini API
    if (isApiKeyConfigured) {
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(22_000)]);
      try {
        const client = getGeminiClient();
        const {mainSymptom,duration,severity,accompanyingSymptoms,urgencyLevel,reasoning,
          nextSteps,dangerSignsToWatch,bpjsPreference} = triageContext ?? {};
        const contents = JSON.stringify({
          intake: {mainSymptom,duration,severity,accompanyingSymptoms,urgencyLevel,reasoning,
            nextSteps,dangerSignsToWatch,bpjsPreference},
          history, question: userPrompt,
        });
        // Check scope and the entire answer before sending any text to the browser.
        let attempts = 0;
        const parsed = await withModelFallback(signal, async (model, attempt) => {
          attempts++;
          const result = await client.models.generateContent({
            model, contents,
            config: {
              systemInstruction: chatPolicy(body.tonePreference, body.detailPreference), abortSignal: attempt,
              responseMimeType: 'application/json',
              responseSchema: {
                type: 'object',
                properties: {
                  scope: {type:'string',enum:['health','mixed','unrelated','blocked']},
                  answer: {type:'string'},
                },
                required:['scope','answer'],
              },
              temperature: 0.2, maxOutputTokens: attempts > 1 ? 3072 : 1800, thinkingConfig: GEMINI_FAST_THINKING,
            },
          });
          const data = parseModelJson(result);
          if (['health','mixed'].includes(data?.scope) && !data?.answer) throw new IncompleteModelResponse();
          return data;
        }, 7000);
        if (!['health','mixed'].includes(parsed?.scope) || !inScopeReply(parsed.answer)) {
          return chatResponse(REDIRECT, 'fallback');
        }
        return chatResponse(toPlainText(parsed.answer), 'gemini');
      } catch (geminiError) {
        console.warn('Balasan AI belum tersedia', geminiError instanceof Error ? geminiError.name : 'ProviderError');
        return NextResponse.json({ error: 'Balasan belum tersedia. Coba kirim ulang.' }, {
          status: 503,
        });
      }
    }

    return chatResponse('Layanan chat belum tersedia. Silakan coba lagi nanti.', 'fallback');
  } catch (error) {
    console.error('API /api/chat error:', error instanceof Error ? error.name : 'RequestError');
    return NextResponse.json(
      { error: 'Terjadi kesalahan sistem saat memproses chat' },
      { status: 500 }
    );
  }
}

function toPlainText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\*\*\*(.+?)\*\*\*/g, '$1')
    .replace(/___(.+?)___/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1$2')
    .replace(/(^|[^_])_([^_\n]+)_(?!_)/g, '$1$2')
    .replace(/\*{2,}/g, '')
    .replace(/^[ \t]*[-*][ \t]+/gm, '• ')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}
