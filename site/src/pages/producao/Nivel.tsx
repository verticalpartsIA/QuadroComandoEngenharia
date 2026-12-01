import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { NIVEIS } from '../../lib/quadro/tipos.ts'
import DesenhoComponente from './DesenhoComponente'
import FotoPeca from './FotoPeca'
import RecorteDesenho from './RecorteDesenho'
import ResumoBancada from './ResumoBancada'
import { SeletorEstado, TEXTO_OCULTO, lerEstado, useVisao } from './Guarda'

export default function Nivel() {
  const { quadro, ligacoes, ocultos, admin } = useVisao()
  const { numero } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const estado = lerEstado(params)
  const nivel = NIVEIS.find((n) => String(n.numero) === numero)
  const componentes = nivel ? quadro.componentes.filter((c) => c.niveis.includes(nivel.numero)) : []
  // um recorte aparece no nível dele, mesmo que o nível ainda não tenha componente
  const recortes = quadro.recortes.filter((r) => r.nivel === nivel?.numero)
  // o recorte pode ter ponto em componente de outro nível: o aviso vale para esse borne também
  const temOculto = quadro.bornes.some(
    (b) =>
      ocultos.has(b.id) &&
      (componentes.some((c) => c.id === b.componente_id) ||
        quadro.pontosRecorte.some((p) => p.borne_id === b.id && recortes.some((r) => r.id === p.recorte_id))),
  )
  const ir = (borne: number) => navigate(`/producao/borne/${borne}?estado=${estado}`)

  return (
    <div className="space-y-4">
      <Link to="/producao" className="text-sm font-medium text-blue-800 underline">
        ← Níveis
      </Link>
      {!nivel ? (
        <p>Nível não encontrado.</p>
      ) : (
        <>
          <h1 className="text-2xl font-bold text-slate-900">
            Nível {nivel.numero} · {nivel.titulo}
          </h1>
          <SeletorEstado estado={estado} mudar={(e) => setParams({ estado: e }, { replace: true })} />
          {componentes.length === 0 && recortes.length === 0 ? (
            <p className="text-slate-600">Em preparação.</p>
          ) : (
            <p className="text-sm text-slate-600">Toque no borne para ver onde ele liga.</p>
          )}
          {temOculto && (
            <p role="alert" className="p-3 rounded-lg border-2 border-red-300 bg-red-50 text-red-900 font-medium">
              {TEXTO_OCULTO}
            </p>
          )}
          {recortes.map((r) => (
            <section key={r.id} className="space-y-2" aria-label={r.titulo}>
              <RecorteDesenho
                recorte={r}
                pontos={quadro.pontosRecorte}
                componentes={quadro.componentes}
                bornes={quadro.bornes}
                marcados={[]}
                ocultos={ocultos}
                aoEscolher={(b) => ir(b.id)}
              />
              {admin && (
                <Link to={`/producao/recorte/${r.id}`} className="inline-block text-sm font-medium text-blue-800 underline">
                  Editar recorte
                </Link>
              )}
            </section>
          ))}
          {admin && (
            <Link
              to={`/producao/recorte/novo/${nivel.numero}`}
              className="inline-block text-sm font-medium text-blue-800 underline"
            >
              Novo recorte neste nível
            </Link>
          )}
          <div className="space-y-3">
            {componentes.map((c) => {
              const peca = quadro.pecas.find((p) => p.componente_id === c.id)
              return (
                <section key={c.id} className="space-y-2" aria-label={c.codigo}>
                  {peca && (
                    <FotoPeca
                      componente={c}
                      peca={peca}
                      pontos={quadro.pontos}
                      bornes={quadro.bornes}
                      marcados={[]}
                      ocultos={ocultos}
                      aoEscolher={(b) => ir(b.id)}
                    />
                  )}
                  <DesenhoComponente
                    componente={c}
                    bornes={quadro.bornes}
                    ligacoes={ligacoes}
                    estado={estado}
                    marcados={[]}
                    admin={admin}
                    ocultos={ocultos}
                    aoEscolher={(b) => ir(b.id)}
                  />
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold text-blue-900">
                      Resumo para bancada de {c.codigo}
                    </summary>
                    <div className="mt-2">
                      <ResumoBancada
                        componente={c}
                        bornes={quadro.bornes}
                        componentes={quadro.componentes}
                        ligacoes={ligacoes}
                        ocultos={ocultos}
                        admin={admin}
                        aoEscolher={ir}
                      />
                    </div>
                  </details>
                  {admin && (
                    <Link to={`/producao/foto/${c.id}`} className="inline-block text-sm font-medium text-blue-800 underline">
                      {peca ? 'Foto e pontos de ' : 'Enviar foto de '}
                      {c.codigo}
                    </Link>
                  )}
                </section>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
