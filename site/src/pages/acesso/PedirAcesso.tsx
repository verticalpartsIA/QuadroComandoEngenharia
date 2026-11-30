import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BOTAO, ELO, ENTRADA, Erro, Moldura, ROTULO, useEnvio } from './comum';

export default function PedirAcesso() {
  const [enviado, setEnviado] = useState(false);
  const f = useEnvio(
    (c, v) =>
      c.auth.signUp({
        email: v.email.trim(),
        password: v.password,
        options: {
          emailRedirectTo: `${window.location.origin}/entrar`,
          data: {
            full_name: v.full_name,
            company: v.company,
            requested_type: v.requested_type,
            order_ref: v.order_ref,
            privacy_accepted: v.privacy === 'on',
          },
        },
      }),
    () => setEnviado(true),
  );

  if (enviado)
    return (
      <Moldura titulo="Confira seu e-mail">
        <p className="text-slate-600">
          Se o endereço puder ser cadastrado, você receberá um link de confirmação. Depois de confirmar, seu pedido
          passa por aprovação antes de liberar o acesso.
        </p>
        <Link to="/login" className={ELO}>Ir para a entrada</Link>
      </Moldura>
    );

  return (
    <Moldura titulo="Pedir acesso">
      <form onSubmit={f.enviar} className="space-y-4">
        <label className={ROTULO}>Nome completo<input name="full_name" required maxLength={120} autoComplete="name" className={ENTRADA} /></label>
        <label className={ROTULO}>E-mail<input name="email" type="email" required autoComplete="email" className={ENTRADA} /></label>
        <label className={ROTULO}>
          Crie uma senha (mínimo de 10 caracteres)
          <input name="password" type="password" required minLength={10} autoComplete="new-password" className={ENTRADA} />
        </label>
        <label className={ROTULO}>Empresa<input name="company" required maxLength={160} autoComplete="organization" className={ENTRADA} /></label>
        <label className={ROTULO}>
          Você é
          <select name="requested_type" required defaultValue="" className={ENTRADA}>
            <option value="" disabled>Escolha</option>
            <option value="cliente">Cliente</option>
            <option value="tecnico">Técnico de campo</option>
            <option value="producao">Produção VerticalParts</option>
          </select>
        </label>
        <label className={ROTULO}>
          Número do pedido ou do quadro (se for cliente)
          <input name="order_ref" maxLength={60} className={ENTRADA} />
        </label>
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input name="privacy" type="checkbox" required className="mt-1 h-5 w-5 shrink-0" />
          <span>
            Li o <Link to="/privacidade" target="_blank" className={ELO}>aviso de privacidade</Link> e sei que trabalho
            em elevador exige profissional habilitado.
          </span>
        </label>
        <Erro texto={f.erro} />
        <button disabled={f.enviando} className={BOTAO}>{f.enviando ? 'Enviando…' : 'Enviar pedido'}</button>
      </form>
    </Moldura>
  );
}
