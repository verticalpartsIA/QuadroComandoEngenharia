import { createContext, useContext, useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { supabase } from '../../auth/cliente'
import { urlDaPeca } from '../../lib/quadro/dados.ts'
import type { Borne } from '../../lib/quadro/tipos.ts'
import { TITULO_INCOMPLETO } from './Guarda'

/** De onde vem o endereço da imagem privada. Trocável só para conferir as telas sem o banco. */
export const EnderecoDaFoto = createContext<(arquivo: string) => Promise<string | null>>((arquivo) =>
  supabase ? urlDaPeca(supabase, arquivo) : Promise.resolve(null),
)

/** O que a foto da peça e o recorte do desenho recebem da tela para marcar e escolher bornes. */
export interface Interacao {
  bornes: Borne[]
  marcados: number[]
  ocultos?: ReadonlySet<number>
  aoEscolher?: (borne: Borne) => void
  /** Só na marcação dos pontos: onde a imagem foi tocada, em frações da largura e da altura. */
  aoTocarImagem?: (x: number, y: number) => void
  /** Avisa qual imagem está de fato desenhada na tela; null quando nenhuma está. Precisa ser uma função estável. */
  aoAbrir?: (arquivo: string | null) => void
}

interface Props extends Interacao {
  arquivo: string
  largura: number
  altura: number
  alt: string
  cabecalho: ReactNode
  /** Só os pontos desta imagem. */
  pontos: { id: number; borne_id: number; x: number; y: number }[]
  /** Nome completo do borne: é o rótulo falado do ponto. */
  nomeDoPonto: (b: Borne) => string
  /** Nome na linha "Em destaque", quando ela pode ser mais curta que o do ponto. */
  nomeEmDestaque?: (b: Borne) => string
  /** Como a imagem é chamada nos avisos. */
  oQue?: 'a foto' | 'o desenho'
  /** Larguras da imagem, em % da moldura, na ordem em que o botão passa por elas. A primeira ajusta à tela. */
  zooms: number[]
  /** Pontos pequenos e translúcidos, para o desenho continuar legível por baixo. */
  compacto?: boolean
}

const SEM_OCULTOS: ReadonlySet<number> = new Set()

/** Uma imagem privada com um botão sobre cada borne marcado. */
export default function ImagemComPontos({
  arquivo, largura, altura, alt, cabecalho, pontos, bornes, nomeDoPonto, nomeEmDestaque = nomeDoPonto,
  oQue = 'a foto', marcados, ocultos = SEM_OCULTOS, aoEscolher, aoTocarImagem, aoAbrir, zooms, compacto = false,
}: Props) {
  const endereco = useContext(EnderecoDaFoto)
  const [lido, setLido] = useState<{ arquivo: string; url: string | null } | null>(null)
  const [zoom, setZoom] = useState(0)
  // Ter o endereço não é ter a imagem: o navegador ainda pode falhar ou bloquear.
  const [imagem, setImagem] = useState<{ url: string; abriu: boolean } | null>(null)

  useEffect(() => {
    let atual = true
    endereco(arquivo).then(
      (url) => atual && setLido({ arquivo, url }),
      () => atual && setLido({ arquivo, url: null }),
    )
    return () => {
      atual = false
      aoAbrir?.(null)
    }
  }, [endereco, arquivo, aoAbrir])

  // Endereço de outra imagem nunca aparece com os pontos desta.
  const daVez = lido?.arquivo === arquivo ? lido : null
  const desta = daVez?.url && imagem?.url === daVez.url ? imagem : null
  const aberta = desta?.abriu === true
  const falhou = !!daVez && (!daVez.url || desta?.abriu === false)
  const noUltimo = zoom === zooms.length - 1
  const emDestaque = bornes.filter((b) => marcados.includes(b.id) && pontos.some((p) => p.borne_id === b.id))
  // no compacto o ponto tem 20 px e deixa o desenho aparecer por baixo
  const tamanho = compacto ? 'min-w-5 h-5 px-0.5 text-[10px] leading-none whitespace-nowrap' : 'min-w-7 h-7 px-1 text-xs'
  const normal = compacto ? 'bg-white/60 text-blue-950' : 'bg-white/90 text-blue-950'
  const destaque = compacto
    ? 'bg-yellow-400/80 text-slate-950 z-10 ring-2 ring-yellow-300'
    : 'bg-yellow-400 text-slate-950 z-10 ring-4 ring-yellow-300'

  function resultado(url: string, abriu: boolean) {
    setImagem({ url, abriu })
    aoAbrir?.(abriu ? arquivo : null)
  }

  function tocar(e: MouseEvent<HTMLImageElement>) {
    if (!aoTocarImagem || !aberta) return
    const caixa = e.currentTarget.getBoundingClientRect()
    const fracao = (v: number) => Math.min(1, Math.max(0, Math.round(v * 10000) / 10000))
    aoTocarImagem(fracao((e.clientX - caixa.left) / caixa.width), fracao((e.clientY - caixa.top) / caixa.height))
  }

  return (
    <figure className="bg-white rounded-xl border border-slate-200 p-3 min-w-0 space-y-2">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        {cabecalho}
        <button
          type="button"
          // com mais de duas larguras o botão não é um liga e desliga
          aria-pressed={zooms.length === 2 ? noUltimo : undefined}
          onClick={() => setZoom((z) => (z + 1) % zooms.length)}
          className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
        >
          {noUltimo ? 'Ajustar à tela' : 'Ampliar'}
        </button>
      </figcaption>
      {!falhou && !aberta && <p role="status" className="text-sm text-slate-600">Carregando {oQue}…</p>}
      {falhou && (
        <p role="alert" className="text-sm font-medium text-red-700">
          Não foi possível abrir {oQue}.
          {aoTocarImagem && ' A marcação e a publicação ficam bloqueadas. Atualize a página; se continuar, avise o responsável.'}
        </p>
      )}
      {daVez?.url && !falhou && (
        // a rolagem fica dentro da moldura: a página não rola para o lado
        <div className="overflow-auto max-h-[75vh]">
          <div className="relative mx-auto" style={{ width: `${zooms[zoom]}%` }}>
            <img
              src={daVez.url}
              alt={alt}
              width={largura}
              height={altura}
              className={`block w-full h-auto rounded ${aoTocarImagem ? 'cursor-crosshair' : ''}`}
              onClick={tocar}
              onLoad={() => resultado(daVez.url!, true)}
              onError={() => resultado(daVez.url!, false)}
            />
            {aberta && pontos.map((p) => {
              const b = bornes.find((x) => x.id === p.borne_id)
              if (!b) return null
              const marcado = marcados.includes(b.id)
              const oculto = ocultos.has(b.id)
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => aoEscolher?.(b)}
                  aria-current={marcado || undefined}
                  aria-label={`${nomeDoPonto(b)}${oculto ? `, ${TITULO_INCOMPLETO}` : ''}`}
                  style={{ left: `${Number(p.x) * 100}%`, top: `${Number(p.y) * 100}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 font-mono font-bold shadow ${tamanho} ${
                    marcado ? destaque : normal
                  } ${oculto ? 'border-red-600' : 'border-blue-950'} ${aoTocarImagem ? 'pointer-events-none' : ''}`}
                >
                  {b.marcacao}
                </button>
              )
            })}
          </div>
        </div>
      )}
      {aberta && emDestaque.length > 0 && (
        <p className="text-sm text-slate-700">
          Em destaque: <span className="font-mono font-semibold">{emDestaque.map(nomeEmDestaque).join(', ')}</span>
        </p>
      )}
    </figure>
  )
}
