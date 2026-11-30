import type { Passo } from '../../lib/quadro/caminhos.ts'
import type { Borne, Componente } from '../../lib/quadro/tipos.ts'
import { Selo, TEXTO_OCULTO, TITULO_INCOMPLETO, nomeBorne } from './Guarda'

interface Props {
  origem: number
  passos: Passo[]
  bornes: Borne[]
  componentes: Componente[]
  incompletos: number[]
  admin: boolean
  aoEscolher: (borne: number) => void
}

function tipoDoTrecho(passo: Passo): string {
  const { ligacao } = passo
  if (ligacao.tipo === 'fio') return ligacao.numero_lista === null ? 'fio' : `fio nº ${ligacao.numero_lista}`
  if (ligacao.tipo === 'jumper') return 'JUMPER'
  if (ligacao.tipo === 'trilha') return 'trilha da placa'
  return passo.aberto ? 'contato aberto, o caminho para aqui' : 'contato fechado'
}

/** Árvore de tudo o que se alcança do borne. Cada ligação aparece uma vez, onde foi seguida primeiro. */
export default function Caminhos({ origem, passos, bornes, componentes, incompletos, admin, aoEscolher }: Props) {
  // Bornes que têm ramos em algum ponto da lista: num outro ponto em que apareçam sem filhos, não é fim de caminho.
  const comRamos = new Set([origem])
  const fila = [...passos]
  for (const p of fila) {
    if (p.filhos.length) comRamos.add(p.para)
    fila.push(...p.filhos)
  }
  const nome = (id: number) => nomeBorne(id, bornes, componentes)
  const botao = (id: number) => (
    <button
      onClick={() => aoEscolher(id)}
      className="px-2 py-1 rounded-md border-2 border-slate-300 bg-slate-50 hover:bg-blue-50 font-mono font-semibold text-blue-950"
    >
      {nome(id)}
    </button>
  )
  const aviso = (
    <p className="mt-1 p-2 rounded-md border border-red-300 bg-red-50 text-sm text-red-800">
      <strong>{TITULO_INCOMPLETO}:</strong> {TEXTO_OCULTO}
    </p>
  )

  function ramos(lista: Passo[]) {
    return (
      <ul className="mt-1 space-y-2">
        {lista.map((p) => {
          const tipo = tipoDoTrecho(p)
          const borda = p.ligacao.situacao === 'confirmada' ? 'border-solid' : 'border-dashed'
          return (
            <li key={p.ligacao.id} className={`pl-3 border-l-4 border-blue-950 ${borda} min-w-0`}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {p.aberto ? (
                  <>
                    <span className="text-sm font-medium text-amber-800">{tipo}.</span>
                    <span className="text-sm text-slate-600">Do outro lado do contato:</span>
                  </>
                ) : (
                  <span className="text-sm font-medium text-slate-700">{tipo} →</span>
                )}
                {botao(p.para)}
                {admin && <Selo situacao={p.ligacao.situacao} />}
                {!p.aberto && !p.filhos.length && comRamos.has(p.para) && (
                  <span className="text-xs text-slate-500">(continua em outro ponto desta lista)</span>
                )}
              </div>
              {!p.aberto && incompletos.includes(p.para) && aviso}
              {p.filhos.length > 0 && ramos(p.filhos)}
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <div className="min-w-0">
      {botao(origem)}
      {incompletos.includes(origem) && aviso}
      {ramos(passos)}
    </div>
  )
}
