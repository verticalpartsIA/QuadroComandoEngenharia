import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../../auth/cliente';
import { useAuthStore } from '../../store/authStore';
import { ENTRADA, Erro, ROTULO } from './comum';

type Situacao = 'pendente' | 'aprovado' | 'recusado' | 'suspenso';
type Papel = 'cliente' | 'tecnico' | 'producao' | 'admin';

interface Pedido {
  id: string;
  email: string;
  full_name: string;
  company: string;
  requested_type: Exclude<Papel, 'admin'>;
  order_ref: string;
  status: Situacao;
  role: Papel | null;
  created_at: string;
}

const NOME: Record<Papel, string> = {
  cliente: 'Cliente',
  tecnico: 'Técnico de campo',
  producao: 'Produção VerticalParts',
  admin: 'Administrador',
};
const SITUACOES: Situacao[] = ['pendente', 'aprovado', 'suspenso', 'recusado'];
const SECUNDARIO = 'px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium';
const PRINCIPAL = 'px-4 py-2 rounded-lg bg-blue-950 text-white font-semibold';

/** Aprovação de acessos. A tela só aparece para administrador; quem protege os dados é o RLS. */
export default function Pedidos() {
  const papel = useAuthStore((s) => s.role);
  const meuId = useAuthStore((s) => s.user_id);
  const [filtro, setFiltro] = useState<Situacao>('pendente');
  const [lista, setLista] = useState<Pedido[] | null>(null);
  const [erro, setErro] = useState('');
  const pedido = useRef(0);

  const carregar = useCallback(async () => {
    if (!supabase) return;
    const este = ++pedido.current;
    const { data, error } = await supabase.from('profiles').select('*').eq('status', filtro).order('created_at');
    if (este !== pedido.current) return; // chegou depois de trocar o filtro
    setErro(error ? 'Não foi possível carregar os pedidos.' : '');
    setLista((data as Pedido[] | null) ?? []);
  }, [filtro]);

  useEffect(() => {
    setLista(null);
    carregar();
  }, [carregar]);

  if (papel !== 'admin') return <Navigate to="/assets" replace />;

  async function decidir(alvo: Pedido, status: Situacao, role: Papel | null) {
    if (!supabase) return;
    // select() confirma que a linha mudou: com RLS, uma negação não gera erro, só zero linhas.
    const { data, error } = await supabase
      .from('profiles')
      .update(role ? { status, role } : { status })
      .eq('id', alvo.id)
      .select('id');
    if (error || !data?.length) setErro('A alteração não foi aplicada.');
    else await carregar();
  }

  return (
    <div className="p-4 max-w-4xl mx-auto w-full space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Pedidos de acesso</h1>
      <div className="flex flex-wrap gap-2">
        {SITUACOES.map((s) => (
          <button key={s} aria-pressed={s === filtro} onClick={() => setFiltro(s)} className={s === filtro ? PRINCIPAL : SECUNDARIO}>
            {s}
          </button>
        ))}
      </div>
      <Erro texto={erro} />
      {lista === null && <p role="status">Carregando…</p>}
      {lista?.length === 0 && <p className="text-slate-600">Nenhum pedido nesta situação.</p>}
      {lista?.map((p) => <Linha key={p.id} pedido={p} proprio={p.id === meuId} decidir={decidir} />)}
    </div>
  );
}

function Linha({
  pedido: p,
  proprio,
  decidir,
}: {
  pedido: Pedido;
  proprio: boolean;
  decidir: (alvo: Pedido, status: Situacao, role: Papel | null) => void;
}) {
  // O pedido nunca traz 'admin', então administrador nunca vem pré-selecionado para quem está pendente.
  const [perfil, setPerfil] = useState<Papel>(p.role ?? p.requested_type);
  return (
    <article className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 break-words">
      <h2 className="font-semibold text-slate-900">{p.full_name}</h2>
      <p className="text-sm text-slate-600">
        {p.email} · {p.company || 'sem empresa'}
        <br />
        Pediu como {NOME[p.requested_type]}
        {p.order_ref && ` · pedido/quadro: ${p.order_ref}`} · {new Date(p.created_at).toLocaleDateString('pt-BR')}
      </p>
      {proprio ? (
        <p className="text-sm text-slate-500">Este é o seu cadastro. Ele não pode ser alterado por aqui.</p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <label className={ROTULO}>
            Perfil
            <select value={perfil} onChange={(e) => setPerfil(e.target.value as Papel)} className={ENTRADA}>
              {(Object.keys(NOME) as Papel[]).map((x) => <option key={x} value={x}>{NOME[x]}</option>)}
            </select>
          </label>
          <button
            className={PRINCIPAL}
            onClick={() => {
              if (perfil !== 'admin' || window.confirm(`Dar poder de administrador a ${p.email}?`))
                decidir(p, 'aprovado', perfil);
            }}
          >
            {p.status === 'aprovado' ? 'Salvar perfil' : 'Aprovar'}
          </button>
          {p.status === 'pendente' && <button className={SECUNDARIO} onClick={() => decidir(p, 'recusado', null)}>Recusar</button>}
          {p.status === 'aprovado' && <button className={SECUNDARIO} onClick={() => decidir(p, 'suspenso', null)}>Suspender</button>}
        </div>
      )}
    </article>
  );
}
