import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { listAssets, createAsset } from '../api/assets';
import type { CreateAssetPayload } from '../types';

const EMPTY_FORM: CreateAssetPayload = {
  asset_id: '',
  name: '',
  location: '',
  description: '',
  plc_ip_address: '',
};

export default function AssetsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<CreateAssetPayload>(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const { data: assets = [], isLoading, error } = useQuery({
    queryKey: ['assets'],
    queryFn: listAssets,
  });

  const mutation = useMutation({
    mutationFn: createAsset,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      setShowForm(false);
      setForm(EMPTY_FORM);
      setFormError('');
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Falha ao cadastrar quadro de comando';
      setFormError(msg);
    },
  });

  const filtered = assets.filter(
    (a) =>
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      (a.location ?? '').toLowerCase().includes(search.toLowerCase()) ||
      a.asset_id.toLowerCase().includes(search.toLowerCase()) ||
      (a.description ?? '').toLowerCase().includes(search.toLowerCase()),
  );

  const statusBadge = (active: boolean) =>
    active ? (
      <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-emerald-100 text-emerald-800">
        Operacional / Ativo
      </span>
    ) : (
      <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-red-100 text-red-800">
        Inativo
      </span>
    );

  return (
    <div className="p-4 max-w-5xl mx-auto">
      {/* Banner executivo com atalhos */}
      <div className="bg-blue-950 text-white rounded-2xl p-5 mb-5 shadow-md border-l-4 border-yellow-400 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-yellow-400">
            Monarch NICE3000new · Placa Interface MCTC-KCB-B4A · BST Inovance
          </span>
          <h1 className="text-xl sm:text-2xl font-bold mt-1">
            Quadros de Comando, Elevadores & Dossiês de Comissionamento
          </h1>
          <p className="text-xs sm:text-sm text-blue-200 mt-1">
            Selecione um quadro para abrir Ordens de Serviço/CQ, Documentação Auditada, Assistente IA RAG e Análise 5 Porquês.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/diagnostico"
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-yellow-400 text-slate-950 hover:bg-yellow-300"
          >
            Tabela Err02–Err69 & Bornes KCB
          </Link>
          <Link
            to="/configurador"
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-800 text-white hover:bg-blue-700"
          >
            Calcular Fiação Passadiço
          </Link>
        </div>
      </div>

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-slate-900">
          Quadros Cadastrados ({filtered.length})
        </h2>
        <button
          onClick={() => setShowForm(!showForm)}
          className="bg-blue-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-800"
        >
          {showForm ? 'Cancelar' : '+ Novo Quadro / Ativo'}
        </button>
      </div>

      {showForm && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 mb-4 shadow-sm">
          <h3 className="text-base font-semibold mb-3 text-slate-900">
            Cadastrar Novo Quadro de Comando / Pedido QC
          </h3>
          {formError && <p className="text-red-600 text-sm mb-2">{formError}</p>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {([
              ['asset_id', 'Código do Quadro / SKU (ex.: VPEL-710A ou QC-2026-0019)', 'text'],
              ['name', 'Nome / Modelo (ex.: Quadro NICE3000new 7,5kW/380V MRL)', 'text'],
              ['location', 'Local / Obra / Bancada PCP', 'text'],
              ['description', 'Especificação Técnica (Inversor, Placas, Portas, Encoder)', 'text'],
              ['plc_ip_address', 'IP Gateway / Telemetria CAN-Modbus', 'text'],
            ] as [keyof CreateAssetPayload, string, string][]).map(([field, label]) => (
              <div key={field}>
                <label className="block text-xs text-slate-500 mb-1">{label}</label>
                <input
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  value={(form[field] as string) ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, [field]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          <button
            onClick={() => mutation.mutate(form)}
            disabled={mutation.isPending || !form.asset_id || !form.name}
            className="mt-3 bg-blue-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-50"
          >
            {mutation.isPending ? 'Salvando…' : 'Salvar Quadro de Comando'}
          </button>
        </div>
      )}

      <input
        type="text"
        placeholder="Pesquisar por código (VPEL-701A, QC-2026-0014), obra, kW/V ou componente (KCB-B4A, ERB-A1)…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm mb-4 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
      />

      {isLoading && (
        <p className="text-slate-500 text-sm text-center py-8">Carregando quadros de comando…</p>
      )}
      {error && (
        <p className="text-red-600 text-sm text-center py-4">
          Falha ao carregar lista de quadros.
        </p>
      )}

      <div className="space-y-3">
        {filtered.map((asset) => (
          <Link
            key={asset.id}
            to={`/assets/${asset.asset_id}`}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4 hover:border-blue-500 hover:shadow-md transition-all"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded bg-blue-950 text-yellow-400 text-xs font-mono font-bold">
                  {asset.asset_id}
                </span>
                <span className="font-semibold text-slate-900">{asset.name}</span>
              </div>
              {asset.location && (
                <p className="text-xs font-medium text-blue-800">📍 {asset.location}</p>
              )}
              {asset.description && (
                <p className="text-xs text-slate-600 leading-relaxed">{asset.description}</p>
              )}
            </div>
            <div className="flex items-center gap-2 self-end sm:self-center whitespace-nowrap">
              {statusBadge(asset.is_active)}
              <span className="text-slate-400 text-lg">›</span>
            </div>
          </Link>
        ))}
        {!isLoading && filtered.length === 0 && (
          <p className="text-center text-slate-400 py-12">Nenhum quadro encontrado para o filtro informado.</p>
        )}
      </div>
    </div>
  );
}
