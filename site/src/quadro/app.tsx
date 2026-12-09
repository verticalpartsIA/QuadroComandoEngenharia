import { createContext, useContext, useMemo, useState } from 'react'
import { catalogoEmbutido } from './catalogo-embutido.ts'
import { criarStore } from './store.ts'
import type { QuadroStore } from './store.ts'
import type { Catalogo, Pedido } from './tipos.ts'
import { Entrevista } from './telas/Entrevista.tsx'
import { Pedidos } from './telas/Pedidos.tsx'
import './tema.css'

type Contexto = { catalogo: Catalogo; store: QuadroStore }
const QuadroContexto = createContext<Contexto | null>(null)

export function useQuadro(): Contexto {
  const contexto = useContext(QuadroContexto)
  if (!contexto) throw new Error('useQuadro só funciona dentro de <QuadrosApp />.')
  return contexto
}

const ETAPAS = ['Dados', 'Montagem', 'Fiação', 'Conferência', 'Folha final']
const ABAS = [
  { id: 'pedidos', titulo: 'Pedidos' },
  { id: 'cabos', titulo: 'Calculadora de cabos' },
  { id: 'observacoes', titulo: 'Observações' }
] as const
type Aba = typeof ABAS[number]['id']

export function QuadrosApp({ onVoltar }: { onVoltar?: () => void } = {}) {
  const contexto = useMemo<Contexto>(() => ({ catalogo: catalogoEmbutido, store: criarStore() }), [])
  const [aba, setAba] = useState<Aba>('pedidos')
  const [modo, setModo] = useState<'lista' | 'novo' | 'aberto'>('lista')
  const [aberto, setAberto] = useState<Pedido | null>(null)
  return <QuadroContexto.Provider value={contexto}>
    <div className="quadros">
      <aside className="quadros-lateral">
        <div>
          <h2>Quadros de comando</h2>
          <ol className="quadros-etapas" aria-label="Etapas do pedido">
            {ETAPAS.map((etapa, i) => <li key={etapa} aria-current={i === 0 ? 'step' : undefined}>{etapa}</li>)}
          </ol>
        </div>
        {onVoltar && <button className="quadros-voltar" onClick={onVoltar}>Voltar à Bancada</button>}
      </aside>
      <main className="quadros-principal">
        <nav className="quadros-abas" aria-label="Áreas de quadros">
          {ABAS.map(item => <button key={item.id} aria-current={aba === item.id ? 'page' : undefined} onClick={() => setAba(item.id)}>{item.titulo}</button>)}
        </nav>
        <p className="quadros-aviso" role="note">Dados de demonstração: o catálogo real entra depois da conferência da Engenharia.</p>
        {aba === 'pedidos' && <section>
          {modo === 'lista' && <>
            <div className="quadros-topo"><h1>Pedidos</h1><button className="quadros-primario" onClick={() => setModo('novo')}>Novo pedido</button></div>
            <Pedidos onAbrir={p => { setAberto(p); setModo('aberto') }} />
          </>}
          {modo === 'novo' && <>
            <button className="quadros-link" onClick={() => setModo('lista')}>← Voltar aos pedidos</button>
            <Entrevista onCriado={p => { setAberto(p); setModo('aberto') }} />
          </>}
          {modo === 'aberto' && aberto && <div className="quadros-cartao">
            <button className="quadros-link" onClick={() => setModo('lista')}>← Voltar aos pedidos</button>
            <h1>Pedido {aberto.numero}</h1>
            <p className="muted">O checklist deste pedido entra na próxima etapa.</p>
          </div>}
        </section>}
        {aba !== 'pedidos' && <section className="quadros-cartao">
          <h1>{ABAS.find(item => item.id === aba)?.titulo}</h1>
          <p className="muted">Em construção.</p>
        </section>}
      </main>
    </div>
  </QuadroContexto.Provider>
}
