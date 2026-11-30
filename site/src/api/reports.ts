import apiClient from './client';
import { doServidor } from './indisponivel';
import type { DashboardSummary, DowntimeReport } from '../types';

export function getDashboardSummary(): Promise<DashboardSummary> {
  return doServidor(() => apiClient.get<DashboardSummary>('/reports/summary'));
}

export function getDowntimeReport(days = 30): Promise<DowntimeReport> {
  return doServidor(() => apiClient.get<DowntimeReport>(`/reports/downtime?days=${days}`));
}
