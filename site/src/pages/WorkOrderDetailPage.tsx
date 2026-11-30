import { useState, useRef, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getWorkOrder, signOn, signOff, submitCorrectiveAction } from '../api/workOrders';
import { sendChat, refineCorrectiveAction, getFiveWhys, triggerFiveWhys } from '../api/chatbot';
import type { WorkOrderStatus, ChatMessage } from '../types';
import AvisoIndisponivel from '../components/AvisoIndisponivel';
import { ServidorIndisponivel } from '../api/indisponivel';

const STATUS_COLORS: Record<WorkOrderStatus, string> = {
  open: 'bg-amber-100 text-amber-800',
  in_progress: 'bg-blue-100 text-blue-800',
  completed: 'bg-emerald-100 text-emerald-800',
  closed: 'bg-slate-100 text-slate-600',
};

const STATUS_LABELS: Record<WorkOrderStatus, string> = {
  open: 'Aberta',
  in_progress: 'Em Atendimento',
  completed: 'Concluída',
  closed: 'Encerrada',
};

function fmtDate(s: string | null) {
  if (!s) return '—';
  return new Date(s).toLocaleString('pt-BR');
}

export default function WorkOrderDetailPage() {
  const { assetId = '', woId = '' } = useParams<{ assetId: string; woId: string }>();
  const queryClient = useQueryClient();
  const [corrective, setCorrective] = useState('');
  const [actionError, setActionError] = useState('');

  const [tab, setTab] = useState<'actions' | 'ai' | 'fivewhys'>('actions');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatError, setChatError] = useState('');
  const [refineError, setRefineError] = useState('');
  const chatBottomRef = useRef<HTMLDivElement>(null);

  const { data: wo, isLoading, error: erroDaOrdem } = useQuery({
    queryKey: ['work-order', woId],
    queryFn: () => getWorkOrder(woId),
    enabled: !!woId,
  });

  const { data: fiveWhys, refetch: refetchFiveWhys } = useQuery({
    queryKey: ['five-whys', woId],
    queryFn: () => getFiveWhys(woId),
    enabled: tab === 'fivewhys' && !!woId,
    retry: false,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['work-order', woId] });

  function apiErrMsg(err: unknown, fallback: string): string {
    if (err && typeof err === 'object' && 'response' in err) {
      const r = (err as { response?: { data?: { detail?: string } } }).response;
      if (r?.data?.detail) return r.data.detail;
    }
    return fallback;
  }

  const signOnMutation = useMutation({
    mutationFn: () => signOn(woId),
    onSuccess: invalidate,
    onError: (err) => setActionError(apiErrMsg(err, 'Falha ao iniciar atendimento (Sign-On)')),
  });

  const signOffMutation = useMutation({
    mutationFn: () => signOff(woId, { corrective_action: corrective }),
    onSuccess: invalidate,
    onError: (err) => setActionError(apiErrMsg(err, 'Falha ao encerrar atendimento (Sign-Off)')),
  });

  const correctiveMutation = useMutation({
    mutationFn: () => submitCorrectiveAction(woId, corrective),
    onSuccess: () => {
      invalidate();
      setActionError('');
    },
    onError: (err) => setActionError(apiErrMsg(err, 'Falha ao salvar laudo de ação corretiva')),
  });

  const chatMutation = useMutation({
    mutationFn: (msgs: ChatMessage[]) => sendChat(wo!.id, msgs),
    onSuccess: (data) => {
      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.message, citations: data.citations },
      ]);
      setChatError('');
    },
    onError: (e) => setChatError(e instanceof ServidorIndisponivel ? e.message : 'Falha ao consultar Assistente IA RAG.'),
  });

  const refineMutation = useMutation({
    mutationFn: () => refineCorrectiveAction(wo!.id, corrective || wo?.corrective_action_raw || ''),
    onSuccess: (data) => {
      setCorrective(data.refined);
      invalidate();
      setRefineError('');
    },
    onError: (e) => setRefineError(e instanceof ServidorIndisponivel ? e.message : 'Falha ao refinar laudo com IA.'),
  });

  const triggerFWMutation = useMutation({
    mutationFn: () => triggerFiveWhys(woId),
    onSuccess: () => setTimeout(() => refetchFiveWhys(), 500),
  });

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  function handleSendChat(customPrompt?: string) {
    const text = (customPrompt ?? chatInput).trim();
    if (!text || !wo) return;
    const newMsg: ChatMessage = { role: 'user', content: text };
    const updatedMsgs = [...chatMessages, newMsg];
    setChatMessages(updatedMsgs);
    setChatInput('');
    chatMutation.mutate(updatedMsgs);
  }

  if (isLoading) return <p className="p-8 text-center text-slate-500">Carregando Ordem de Serviço…</p>;
  if (!wo && erroDaOrdem instanceof ServidorIndisponivel)
    return (
      <div className="p-4 max-w-3xl mx-auto">
        <AvisoIndisponivel detalhe="Ordem de serviço, laudo, assistente e 5 Porquês dependem do servidor. Nada é gravado ou gerado sem ele." />
      </div>
    );
  if (!wo) return <p className="p-8 text-center text-red-500">Ordem de Serviço não encontrada.</p>;

  const canSignOn = wo.status === 'open' && !wo.sign_on_at;
  const canSignOff = wo.status === 'in_progress' && wo.sign_on_at && !wo.sign_off_at;

  return (
    <div className="p-4 max-w-4xl mx-auto">
      <Link to={`/assets/${assetId}`} className="text-blue-700 text-sm font-medium mb-3 inline-block">
        ← Voltar ao Quadro {assetId}
      </Link>

      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <h1 className="text-xl font-bold font-mono text-slate-900">{wo.wo_id}</h1>
          <span className={`px-2.5 py-0.5 text-xs font-medium rounded-full ${STATUS_COLORS[wo.status]}`}>
            {STATUS_LABELS[wo.status]}
          </span>
          {wo.five_whys_triggered && (
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-red-100 text-red-700">
              5 Porquês RCA
            </span>
          )}
        </div>
        {wo.description && <p className="text-sm text-slate-700 leading-relaxed">{wo.description}</p>}
      </div>

      {/* Timeline */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-4 shadow-sm">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
          Rastreabilidade Temporal (Sign-On / Sign-Off / Downtime)
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          <div>
            <p className="text-xs text-slate-400">Início Atendimento (Sign-On)</p>
            <p className="text-slate-800 font-medium">{fmtDate(wo.sign_on_at)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Conclusão (Sign-Off)</p>
            <p className="text-slate-800 font-medium">{fmtDate(wo.sign_off_at)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Tempo de Parada (Downtime)</p>
            <p className="text-slate-800 font-bold">
              {wo.downtime_minutes != null ? `${wo.downtime_minutes} min` : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Abertura da OS</p>
            <p className="text-slate-800 font-medium">{fmtDate(wo.created_at)}</p>
          </div>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex flex-wrap gap-2 mb-4">
        {([
          ['actions', '1. Execução & Laudo Técnico'],
          ['ai', '2. Assistente IA RAG (NICE3000new)'],
          ['fivewhys', '3. Análise de Causa Raiz (5 Porquês)'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === key
                ? 'bg-blue-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ABA 1: AÇÕES & LAUDO */}
      {tab === 'actions' && (
        <div>
          {actionError && <p className="text-red-600 text-sm mb-3 px-1">{actionError}</p>}

          {canSignOn && (
            <button
              onClick={() => {
                setActionError('');
                signOnMutation.mutate();
              }}
              disabled={signOnMutation.isPending}
              className="w-full bg-blue-900 text-white py-3 rounded-xl font-semibold hover:bg-blue-800 disabled:opacity-50 mb-4"
            >
              {signOnMutation.isPending ? 'Registrando Sign-On…' : 'Iniciar Atendimento Técnico (Sign-On)'}
            </button>
          )}

          {(canSignOff || wo.status === 'in_progress') && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 mb-4 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-800 mb-2">
                Registro de Intervenção e Ação Corretiva (Bancada CQ / Campo)
              </h2>
              <textarea
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mb-2"
                rows={4}
                placeholder="Descreva os bornes verificados na KCB-B4A, código ErrNN tratado e ajustes realizados…"
                value={corrective || wo.corrective_action_raw || ''}
                onChange={(e) => setCorrective(e.target.value)}
              />
              {refineError && <p className="text-red-600 text-xs mb-2">{refineError}</p>}
              <div className="flex gap-2 flex-wrap">
                {canSignOff && (
                  <button
                    onClick={() => {
                      setActionError('');
                      signOffMutation.mutate();
                    }}
                    disabled={signOffMutation.isPending}
                    className="flex-1 bg-emerald-700 text-white py-2.5 rounded-xl font-semibold hover:bg-emerald-600 disabled:opacity-50 text-sm"
                  >
                    {signOffMutation.isPending ? 'Concluindo…' : 'Sign-Off & Concluir OS'}
                  </button>
                )}
                <button
                  onClick={() => {
                    setActionError('');
                    correctiveMutation.mutate();
                  }}
                  disabled={correctiveMutation.isPending || !corrective}
                  className="flex-1 border border-slate-300 text-slate-700 py-2.5 rounded-xl font-medium hover:bg-slate-50 disabled:opacity-50 text-sm"
                >
                  Salvar Anotações
                </button>
                <button
                  onClick={() => refineMutation.mutate()}
                  disabled={refineMutation.isPending || !(corrective || wo.corrective_action_raw)}
                  className="flex-1 border border-blue-300 text-blue-800 bg-blue-50/50 py-2.5 rounded-xl font-semibold hover:bg-blue-100 disabled:opacity-50 text-sm"
                >
                  {refineMutation.isPending ? 'Refinando com IA…' : '✨ Refinar Laudo com IA'}
                </button>
              </div>
            </div>
          )}

          {(wo.corrective_action_raw || wo.corrective_action_refined) && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
              {wo.corrective_action_raw && (
                <div>
                  <h3 className="text-xs font-bold uppercase text-slate-500 mb-1">
                    Anotação Original do Técnico
                  </h3>
                  <p className="text-sm text-slate-700 whitespace-pre-wrap">{wo.corrective_action_raw}</p>
                </div>
              )}
              {wo.corrective_action_refined && (
                <div className="bg-blue-50/60 border border-blue-100 rounded-lg p-3">
                  <h3 className="text-xs font-bold uppercase text-blue-900 mb-1">
                    Laudo Técnico Padronizado por IA (Rastreável ao Esquema & Manual)
                  </h3>
                  <p className="text-sm text-slate-800 whitespace-pre-wrap">{wo.corrective_action_refined}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ABA 2: ASSISTENTE IA RAG */}
      {tab === 'ai' && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm flex flex-col" style={{ height: '65vh' }}>
          <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-500 mr-1">Perguntas rápidas:</span>
            {[
              'Como diagnosticar Err35 no estudo de poço?',
              'O que significa E22-101 / Err22 e bornes X1, X2, X3?',
              'Qual a função dos bornes X18 e X22 na placa KCB-B4A?',
              'Como tratar Err41 na cadeia de segurança 110 VCA?',
            ].map((prompt) => (
              <button
                key={prompt}
                onClick={() => handleSendChat(prompt)}
                className="text-xs bg-white border border-slate-300 text-blue-900 px-2.5 py-1 rounded-full hover:bg-blue-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {chatMessages.length === 0 && (
              <p className="text-center text-slate-400 text-sm pt-8">
                Pergunte ao Assistente Técnico IA sobre códigos Err02–Err69, bornes X1–X22 da placa MCTC-KCB-B4A, autossintonia do motor ou estudo de poço. Todas as respostas incluem citação de fonte e página.
              </p>
            )}
            {chatMessages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-xl rounded-xl px-4 py-3 text-sm whitespace-pre-wrap ${msg.role === 'user'
                      ? 'bg-blue-900 text-white rounded-br-none'
                      : 'bg-slate-100 text-slate-800 rounded-bl-none border border-slate-200'
                    }`}
                >
                  {msg.content}
                  {msg.role === 'assistant' && msg.citations && msg.citations.length > 0 && (
                    <div className="mt-3 pt-2 border-t border-slate-300 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                        Fontes Verificadas (Parent-Child RAG)
                      </p>
                      {msg.citations.map((citation, index) => (
                        <div
                          key={`${citation.kind}-${citation.title}-${index}`}
                          className="text-[11px] text-slate-700 font-mono"
                        >
                          <span className="font-semibold text-blue-900">{citation.title}</span>
                          <span> · {citation.detail}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {chatMutation.isPending && (
              <div className="flex justify-start">
                <div className="bg-slate-100 text-slate-500 rounded-xl px-3 py-2 text-sm">
                  Consultando Manual NICE3000new (368 págs.) e Esquema 19060918-ZL…
                </div>
              </div>
            )}
            <div ref={chatBottomRef} />
          </div>

          {chatError && <p className="text-red-600 text-xs px-4 pb-1">{chatError}</p>}
          <div className="border-t border-slate-200 p-3 flex gap-2">
            <input
              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Pergunte sobre Err02..Err69, bornes X1..X22, KCB-B4A, ERB-A1…"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendChat();
                }
              }}
              disabled={chatMutation.isPending}
            />
            <button
              onClick={() => handleSendChat()}
              disabled={chatMutation.isPending || !chatInput.trim()}
              className="bg-blue-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-50"
            >
              Enviar
            </button>
          </div>
        </div>
      )}

      {/* ABA 3: 5 PORQUÊS RCA */}
      {tab === 'fivewhys' && (
        <div>
          {!fiveWhys && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-center shadow-sm">
              <p className="text-slate-600 text-sm mb-4">
                {wo.five_whys_triggered
                  ? 'A análise de causa raiz (5 Porquês) foi acionada para esta Ordem de Serviço.'
                  : 'Análise 5 Porquês ainda não gerada. Acionada automaticamente quando o tempo de parada excede 120 minutos ou manualmente abaixo.'}
              </p>
              <button
                onClick={() => triggerFWMutation.mutate()}
                disabled={triggerFWMutation.isPending}
                className="bg-blue-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-800 disabled:opacity-50"
              >
                {triggerFWMutation.isPending ? 'Gerando 5 Porquês…' : 'Gerar Análise 5 Porquês Agora'}
              </button>
            </div>
          )}
          {fiveWhys && (
            <div className="space-y-3">
              {(['why_1', 'why_2', 'why_3', 'why_4', 'why_5'] as const).map(
                (key, i) =>
                  fiveWhys[key] && (
                    <div key={key} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                      <p className="text-xs font-bold uppercase text-blue-800 mb-1">
                        {i + 1}º Porquê
                      </p>
                      <p className="text-sm text-slate-800">{fiveWhys[key]}</p>
                    </div>
                  ),
              )}
              {fiveWhys.root_cause && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 shadow-sm">
                  <p className="text-xs font-bold uppercase text-red-800 mb-1">
                    Causa Raiz Identificada
                  </p>
                  <p className="text-sm text-slate-900 font-medium">{fiveWhys.root_cause}</p>
                </div>
              )}
              {fiveWhys.corrective_action_recommendation && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 shadow-sm">
                  <p className="text-xs font-bold uppercase text-emerald-800 mb-1">
                    Ação Corretiva e Preventiva Recomendada
                  </p>
                  <p className="text-sm text-slate-900">{fiveWhys.corrective_action_recommendation}</p>
                </div>
              )}
              <p className="text-xs text-slate-400 text-right pr-1 font-mono">
                Gerado por {fiveWhys.generated_by_model} · {new Date(fiveWhys.generated_at).toLocaleString('pt-BR')}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
