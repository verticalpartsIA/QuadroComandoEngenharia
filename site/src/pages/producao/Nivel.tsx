import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { NIVEIS } from '../../lib/quadro/tipos.ts'
import DesenhoComponente from './DesenhoComponente'
import { SeletorEstado, TEXTO_OCULTO, lerEstado, useVisao } from './Guarda'

export default function Nivel() {
  const { quadro, ligacoes, ocultos, admin } = useVisao()
  const { numero } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const estado = lerEstado(params)
  const nivel = NIVEIS.find((n) => String(n.numero) === numero)
  const componentes = nivel ? quadro.componentes.filter((c) => c.niveis.includes(nivel.numero)) : []
  const temOculto = quadro.bornes.some((b) => ocultos.has(b.id) && componentes.some((c) => c.id === b.componente_id))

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
          {componentes.length === 0 ? (
            <p className="text-slate-600">Em preparação.</p>
          ) : (
            <p className="text-sm text-slate-600">Toque no borne para ver onde ele liga.</p>
          )}
          {temOculto && (
            <p role="alert" className="p-3 rounded-lg border-2 border-red-300 bg-red-50 text-red-900 font-medium">
              {TEXTO_OCULTO}
            </p>
          )}
          <div className="space-y-3">
            {componentes.map((c) => (
              <DesenhoComponente
                key={c.id}
                componente={c}
                bornes={quadro.bornes}
                ligacoes={ligacoes}
                estado={estado}
                marcados={[]}
                admin={admin}
                ocultos={ocultos}
                aoEscolher={(b) => navigate(`/producao/borne/${b.id}?estado=${estado}`)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
