import { chatEmergency, checkRedFlags } from '@/lib/rules/redFlags';
import type { DoctorLetterData } from '@/types/letter';
import type { TriageResult } from '@/types/triage';
import { instructionLike, isCorrection } from './gemini/guard';
import { getUrgencyMeta } from '@/lib/urgency';

export interface LetterRequestBody {
  messages: { role: 'user' | 'assistant'; content: string }[];
  triageContext?: {
    mainSymptom?: string;
    duration?: string;
    severity?: string;
    accompanyingSymptoms?: string[];
    urgencyLevel?: string;
    reasoning?: string;
    dangerSignsToWatch?: string[];
    doctorSummary?: TriageResult['doctorSummary'];
  };
}

// Use the original answers for the factual section, including when AI is unavailable.
export function intakeSummary(input: NonNullable<LetterRequestBody['triageContext']>) {
  const symptoms = input.accompanyingSymptoms?.filter(s => s !== 'Tidak ada keluhan lain');
  return [
    'Keluhan yang dilaporkan pasien: ' + input.mainSymptom + '.',
    input.duration && 'Durasi: ' + input.duration + '.',
    input.severity && 'Tingkat keluhan: ' + input.severity + '.',
    symptoms?.length ? 'Gejala penyerta: ' + symptoms.join(', ') + '.' :
      input.accompanyingSymptoms?.includes('Tidak ada keluhan lain') && 'Saat check-in, pasien tidak melaporkan keluhan lain.',
  ].filter(Boolean).join(' ');
}

export function createDoctorLetter({ messages, triageContext }: LetterRequestBody): DoctorLetterData {
  const mainSymptom = triageContext?.mainSymptom || 'Keluhan umum';
  const duration = triageContext?.duration || 'Belum dicatat';
  const severity = triageContext?.severity || 'Belum dicatat';
  const accompanyingSymptoms = (triageContext?.accompanyingSymptoms || [])
    .filter((symptom) => symptom !== 'Tidak ada keluhan lain');
  const chatFlag = chatEmergency(messages);
  const emergency = checkRedFlags({mainSymptom, duration, severity, accompanyingSymptoms}).hasRedFlag || chatFlag;
  const urgency = getUrgencyMeta(emergency ? 'darurat' : triageContext?.urgencyLevel);
  const now = new Date();
  const documentId = 'MV-' + crypto.randomUUID();

  const patientMessages = (messages || []).filter(m => m.role === 'user' && m.content.trim() && !instructionLike(m.content));
  const hasCorrection = patientMessages.some(m => isCorrection(m.content));

  return {
    documentId,
    generatedAt: now.toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' }),
    patientOverview: {
      mainSymptom, duration, severity, accompanyingSymptoms,
      urgencyLevel: urgency.level,
      urgencyLabel: urgency.label,
    },
    clinicalSummary: (chatFlag ? 'Peringatan darurat dipicu oleh pesan pasien. Konfirmasi gejala terbaru. ' : '') + (hasCorrection ? 'Data awal sebelum koreksi pasien. Lihat bagian II. ' : '') + intakeSummary({ ...triageContext, mainSymptom }),
    chatInsights: hasCorrection ? ['Ada koreksi di percakapan. Konfirmasi kembali jawaban awal dengan pasien.'] : patientMessages.length ? ['Percakapan belum dirangkum. Konfirmasi perkembangan keluhan dengan pasien.'] : ['Belum ada keluhan tambahan yang disampaikan dalam percakapan.'],
    dangerSignsToWatch: triageContext?.dangerSignsToWatch?.length
      ? triageContext.dangerSignsToWatch
      : ['Tanda bahaya spesifik belum tercatat.'],
    homeCareTried: ['Tindakan mandiri yang sudah dilakukan perlu dikonfirmasi kepada pasien.'],
    suggestedQuestionsForDoctor: ['Pemeriksaan apa yang diperlukan untuk keluhan ini?', 'Kapan perlu pemeriksaan lanjutan?', 'Apa langkah perawatan yang sesuai?'],
    doctorNoteClosing: 'Catatan mandiri pasien disusun dari informasi triase dan percakapan untuk membantu konsultasi dengan dokter.',
  };
}

// Require an explicit first-person completed action, even when the model selected it.
export function confirmedCare(text: string) {
  const normalized = text.toLowerCase().trim();
  return /^(?:saya|aku|gue|gua)\s+(?:sudah|udah|telah|sempat)\s+(?:minum|makan|mengonsumsi|konsumsi|beristirahat|istirahat|berbaring|kompres|mengompres|mandi|tidur|menggunakan|mencoba|melakukan)\b/.test(normalized)
    && !/\?|\b(?:jika|kalau|akan|mungkin|apakah|berencana|belum jadi|batal|katanya|ibu|ayah|anak|teman|suami|istri)\b/.test(normalized);
}
