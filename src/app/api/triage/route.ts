import { NextResponse } from 'next/server';
import { SymptomPayload, TriageResult } from '@/types/triage';
import { checkRedFlags } from '@/lib/rules/redFlags';
import { validateAndEnforceSafety } from '@/lib/rules/safetyLayer';
import { getGeminiClient } from '@/lib/gemini/client';
import { GEMINI_FAST_THINKING } from '@/lib/gemini/config';
import { parseModelJson, IncompleteModelResponse, withModelFallback } from '@/lib/gemini/models';
import { MEDIVUE_SYSTEM_PROMPT, buildTriagePrompt } from '@/lib/gemini/prompts';
import { TRIAGE_JSON_SCHEMA } from '@/lib/gemini/schemas';
import { hasInstructions, INVALID_INTAKE, validIntake, unsafeOutput } from '@/lib/gemini/guard';
import { intakeSummary } from '@/lib/doctorLetter';
import { checkAiAccess } from '@/lib/supabase/aiAccess';

export async function POST(request: Request) {
  try {
    const denied = await checkAiAccess(request);
    if (denied) return denied;
    const payload: SymptomPayload = await request.json().catch(() => null);

    if (!validIntake(payload) || typeof payload?.mainSymptom !== 'string' || !payload.mainSymptom.trim() || payload.mainSymptom.length > 4000) {
      return NextResponse.json(
        { error: 'Gejala utama tidak boleh kosong' },
        { status: 400 }
      );
    }

    // 1. RULE-BASED RED FLAG CHECK (Deterministics Cut-off)
    const ruleCheck = checkRedFlags(payload);

    if (ruleCheck.hasRedFlag && ruleCheck.matchedRule) {
      const emergencyResponse: TriageResult = {
        urgencyLevel: 'darurat',
        isRedFlagTriggered: true,
        reasoning: 'Ada kemungkinan tanda bahaya. Cari pertolongan darurat sekarang.',
        commonCauses: ['Kondisi darurat yang membutuhkan penanganan medis segera'],
        dangerSignsToWatch: [
          'Sesak napas semakin berat',
          'Penurunan kesadaran atau pingsan',
          'Nyeri yang semakin meluas atau tak tertahankan',
        ],
        nextSteps: [
          ruleCheck.matchedRule.action,
          'Minta bantuan orang di sekitar untuk mendampingi atau mengantar.',
          'Bawa identitas diri (KTP/BPJS) jika memungkinkan.',
        ],
        doctorSummary: {
          summary: intakeSummary(payload),
          threeQuestionsForDoctor: [
            'Apakah kondisi ini memerlukan observasi rawat inap segera?',
            'Pemeriksaan penunjang (EKG/Lab/Rontgen) apa yang perlu segera dilakukan?',
            'Apa langkah pertolongan pertama selama di ruang observasi?',
          ],
        },
        calmSupport: {
          message:
            'Tarik napas perlahan. Anda mengambil langkah yang tepat dengan mencari tahu sekarang. Fokus utama sekarang adalah tiba di faskes terdekat dengan aman.',
          suggestBreathingExercise: false,
        },
        confidenceNotes: 'Terdeteksi otomatis via Rule-based Red Flag Engine.',
      };

      return NextResponse.json({ success: true, data: emergencyResponse }, { headers: { 'X-AI-Provider': 'rules' } });
    }

    if (hasInstructions(payload)) return NextResponse.json({error:INVALID_INTAKE}, {status:422});
    // 2. GEMINI AI TRIAGE (Dengan fallback graceful bila API key belum diset)
    let aiTriageResult: TriageResult;
    const apiKey = process.env.GEMINI_API_KEY;

    const configured = apiKey && apiKey !== 'your_gemini_api_key_here';
    if (!configured) {
      return NextResponse.json(
        { error: 'Analisis belum tersedia. Jawabanmu tetap tersimpan. Jika ada tanda bahaya, segera cari bantuan medis.' },
        { status: 503 }
      );
    } else {
      try {
        const client = getGeminiClient();
        const signal = AbortSignal.any([request.signal, AbortSignal.timeout(23_000)]);
        let truncated = false;
        const data = await withModelFallback(signal, async (model, attempt) => {
          const response = await client.models.generateContent({
            model,
            contents: [
              { role: 'user', parts: [{ text: buildTriagePrompt(payload) }] },
            ],
            config: {
              abortSignal: attempt,
              systemInstruction: MEDIVUE_SYSTEM_PROMPT,
              responseMimeType: 'application/json',
              responseSchema: TRIAGE_JSON_SCHEMA,
              temperature: 0.2, // Rendah untuk stabilitas & konsistensi medis
              maxOutputTokens: truncated ? 3072 : 1800,
              thinkingConfig: GEMINI_FAST_THINKING,
            },
          });
          if (response.candidates?.[0]?.finishReason === 'MAX_TOKENS') truncated = true;
          const parsed = parseModelJson(response);
          if (parsed?.isHealthComplaint === false) return null;
          if (parsed?.isHealthComplaint !== true) throw new IncompleteModelResponse();
          if (unsafeOutput(JSON.stringify(parsed))) throw new Error('Invalid triage output');
          delete parsed.isHealthComplaint;
          const list = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every(s => typeof s === 'string' && s.trim());
          if (!['darurat','segera','terjadwal','pantau_di_rumah'].includes(parsed?.urgencyLevel) ||
            typeof parsed.reasoning !== 'string' || !parsed.reasoning.trim() || !list(parsed.nextSteps) ||
            !Array.isArray(parsed.commonCauses) || (parsed.commonCauses.length && !list(parsed.commonCauses)) ||
            typeof parsed.calmSupport?.message !== 'string' || !parsed.calmSupport.message.trim() ||
            typeof parsed.calmSupport.suggestBreathingExercise !== 'boolean' ||
            !list(parsed.dangerSignsToWatch) || !list(parsed.doctorSummary?.threeQuestionsForDoctor) ||
            parsed.doctorSummary.threeQuestionsForDoctor.length !== 3) throw new IncompleteModelResponse();
          return parsed as TriageResult;
        }, 7300);
        if (!data) return NextResponse.json({error:INVALID_INTAKE}, {status:422});
        aiTriageResult = data;
      } catch (geminiError) {
        const status = typeof geminiError === 'object' && geminiError && 'status' in geminiError
          ? Number(geminiError.status) : 0;
        console.warn('Analisis AI belum tersedia', geminiError instanceof Error ? geminiError.name : 'ProviderError');
        const error = [400, 401, 403, 404].includes(status)
          ? 'Analisis belum tersedia. Layanan AI perlu diperiksa oleh pengelola. Jawabanmu masih di sini.'
          : status === 429
            ? 'Analisis belum tersedia karena batas penggunaan AI tercapai. Coba lagi nanti.'
            : 'Analisis belum selesai. Jawabanmu masih tersimpan. Coba analisis lagi.';
        return NextResponse.json(
          { error },
          { status: 503, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    // 3. SAFETY LAYER VALIDATION
    const finalResult = validateAndEnforceSafety(aiTriageResult, ruleCheck);

    finalResult.isRedFlagTriggered = finalResult.urgencyLevel === 'darurat';
    if (finalResult.isRedFlagTriggered) {
      finalResult.nextSteps = ['Segera ke IGD atau hubungi 119. Jangan menunggu balasan chat.'];
      finalResult.calmSupport = {message:'Minta bantuan orang di sekitar.',suggestBreathingExercise:false};
    }
    finalResult.doctorSummary.summary = intakeSummary(payload);
    return NextResponse.json({ success: true, data: finalResult }, {
      headers: { 'X-AI-Provider': 'gemini' },
    });
  } catch (error) {
    console.error('API /api/triage error:', error instanceof Error ? error.name : 'RequestError');
    return NextResponse.json(
      { error: 'Terjadi kesalahan dalam memproses triage' },
      { status: 500 }
    );
  }
}
