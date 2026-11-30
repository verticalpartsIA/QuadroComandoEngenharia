import { useState } from 'react';
import {
  NICE3000_FAULTS_CATALOG,
  KCB_TERMINALS_CATALOG,
  BOM_COMPARISON_CATALOG,
  BOM_DIVERGENCES_AUDIT,
  BOOK_DIAGRAMS_SVG,
} from '../data/qceKnowledgeBase';

type CatalogTab = 'faults' | 'kcb' | 'bom' | 'diagrams';

export default function DiagnosticCatalogPage() {
  const [tab, setTab] = useState<CatalogTab>('faults');
  const [search, setSearch] = useState('');
  const [selectedDiagram, setSelectedDiagram] = useState(BOOK_DIAGRAMS_SVG[4]);

  const filteredFaults = NICE3000_FAULTS_CATALOG.filter(
    (f) =>
      f.code.toLowerCase().includes(search.toLowerCase()) ||
      f.mcbCode.toLowerCase().includes(search.toLowerCase()) ||
      f.title.toLowerCase().includes(search.toLowerCase()) ||
      f.cause.toLowerCase().includes(search.toLowerCase()) ||
      f.action.toLowerCase().includes(search.toLowerCase()),
  );

  const filteredTerminals = KCB_TERMINALS_CATALOG.filter(
    (t) =>
      t.terminal.toLowerCase().includes(search.toLowerCase()) ||
      t.signal.toLowerCase().includes(search.toLowerCase()) ||
      t.destination.toLowerCase().includes(search.toLowerCase()) ||
      t.circuit.toLowerCase().includes(search.toLowerCase()),
  );

  const filteredBom = BOM_COMPARISON_CATALOG.filter(
    (b) =>
      b.code.toLowerCase().includes(search.toLowerCase()) ||
      b.description.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="p-4 max-w-6xl mx-auto">
      {/* Banner de Segurança NR-10 / Manual NICE3000new */}
      <div className="bg-amber-50 border-l-4 border-amber-500 rounded-r-xl p-4 mb-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
              ⚠️ Regra de Segurança Obrigatória (Manual NICE3000new, págs. PDF 20–21 / NR-10)
            </p>
            <p className="text-sm text-amber-900 mt-0.5">
              Desligue toda a alimentação e aguarde no mínimo <strong>10 minutos</strong> para descarga do barramento CC antes de tocar nos bornes. Nunca ponteie a cadeia de segurança (BA) ou o circuito de fechaduras.
            </p>
          </div>
          <span className="text-xs font-mono bg-amber-100 text-amber-900 px-2.5 py-1 rounded-md whitespace-nowrap">
            Fonte: 19010735-A01 (368 págs.)
          </span>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Centro de Diagnóstico, Placa KCB-B4A, BOM & Livro Rev. 12
          </h1>
          <p className="text-sm text-slate-500">
            Base auditada VerticalParts — Monarch NICE3000new (MCB-C3 + MCTC-KCB-B4A + CTW-B3 + ERB-A1 + NICE900)
          </p>
        </div>
        <div className="w-full sm:w-80">
          <input
            type="text"
            placeholder="Buscar Err35, E22-101, X18, VPB-156…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-5">
        {([
          ['faults', `Diagnóstico de Falhas (${NICE3000_FAULTS_CATALOG.length})`],
          ['kcb', `Bornes Placa MCTC-KCB-B4A (${KCB_TERMINALS_CATALOG.length})`],
          ['bom', `BOM 4 Variantes & ERP (${BOM_COMPARISON_CATALOG.length})`],
          ['diagrams', `Diagramas SVG Livro Rev. 12 (${BOOK_DIAGRAMS_SVG.length})`],
        ] as [CatalogTab, string][]).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === key
                ? 'bg-blue-900 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: FALHAS NICE3000NEW */}
      {tab === 'faults' && (
        <div className="space-y-3">
          <div className="bg-slate-900 text-white rounded-xl p-4 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <strong>Como o código aparece:</strong> No teclado de 3 dígitos da placa principal{' '}
              <code className="bg-slate-800 px-1.5 py-0.5 rounded text-yellow-400">MCTC-MCB-C3</code> aparece{' '}
              <code className="bg-slate-800 px-1.5 py-0.5 rounded text-yellow-400">E22-101</code>; no painel de operação aparece{' '}
              <code className="bg-slate-800 px-1.5 py-0.5 rounded text-yellow-400">Err22</code>. Com{' '}
              <code className="bg-slate-800 px-1.5 py-0.5 rounded text-yellow-400">F-2 = 2</code>, leia as últimas 10 falhas. (Nota:{' '}
              <code>E88</code> é indicação do teste F8, não é falha).
            </div>
            <span className="text-slate-400 font-mono whitespace-nowrap">Seção 7.1, pág. PDF 265</span>
          </div>

          {filteredFaults.map((f) => (
            <div
              key={f.code}
              className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:border-blue-400 transition-colors"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-md bg-blue-900 text-white font-mono font-bold text-sm">
                    {f.code}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-xs">
                    MCB-C3: {f.mcbCode}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 font-semibold text-xs">
                    Nível {f.level}
                  </span>
                  <h3 className="font-semibold text-slate-900 text-base">{f.title}</h3>
                </div>
                <span className="text-xs font-mono text-slate-500">{f.source}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 mt-3 text-sm">
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <p className="text-xs font-bold uppercase text-slate-500 mb-1">Causa Possível (Manual)</p>
                  <p className="text-slate-800">{f.cause}</p>
                </div>
                <div className="bg-blue-50/60 rounded-lg p-3 border border-blue-100">
                  <p className="text-xs font-bold uppercase text-blue-800 mb-1">O Que Verificar ou Fazer</p>
                  <p className="text-slate-800">{f.action}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: BORNES DA PLACA MCTC-KCB-B4A */}
      {tab === 'kcb' && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Placa de Interface MCTC-KCB-B4A (Código BST: VPB-156)
              </h2>
              <p className="text-xs text-slate-500">
                Interligada à placa principal MCTC-MCB-C3 via cabo flat de 40 pinos (VPB-383). Fonte: Esquema Elétrico Elevadores Verticalparts.pdf (19060918-ZL), pág. 13/37.
              </p>
            </div>
            <span className="text-xs font-mono bg-blue-50 text-blue-800 px-2.5 py-1 rounded">
              22 Terminais X1–X22 + Série 110 VCA
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-3">Borne</th>
                  <th className="text-left px-4 py-3">Sinal & Função</th>
                  <th className="text-left px-4 py-3">Destino Físico</th>
                  <th className="text-left px-4 py-3">Conector / Circuito</th>
                  <th className="text-left px-4 py-3">Fonte Auditada</th>
                </tr>
              </thead>
              <tbody>
                {filteredTerminals.map((t) => (
                  <tr key={t.terminal} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-blue-900">{t.terminal}</td>
                    <td className="px-4 py-3 text-slate-900 font-medium">{t.signal}</td>
                    <td className="px-4 py-3 text-slate-600">{t.destination}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{t.circuit}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{t.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BOM 4 VARIANTES & DIVERGÊNCIAS ERP */}
      {tab === 'bom' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">
                Lista de Materiais (BOM) Comparativa por Variante — Apêndice B (Livro Rev. 12)
              </h2>
              <p className="text-xs text-slate-500">
                Fonte: Compilado_Materiais Quadro de comando NICE3000 MRL BST VerticalParts.xlsx (75 SKUs totais: 54 comuns + 21 variáveis).
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="text-left px-4 py-3">Código SKU</th>
                    <th className="text-left px-4 py-3">Descrição Oficial</th>
                    <th className="text-center px-3 py-3">7,5 kW / 380 V (Ref.)</th>
                    <th className="text-center px-3 py-3">15 kW / 380 V (704b)</th>
                    <th className="text-center px-3 py-3">7,5 kW / 220 V (702b)</th>
                    <th className="text-center px-3 py-3">15 kW / 220 V</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBom.map((b) => (
                    <tr key={b.code} className="border-t border-slate-100 hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono font-bold text-blue-900">{b.code}</td>
                      <td className="px-4 py-2.5 text-slate-800">{b.description}</td>
                      <td className="px-3 py-2.5 text-center font-mono font-semibold text-slate-900 bg-blue-50/40">
                        {b.qty_7_5_380}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-slate-700">{b.qty_15_380}</td>
                      <td className="px-3 py-2.5 text-center font-mono text-slate-700">{b.qty_7_5_220}</td>
                      <td className="px-3 py-2.5 text-center font-mono text-slate-700">{b.qty_15_220}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-red-200 rounded-xl shadow-sm overflow-hidden">
            <div className="p-4 bg-red-50 border-b border-red-100">
              <h3 className="text-base font-bold text-red-900">
                Auditoria B.4 — Divergências Conhecidas entre Planilha BOM / ERP Omie e Esquema / Manual
              </h3>
              <p className="text-xs text-red-700">
                Regra da Constituição (CLAUDE.md / Lição 001): Quando a lista de materiais diverge do esquema elétrico ou do manual de 368 páginas, vale o esquema/manual.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="text-left px-4 py-3">Componente</th>
                    <th className="text-left px-4 py-3">Na Planilha BOM / ERP</th>
                    <th className="text-left px-4 py-3">No Esquema ou Manual NICE3000new</th>
                    <th className="text-left px-4 py-3">Decisão de Engenharia</th>
                  </tr>
                </thead>
                <tbody>
                  {BOM_DIVERGENCES_AUDIT.map((d) => (
                    <tr key={d.item} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-semibold text-slate-900">{d.item}</td>
                      <td className="px-4 py-3 text-slate-600">{d.bomValue}</td>
                      <td className="px-4 py-3 text-slate-800">{d.manualOrSchematic}</td>
                      <td className="px-4 py-3 text-blue-900 font-medium">{d.resolution}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DIAGRAMAS SVG DO LIVRO REV. 12 */}
      {tab === 'diagrams' && (
        <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
          <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm space-y-1.5 max-h-[640px] overflow-y-auto">
            <p className="text-xs font-bold uppercase text-slate-400 px-2 py-1">
              Figuras Vetoriais Auditadas ({BOOK_DIAGRAMS_SVG.length})
            </p>
            {BOOK_DIAGRAMS_SVG.map((d) => (
              <button
                key={d.id}
                onClick={() => setSelectedDiagram(d)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition-colors ${
                  selectedDiagram.id === d.id
                    ? 'bg-blue-900 text-white'
                    : 'hover:bg-slate-100 text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs opacity-80">{d.chapter}</span>
                  <span className="font-mono text-[11px] opacity-70">{d.id}</span>
                </div>
                <p className="font-medium mt-0.5 leading-snug">{d.title}</p>
              </button>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100 mb-4">
              <div>
                <span className="text-xs font-mono uppercase bg-blue-50 text-blue-800 px-2 py-0.5 rounded">
                  {selectedDiagram.chapter} · {selectedDiagram.id}
                </span>
                <h2 className="text-lg font-bold text-slate-900 mt-1">{selectedDiagram.title}</h2>
              </div>
              <span className="text-xs font-mono text-slate-500">Fonte: {selectedDiagram.source}</span>
            </div>
            <div className="flex-1 bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-center min-h-[420px]">
              <img
                src={selectedDiagram.path}
                alt={selectedDiagram.title}
                className="max-h-[520px] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
