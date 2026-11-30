import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../../auth/cliente';
import { lerLink } from '../../auth/links';
import { useAuthStore } from '../../store/authStore';
import { BOTAO, ELO, ENTRADA, Erro, Moldura, ROTULO, useEnvio } from './comum';

/** Carrega o acesso; quem não está aprovado tem a sessão encerrada. Devolve se pode entrar. */
async function concluir(): Promise<boolean> {
  await useAuthStore.getState().carregar();
  if (useAuthStore.getState().situacao === 'dentro') return true;
  await supabase?.auth.signOut();
  return false;
}

export function Recuperar() {
  const [enviado, setEnviado] = useState(false);
  const f = useEnvio(
    (c, v) => c.auth.resetPasswordForEmail(v.email.trim(), { redirectTo: `${window.location.origin}/nova-senha` }),
    () => setEnviado(true),
  );
  return (
    <Moldura titulo="Recuperar senha">
      {enviado ? (
        <p className="text-slate-600">
          Se houver uma conta com esse e-mail, você receberá o link para criar uma nova senha.
        </p>
      ) : (
        <form onSubmit={f.enviar} className="space-y-4">
          <label className={ROTULO}>E-mail<input name="email" type="email" required autoComplete="email" className={ENTRADA} /></label>
          <Erro texto={f.erro} />
          <button disabled={f.enviando} className={BOTAO}>{f.enviando ? 'Enviando…' : 'Enviar link'}</button>
        </form>
      )}
      <Link to="/login" className={ELO}>Voltar</Link>
    </Moldura>
  );
}

export function NovaSenha() {
  const navegar = useNavigate();
  const [temSessao, setTemSessao] = useState<boolean | null>(supabase ? null : false);
  const [aguarde, setAguarde] = useState(false);

  useEffect(() => {
    supabase?.auth.getSession().then(({ data }) => setTemSessao(!!data.session));
  }, []);

  const f = useEnvio(
    (c, v) => c.auth.updateUser({ password: v.password }),
    async () => {
      if (await concluir()) navegar('/assets', { replace: true });
      else setAguarde(true);
    },
  );

  return (
    <Moldura titulo="Nova senha">
      {aguarde ? (
        <p className="text-slate-600">Senha salva. Seu acesso ainda aguarda aprovação.</p>
      ) : temSessao === null ? (
        <p role="status">Carregando…</p>
      ) : !temSessao ? (
        <p className="text-slate-600">
          O link expirou ou é inválido. <Link to="/recuperar-senha" className={ELO}>Pedir outro link</Link>
        </p>
      ) : (
        <form onSubmit={f.enviar} className="space-y-4">
          <label className={ROTULO}>
            Nova senha (mínimo de 10 caracteres)
            <input name="password" type="password" required minLength={10} autoComplete="new-password" className={ENTRADA} />
          </label>
          <Erro texto={f.erro} />
          <button disabled={f.enviando} className={BOTAO}>{f.enviando ? 'Salvando…' : 'Salvar'}</button>
        </form>
      )}
    </Moldura>
  );
}

/**
 * Destino dos links de e-mail. O código só é usado no clique: verificadores automáticos de e-mail
 * que apenas abrem o link não o gastam. Nunca chamar verifyOtp ao carregar a página.
 */
export function Confirmar() {
  const link = lerLink(useLocation().hash);
  const navegar = useNavigate();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);

  const saidas = (
    <p className="text-sm">
      <Link to="/login" className={ELO}>Ir para a entrada</Link> ·{' '}
      <Link to="/recuperar-senha" className={ELO}>Pedir link de nova senha</Link>
    </p>
  );

  if (aguarde)
    return (
      <Moldura titulo="E-mail confirmado">
        <p className="text-slate-600">Seu pedido está aguardando aprovação. Fale com a VerticalParts se tiver dúvida.</p>
        {saidas}
      </Moldura>
    );

  if (!link)
    return (
      <Moldura titulo="Link incompleto">
        <p className="text-slate-600">Abra novamente o link do e-mail.</p>
        {saidas}
      </Moldura>
    );

  const novaSenha = link.tipo === 'recovery';

  async function continuar() {
    if (!supabase || !link) return setErro('O acesso ainda não está configurado.');
    setEnviando(true);
    setErro('');
    try {
      const { error } = await supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: link.tipo });
      if (!error) {
        if (novaSenha) navegar('/nova-senha', { replace: true });
        else if (await concluir()) navegar('/assets', { replace: true });
        else setAguarde(true);
        return;
      }
      setErro(
        novaSenha
          ? 'Este link expirou ou já foi usado. Peça um novo link.'
          : 'Este link expirou ou já foi usado. Se você já confirmou o e-mail, é só entrar.',
      );
    } catch {
      setErro('Sem conexão com o servidor. Tente novamente.');
    }
    setEnviando(false);
  }

  return (
    <Moldura titulo={novaSenha ? 'Criar nova senha' : 'Confirmar e-mail'}>
      <p className="text-slate-600">
        Clique em Continuar para {novaSenha ? 'escolher sua nova senha' : 'confirmar seu e-mail'}.
      </p>
      <Erro texto={erro} />
      <button onClick={continuar} disabled={enviando} className={BOTAO}>{enviando ? 'Aguarde…' : 'Continuar'}</button>
      {erro && saidas}
    </Moldura>
  );
}
