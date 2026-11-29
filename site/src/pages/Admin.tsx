import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { NOME_PERFIL, type Cadastro, type Perfil, type Situacao } from '../lib/access'
import { supabase } from '../lib/supabase'

const SITUACOES: Situacao[] = ['pendente', 'aprovado', 'suspenso', 'recusado']
const PERFIS = Object.keys(NOME_PERFIL) as Perfil[]

export function Admin() {
  const { cadastro } = useAuth()
  const [filtro, setFiltro] = useState<Situacao>('pendente')
  const [lista, setLista] = useState<Cadastro[] | null>(null)
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    const { data, error } = await supabase!.from('profiles').select('*').eq('status', filtro).order('created_at')
    setErro(error ? 'Não foi possível carregar os pedidos.' : '')
    setLista((data as Cadastro[] | null) ?? [])
  }, [filtro])

  useEffect(() => {
    setLista(null)
    carregar()
  }, [carregar])

  async function decidir(alvo: Cadastro, status: Situacao, role: Perfil | null) {
    const mudanca = role ? { status, role } : { status }
    // select() confirma que a linha mudou: com RLS, uma negação não gera erro, só zero linhas.
    const { data, error } = await supabase!.from('profiles').update(mudanca).eq('id', alvo.id).select('id')
    if (error || !data?.length) setErro('A alteração não foi aplicada.')
    else await carregar()
  }

  return (
    <section>
      <h1>Pedidos de acesso</h1>
      <div className="acoes">
        {SITUACOES.map((s) => (
          <button key={s} className={s === filtro ? '' : 'secundario'} aria-pressed={s === filtro} onClick={() => setFiltro(s)}>
            {s}
          </button>
        ))}
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {lista === null && <p role="status">Carregando…</p>}
      {lista?.length === 0 && <p>Nenhum pedido nesta situação.</p>}
      {lista?.map((p) => (
        <Linha key={p.id} pedido={p} proprio={p.id === cadastro?.id} decidir={decidir} />
      ))}
    </section>
  )
}

function Linha({
  pedido: p,
  proprio,
  decidir,
}: {
  pedido: Cadastro
  proprio: boolean
  decidir: (alvo: Cadastro, status: Situacao, role: Perfil | null) => void
}) {
  // O pedido nunca traz 'admin', então administrador nunca vem pré-selecionado para quem está pendente.
  const [perfil, setPerfil] = useState<Perfil>(p.role ?? p.requested_type)
  return (
    <article className="cartao larga">
      <h2>{p.full_name}</h2>
      <p>
        {p.email} · {p.company || 'sem empresa'}
        <br />
        Pediu como {NOME_PERFIL[p.requested_type]}
        {p.order_ref && ` · pedido/quadro: ${p.order_ref}`} · {new Date(p.created_at).toLocaleDateString('pt-BR')}
      </p>
      {proprio ? (
        <p className="nota">Este é o seu cadastro. Ele não pode ser alterado por aqui.</p>
      ) : (
        <div className="acoes">
          <label>
            Perfil
            <select value={perfil} onChange={(e) => setPerfil(e.target.value as Perfil)}>
              {PERFIS.map((x) => <option key={x} value={x}>{NOME_PERFIL[x]}</option>)}
            </select>
          </label>
          <button
            onClick={() => {
              if (perfil !== 'admin' || window.confirm(`Dar poder de administrador a ${p.email}?`))
                decidir(p, 'aprovado', perfil)
            }}
          >
            {p.status === 'aprovado' ? 'Salvar perfil' : 'Aprovar'}
          </button>
          {p.status === 'pendente' && <button className="secundario" onClick={() => decidir(p, 'recusado', null)}>Recusar</button>}
          {p.status === 'aprovado' && <button className="secundario" onClick={() => decidir(p, 'suspenso', null)}>Suspender</button>}
        </div>
      )}
    </article>
  )
}
