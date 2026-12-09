import { useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Session } from '@supabase/supabase-js'
import { Deviations, Kanban, NewOrder, Procedures } from './board'
import { Brand, ErrorMessage } from './components'
import { client, request, type Board, type Detail, type Order, type Payload } from './data'
import { OrderDetail } from './order'
import { QuadrosApp } from './quadro/app'
import { demoRequest, isDemoOrder, resetDemo } from './demo'
import { WorkspaceRequest, useWorkspaceRequest } from './workspace-api'
import '@fontsource/poppins/latin-400.css'
import '@fontsource/poppins/latin-500.css'
import '@fontsource/poppins/latin-600.css'
import '@fontsource/poppins/latin-700.css'
import '@fontsource/poppins/latin-800.css'
import './style.css'

type Page = 'board' | 'procedures' | 'issues' | 'detail' | 'create'
const pageTitles = { board: 'Ordens', procedures: 'Procedimentos', issues: 'Desvios' } as const
const orderFromUrl = () => new URLSearchParams(location.search).get('ordem')

function App({ onQuadros }: { onQuadros: () => void }) {
  const [session, setSession] = useState<Session | null | undefined>()
  useEffect(() => {
    const subscription = client?.auth.onAuthStateChange((_, next) => setSession(next)).data.subscription
    return () => subscription?.unsubscribe()
  }, [])
  const [linkedOrder, setLinkedOrder] = useState(orderFromUrl)
  useEffect(() => {
    const sync = () => setLinkedOrder(orderFromUrl())
    addEventListener('popstate', sync)
    return () => removeEventListener('popstate', sync)
  }, [])

  if (client && session === undefined && !isDemoOrder(linkedOrder)) {
    return <WorkspaceFrame><p role="status">Abrindo Bancada Digital…</p></WorkspaceFrame>
  }
  const demo = !session || isDemoOrder(linkedOrder) || new URLSearchParams(location.search).has('demo')
  return <WorkspaceRequest.Provider value={demo ? demoRequest : request}>
    <Workspace key={demo ? 'demo' : session?.user.id} demo={demo}
      canReturnToProduction={Boolean(session)} onNavigate={setLinkedOrder} onQuadros={onQuadros} productionLink={demo && !isDemoOrder(linkedOrder) ? linkedOrder : null} />
  </WorkspaceRequest.Provider>
}

function WorkspaceFrame({ sidebar, children }: { sidebar?: ReactNode; children: ReactNode }) {
  return <div className="workspace">
    <aside className="side"><Brand />{sidebar}</aside>
    <main className="main">{children}</main>
  </div>
}

function Workspace({ demo, canReturnToProduction, productionLink, onNavigate, onQuadros }: {
  demo: boolean; canReturnToProduction: boolean; productionLink: string | null; onNavigate: (id: string | null) => void; onQuadros: () => void
}) {
  const api = useWorkspaceRequest()
  const readOrder = () => {
    const id = orderFromUrl()
    return isDemoOrder(id) === demo ? id : null
  }
  const [orderId, setOrderId] = useState(readOrder)
  const [page, setPage] = useState<Page>(orderId ? 'detail' : 'board')
  const [board, setBoard] = useState<Board>()
  const [detail, setDetail] = useState<Detail>()
  const [error, setError] = useState('')
  const [detailError, setDetailError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    function handleHistory() {
      const id = orderFromUrl()
      const visibleId = isDemoOrder(id) === demo ? id : null
      setOrderId(visibleId)
      setPage(visibleId ? 'detail' : 'board')
    }
    addEventListener('popstate', handleHistory)
    return () => removeEventListener('popstate', handleHistory)
  }, [demo])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setDetailError('')
    const base = api<Board>('board').then(result => {
      if (active) setBoard(result)
    }).catch(failure => {
      if (active) setError(failure.message)
    })
    const selected = orderId ? api<Detail>('detail', { order_id: orderId }).then(result => {
      if (active) setDetail(result)
    }).catch(failure => {
      if (active) {
        setDetail(undefined)
        setDetailError(failure.message)
      }
    }) : Promise.resolve()
    void Promise.all([base, selected]).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [api, orderId, refresh])

  function go(next: Page, nextId: string | null = null) {
    const url = new URL('/', location.origin)
    if (nextId) url.searchParams.set('ordem', nextId)
    if (!nextId && demo && canReturnToProduction) url.searchParams.set('demo', '1')
    if (location.href !== url.href) history.pushState(null, '', url)
    onNavigate(nextId)
    setOrderId(nextId)
    setDetailError('')
    setPage(next)
  }
  const open = (id: string) => go('detail', id)

  async function mutate(action: string, payload: Payload) {
    await api(action, payload)
    setRefresh(value => value + 1)
  }

  return <WorkspaceFrame sidebar={<>
      <nav aria-label="Menu principal">{Object.entries(pageTitles).map(([target, label]) =>
        <button key={target} aria-current={page === target || (target === 'board' && ['detail','create'].includes(page)) ? 'page' : undefined}
          onClick={() => go(target as Page)}>{label}</button>)}
        <button onClick={() => onQuadros()}>Quadros</button></nav>
      <div className="account">{demo ? <>
        <strong>Demonstração</strong><small>Ambiente local</small>
        {canReturnToProduction && <a className="text-button" href="/">Abrir produção</a>}
        </> : <>
        {board && <><strong>{board.member.name}</strong>
          <small>{board.member.role === 'engenharia' ? 'Engenharia' : 'Operação'}</small></>}
        <button className="text-button" onClick={async () => {
          const { error: logoutError } = await client!.auth.signOut({ scope: 'local' })
          if (logoutError) setError('Não foi possível sair. Tente novamente.')
        }}>Sair</button>
      </>}</div>
    </>}>
      {board && <div className="topline"><span>Fabricação de quadros</span>
        <button className="text-button" disabled={loading} onClick={() => setRefresh(value => value + 1)}>{loading ? 'Atualizando…' : 'Atualizar'}</button>
      </div>}
      {demo && <div className="demo-status">
        <div><strong>Dados de demonstração</strong><p>Use exemplos fictícios. Ordens, alterações e fotos ficam neste navegador.</p></div>
        <button className="text-button" onClick={() => {
          if (!window.confirm('Apagar os registros de teste deste navegador e restaurar os exemplos?')) return
          resetDemo()
          go('board')
          setRefresh(value => value + 1)
        }}>Reiniciar demonstração</button>
      </div>}
      {productionLink && <p className="order-link-notice" role="status">Este link aponta para uma ordem de produção. Para consultá-la, acesse com uma sessão autorizada.</p>}
      <ErrorMessage message={error || (page === 'detail' ? detailError : '')} />
      {(error || detailError) && <div className="actions"><button className="secondary" onClick={() => setRefresh(value => value + 1)}>Tentar novamente</button>
        {page === 'detail' && <button className="secondary" onClick={() => go('board')}>Voltar às ordens</button>}</div>}
      {loading && (!board || (page === 'detail' && detail?.order.id !== orderId)) && <p role="status">Carregando…</p>}
      {board && !error && <>
        {page === 'board' && <Kanban board={board} onOrder={open} onCreate={() => go('create')}
          guide={demo ? <DemoGuide open={open} onProcedures={() => go('procedures')} /> : undefined} />}
        {page === 'procedures' && <Procedures board={board} mutate={mutate} />}
        {page === 'issues' && <Deviations board={board} onOrder={open} />}
        {page === 'create' && <NewOrder procedures={board.procedures} onBack={() => go('board')} onCreate={async payload => {
          const order = await api<Order>('create_order', payload)
          open(order.id)
        }} />}
        {page === 'detail' && detail && detail.order.id === orderId && !detailError &&
          <OrderDetail key={orderId} board={board} detail={detail} mutate={mutate} onBack={() => go('board')} />}
      </>}
  </WorkspaceFrame>
}

function DemoGuide({ open, onProcedures }: { open: (id: string) => void; onProcedures: () => void }) {
  return <section className="demo-guide" aria-label="Exercícios de bancada">
    <div><h2>Experimente o fluxo na bancada</h2>
      <p>Comece pela furação. Abra o procedimento, registre o checklist e acompanhe a mudança de etapa.</p>
      <button className="primary" onClick={() => open('demo-furacao')}>Abrir ordem DEMO-001</button></div>
    <div className="guide-links">
      <button className="secondary" onClick={onProcedures}>Consultar procedimentos</button>
      <button className="secondary" onClick={() => open('demo-expedicao')}>Conferir desvio na inspeção</button>
    </div>
  </section>
}

const quadrosFromUrl = () => new URLSearchParams(location.search).get('area') === 'quadros'

function Raiz() {
  const [quadros, setQuadros] = useState(quadrosFromUrl)
  useEffect(() => {
    const sync = () => setQuadros(quadrosFromUrl())
    addEventListener('popstate', sync)
    return () => removeEventListener('popstate', sync)
  }, [])
  const trocar = (para: boolean) => {
    history.pushState(null, '', para ? '/?area=quadros' : '/')
    setQuadros(para)
  }
  return quadros ? <QuadrosApp onVoltar={() => trocar(false)} /> : <App onQuadros={() => trocar(true)} />
}

createRoot(document.getElementById('root')!).render(<Raiz />)
