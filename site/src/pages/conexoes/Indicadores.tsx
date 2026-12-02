// Os cartões do alto, calculados das linhas da obra.
import type { Linha } from '../../lib/conexoes/dados.ts'
import { indicadores } from '../../lib/conexoes/regras.ts'

export const metros = (m: number) => m.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function Cartao({ rotulo, valor, sub, tom }: { rotulo: string; valor: string | number; sub?: string; tom?: string }) {
  return (
    <div className="cx-cartao">
      <div className="cx-cartao-rotulo">{rotulo}</div>
      <div className={`cx-cartao-valor ${tom ?? ''}`}>{valor}</div>
      {sub && <div className="cx-cartao-sub">{sub}</div>}
    </div>
  )
}

export default function Indicadores({ linhas }: { linhas: Linha[] }) {
  const n = indicadores(linhas)
  // a diferença é mostrada em cm; o arredondamento só tira o resto da conta com frações
  const diferenca = Math.round((n.metrosRevisados - n.metrosOriginais) * 100)
  return (
    <div className="cx-cartoes">
      <Cartao rotulo="Total de Fios" valor={n.total} sub="conexões orig↔dest" />
      <Cartao
        rotulo="Concluídos"
        valor={n.concluidos}
        tom="cx-verde"
        sub={`${n.percentual.toFixed(1)}% concluído`}
      />
      <Cartao rotulo="Pendentes" valor={n.pendentes} tom="cx-vermelho" />
      <Cartao
        rotulo="Metragem Revisada"
        valor={`${metros(n.metrosRevisados)} m`}
        sub={`${diferenca < 0 ? '−' : '+'}${Math.abs(diferenca)} cm vs original`}
      />
      <Cartao rotulo="Blocos" valor={n.blocos} />
    </div>
  )
}
