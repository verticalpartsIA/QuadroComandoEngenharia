import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Navigate, Outlet, useLocation, useOutletContext } from 'react-router-dom'
import { supabase } from '../../auth/cliente'
import { useAuthStore } from '../../store/authStore'
import { lerQuadro, type Quadro, type Texto } from '../../lib/quadro/dados.ts'
import { soPublicados } from '../../lib/quadro/pontos.ts'
import type { Borne, Componente, Estado, Ligacao, Situacao } from '../../lib/quadro/tipos.ts'

export const PAPEIS_PRODUCAO = ['tecnico', 'producao', 'admin']

/** De onde vem o quadro. Trocável só para conferir as telas com dados inventados. */
export const CarregarQuadro = createContext<() => Promise<Quadro>>(() =>
  supabase ? lerQuadro(supabase) : Promise.reject(new Error('Acesso não configurado.')),
)

/** O que as telas podem mostrar. */
export interface Visao {
  quadro: Quadro
  admin: boolean
  /** Ligações que aparecem. Sem arquivadas; fora do administrador, só as confirmadas. */
  ligacoes: Ligacao[]
  textos: Texto[]
  /** Bornes com ligação não liberada. Vazio para o administrador, que recebe todas as linhas e vê a situação de cada uma. */
  ocultos: ReadonlySet<number>
}

export function montarVisao(quadro: Quadro, admin: boolean): Visao {
  const ativas = quadro.ligacoes.filter((l) => l.situacao !== 'arquivada')
  const textos = quadro.textos.filter((t) => t.situacao !== 'arquivada')
  if (admin) return { quadro, admin, ligacoes: ativas, textos, ocultos: new Set() }
  // O banco só entrega confirmadas a quem não é administrador. Se vier outra, ela não aparece e as pontas ficam
  // com o aviso de caminho incompleto, para nada sumir em silêncio.
  const ocultos = new Set(quadro.ocultos)
  for (const l of ativas) if (l.situacao !== 'confirmada') ocultos.add(l.borne_a).add(l.borne_b)
  // foto ou recorte não publicado não deve chegar; se chegar, não aparece
  const pecas = quadro.pecas.filter((p) => p.publicada)
  return {
    quadro: { ...quadro, pecas, ...soPublicados(quadro.recortes, quadro.pontosRecorte) },
    admin,
    ligacoes: ativas.filter((l) => l.situacao === 'confirmada'),
    textos: textos.filter((t) => t.situacao === 'confirmada'),
    ocultos,
  }
}

export const useVisao = () => useOutletContext<Visao & { lidoEm: Date }>()

/** Rota-mãe das telas de produção: confere o papel e lê o quadro de novo a cada tela e a cada volta à tela. */
export default function Guarda() {
  const papel = useAuthStore((s) => s.role)
  const { pathname } = useLocation()
  const [tentativa, setTentativa] = useState(0)
  const pode = !!papel && PAPEIS_PRODUCAO.includes(papel)
  const leitura = useLeitura(`${tentativa}:${pathname}`, pode)

  if (!pode) return <Navigate to="/assets" replace />

  return (
    <div className="p-4 max-w-3xl mx-auto w-full break-words">
      {leitura === null && <Carregando />}
      {leitura?.q === 'erro' && <ErroDeLeitura tentar={() => setTentativa((t) => t + 1)} />}
      {leitura && leitura.q !== 'erro' && (
        <Outlet context={{ ...montarVisao(leitura.q, papel === 'admin'), lidoEm: leitura.lidoEm }} />
      )}
    </div>
  )
}

export interface Leitura {
  q: Quadro | 'erro'
  /** Quando a leitura foi pedida: o dado mostrado é no mínimo deste instante. */
  lidoEm: Date
}

// Voltar à tela dispara "focus" e "visibilitychange" quase juntos: uma leitura pedida há menos que isto vale pelas duas.
const JANELA_DE_RELEITURA_MS = 2000

/**
 * Lê o quadro para a chave dada. Cada leitura fica presa à chave que a pediu: com chave nova, a leitura anterior é
 * descartada na hora e nada dela aparece como atual (null até a nova chegar).
 *
 * Também lê de novo quando a página volta a ficar visível ou a janela recebe o foco: um aplicativo retomado depois de
 * horas não pode mostrar uma ligação que já saiu do ar. A releitura troca a chave interna, então a resposta antiga some
 * na hora (null, "Carregando…") e uma falha aparece como erro.
 *
 * Com `pausado`, a volta à tela não relê: só anota, e relê assim que deixar de estar pausado. Serve para a
 * conferência, onde abrir o seletor de foto dispara foco e visibilidade e uma releitura apagaria o que foi digitado.
 */
export function useLeitura(chave: string, pode: boolean, pausado = false): Leitura | null {
  const carregar = useContext(CarregarQuadro)
  const [rodada, setRodada] = useState(0)
  const atual = `${rodada}|${chave}`
  const [lido, setLido] = useState<{ chave: string } & Leitura | null>(null)
  // Ao mudar de tela (ou reler), o resultado guardado é descartado na hora: nada da leitura antiga aparece como atual.
  const [chaveVista, setChaveVista] = useState(atual)
  if (chaveVista !== atual) {
    setChaveVista(atual)
    setLido(null)
  }
  const pedido = useRef(0)
  const ultimoPedido = useRef(0)
  const releituraPendente = useRef(false)
  const pausadoAgora = useRef(pausado)
  useEffect(() => {
    pausadoAgora.current = pausado
  }, [pausado])

  useEffect(() => {
    if (!pode) return
    const este = ++pedido.current
    const lidoEm = new Date()
    ultimoPedido.current = lidoEm.getTime()
    // uma leitura nova atende qualquer releitura que estivesse esperando
    releituraPendente.current = false
    carregar().then(
      (q) => este === pedido.current && setLido({ chave: atual, q, lidoEm }),
      () => este === pedido.current && setLido({ chave: atual, q: 'erro', lidoEm }),
    )
  }, [carregar, atual, pode])

  useEffect(() => {
    if (!pode) return
    const voltou = () => {
      if (document.visibilityState === 'hidden') return
      if (pausadoAgora.current) {
        releituraPendente.current = true
        return
      }
      if (Date.now() - ultimoPedido.current < JANELA_DE_RELEITURA_MS) return
      // marcado já aqui: o segundo evento pode chegar antes de a leitura começar
      ultimoPedido.current = Date.now()
      setRodada((r) => r + 1)
    }
    document.addEventListener('visibilitychange', voltou)
    window.addEventListener('focus', voltou)
    return () => {
      document.removeEventListener('visibilitychange', voltou)
      window.removeEventListener('focus', voltou)
    }
  }, [pode])

  useEffect(() => {
    if (pausado || !releituraPendente.current) return
    releituraPendente.current = false
    ultimoPedido.current = Date.now()
    setRodada((r) => r + 1)
  }, [pausado])

  return chaveVista === atual && lido?.chave === atual ? { q: lido.q, lidoEm: lido.lidoEm } : null
}

const hora = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** Hora em que os dados mostrados foram lidos. */
export const LidoAs = ({ quando }: { quando: Date }) => (
  <p className="text-xs text-slate-500">Lido às {hora(quando)}</p>
)

export const Carregando = () => <p role="status" className="text-slate-600">Carregando…</p>

export function ErroDeLeitura({ tentar }: { tentar: () => void }) {
  return (
    <div className="space-y-3">
      <p role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700">
        Não foi possível carregar. Tente novamente.
      </p>
      <button className={BOTAO_PRINCIPAL} onClick={tentar}>
        Tentar de novo
      </button>
    </div>
  )
}

// Peças usadas pelas telas de produção.

export const BOTAO_PRINCIPAL = 'px-4 py-2 rounded-lg bg-blue-950 text-white font-semibold'
export const BOTAO_SECUNDARIO = 'px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium'

export const ESTADOS: { valor: Estado; rotulo: string }[] = [
  { valor: 'viagem', rotulo: 'Em viagem' },
  { valor: 'parado', rotulo: 'Parado' },
  { valor: 'resgate', rotulo: 'Resgate' },
]

export function lerEstado(params: URLSearchParams): Estado {
  const valor = params.get('estado')
  return ESTADOS.find((e) => e.valor === valor)?.valor ?? 'viagem'
}

export function SeletorEstado({ estado, mudar }: { estado: Estado; mudar: (e: Estado) => void }) {
  return (
    <div role="group" aria-label="Estado do elevador" className="flex flex-wrap gap-2">
      {ESTADOS.map((e) => (
        <button
          key={e.valor}
          aria-pressed={e.valor === estado}
          onClick={() => mudar(e.valor)}
          className={e.valor === estado ? BOTAO_PRINCIPAL : BOTAO_SECUNDARIO}
        >
          {e.rotulo}
        </button>
      ))}
    </div>
  )
}

const ROTULO_SITUACAO: Record<Situacao, string> = {
  a_conferir: 'a conferir',
  confirmada: 'confirmada',
  em_conflito: 'em conflito',
  arquivada: 'arquivada',
}
const COR_SITUACAO: Record<Situacao, string> = {
  a_conferir: 'bg-amber-100 text-amber-900 border-amber-300',
  confirmada: 'bg-green-100 text-green-900 border-green-300',
  em_conflito: 'bg-red-100 text-red-900 border-red-300',
  arquivada: 'bg-slate-100 text-slate-700 border-slate-300',
}

/** Situação de uma linha, mostrada só ao administrador. */
export function Selo({ situacao }: { situacao: Situacao }) {
  return (
    <span className={`inline-block px-1.5 py-0.5 rounded border text-xs font-medium ${COR_SITUACAO[situacao]}`}>
      {ROTULO_SITUACAO[situacao]}
    </span>
  )
}

export function nomeBorne(id: number, bornes: Borne[], componentes: Componente[]): string {
  const borne = bornes.find((b) => b.id === id)
  if (!borne) return `borne nº ${id}`
  const componente = componentes.find((c) => c.id === borne.componente_id)
  // com o que está gravado na peça: "CN 2 (X25)"
  return `${componente?.codigo ?? '?'} ${borne.marcacao}${borne.rotulo ? ` (${borne.rotulo})` : ''}`
}

export const TEXTO_OCULTO = 'Daqui em diante não está liberado. Chame o responsável.'
export const TITULO_INCOMPLETO = 'Caminho incompleto'
