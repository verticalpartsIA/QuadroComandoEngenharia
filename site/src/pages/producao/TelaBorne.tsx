import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { montarResposta, type Passo } from '../../lib/quadro/caminhos.ts'
import type { Componente, Ligacao } from '../../lib/quadro/tipos.ts'
import type { Referencia } from '../../lib/quadro/dados.ts'
import Caminhos from './Caminhos'
import DesenhoComponente from './DesenhoComponente'
import DiagramaLinha from './DiagramaLinha'
import FotoPeca from './FotoPeca'
import RecorteDesenho from './RecorteDesenho'
import { temPontoOculto } from '../../lib/quadro/pontos.ts'
import ResumoBancada from './ResumoBancada'
import { LidoAs, SeletorEstado, Selo, TEXTO_OCULTO, TITULO_INCOMPLETO, lerEstado, nomeBorne, useVisao } from './Guarda'

export const INCLUI_NAO_CONFIRMADA = 'Inclui ligação ainda não confirmada'

export const AVISO_FIXO =
  'Antes de tocar: desligue todas as alimentações e a bateria da ERB, espere no mínimo 10 minutos e confirme a ausência de tensão. O QFB3 continua energizado com o QF desligado. Não toque nos bornes do motor de ímã permanente: ele gera tensão se girar.'

const ABAS = ['Como está montado', 'Desenho do fabricante', 'Manual e catálogo'] as const
type Aba = (typeof ABAS)[number]

/** "a", "a e b", "a, b e c". */
const juntar = (nomes: string[]) =>
  nomes.length < 2 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : 'data não informada')

export default function TelaBorne() {
  const { quadro, ligacoes, textos, ocultos, admin, lidoEm } = useVisao()
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [aba, setAba] = useState<Aba>('Como está montado')
  const estado = lerEstado(params)
  const origem = quadro.bornes.find((b) => String(b.id) === id)

  if (!origem)
    return (
      <div className="space-y-4">
        <Link to="/producao" className="text-sm font-medium text-blue-800 underline">← Níveis</Link>
        <p>Borne não encontrado.</p>
      </div>
    )

  const componente = quadro.componentes.find((c) => c.id === origem.componente_id)
  const nome = (borne: number) => nomeBorne(borne, quadro.bornes, quadro.componentes)
  const ir = (borne: number) => navigate(`/producao/borne/${borne}?estado=${estado}`)
  const resposta = montarResposta(origem.id, ligacoes, ocultos, estado)
  const destinos = [...new Set(resposta.diretos.map((p) => p.para))]
  // Só o administrador recebe linha não confirmada; a resposta grande não pode parecer liberada sem aviso.
  const incluiNaoConfirmada = admin && resposta.diretos.some((p) => p.ligacao.situacao !== 'confirmada')

  // Verde só quando tudo o que a resposta grande afirma está confirmado.
  const liberada = resposta.diretos.length > 0 && resposta.diretos.every((p) => p.ligacao.situacao === 'confirmada')
  const assinaturas = [
    ...new Set(
      resposta.diretos.map(
        (p) => `Confirmado por ${p.ligacao.confirmada_por_nome ?? 'nome não informado'} em ${data(p.ligacao.confirmada_em)}`,
      ),
    ),
  ]
  const quemConfirmou = assinaturas.length === 1 ? assinaturas[0] : 'Ligações diretas confirmadas'

  let principal: string
  if (resposta.semLiberacao) principal = TEXTO_OCULTO
  else if (!resposta.passos.length) principal = 'Nenhuma ligação cadastrada neste borne.'
  else if (!destinos.length) principal = `${nome(origem.id)}: sem fio direto. Veja os caminhos abaixo.`
  else principal = `${nome(origem.id)} → ${juntar(destinos.map(nome))}`

  // Desenho da origem e do componente de cada destino direto, com os bornes marcados.
  const desenhos: { componente: Componente; marcados: number[] }[] = []
  for (const borne of [origem.id, ...destinos]) {
    const b = quadro.bornes.find((x) => x.id === borne)
    const c = b && quadro.componentes.find((x) => x.id === b.componente_id)
    if (!b || !c) continue
    const ja = desenhos.find((d) => d.componente.id === c.id)
    if (ja) ja.marcados.push(b.id)
    else desenhos.push({ componente: c, marcados: [b.id] })
  }

  const doBorne = textos.filter((t) => t.borne_id === origem.id)
  const doComponente = textos.filter((t) => t.borne_id === null && t.componente_id === origem.componente_id)
  const referencias = quadro.referencias.filter((r) => componente?.niveis.includes(r.nivel))
  // Recortes em que este borne está marcado. Sem liberação, nenhum: o desenho sugeriria uma ligação.
  const recortes = resposta.semLiberacao
    ? []
    : quadro.recortes.filter((r) => quadro.pontosRecorte.some((p) => p.recorte_id === r.id && p.borne_id === origem.id))

  return (
    <div className="space-y-4">
      <p role="note" className="p-3 rounded-lg border-2 border-yellow-400 bg-yellow-50 text-sm font-medium text-slate-900">
        {AVISO_FIXO}
      </p>

      <div>
        <Link to="/producao" className="text-sm font-medium text-blue-800 underline">← Níveis</Link>
        <h1 className="text-lg font-semibold text-slate-700 mt-1">
          Borne <span className="font-mono text-blue-950">{nome(origem.id)}</span>
          {componente && <span className="block text-sm font-normal text-slate-600">{componente.nome}</span>}
        </h1>
      </div>

      <div role="tablist" aria-label="Como ver este borne" className="flex flex-wrap gap-1 border-b border-slate-300">
        {ABAS.map((a) => (
          <button
            key={a}
            role="tab"
            aria-selected={a === aba}
            onClick={() => setAba(a)}
            className={`px-3 py-2 -mb-px rounded-t-lg border text-sm font-medium ${
              a === aba
                ? 'bg-white border-slate-300 border-b-white text-blue-950 font-semibold'
                : 'bg-slate-100 border-transparent text-slate-600 hover:text-blue-950'
            }`}
          >
            {a}
          </button>
        ))}
      </div>

      {aba === 'Como está montado' && (
        <div role="tabpanel" className="space-y-4">
          <SeletorEstado estado={estado} mudar={(e) => setParams({ estado: e }, { replace: true })} />

          <p
            aria-live="polite"
            className={`p-4 rounded-xl font-bold break-words border-2 ${
              resposta.semLiberacao
                ? 'bg-red-50 border-red-300 text-red-800 text-xl'
                : !destinos.length
                  ? 'bg-slate-50 border-slate-300 text-slate-900 text-xl'
                  : liberada
                    ? 'bg-green-100 border-green-600 text-green-900 text-2xl sm:text-3xl'
                    : 'bg-amber-50 border-dashed border-amber-500 text-slate-900 text-2xl sm:text-3xl'
            }`}
          >
            {liberada && destinos.length > 0 && <span className="block text-sm font-medium">✓ {quemConfirmou}</span>}
            {principal}
            {incluiNaoConfirmada && (
              <span className="mt-2 block w-fit px-2 py-1 rounded border-2 border-dashed border-amber-400 bg-amber-100 font-sans text-base font-bold text-amber-950">
                {INCLUI_NAO_CONFIRMADA}
              </span>
            )}
          </p>
          <LidoAs quando={lidoEm} />

          <CaminhoIncompleto bornes={resposta.incompletos} nome={nome} />

          {resposta.diretos.length > 0 && (
            <section className="space-y-2" aria-label="Ligações diretas">
              {resposta.diretos.map((p) => (
                <Direta key={p.ligacao.id} passo={p} destino={nome(p.para)} admin={admin} />
              ))}
            </section>
          )}

          {!resposta.semLiberacao && (doBorne.length > 0 || doComponente.length > 0) && (
            <section className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
              <h2 className="font-semibold text-slate-900">O que faz</h2>
              {[...doBorne, ...doComponente].map((t) => (
                <p key={t.id} className="text-slate-800 whitespace-pre-wrap">
                  {t.borne_id === null && <span className="text-xs text-slate-500 block">{componente?.codigo}</span>}
                  {t.texto} {admin && <Selo situacao={t.situacao} />}
                </p>
              ))}
            </section>
          )}

          {resposta.passos.length > 0 && (
            <section className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
              <h2 className="font-semibold text-slate-900">De → para</h2>
              <DiagramaLinha origem={origem.id} passos={resposta.passos} nome={nome} aoEscolher={ir} />
              <p className="text-xs text-slate-500">Linha cheia: confirmada. Tracejada: ainda não confirmada.</p>
            </section>
          )}

          {/* Sem liberação, nada além do aviso: nem foto marcada, nem desenho, nem texto que sugira ligação. */}
          <section className="space-y-3" aria-label="Fotos">
            {!resposta.semLiberacao &&
              desenhos.map((d) => {
                const peca = quadro.pecas.find((p) => p.componente_id === d.componente.id)
                return peca ? (
                  <FotoPeca
                    key={d.componente.id}
                    componente={d.componente}
                    peca={peca}
                    pontos={quadro.pontos}
                    bornes={quadro.bornes}
                    marcados={d.marcados}
                    ocultos={ocultos}
                    aoEscolher={(b) => ir(b.id)}
                  />
                ) : null
              })}
          </section>

          <section className="space-y-3" aria-label="Desenhos">
            {!resposta.semLiberacao && desenhos.map((d) => (
              <DesenhoComponente
                key={d.componente.id}
                componente={d.componente}
                bornes={quadro.bornes}
                ligacoes={ligacoes}
                estado={estado}
                marcados={d.marcados}
                admin={admin}
                ocultos={ocultos}
                aoEscolher={(b) => ir(b.id)}
              />
            ))}
          </section>

          {resposta.passos.length > 0 && (
            <section className="bg-white rounded-xl border border-slate-200 p-3">
              <h2 className="font-semibold text-slate-900 mb-2">Todos os caminhos</h2>
              <Caminhos
                origem={origem.id}
                passos={resposta.passos}
                bornes={quadro.bornes}
                componentes={quadro.componentes}
                incompletos={resposta.incompletos}
                admin={admin}
                aoEscolher={ir}
              />
            </section>
          )}

          {!resposta.semLiberacao && componente && (
            <ResumoBancada
              componente={componente}
              bornes={quadro.bornes}
              componentes={quadro.componentes}
              ligacoes={ligacoes}
              ocultos={ocultos}
              admin={admin}
              aoEscolher={ir}
            />
          )}
        </div>
      )}

      {aba === 'Desenho do fabricante' && (
        <Referencias lista={referencias.filter((r) => r.tipo === 'desenho')}>
          {/* o aviso vale também nesta aba: sem ele, o desenho pareceria mostrar o caminho inteiro */}
          <CaminhoIncompleto bornes={resposta.incompletos} nome={nome} />
          {temPontoOculto(recortes, quadro.pontosRecorte, ocultos) && (
            <p className="p-3 rounded-lg border-2 border-red-300 bg-red-50 text-sm font-medium text-red-900">
              Ponto com borda vermelha: {TITULO_INCOMPLETO}. {TEXTO_OCULTO}
            </p>
          )}
          {recortes.map((r) => (
            <RecorteDesenho
              key={r.id}
              recorte={r}
              pontos={quadro.pontosRecorte}
              componentes={quadro.componentes}
              bornes={quadro.bornes}
              marcados={[origem.id, ...destinos]}
              ocultos={ocultos}
              aoEscolher={(b) => ir(b.id)}
            />
          ))}
        </Referencias>
      )}
      {aba === 'Manual e catálogo' && <Referencias lista={referencias.filter((r) => r.tipo === 'manual')} />}
    </div>
  )
}

/** Os bornes do caminho que seguem por algo ainda não liberado. Nada, quando não há nenhum. */
function CaminhoIncompleto({ bornes, nome }: { bornes: number[]; nome: (borne: number) => string }) {
  if (!bornes.length) return null
  return (
    <section role="alert" className="p-3 rounded-lg border-2 border-red-300 bg-red-50 text-red-900 space-y-1">
      <h2 className="font-bold">{TITULO_INCOMPLETO}</h2>
      <ul className="space-y-1 text-sm">
        {bornes.map((b) => (
          <li key={b}>
            <span className="font-mono font-semibold">{nome(b)}</span>: {TEXTO_OCULTO}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Direta({ passo, destino, admin }: { passo: Passo; destino: string; admin: boolean }) {
  const l: Ligacao = passo.ligacao
  const tipo =
    l.tipo === 'fio'
      ? l.numero_lista === null ? 'Fio' : `Fio nº ${l.numero_lista}`
      : l.tipo === 'jumper' ? 'JUMPER' : 'Trilha da placa'
  const detalhes = [
    l.cor && `cor ${l.cor}`,
    l.secao_mm2 !== null && `seção ${String(l.secao_mm2).replace('.', ',')} mm²`,
    l.comprimento_cm !== null && `comprimento ${l.comprimento_cm} cm`,
  ].filter(Boolean)
  const confirmada = l.situacao === 'confirmada'
  return (
    <article
      className={`p-3 rounded-lg border-2 ${confirmada ? 'border-green-600 bg-green-50' : 'border-dashed border-amber-400 bg-amber-50'}`}
    >
      <p className="font-semibold text-slate-900">
        {tipo} → <span className="font-mono">{destino}</span> {admin && <Selo situacao={l.situacao} />}
      </p>
      {confirmada && (
        <p className="text-sm text-green-900">
          Confirmado por {l.confirmada_por_nome ?? 'nome não informado'} em {data(l.confirmada_em)}
        </p>
      )}
      {detalhes.length > 0 && <p className="text-sm text-slate-700">{detalhes.join(' · ')}</p>}
    </article>
  )
}

/** `children` aparece acima das referências. */
function Referencias({ lista, children }: { lista: Referencia[]; children?: ReactNode }) {
  return (
    <div role="tabpanel" className="space-y-2">
      {children}
      <p className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-sm font-semibold text-slate-900">
        Referência do fabricante, não é a montagem VerticalParts
      </p>
      {lista.length === 0 && <p className="text-slate-600">Nenhuma referência cadastrada para os níveis deste componente.</p>}
      <ul className="space-y-2">
        {lista.map((r) => (
          <li key={r.id} className="bg-white rounded-lg border border-slate-200 p-3">
            <p className="font-medium text-slate-900">{r.documento}</p>
            <p className="text-sm text-slate-600">Página {r.pagina} · nível {r.nivel}</p>
            <p className="text-sm text-slate-800">{r.descricao}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}
