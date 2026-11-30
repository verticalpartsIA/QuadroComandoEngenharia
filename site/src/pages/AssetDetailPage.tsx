import { useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getAsset,
  getAssetWorkOrders,
  getAssetDocuments,
  getQrCodeUrl,
  reindexDocuments,
  uploadDocument,
} from '../api/assets';
import { createWorkOrder } from '../api/workOrders';
import type { WorkOrderStatus } from '../types';
import AvisoIndisponivel from '../components/AvisoIndisponivel';
import { ServidorIndisponivel } from '../api/indisponivel';

const STATUS_COLORS: Record<WorkOrderStatus, string> = {
  open: 'bg-amber-100 text-amber-800',
  in_progress: 'bg-blue-100 text-blue-800',
  completed: 'bg-emerald-100 text-emerald-800',
  closed: 'bg-slate-100 text-slate-600',
};

const STATUS_LABELS: Record<WorkOrderStatus, string> = {
  open: 'Aberta / Pendente',
  in_progress: 'Em Execução',
  completed: 'Concluída',
  closed: 'Encerrada',
};

export default function AssetDetailPage() {
  const { assetId = '' } = useParams<{ assetId: string }>();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'workorders' | 'documents'>('workorders');
  const [showWOForm, setShowWOForm] = useState(false);
  const [woForm, setWoForm] = useState({ wo_id: '', description: '' });
  const [woError, setWoError] = useState('');
  const [uploadDocType, setUploadDocType] = useState('electrical_drawing');
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: asset, isLoading } = useQuery({
    queryKey: ['asset', assetId],
    queryFn: () => getAsset(assetId),
    enabled: !!assetId,
  });

  const { data: workOrders = [], isError: ordensIndisponiveis } = useQuery({
    queryKey: ['asset-wos', assetId],
    queryFn: () => getAssetWorkOrders(assetId),
    enabled: !!assetId,
  });

  const { data: documents = [] } = useQuery({
    queryKey: ['asset-docs', assetId],
    queryFn: () => getAssetDocuments(assetId),
    enabled: !!assetId,
  });

  const uploadMutation = useMutation({
    mutationFn: (file: File) => uploadDocument(assetId, file, uploadDocType),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['asset-docs', assetId] });
      setUploadError('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    },
    onError: (e) => setUploadError(e instanceof ServidorIndisponivel ? e.message : 'Falha no upload. Verifique o arquivo PDF.'),
  });

  const createWOMutation = useMutation({
    mutationFn: () =>
      createWorkOrder({
        wo_id: woForm.wo_id,
        asset_id: asset!.id,
        description: woForm.description,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['asset-wos', assetId] });
      setShowWOForm(false);
      setWoForm({ wo_id: '', description: '' });
      setWoError('');
    },
    onError: (e) => setWoError(e instanceof ServidorIndisponivel ? e.message : 'Não foi possível criar a Ordem de Serviço'),
  });

  const reindexMutation = useMutation({
    mutationFn: () => reindexDocuments(assetId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['asset-docs', assetId] });
      setUploadError('');
    },
    onError: (e) => setUploadError(e instanceof ServidorIndisponivel ? e.message : 'Falha ao solicitar reindexação RAG.'),
  });

  if (isLoading) return <p className="p-8 text-center text-slate-500">Carregando dossiê do quadro…</p>;
  if (!asset) return <p className="p-8 text-center text-red-500">Quadro de comando não encontrado.</p>;

  return (
    <div className="p-4 max-w-5xl mx-auto">
      <Link to="/assets" className="text-blue-700 text-sm font-medium mb-3 inline-block">
        ← Voltar para Quadros / Ativos
      </Link>

      {/* Dossiê Header do Quadro */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded bg-blue-950 text-yellow-400 text-xs font-mono font-bold">
                {asset.asset_id}
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-medium">
                Monarch NICE3000new · KCB-B4A
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{asset.name}</h1>
            {asset.location && <p className="text-sm text-blue-900 font-medium mt-1">📍 {asset.location}</p>}
            {asset.description && <p className="text-sm text-slate-600 mt-2 leading-relaxed">{asset.description}</p>}
            {asset.plc_ip_address && (
              <p className="text-xs text-slate-400 mt-2 font-mono">
                Gateway Telemetria CAN/Modbus: {asset.plc_ip_address}
              </p>
            )}
          </div>
          <div className="flex-shrink-0 text-center bg-slate-50 border border-slate-200 rounded-xl p-3">
            <img
              src={getQrCodeUrl(assetId)}
              alt={`Etiqueta ${asset.asset_id}`}
              className="w-20 h-20 mx-auto object-contain"
            />
            <p className="text-[11px] font-mono font-semibold text-slate-700 mt-1">{asset.asset_id}</p>
            <p className="text-[10px] text-slate-400">QR Porta do Quadro</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-4">
        {(['workorders', 'documents'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === t
                ? 'bg-blue-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t === 'workorders'
              ? `Ordens de Serviço / CQ${ordensIndisponiveis ? '' : ` (${workOrders.length})`}`
              : `Documentos & Manuais RAG (${documents.length})`}
          </button>
        ))}
        <Link
          to="/diagnostico"
          className="px-4 py-2 rounded-lg text-sm font-medium bg-white border border-slate-200 text-blue-900 hover:bg-blue-50"
        >
          Ver Mapa KCB-B4A & Diagramas SVG →
        </Link>
      </div>

      {tab === 'workorders' && (
        <div>
          <div className="flex justify-end mb-3">
            <button
              onClick={() => setShowWOForm(!showWOForm)}
              className="bg-blue-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-800"
            >
              {showWOForm ? 'Cancelar' : '+ Nova Ordem de Serviço / CQ'}
            </button>
          </div>

          {showWOForm && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 mb-3 shadow-sm">
              {woError && <p className="text-red-600 text-sm mb-2">{woError}</p>}
              <div className="grid gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Código da OS / Relatório CQ (ex.: OS-CQ-2026-0110)
                  </label>
                  <input
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="OS-CQ-2026-0110"
                    value={woForm.wo_id}
                    onChange={(e) => setWoForm((f) => ({ ...f, wo_id: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Descrição (ex.: Teste de Bancada CQ, Falha Err35 no estudo de poço, Conferência KCB-B4A)
                  </label>
                  <textarea
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    rows={3}
                    value={woForm.description}
                    onChange={(e) => setWoForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </div>
              </div>
              <button
                onClick={() => createWOMutation.mutate()}
                disabled={createWOMutation.isPending || !woForm.wo_id}
                className="mt-3 bg-blue-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-50"
              >
                {createWOMutation.isPending ? 'Criando…' : 'Criar Ordem de Serviço'}
              </button>
            </div>
          )}

          <div className="space-y-2.5">
            {workOrders.map((wo) => (
              <Link
                key={wo.id}
                to={`/assets/${assetId}/work-orders/${wo.wo_id}`}
                className="flex items-center justify-between bg-white border border-slate-200 rounded-xl p-4 hover:border-blue-500 hover:shadow-sm transition-all"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-slate-900 text-sm">{wo.wo_id}</span>
                    <span className={`px-2.5 py-0.5 text-xs font-medium rounded-full ${STATUS_COLORS[wo.status]}`}>
                      {STATUS_LABELS[wo.status]}
                    </span>
                    {wo.five_whys_triggered && (
                      <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-red-100 text-red-700">
                        5 Porquês RCA Disponível
                      </span>
                    )}
                  </div>
                  {wo.description && <p className="text-xs text-slate-600">{wo.description}</p>}
                </div>
                <span className="text-slate-400 text-lg">›</span>
              </Link>
            ))}
            {ordensIndisponiveis && (
              <AvisoIndisponivel detalhe="As ordens de serviço não são consultadas nem registradas sem o servidor. Registre por outro meio." />
            )}
            {!ordensIndisponiveis && workOrders.length === 0 && (
              <p className="text-center text-slate-400 py-8">
                Nenhuma Ordem de Serviço registrada para este quadro.
              </p>
            )}
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 mb-4 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-800 mb-3">
              Anexar e Indexar Documento Técnico no Corpus RAG do Ativo
            </h3>
            {uploadError && <p className="text-red-600 text-xs mb-2">{uploadError}</p>}
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={uploadDocType}
                onChange={(e) => setUploadDocType(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="manual">Manual Técnico (NICE3000new / NICE900)</option>
                <option value="electrical_drawing">Esquema Elétrico (19060918-ZL / KCB-B4A)</option>
                <option value="work_instruction">POP ISO PCP / Livro Rev. 12</option>
                <option value="safety_document">Manual de Resgate / NR-10</option>
                <option value="other">Outro Documento</option>
              </select>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="flex-1 text-sm text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadMutation.mutate(file);
                }}
              />
              <button
                onClick={() => reindexMutation.mutate()}
                disabled={reindexMutation.isPending}
                className="border border-slate-300 text-slate-700 px-3 py-2 rounded-lg text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                {reindexMutation.isPending ? 'Reindexando…' : 'Reindexar RAG (UUID v5)'}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between bg-white border border-slate-200 rounded-xl p-4 shadow-sm"
              >
                <div>
                  <p className="font-medium text-sm text-slate-900">{doc.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    {doc.doc_type}
                    {doc.file_size_bytes ? ` · ${(doc.file_size_bytes / 1024).toFixed(0)} KB` : ''}
                    {doc.indexed_at ? ' · ✅ Indexado no RAG Parent-Child' : ' · Pendente'}
                  </p>
                </div>
                <span className="text-xs font-mono bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded">
                  Fonte Verificada
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
