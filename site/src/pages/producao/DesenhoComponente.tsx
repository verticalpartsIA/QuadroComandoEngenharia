import type { Borne, Componente, Estado, Ligacao } from '../../lib/quadro/tipos.ts'
import { Selo, TITULO_INCOMPLETO } from './Guarda'

interface Props {
  componente: Componente
  bornes: Borne[]
  /** Só as linhas recebidas. Entre os dois lados de um par só se desenha o que vier aqui. */
  ligacoes: Ligacao[]
  estado: Estado
  marcados: number[]
  admin: boolean
  aoEscolher: (borne: Borne) => void
  /** Bornes com ligação não liberada: ganham a marca de caminho incompleto, porque o desenho não mostra essa ligação. */
  ocultos?: ReadonlySet<number>
}

const SEM_OCULTOS: ReadonlySet<number> = new Set()

const NOME_TIPO: Record<Ligacao['tipo'], string> = { fio: 'fio', jumper: 'JUMPER', trilha: 'trilha', contato: 'contato' }

/** Componente desenhado como uma fileira por par: lado 0 à esquerda, lado 1 à direita. */
export default function DesenhoComponente({
  componente, bornes, ligacoes, estado, marcados, admin, aoEscolher, ocultos = SEM_OCULTOS,
}: Props) {
  const meus = bornes.filter((b) => b.componente_id === componente.id)
  const pares = [...new Set(meus.map((b) => b.par))].sort((a, b) => a - b)

  return (
    <figure className="bg-white rounded-xl border border-slate-200 p-3 min-w-0">
      <figcaption className="mb-2">
        <span className="font-mono font-bold text-blue-950">{componente.codigo}</span>{' '}
        <span className="text-slate-700">{componente.nome}</span>
      </figcaption>
      {meus.length === 0 && <p className="text-sm text-slate-600">Nenhum borne cadastrado.</p>}
      <div className="space-y-1.5">
        {pares.map((par) => {
          const esquerda = meus.filter((b) => b.par === par && b.lado === 0)
          const direita = meus.filter((b) => b.par === par && b.lado === 1)
          const entre = ligacoes.filter(
            (l) =>
              (esquerda.some((b) => b.id === l.borne_a) && direita.some((b) => b.id === l.borne_b)) ||
              (esquerda.some((b) => b.id === l.borne_b) && direita.some((b) => b.id === l.borne_a)),
          )
          return (
            <div key={par} className="grid grid-cols-[minmax(0,5rem)_minmax(0,1fr)_minmax(0,5rem)] items-center gap-2">
              <Lado bornes={esquerda} marcados={marcados} ocultos={ocultos} componente={componente} aoEscolher={aoEscolher} />
              <div className="min-w-0 space-y-1">
                {entre.map((l) => (
                  <Elo key={l.id} ligacao={l} estado={estado} admin={admin} />
                ))}
              </div>
              <Lado bornes={direita} marcados={marcados} ocultos={ocultos} componente={componente} aoEscolher={aoEscolher} />
            </div>
          )
        })}
      </div>
    </figure>
  )
}

function Lado({
  bornes,
  marcados,
  ocultos,
  componente,
  aoEscolher,
}: {
  bornes: Borne[]
  marcados: number[]
  ocultos: ReadonlySet<number>
  componente: Componente
  aoEscolher: (borne: Borne) => void
}) {
  return (
    <div className="flex flex-col gap-1 min-w-0">
      {bornes.map((b) => {
        const marcado = marcados.includes(b.id)
        const oculto = ocultos.has(b.id)
        const cor = marcado ? 'bg-yellow-400 text-slate-950' : 'bg-slate-50 text-blue-950 hover:bg-blue-50'
        const borda = oculto ? 'border-red-600' : marcado ? 'border-yellow-500' : 'border-slate-300'
        return (
          <button
            key={b.id}
            onClick={() => aoEscolher(b)}
            aria-label={`${componente.codigo} ${b.marcacao}${oculto ? `, ${TITULO_INCOMPLETO}` : ''}`}
            aria-current={marcado || undefined}
            className={`w-full min-h-10 px-1 rounded-md border-2 font-mono font-semibold text-sm break-all ${cor} ${borda}`}
          >
            {b.marcacao}
            {oculto && (
              <span className="block font-sans text-[10px] font-bold leading-tight text-red-700 break-normal">
                {TITULO_INCOMPLETO}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** Ligação entre os dois lados do mesmo par. Linha cheia = confirmada; tracejada = as demais. */
function Elo({ ligacao, estado, admin }: { ligacao: Ligacao; estado: Estado; admin: boolean }) {
  const contato = ligacao.tipo === 'contato'
  const fechado = !contato || ligacao.fechado_em.includes(estado)
  const traco = ligacao.situacao === 'confirmada' ? undefined : '5 4'
  const rotulo = contato ? (fechado ? 'contato fechado' : 'contato aberto') : NOME_TIPO[ligacao.tipo]
  return (
    <div className="text-center min-w-0">
      <svg viewBox="0 0 100 20" preserveAspectRatio="none" className="w-full h-5 text-blue-950" aria-hidden="true">
        {fechado ? (
          <line x1="0" y1="10" x2="100" y2="10" stroke="currentColor" strokeWidth="2.5" strokeDasharray={traco} />
        ) : (
          <>
            <line x1="0" y1="10" x2="38" y2="10" stroke="currentColor" strokeWidth="2.5" strokeDasharray={traco} />
            <line x1="38" y1="10" x2="60" y2="1" stroke="currentColor" strokeWidth="2.5" strokeDasharray={traco} />
            <line x1="62" y1="10" x2="100" y2="10" stroke="currentColor" strokeWidth="2.5" strokeDasharray={traco} />
          </>
        )}
      </svg>
      <span className="block text-[11px] leading-tight text-slate-700">
        {rotulo} {admin && <Selo situacao={ligacao.situacao} />}
      </span>
    </div>
  )
}
