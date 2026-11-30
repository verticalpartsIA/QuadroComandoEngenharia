import { resumoBancada, type Trecho } from '../../lib/quadro/resumo.ts'
import type { Borne, Componente, Ligacao } from '../../lib/quadro/tipos.ts'
import { Selo, TEXTO_OCULTO, nomeBorne } from './Guarda'

const mm2 = (v: number) => `${String(v).replace('.', ',')} mm²`

/** O valor que todas as ligações têm em comum, ou null: nada é generalizado a partir de parte delas. */
function comum<T>(ligacoes: Ligacao[], de: (l: Ligacao) => T | null): T | null {
  const primeiro = ligacoes.length ? de(ligacoes[0]) : null
  return ligacoes.every((l) => de(l) === primeiro) ? primeiro : null
}

const detalhes = (l: Ligacao) =>
  [
    l.numero_lista !== null && `fio ${l.numero_lista}`,
    l.tipo !== 'fio' && (l.tipo === 'jumper' ? 'jumper' : 'trilha da placa'),
    l.cor && `cor ${l.cor}`,
    l.secao_mm2 !== null && mm2(l.secao_mm2),
    l.comprimento_cm !== null && `${l.comprimento_cm} cm`,
  ]
    .filter(Boolean)
    .join(' · ')

/** Resumo para conferência na bancada, montado só das ligações cadastradas. */
export default function ResumoBancada({
  componente, bornes, componentes, ligacoes, ocultos, admin, aoEscolher,
}: {
  componente: Componente
  bornes: Borne[]
  componentes: Componente[]
  ligacoes: Ligacao[]
  ocultos: ReadonlySet<number>
  admin: boolean
  aoEscolher: (borne: number) => void
}) {
  const r = resumoBancada(componente.id, bornes, componentes, ligacoes, ocultos)
  const nome = (id: number) => nomeBorne(id, bornes, componentes)
  const todas = r.grupos.flatMap((g) => g.itens.map((t) => t.ligacao))
  const cor = comum(todas, (l) => l.cor)
  const secao = comum(todas, (l) => l.secao_mm2)
  const temNaoConfirmada = r.grupos.some((g) => [...g.itens, ...g.seguintes].some((t) => t.ligacao.situacao !== 'confirmada'))

  const linha = (t: Trecho) => (
    <li key={t.ligacao.id} className="space-x-1">
      <button type="button" className="font-mono font-semibold text-blue-900 underline" onClick={() => aoEscolher(t.de)}>
        {nome(t.de)}
      </button>
      <span aria-label="vai para">→</span>
      <button type="button" className="font-mono font-semibold text-blue-900 underline" onClick={() => aoEscolher(t.para)}>
        {nome(t.para)}
      </button>
      <span className="text-slate-600 text-sm">{detalhes(t.ligacao)}</span>
      {admin && <Selo situacao={t.ligacao.situacao} />}
    </li>
  )

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-3 space-y-3" aria-label={`Resumo para bancada de ${componente.codigo}`}>
      <h2 className="font-semibold text-slate-900">Resumo para bancada · {componente.codigo}</h2>
      {r.incompletos.length > 0 && (
        <div role="alert" className="p-2 rounded-lg border-2 border-red-300 bg-red-50 text-red-900 text-sm">
          <p className="font-bold">Resumo incompleto</p>
          <p>
            {r.incompletos.map(nome).join(', ')}: {TEXTO_OCULTO}
          </p>
        </div>
      )}
      {temNaoConfirmada && (
        <p className="p-2 rounded-lg border-2 border-dashed border-amber-400 bg-amber-50 text-sm font-semibold text-amber-950">
          Inclui ligação ainda não confirmada. Não é instrução liberada.
        </p>
      )}
      <p className="text-slate-800">
        {r.total === 0
          ? 'Nenhuma ligação para mostrar.'
          : `${r.total} ${r.total === 1 ? 'ligação mostrada' : 'ligações mostradas'}` +
            `${cor ? `, todas na cor ${cor}` : ''}${secao !== null ? `, todas de ${mm2(secao)}` : ''}.`}
      </p>
      {r.grupos.map((g) => (
        <div key={g.componente} className="space-y-1">
          <h3 className="font-semibold text-blue-950">
            {g.itens.length} {g.itens.length === 1 ? 'vai' : 'vão'} para{' '}
            {componentes.find((c) => c.id === g.componente)?.codigo ?? 'outro componente'}
          </h3>
          <ul className="space-y-1">{g.itens.map(linha)}</ul>
          {g.seguintes.length > 0 && (
            <div className="ml-3 pl-3 border-l-2 border-slate-300">
              <p className="text-sm font-medium text-slate-700">Dali continua, trecho por trecho:</p>
              <ul className="space-y-1">{g.seguintes.map(linha)}</ul>
            </div>
          )}
        </div>
      ))}
      {r.semLigacao.length > 0 && (
        <p className="text-sm text-slate-600">
          Sem ligação {admin ? 'cadastrada' : 'mostrada'}: {r.semLigacao.map(nome).join(', ')}
        </p>
      )}
    </section>
  )
}
