/** Trợ lý AI & RAG Knowledge Base service — /api/ai/* */
import { createScopedClient } from './http/apiClient';

export interface AIStatusResponse {
  enabled: boolean;
  provider: string;
  providerConfigured: boolean;
  mode: 'live_gemini_rag' | 'rag_local_demo';
  approvedDocumentsCount: number;
  quota?: {
    isVip: boolean;
    usedToday: number;
    dailyLimit: number;
    remainingToday: number;
  } | null;
  notice: string;
}

export interface AIChatResponse {
  sessionId: string;
  userMessageId: number;
  aiMessageId: number;
  reply: string;
  sources: string[];
  mode: string;
  providerConfigured: boolean;
  quota: {
    isVip: boolean;
    usedToday: number;
    dailyLimit: number;
    remainingToday: number;
  };
}

const ai = createScopedClient('/api/ai');

export const aiApi = {
  status: () => ai.get<AIStatusResponse>('/status'),
  history: () => ai.get<{ items: any[]; quota: AIStatusResponse['quota'] }>('/history'),
  chat: (body: { message: string; sessionId?: string; questionId?: string; subjectId?: string }) =>
    ai.post<AIChatResponse>('/chat', body),
  feedback: (messageId: number, body: { helpful?: boolean; reportReason?: string }) =>
    ai.post<{ ok: boolean }>(`/messages/${messageId}/feedback`, body),
};
