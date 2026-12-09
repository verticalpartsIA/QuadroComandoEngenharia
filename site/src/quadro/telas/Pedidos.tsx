import { useQuadro } from '../app.tsx'
import { progresso } from '../pedido.ts'
import type { Pedido } from '../tipos.ts'

function Anel({ feitos, total }: { feitos: number; total: number }) {
  const raio = 18
  const circ = 2 * Math.PI * raio
  const parte = total === 0 ? 0 : feitos / total
  return <svg width="48" height="48" viewBox="0 0 48 48" role="img" aria-label={`${feitos} de ${total} itens feitos`}>
    <circle cx="24" cy="24" r={raio} fill="none" stroke="#d3dee5" strokeWidth="5" />
    <circle cx="24" cy="24" r={raio} fill="none" stroke="#1f9d73" strokeWidth="5" strokeLinecap="round"
      strokeDasharray={`${circ * parte} ${circ}`} transform="rotate(-90 24 24)" />
  </svg>
}

export function Pedidos({ onAbrir, versao = 0 }: { onAbrir: (p: Pedido) => void; versao?: number }) {
  const { store } = useQuadro()
  const pedidos = store.listar()
  if (pedidos.length === 0) return <p className="muted" data-versao={versao}>Nenhum pedido ainda. Crie o primeiro em “Novo pedido”.</p>
  return <ul className="quadros-pedidos" data-versao={versao}>
    {pedidos.map(p => {
      const { feitos, total } = progresso(p)
      return <li key={p.id}>
        <button className="quadros-cartao" onClick={() => onAbrir(p)}>
          <Anel feitos={feitos} total={total} />
          <span><strong>{p.numero}</strong><small>{p.cliente} · {p.obra}</small>
            <small>{p.variante.casaMaquinas ? 'MR' : 'MRL'} · {p.variante.tensao} V · {p.variante.potenciaKw} kW · rev. {p.revisao}</small></span>
        </button>
      </li>
    })}
  </ul>
}
