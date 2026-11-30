import apiClient from './client';
import { doServidor } from './indisponivel';
import type { WorkOrder, CreateWorkOrderPayload } from '../types';

export interface ListWorkOrdersParams {
  asset_id?: number;
  status?: string;
  assigned_user_id?: number;
  skip?: number;
  limit?: number;
}

export function listWorkOrders(params?: ListWorkOrdersParams): Promise<WorkOrder[]> {
  return doServidor(() => apiClient.get<WorkOrder[]>('/work-orders/', { params }));
}

export function getWorkOrder(woId: number | string): Promise<WorkOrder> {
  return doServidor(() => apiClient.get<WorkOrder>(`/work-orders/${woId}`));
}

export function createWorkOrder(data: CreateWorkOrderPayload): Promise<WorkOrder> {
  return doServidor(() => apiClient.post<WorkOrder>('/work-orders/', data));
}

export function signOn(woId: number | string, payload?: Record<string, unknown>): Promise<WorkOrder> {
  return doServidor(() => apiClient.post<WorkOrder>(`/work-orders/${woId}/sign-on`, payload ?? {}));
}

export function signOff(woId: number | string, payload: { corrective_action: string }): Promise<WorkOrder> {
  return doServidor(() => apiClient.post<WorkOrder>(`/work-orders/${woId}/sign-off`, payload));
}

export function submitCorrectiveAction(woId: number | string, corrective_action: string): Promise<WorkOrder> {
  return doServidor(() =>
    apiClient.post<WorkOrder>(`/work-orders/${woId}/corrective-action`, { corrective_action }),
  );
}
