import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getDashboardSummary, getDowntimeReport } from '../api/reports';
import AvisoIndisponivel from '../components/AvisoIndisponivel';

const DAY_OPTIONS = [7, 30, 90];

function fmtMinutes(value: number) {
  if (value < 60) return `${value} min`;
  const hours = (value / 60).toFixed(1);
  return `${hours} h`;
}

export default function ReportsPage() {
  const [days, setDays] = useState(30);

  const { data: summary, isLoading: summaryLoading, isError: resumoFalhou } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: getDashboardSummary,
  });

  const { data: downtime, isLoading: downtimeLoading, isError: paradaFalhou } = useQuery({
    queryKey: ['downtime-report', days],
    queryFn: () => getDowntimeReport(days),
  });

  const cards = summary
    ? [
        { label: 'Quadros / Ativos Monitorados', value: summary.asset_count, tone: 'bg-blue-950 text-white border-b-4 border-yellow-400' },
        { label: 'Documentos & Diagramas RAG', value: summary.document_count, tone: 'bg-white text-slate-900 border border-slate-200' },
        { label: 'Ordens de Serviço Abertas', value: summary.open_work_orders, tone: 'bg-amber-50 text-amber-900 border border-amber-200' },
        { label: 'Em Execução (Bancada / Campo)', value: summary.in_progress_work_orders, tone: 'bg-sky-50 text-sky-900 border border-sky-200' },
        { label: 'Eventos NICE3000new (24h)', value: summary.plc_events_24h, tone: 'bg-rose-50 text-rose-900 border border-rose-200' },
        { label: 'Análises 5 Porquês Prontas', value: summary.five_whys_ready, tone: 'bg-emerald-50 text-emerald-900 border border-emerald-200' },
      ]
    : [];

  if (resumoFalhou || paradaFalhou) {
    return (
      <div className="p-4 max-w-6xl mx-auto">
        <h1 className="text-2xl font-bold text-slate-900 mb-4">Relatórios</h1>
        <AvisoIndisponivel detalhe="Os indicadores vêm do servidor. Nenhum número é mostrado sem ele." />
      </div>
    );
  }

  return (
    <div className="p-4 max-w-6xl mx-auto">
      <div className="flex flex-col gap-2 mb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Relatórios Operacionais, Comissionamento CQ & RCA (5 Porquês)
          </h1>
          <p className="text-sm text-slate-500">
            Visão consolidada de disponibilidade de quadros Monarch NICE3000new, tempo de atendimento e cobertura de diagnóstico.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-slate-500">Janela</span>
          {DAY_OPTIONS.map((option) => (
            <button
              key={option}
              onClick={() => setDays(option)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                days === option
                  ? 'bg-blue-950 text-white'
                  : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              {option} dias
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 mb-6 sm:grid-cols-2 xl:grid-cols-3">
        {summaryLoading &&
          Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-28 rounded-2xl bg-slate-200 animate-pulse" />
          ))}
        {!summaryLoading &&
          cards.map((card) => (
            <div key={card.label} className={`rounded-2xl p-5 shadow-sm ${card.tone}`}>
              <p className="text-sm opacity-80">{card.label}</p>
              <p className="text-3xl font-bold mt-3 font-mono">{card.value}</p>
            </div>
          ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-lg font-semibold text-slate-900">
              Tempo de Atendimento / Parada por Quadro de Comando
            </h2>
            <p className="text-sm text-slate-500">
              Ordenado pelo tempo acumulado de comissionamento/intervenção na janela selecionada.
            </p>
          </div>

          {downtimeLoading && <p className="p-5 text-sm text-slate-500">Carregando indicadores…</p>}
          {!downtimeLoading && downtime && downtime.rows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="text-left px-5 py-3 font-medium">Quadro / Ativo</th>
                    <th className="text-left px-5 py-3 font-medium">Ordens de Serviço</th>
                    <th className="text-left px-5 py-3 font-medium">Tempo Total</th>
                    <th className="text-left px-5 py-3 font-medium">5 Porquês RCA</th>
                  </tr>
                </thead>
                <tbody>
                  {downtime.rows.map((row) => (
                    <tr key={row.asset_id} className="border-t border-slate-100">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">{row.asset_name}</div>
                        <div className="text-xs text-blue-900 font-mono font-bold">{row.asset_id}</div>
                      </td>
                      <td className="px-5 py-3 text-slate-700 font-mono">{row.work_order_count}</td>
                      <td className="px-5 py-3 text-slate-700 font-mono">{fmtMinutes(row.total_downtime_minutes)}</td>
                      <td className="px-5 py-3 text-slate-700 font-mono">{row.five_whys_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-blue-950 text-white rounded-2xl shadow-sm p-5 border-t-4 border-yellow-400">
          <h2 className="text-lg font-semibold text-yellow-400">Resumo Executivo VerticalParts</h2>
          <div className="mt-4 space-y-4 text-sm text-blue-100">
            <div>
              <p className="text-blue-300 uppercase tracking-wide text-xs">Janela Selecionada</p>
              <p className="mt-1">{days} dias de operação (Bancada PCP & Campo)</p>
            </div>
            <div>
              <p className="text-blue-300 uppercase tracking-wide text-xs">Tempo Total Registrado</p>
              <p className="mt-1 text-2xl font-bold text-white font-mono">
                {downtime ? fmtMinutes(downtime.total_downtime_minutes) : '—'}
              </p>
            </div>
            <div>
              <p className="text-blue-300 uppercase tracking-wide text-xs">OS Concluídas (7d)</p>
              <p className="mt-1 text-xl font-semibold text-white font-mono">
                {summary?.completed_work_orders_7d ?? '—'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
