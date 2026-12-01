import type { Peca, Ponto } from '../../lib/quadro/dados.ts'
import type { Borne, Componente } from '../../lib/quadro/tipos.ts'
import ImagemComPontos, { type Interacao } from './ImagemComPontos'

interface Props extends Omit<Interacao, 'aoTocarImagem'> {
  componente: Componente
  peca: Peca
  pontos: Ponto[]
  /** Só na marcação dos pontos: onde a foto foi tocada, em frações da largura e da altura. */
  aoTocarFoto?: Interacao['aoTocarImagem']
}

const ZOOMS = [100, 220]

/** Nome curto do borne no ponto: o que está gravado na peça, quando há. */
export const rotuloDoPonto = (b: Borne) => (b.rotulo ? `${b.marcacao} ${b.rotulo}` : b.marcacao)

/** A foto real da peça, com um botão sobre cada borne marcado. */
export default function FotoPeca({ componente, peca, pontos, aoTocarFoto, ...interacao }: Props) {
  return (
    <ImagemComPontos
      {...interacao}
      arquivo={peca.arquivo}
      largura={peca.largura}
      altura={peca.altura}
      alt={`Foto da peça ${componente.codigo}`}
      cabecalho={
        <span>
          <span className="font-mono font-bold text-blue-950">{componente.codigo}</span>{' '}
          <span className="text-slate-700">Foto da peça. Toque no borne.</span>
        </span>
      }
      pontos={pontos.filter((p) => p.peca_id === peca.id)}
      nomeDoPonto={(b) => `${componente.codigo} ${rotuloDoPonto(b)}`}
      nomeEmDestaque={rotuloDoPonto}
      aoTocarImagem={aoTocarFoto}
      zooms={ZOOMS}
    />
  )
}
