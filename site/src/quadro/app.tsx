import { createContext, useContext, useMemo, useState } from 'react'
import { catalogoEmbutido } from './catalogo-embutido.ts'
import { criarStore } from './store.ts'
import type { QuadroStore } from './store.ts'
import type { Catalogo, Pedido } from './tipos.ts'
import { Entrevista } from './telas/Entrevista.tsx'
import { Pedidos } from './telas/Pedidos.tsx'
import { Checklist } from './telas/Checklist.tsx'
import { Folha } from './telas/Folha.tsx'
import { Instrucoes } from './telas/Instrucoes.tsx'
import { Etiquetas } from './telas/Etiquetas.tsx'
import { Calculadora } from './telas/Calculadora.tsx'
import { AtualizarCatalogo } from './telas/AtualizarCatalogo.tsx'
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
  const [vista, setVista] = useState<'checklist' | 'etiquetas' | 'instrucoes' | 'folha'>('checklist')
  const titulo = aba !== 'pedidos' ? ABAS.find(item => item.id === aba)!.titulo
    : modo === 'novo' ? 'Novo pedido' : modo === 'aberto' && aberto ? `Pedido ${aberto.numero}` : 'Pedidos'
  const etapa = aba === 'pedidos' ? (modo === 'novo' ? 0 : modo === 'aberto' ? (vista === 'folha' ? 4 : 1) : -1) : -1
  return <QuadroContexto.Provider value={contexto}>
    <div className="quadros">
      <aside className="quadros-lateral">
        <div className="quadros-marca-vp"><img src="/vp-logo-white.png" alt="VerticalParts" /></div>
        <nav className="quadros-menu" aria-label="Áreas de quadros">
          {ABAS.map(item => <button key={item.id} aria-current={aba === item.id ? 'page' : undefined}
            onClick={() => { setAba(item.id); if (item.id === 'pedidos') setModo('lista') }}>{item.titulo}</button>)}
        </nav>
        <div>
          <p className="quadros-rotulo-escuro">Etapas do pedido</p>
          <ol className="quadros-etapas" aria-label="Etapas do pedido">
            {ETAPAS.map((nome, i) => <li key={nome} aria-current={i === etapa ? 'step' : undefined}>{nome}</li>)}
          </ol>
        </div>
        {onVoltar && <button className="quadros-voltar" onClick={onVoltar}>Voltar à Bancada</button>}
      </aside>
      <div className="quadros-coluna">
        <header className="quadros-topbar"><h1>{titulo}</h1><span className="quadros-selo">Quadros de comando</span></header>
        <main className="quadros-principal">
          <p className="quadros-aviso" role="note">Catálogo real do quadro, em conferência da Engenharia: itens sem código de peça aparecem como PENDENTE e travam a folha final.</p>
          {aba === 'pedidos' && <section>
            {modo === 'lista' && <>
              <div className="quadros-topo"><div><span className="quadros-eyebrow">Fabricação</span><h2>Pedidos de quadro</h2></div>
                <button className="quadros-primario" onClick={() => setModo('novo')}>Novo pedido</button></div>
              <Pedidos onAbrir={p => { setAberto(p); setModo('aberto') }} />
            </>}
            {modo === 'novo' && <>
              <button className="quadros-link" onClick={() => setModo('lista')}>← Voltar aos pedidos</button>
              <Entrevista onCriado={p => { setAberto(p); setModo('aberto') }} />
            </>}
            {modo === 'aberto' && aberto && <>
              <button className="quadros-link" onClick={() => setModo('lista')}>← Voltar aos pedidos</button>
              <div className="quadros-abas" role="tablist">
                <button aria-current={vista === 'checklist' ? 'page' : undefined} onClick={() => setVista('checklist')}>Checklist</button>
                <button aria-current={vista === 'etiquetas' ? 'page' : undefined} onClick={() => setVista('etiquetas')}>Etiquetas</button>
                <button aria-current={vista === 'instrucoes' ? 'page' : undefined} onClick={() => setVista('instrucoes')}>Instruções</button>
                <button aria-current={vista === 'folha' ? 'page' : undefined} onClick={() => setVista('folha')}>Folha final</button>
              </div>
              <AtualizarCatalogo pedido={aberto} onAtualizado={setAberto} />
              {vista === 'checklist' ? <Checklist key={`${aberto.id}-${aberto.revisao}`} pedido={aberto} /> : vista === 'etiquetas' ? <Etiquetas key={`${aberto.id}-${aberto.revisao}`} pedido={aberto} /> : vista === 'instrucoes' ? <Instrucoes pedido={aberto} /> : <Folha pedido={aberto} />}
            </>}
          </section>}
          {aba === 'cabos' && <Calculadora />}
          {aba === 'observacoes' && <section className="quadros-cartao">
            <span className="quadros-eyebrow">Aprendizado</span><h2>Observações da bancada</h2>
            <p className="muted">Em construção. As observações já aparecem no checklist de cada pedido.</p>
          </section>}
        </main>
      </div>
    </div>
  </QuadroContexto.Provider>
}
