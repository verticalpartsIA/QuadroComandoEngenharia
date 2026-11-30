import { ramos, type Passo } from '../../lib/quadro/caminhos.ts'
import type { Ligacao } from '../../lib/quadro/tipos.ts'

const comprimento = (l: Ligacao) => (l.comprimento_cm === null ? '' : ` ${l.comprimento_cm} cm`)

function legenda(p: Passo): string {
  const l = p.ligacao
  if (l.tipo === 'contato') return p.aberto ? 'contato aberto' : 'contato fechado'
  if (l.tipo === 'jumper') return `jumper${comprimento(l)}`
  if (l.tipo === 'trilha') return 'trilha da placa'
  return `fio${l.numero_lista === null ? '' : ` ${l.numero_lista}`}${comprimento(l)}`
}

/**
 * "De → para" em linha: um por ramo. Linha cheia = confirmada; tracejada = não confirmada (só o administrador
 * recebe essas). Num contato aberto o ramo para ali, com a marca "aberto aqui".
 */
export default function DiagramaLinha({
  origem, passos, nome, aoEscolher,
}: {
  origem: number
  passos: Passo[]
  nome: (borne: number) => string
  aoEscolher: (borne: number) => void
}) {
  const caixa = (borne: number, destaque: boolean) => (
    <button
      type="button"
      onClick={() => aoEscolher(borne)}
      className={`px-2 py-1.5 rounded-md border-2 font-mono text-sm font-semibold ${
        destaque ? 'bg-yellow-400 border-yellow-500 text-slate-950' : 'bg-blue-50 border-blue-300 text-blue-950'
      }`}
    >
      {nome(borne)}
    </button>
  )
  return (
    <ul className="space-y-3">
      {ramos(passos).map((ramo) => (
        <li key={ramo.map((p) => p.ligacao.id).join('-')} className="flex flex-wrap items-end gap-y-2">
          {caixa(origem, true)}
          {ramo.map((p) => (
            <span key={p.ligacao.id} className="flex items-end">
              <span className="flex flex-col items-center px-1 pb-4 min-w-16">
                <span className="text-[11px] leading-tight text-slate-600 text-center">{legenda(p)}</span>
                <span
                  aria-label={p.ligacao.situacao === 'confirmada' ? 'confirmada' : 'não confirmada'}
                  className={`block w-full border-t-4 ${
                    p.ligacao.situacao === 'confirmada' ? 'border-blue-600' : 'border-dashed border-slate-400'
                  }`}
                />
              </span>
              <span className="flex flex-col items-center gap-0.5">
                {caixa(p.para, false)}
                {p.aberto && <span className="text-[11px] font-bold text-red-700">aberto aqui</span>}
              </span>
            </span>
          ))}
        </li>
      ))}
    </ul>
  )
}
