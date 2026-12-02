// Um bloco da lista: título, regra, "gate", progresso e a tabela.
import type { Bloco } from '../../lib/conexoes/dados.ts'
import { indicadores } from '../../lib/conexoes/regras.ts'
import type { EstadoLinha, Salvamento } from '../../lib/conexoes/salvamento.ts'
import { metros } from './Indicadores'
import LinhaConexao, { COLUNAS } from './LinhaConexao'

interface Props {
  bloco: Bloco
  /** Todas as linhas do bloco: o subtítulo e o progresso não mudam com a busca. */
  todas: EstadoLinha[]
  visiveis: EstadoLinha[]
  aberto: boolean
  alternar: () => void
  somenteLeitura: boolean
  salvamento: Salvamento
  tentarDeNovo: (id: number) => void
  verHistorico?: (id: number) => void
}

export default function BlocoTabela(p: Props) {
  const n = indicadores(p.todas.map((e) => e.banco))
  const titulo = p.bloco.titulo || `Bloco ${p.bloco.numero}`
  return (
    <section className="cx-bloco">
      <div className="cx-bloco-topo">
        <div>
          <h2>
            <button type="button" aria-expanded={p.aberto} onClick={p.alternar}>{titulo}</button>
          </h2>
          <div className="cx-meta">
            {n.total} fios | Original: {metros(n.metrosOriginais)} m | Revisado: {metros(n.metrosRevisados)} m
          </div>
        </div>
        <div className="cx-progresso">
          <div className="cx-meta">
            <strong>{n.concluidos}/{n.total}</strong> concluídos
          </div>
          <div className="cx-barra">
            <div style={{ width: `${n.percentual}%` }} />
          </div>
        </div>
      </div>
      {p.aberto && (
        <>
          {p.bloco.regra && (
            <div className="cx-regra">
              <strong>📌 Regra:</strong> {p.bloco.regra}
            </div>
          )}
          {p.bloco.gate && (
            <div className="cx-gate">
              <strong>✅ {p.bloco.gate}</strong>
            </div>
          )}
          <div className="cx-rolagem">
            <table className="cx-tabela">
              <thead>
                <tr>
                  {COLUNAS.map((coluna, i) => (
                    <th key={i} className={i === 12 ? 'cx-col-manual' : i === 13 ? 'cx-col-obs' : undefined}>
                      {coluna}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {p.visiveis.map((e) => (
                  <LinhaConexao
                    key={e.banco.id}
                    estado={e}
                    somenteLeitura={p.somenteLeitura}
                    salvamento={p.salvamento}
                    tentarDeNovo={p.tentarDeNovo}
                    verHistorico={p.verHistorico}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
