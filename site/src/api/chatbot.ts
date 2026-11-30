import apiClient from './client';
import { doServidor } from './indisponivel';
import type { ChatCitation, ChatMessage, FiveWhys } from '../types';

type Resposta = { message: string; model: string; citations: ChatCitation[] };

export function sendChat(workOrderId: number, messages: ChatMessage[]): Promise<Resposta> {
  return doServidor(() => apiClient.post<Resposta>('/chatbot/chat', { work_order_id: workOrderId, messages }));
}

export function refineCorrectiveAction(
  workOrderId: number,
  corrective_action: string,
): Promise<{ refined: string; model: string }> {
  return doServidor(() =>
    apiClient.post<{ refined: string; model: string }>('/chatbot/refine-corrective-action', {
      work_order_id: workOrderId,
      corrective_action,
    }),
  );
}

export function getFiveWhys(woId: string): Promise<FiveWhys> {
  return doServidor(() => apiClient.get<FiveWhys>(`/chatbot/five-whys/${woId}`));
}

export async function triggerFiveWhys(woId: string): Promise<void> {
  await doServidor(() => apiClient.post(`/chatbot/five-whys/${woId}/trigger`));
}
