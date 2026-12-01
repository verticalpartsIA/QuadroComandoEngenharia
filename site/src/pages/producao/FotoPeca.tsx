import { createContext, useContext, useEffect, useState, type MouseEvent } from 'react'
import { supabase } from '../../auth/cliente'
import { urlDaPeca, type Peca, type Ponto } from '../../lib/quadro/dados.ts'
import type { Borne, Componente } from '../../lib/quadro/tipos.ts'
import { TITULO_INCOMPLETO } from './Guarda'

/** De onde vem o endereço da foto privada. Trocável só para conferir as telas sem o banco. */
export const EnderecoDaFoto = createContext<(arquivo: string) => Promise<string | null>>((arquivo) =>
  supabase ? urlDaPeca(supabase, arquivo) : Promise.resolve(null),
)

interface Props {
  componente: Componente
  peca: Peca
  pontos: Ponto[]
  bornes: Borne[]
  marcados: number[]
  ocultos?: ReadonlySet<number>
  aoEscolher?: (borne: Borne) => void
  /** Só na marcação dos pontos: onde a foto foi tocada, em frações da largura e da altura. */
  aoTocarFoto?: (x: number, y: number) => void
  /** Avisa qual foto está de fato desenhada na tela; null quando nenhuma está. Precisa ser uma função estável. */
  aoAbrir?: (arquivo: string | null) => void
}

const SEM_OCULTOS: ReadonlySet<number> = new Set()

/** Nome curto do borne no ponto: o que está gravado na peça, quando há. */
export const rotuloDoPonto = (b: Borne) => (b.rotulo ? `${b.marcacao} ${b.rotulo}` : b.marcacao)

/** A foto real da peça, com um botão sobre cada borne marcado. */
export default function FotoPeca({
  componente, peca, pontos, bornes, marcados, ocultos = SEM_OCULTOS, aoEscolher, aoTocarFoto, aoAbrir,
}: Props) {
  const endereco = useContext(EnderecoDaFoto)
  const [foto, setFoto] = useState<{ arquivo: string; url: string | null } | null>(null)
  const [ampliada, setAmpliada] = useState(false)
  // Ter o endereço não é ter a foto: o navegador ainda pode falhar ou bloquear a imagem.
  const [imagem, setImagem] = useState<{ url: string; abriu: boolean } | null>(null)

  useEffect(() => {
    let atual = true
    endereco(peca.arquivo).then(
      (url) => atual && setFoto({ arquivo: peca.arquivo, url }),
      () => atual && setFoto({ arquivo: peca.arquivo, url: null }),
    )
    return () => {
      atual = false
      aoAbrir?.(null)
    }
  }, [endereco, peca.arquivo, aoAbrir])

  // Endereço de outra foto nunca aparece com os pontos desta.
  const daVez = foto?.arquivo === peca.arquivo ? foto : null
  const meus = pontos.filter((p) => p.peca_id === peca.id)
  const desta = daVez?.url && imagem?.url === daVez.url ? imagem : null
  const aberta = desta?.abriu === true
  const falhou = !!daVez && (!daVez.url || desta?.abriu === false)

  function resultado(url: string, abriu: boolean) {
    setImagem({ url, abriu })
    aoAbrir?.(abriu ? peca.arquivo : null)
  }

  function tocar(e: MouseEvent<HTMLImageElement>) {
    if (!aoTocarFoto || !aberta) return
    const caixa = e.currentTarget.getBoundingClientRect()
    const fracao = (v: number) => Math.min(1, Math.max(0, Math.round(v * 10000) / 10000))
    aoTocarFoto(fracao((e.clientX - caixa.left) / caixa.width), fracao((e.clientY - caixa.top) / caixa.height))
  }

  return (
    <figure className="bg-white rounded-xl border border-slate-200 p-3 min-w-0 space-y-2">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <span className="font-mono font-bold text-blue-950">{componente.codigo}</span>{' '}
          <span className="text-slate-700">Foto da peça. Toque no borne.</span>
        </span>
        <button
          type="button"
          aria-pressed={ampliada}
          onClick={() => setAmpliada((a) => !a)}
          className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
        >
          {ampliada ? 'Ajustar à tela' : 'Ampliar'}
        </button>
      </figcaption>
      {!falhou && !aberta && <p role="status" className="text-sm text-slate-600">Carregando a foto…</p>}
      {falhou && (
        <p role="alert" className="text-sm font-medium text-red-700">
          Não foi possível abrir a foto.
          {aoTocarFoto && ' A marcação e a publicação ficam bloqueadas. Atualize a página; se continuar, avise o responsável.'}
        </p>
      )}
      {daVez?.url && !falhou && (
        // a rolagem fica dentro da moldura: a página não rola para o lado
        <div className="overflow-auto max-h-[75vh]">
          <div className="relative mx-auto" style={{ width: ampliada ? '220%' : '100%' }}>
            <img
              src={daVez.url}
              alt={`Foto da peça ${componente.codigo}`}
              width={peca.largura}
              height={peca.altura}
              className={`block w-full h-auto rounded ${aoTocarFoto ? 'cursor-crosshair' : ''}`}
              onClick={tocar}
              onLoad={() => resultado(daVez.url!, true)}
              onError={() => resultado(daVez.url!, false)}
            />
            {aberta && meus.map((p) => {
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
                  aria-label={`${componente.codigo} ${rotuloDoPonto(b)}${oculto ? `, ${TITULO_INCOMPLETO}` : ''}`}
                  style={{ left: `${Number(p.x) * 100}%`, top: `${Number(p.y) * 100}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 min-w-7 h-7 px-1 rounded-full border-2 font-mono text-xs font-bold shadow ${
                    marcado ? 'bg-yellow-400 text-slate-950 z-10 ring-4 ring-yellow-300' : 'bg-white/90 text-blue-950'
                  } ${oculto ? 'border-red-600' : 'border-blue-950'} ${aoTocarFoto ? 'pointer-events-none' : ''}`}
                >
                  {b.marcacao}
                </button>
              )
            })}
          </div>
        </div>
      )}
      {aberta && marcados.some((id) => meus.some((p) => p.borne_id === id)) && (
        <p className="text-sm text-slate-700">
          Em destaque:{' '}
          <span className="font-mono font-semibold">
            {bornes.filter((b) => marcados.includes(b.id) && meus.some((p) => p.borne_id === b.id)).map(rotuloDoPonto).join(', ')}
          </span>
        </p>
      )}
    </figure>
  )
}
