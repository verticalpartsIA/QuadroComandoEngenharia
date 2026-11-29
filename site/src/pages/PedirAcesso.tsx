import { useState } from 'react'
import { Link } from 'react-router'
import { NOME_PERFIL } from '../lib/access'
import { Captcha } from './Captcha'
import { useEnvio } from './useEnvio'

export function PedirAcesso() {
  const [enviado, setEnviado] = useState(false)
  const f = useEnvio(
    (c, v, captchaToken) =>
      c.auth.signUp({
        email: v.email.trim(),
        password: v.password,
        options: {
          captchaToken,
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
  )

  if (enviado)
    return (
      <div className="cartao">
        <h1>Confira seu e-mail</h1>
        <p>
          Se o endereço puder ser cadastrado, você receberá um link de confirmação. Depois de confirmar, seu pedido
          passa por aprovação antes de liberar o acesso.
        </p>
        <Link to="/entrar">Ir para a entrada</Link>
      </div>
    )

  return (
    <form className="cartao" onSubmit={f.enviar}>
      <h1>Pedir acesso</h1>
      <label>Nome completo<input name="full_name" required maxLength={120} autoComplete="name" /></label>
      <label>E-mail<input name="email" type="email" required autoComplete="email" /></label>
      <label>
        Crie uma senha (mínimo de 10 caracteres)
        <input name="password" type="password" required minLength={10} autoComplete="new-password" />
      </label>
      <label>Empresa<input name="company" required maxLength={160} autoComplete="organization" /></label>
      <label>
        Você é
        <select name="requested_type" required defaultValue="">
          <option value="" disabled>Escolha</option>
          {(['cliente', 'tecnico', 'producao'] as const).map((p) => (
            <option key={p} value={p}>{NOME_PERFIL[p]}</option>
          ))}
        </select>
      </label>
      <label>Número do pedido ou do quadro (se for cliente)<input name="order_ref" maxLength={60} /></label>
      <label className="marcar">
        <input name="privacy" type="checkbox" required />
        <span>
          Li o <Link to="/privacidade" target="_blank">aviso de privacidade</Link> e sei que trabalho em elevador exige
          profissional habilitado.
        </span>
      </label>
      <Captcha key={f.tentativa} aoResolver={f.setToken} />
      {f.erro && <p className="erro" role="alert">{f.erro}</p>}
      <button disabled={f.desligado}>{f.enviando ? 'Enviando…' : 'Enviar pedido'}</button>
    </form>
  )
}
