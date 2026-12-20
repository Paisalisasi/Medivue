import type { DoctorLetterData } from '@/types/letter';
import type { TriageResult } from '@/types/triage';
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

export function createDoctorLetter({ messages, triageContext }: LetterRequestBody): DoctorLetterData {
  const mainSymptom = triageContext?.mainSymptom || 'Keluhan umum';
  const duration = triageContext?.duration || 'Belum dicatat';
  const severity = triageContext?.severity || 'Belum dicatat';
  const accompanyingSymptoms = (triageContext?.accompanyingSymptoms || [])
    .filter((symptom) => symptom !== 'Tidak ada keluhan lain');
  const urgency = getUrgencyMeta(triageContext?.urgencyLevel);
  const now = new Date();
  const documentId = `MV-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;

  const patientMessages = (messages || [])
    .filter((message) => message.role === 'user' && message.content.trim())
    .map((message) => `Pasien menyampaikan: ${message.content.trim()}`);

  return {
    documentId,
    generatedAt: now.toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' }),
    patientOverview: {
      mainSymptom, duration, severity, accompanyingSymptoms,
      urgencyLevel: urgency.level,
      urgencyLabel: urgency.label,
    },
    clinicalSummary: triageContext?.doctorSummary?.summary ||
      `Pasien melaporkan ${mainSymptom} dengan durasi ${duration} dan keparahan ${severity}. Kategori triase awal: ${urgency.label}.`,
    chatInsights: patientMessages.length ? patientMessages : ['Belum ada keluhan tambahan yang disampaikan dalam percakapan.'],
    dangerSignsToWatch: triageContext?.dangerSignsToWatch?.length
      ? triageContext.dangerSignsToWatch
      : ['Tanda bahaya spesifik belum tercatat.'],
    homeCareTried: ['Tindakan mandiri yang sudah dilakukan perlu dikonfirmasi kepada pasien.'],
    suggestedQuestionsForDoctor: triageContext?.doctorSummary?.threeQuestionsForDoctor?.length
      ? triageContext.doctorSummary.threeQuestionsForDoctor
      : ['Pemeriksaan apa yang diperlukan untuk keluhan ini?', 'Kapan perlu pemeriksaan lanjutan?', 'Apa langkah perawatan yang sesuai?'],
    doctorNoteClosing: 'Catatan mandiri pasien disusun dari informasi triase dan percakapan untuk membantu konsultasi dengan dokter.',
  };
}
