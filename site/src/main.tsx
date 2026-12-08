import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Session } from '@supabase/supabase-js'
import { Deviations, Kanban, NewOrder, Procedures } from './board'
import { Brand, ErrorMessage, SaveForm } from './components'
import { client, request, type Board, type Detail, type Order, type Payload } from './data'
import { OrderDetail } from './order'
import './style.css'

type Page = 'board' | 'procedures' | 'issues' | 'detail' | 'create'
const pageTitles = { board: 'Ordens', procedures: 'Procedimentos', issues: 'Desvios' } as const
const orderFromUrl = () => new URLSearchParams(location.search).get('ordem')

function App() {
  const [session, setSession] = useState<Session | null | undefined>()
  useEffect(() => {
    const subscription = client?.auth.onAuthStateChange((_, next) => setSession(next)).data.subscription
    return () => subscription?.unsubscribe()
  }, [])
  if (!client) return <Access><h1>Configuração pendente</h1><p className="muted">Configure a conexão com o Supabase para acessar a Bancada Digital.</p></Access>
  if (session === undefined) return <Access><p role="status">Carregando acesso…</p></Access>
  if (!session) return <Login />
  return <Workspace key={session.user.id} />
}

function Access({ children }: { children: React.ReactNode }) {
  return <main className="access">
    <section className="access-side"><Brand /><div><h1>Engenharia <br />e produção</h1><p>Instruções de trabalho, execução na bancada e histórico por quadro.</p></div></section>
    <section className="access-content"><div>{children}</div></section>
  </main>
}

function Login() {
  return <Access>
    <span className="eyebrow">Área interna</span><h1>Entrar na Bancada</h1>
    <SaveForm label="Entrar" onSave={async values => {
      const { error } = await client!.auth.signInWithPassword({ email: String(values.get('email')).trim(), password: String(values.get('password')) })
      if (error) throw new Error(error.status === 400 ? 'E-mail ou senha inválidos.' : 'Não foi possível entrar. Tente novamente.')
    }}>
      <label>E-mail<input name="email" type="email" autoComplete="username" required /></label>
      <label>Senha<input name="password" type="password" autoComplete="current-password" required /></label>
    </SaveForm>
  </Access>
}

function Workspace() {
  const [orderId, setOrderId] = useState(orderFromUrl)
  const [page, setPage] = useState<Page>(orderFromUrl() ? 'detail' : 'board')
  const [board, setBoard] = useState<Board>()
  const [detail, setDetail] = useState<Detail>()
  const [error, setError] = useState('')
  const [detailError, setDetailError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    function handleHistory() {
      const id = orderFromUrl()
      setOrderId(id)
      setPage(id ? 'detail' : 'board')
    }
    addEventListener('popstate', handleHistory)
    return () => removeEventListener('popstate', handleHistory)
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setDetailError('')
    const base = request<Board>('board').then(result => {
      if (active) setBoard(result)
    }).catch(failure => {
      if (active) setError(failure.message)
    })
    const selected = orderId ? request<Detail>('detail', { order_id: orderId }).then(result => {
      if (active) setDetail(result)
    }).catch(failure => {
      if (active) {
        setDetail(undefined)
        setDetailError(failure.message)
      }
    }) : Promise.resolve()
    void Promise.all([base, selected]).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [orderId, refresh])

  function go(next: Page, nextId: string | null = null) {
    const url = new URL('/', location.origin)
    if (nextId) url.searchParams.set('ordem', nextId)
    if (location.href !== url.href) history.pushState(null, '', url)
    setOrderId(nextId)
    setDetailError('')
    setPage(next)
  }
  const open = (id: string) => go('detail', id)

  async function mutate(action: string, payload: Payload) {
    await request(action, payload)
    setRefresh(value => value + 1)
  }

  return <div className="workspace">
    <aside className="side"><Brand />
      <nav aria-label="Menu principal">{Object.entries(pageTitles).map(([target, label]) =>
        <button key={target} aria-current={page === target || (target === 'board' && ['detail','create'].includes(page)) ? 'page' : undefined}
          onClick={() => go(target as Page)}>{label}</button>)}</nav>
      <div className="account">{board && <><strong>{board.member.name}</strong>
        <small>{board.member.role === 'engenharia' ? 'Engenharia' : 'Operação'}</small></>}
        <button className="text-button" onClick={async () => {
          const { error: logoutError } = await client!.auth.signOut({ scope: 'local' })
          if (logoutError) setError('Não foi possível sair. Tente novamente.')
        }}>Sair</button>
      </div>
    </aside>
    <main className="main">
      {board && <div className="topline"><span>Fabricação de quadros</span>
        <button className="text-button" disabled={loading} onClick={() => setRefresh(value => value + 1)}>{loading ? 'Atualizando…' : 'Atualizar'}</button>
      </div>}
      <ErrorMessage message={error || (page === 'detail' ? detailError : '')} />
      {(error || detailError) && <div className="actions"><button className="secondary" onClick={() => setRefresh(value => value + 1)}>Tentar novamente</button>
        {page === 'detail' && <button className="secondary" onClick={() => go('board')}>Voltar às ordens</button>}</div>}
      {loading && (!board || (page === 'detail' && detail?.order.id !== orderId)) && <p role="status">Carregando…</p>}
      {board && !error && <>
        {page === 'board' && <Kanban board={board} onOrder={open} onCreate={() => go('create')} />}
        {page === 'procedures' && <Procedures board={board} mutate={mutate} />}
        {page === 'issues' && <Deviations board={board} onOrder={open} />}
        {page === 'create' && <NewOrder procedures={board.procedures} onBack={() => go('board')} onCreate={async payload => {
          const order = await request<Order>('create_order', payload)
          open(order.id)
        }} />}
        {page === 'detail' && detail && detail.order.id === orderId && !detailError &&
          <OrderDetail key={orderId} board={board} detail={detail} mutate={mutate} onBack={() => go('board')} />}
      </>}
    </main>
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
