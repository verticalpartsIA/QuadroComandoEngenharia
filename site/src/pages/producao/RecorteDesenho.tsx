import type { PontoRecorte, Recorte } from '../../lib/quadro/dados.ts'
import { AVISO_RECORTE } from '../../lib/quadro/pontos.ts'
import type { Componente } from '../../lib/quadro/tipos.ts'
import { rotuloDoPonto } from './FotoPeca'
import ImagemComPontos, { type Interacao } from './ImagemComPontos'

interface Props extends Interacao {
  recorte: Recorte
  /** Podem vir os de todos os recortes: só os deste aparecem. */
  pontos: PontoRecorte[]
  /** Para dizer de qual componente é cada ponto: o desenho tem vários, com marcações que se repetem. */
  componentes: Componente[]
}

const ZOOMS = [100, 220, 400]

/** Recorte do desenho do fabricante, com um botão sobre cada borne marcado. */
export default function RecorteDesenho({ recorte, pontos, componentes, ...interacao }: Props) {
  return (
    <ImagemComPontos
      {...interacao}
      arquivo={recorte.arquivo}
      largura={recorte.largura}
      altura={recorte.altura}
      alt={`Desenho do fabricante: ${recorte.titulo}, folha ${recorte.folha}`}
      cabecalho={
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="font-semibold text-slate-900">{recorte.titulo}</h2>
          <p className="text-sm text-slate-600">Folha {recorte.folha}</p>
          <p className="text-sm font-semibold text-amber-900">{AVISO_RECORTE}</p>
        </div>
      }
      pontos={pontos.filter((p) => p.recorte_id === recorte.id)}
      nomeDoPonto={(b) => `${componentes.find((c) => c.id === b.componente_id)?.codigo ?? '?'} ${rotuloDoPonto(b)}`}
      oQue="o desenho"
      zooms={ZOOMS}
      compacto
    />
  )
}
