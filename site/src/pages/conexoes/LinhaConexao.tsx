// Uma ligação da obra: linha da tabela no computador, cartão no celular.
import { memo } from 'react'
import { CAMPOS } from '../../lib/conexoes/regras.ts'
import { situacaoDe, textoDe, type EstadoLinha, type Salvamento } from '../../lib/conexoes/salvamento.ts'

export const COLUNAS = [
  '✓', '#', 'Rede', 'Origem', 'Borne', 'Term.', 'Destino', 'Borne', 'Term.', 'Cor', 'mm²', 'Corte',
  'Observação Manual', 'Sua Observação',
]

// No cartão não há a posição da coluna para dizer de que ponta é o borne e o terminal.
const NO_CARTAO = [
  '✓ Montado', '#', 'Rede', 'Origem', 'Borne (origem)', 'Term. (origem)', 'Destino', 'Borne (destino)',
  'Term. (destino)', 'Cor', 'mm²', 'Corte', 'Observação Manual', 'Sua Observação',
]

interface Props {
  estado: EstadoLinha
  somenteLeitura: boolean
  salvamento: Salvamento
  /** Chamado também para reler a obra: a falha pode ser porque ela foi encerrada. */
  tentarDeNovo: (id: number) => void
  /** Só o administrador recebe; sem isto não há botão. */
  verHistorico?: (id: number) => void
}

function LinhaConexao({ estado, somenteLeitura, salvamento, tentarDeNovo, verHistorico }: Props) {
  const l = estado.banco
  const situacao = situacaoDe(estado)
  const marcando = estado.gravando === 'marca' || (!!estado.marca && !estado.marca.falhou)
  const falhaMarca = !!estado.marca?.falhou
  const semMarca = falhaMarca || estado.marcaRecusada
  // sem poder gravar, a única saída para o que ficou por salvar é descartar
  const descartavel = somenteLeitura && !estado.gravando && (estado.rascunho !== null || estado.marca !== null)

  function descartar() {
    if (window.confirm(`Descartar o que não foi salvo na linha ${l.tag}? O que não foi salvo será perdido.`))
      salvamento.descartarPendente(l.id)
  }
  const classe = [
    l.montado ? 'cx-feita' : l.perigo ? 'cx-perigo' : l.alerta ? 'cx-alerta' : '',
    l.retirada ? 'cx-retirada' : '',
    situacao === 'falhou' || situacao === 'conflito' ? 'cx-com-problema' : '',
  ].join(' ')

  const celula = (i: number, conteudo: React.ReactNode, classeCelula?: string) => (
    <td data-rotulo={NO_CARTAO[i]} className={classeCelula}>
      <div className="cx-valor">{conteudo}</div>
    </td>
  )

  return (
    <tr id={`cx-linha-${l.id}`} className={classe}>
      {celula(
        0,
        l.retirada ? (
          <>
            <span className="sr-only">Linha retirada</span>
            <span className="cx-so-impressao cx-marca-impressa">RETIRADA</span>
          </>
        ) : (
          <>
            <span className="cx-so-impressao cx-marca-impressa">{l.montado ? '✓' : '☐'}</span>
            <input
              type="checkbox"
              aria-label={`Montado: ${l.tag}`}
              checked={l.montado}
              disabled={somenteLeitura || marcando}
              onChange={(e) => salvamento.marcar(l.id, e.target.checked)}
            />
            {semMarca && <span className="cx-nao-marcou">Não salvou</span>}
          </>
        ),
        'cx-caixa',
      )}
      {celula(
        1,
        <>
          <span className="cx-tag">{l.tag}</span>
          {l.perigo && <span className="cx-selo cx-selo-perigo">PERIGO</span>}
          {l.alerta && <span className="cx-selo cx-selo-alerta">ATENÇÃO</span>}
          {l.alterada && <span className="cx-selo cx-selo-alterada">ALTERADA</span>}
        </>,
      )}
      {celula(2, l.rede)}
      {celula(3, l.orig)}
      {celula(4, <strong>{l.borne_orig}</strong>)}
      {celula(5, l.term_orig)}
      {celula(6, l.dest)}
      {celula(7, <strong>{l.borne_dest}</strong>)}
      {celula(8, l.term_dest)}
      {celula(
        9,
        <>
          <span className="cx-cor" data-cor={l.cor} aria-hidden="true" />
          {l.cor}
        </>,
      )}
      {celula(10, l.mm2)}
      {celula(11, <strong>{l.corte}</strong>)}
      {celula(
        12,
        <>
          <div className="cx-manual">{l.obs_manual}</div>
          {Object.entries(l.antes ?? {}).map(([campo, valor]) => (
            <div key={campo} className="cx-antes">
              Antes: {CAMPOS[campo] ?? campo} {valor}
            </div>
          ))}
        </>,
        'cx-col-manual',
      )}
      {celula(
        13,
        <>
          <textarea
            className="cx-obs"
            aria-label={`Sua observação: ${l.tag}`}
            placeholder={somenteLeitura ? '' : 'Anote aqui...'}
            rows={1}
            readOnly={somenteLeitura}
            value={textoDe(estado)}
            onChange={(e) => salvamento.digitar(l.id, e.target.value)}
            onBlur={() => salvamento.gravarObs(l.id)}
          />
          <div role="status" className="cx-situacao">
            {situacao === 'salvando' && <span>Salvando</span>}
            {situacao === 'salvo' && <span className="cx-verde">Salvo</span>}
            {situacao === 'parado' && estado.rascunho !== null && <span>Ainda não salvo</span>}
            {(estado.falhaObs || falhaMarca) && (
              <div className="cx-erro">
                <strong>Não salvou</strong>
                {falhaMarca && ` a marcação (${estado.marca!.valor ? 'marcar' : 'desmarcar'})`}
                {falhaMarca && estado.falhaObs && ' nem'}
                {estado.falhaObs && ' a observação'}
                {!somenteLeitura && (
                  <div className="cx-acoes">
                    <button type="button" onClick={() => tentarDeNovo(l.id)}>Tentar de novo</button>
                    {falhaMarca && (
                      <button type="button" onClick={() => salvamento.dispensarAviso(l.id)}>
                        Desistir da marcação
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            {estado.marcaRecusada && (
              <div className="cx-erro">
                <strong>Não salvou</strong> a marcação: a linha mudou. Confira a linha e marque de novo.
                <div className="cx-acoes">
                  <button type="button" onClick={() => salvamento.dispensarAviso(l.id)}>Entendi</button>
                </div>
              </div>
            )}
            {estado.conflito && (
              <div className="cx-erro">
                <strong>Não salvou</strong>: outra pessoa mudou esta linha. No campo está o seu texto.
                <div className="cx-do-banco">
                  Texto no banco: {l.obs ? <q>{l.obs}</q> : <em>(vazio)</em>}
                </div>
                {!somenteLeitura && (
                  <div className="cx-acoes">
                    <button type="button" onClick={() => salvamento.escolherMeu(l.id)}>Gravar o meu texto</button>
                    <button type="button" onClick={() => salvamento.usarBanco(l.id)}>Usar o texto do banco</button>
                  </div>
                )}
              </div>
            )}
            {somenteLeitura && estado.rascunho !== null && (
              <div className="cx-erro">O texto do campo não está salvo: a obra está encerrada.</div>
            )}
            {descartavel && (
              <div className="cx-acoes">
                <button type="button" onClick={descartar}>Descartar</button>
              </div>
            )}
          </div>
          {verHistorico && (
            <button type="button" className="cx-ver-historico" onClick={() => verHistorico(l.id)}>
              Histórico<span className="sr-only"> da linha {l.tag}</span>
            </button>
          )}
          {/* no papel só sai o que está salvo: o campo, que pode ter texto não salvo, não é impresso */}
          <div className="cx-so-impressao">
            <div className="cx-obs-impressa">{l.obs}</div>
            {estado.rascunho !== null && <div className="cx-nao-impresso">Há texto não salvo, não impresso.</div>}
            {estado.marca && <div className="cx-nao-impresso">Marcação não salva: o ✓ é o salvo.</div>}
          </div>
        </>,
        'cx-col-obs',
      )}
    </tr>
  )
}

// o estado de cada linha só é trocado quando ela muda: digitar numa não redesenha as outras
export default memo(LinhaConexao)
