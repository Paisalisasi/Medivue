import type { UrgencyLevel, SymptomPayload, TriageResult } from './triage';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface SessionHistoryItem {
  id: string;
  symptomName: string;
  duration?: string;
  urgencyLevel: UrgencyLevel;
  reasoning: string;
  createdAt: string;
  doctorSummary?: {
    summary: string;
    threeQuestionsForDoctor: string[];
  };
  formData?: SymptomPayload;
  result?: TriageResult;
  chat?: ChatMessage[];
  chatSync?: import('@/lib/supabase/records').ChatSync;
  localConflict?: ChatMessage[];
  chatClosed?: boolean;
}
