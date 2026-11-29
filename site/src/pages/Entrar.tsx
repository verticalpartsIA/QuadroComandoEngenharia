import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { useAuth } from '../auth'
import { Captcha } from './Captcha'
import { useEnvio } from './useEnvio'

export function Entrar() {
  const { sessao } = useAuth()
  const f = useEnvio(
    (c, v, captchaToken) =>
      c.auth.signInWithPassword({ email: v.email.trim(), password: v.password, options: { captchaToken } }),
    () => {},
  )
  if (sessao) return <Navigate to="/assistente" replace />
  return (
    <form className="cartao" onSubmit={f.enviar}>
      <h1>Entrar</h1>
      <label>E-mail<input name="email" type="email" required autoComplete="email" /></label>
      <label>Senha<input name="password" type="password" required autoComplete="current-password" /></label>
      <Captcha key={f.tentativa} aoResolver={f.setToken} />
      {f.erro && <p className="erro" role="alert">{f.erro}</p>}
      <button disabled={f.desligado}>{f.enviando ? 'Entrando…' : 'Entrar'}</button>
      <p><Link to="/recuperar-senha">Esqueci a senha</Link> · <Link to="/pedir-acesso">Pedir acesso</Link></p>
    </form>
  )
}

export function Recuperar() {
  const [enviado, setEnviado] = useState(false)
  const f = useEnvio(
    (c, v, captchaToken) =>
      c.auth.resetPasswordForEmail(v.email.trim(), {
        captchaToken,
        redirectTo: `${window.location.origin}/nova-senha`,
      }),
    () => setEnviado(true),
  )
  if (enviado)
    return (
      <div className="cartao">
        <p>Se houver uma conta com esse e-mail, você receberá o link para criar uma nova senha.</p>
        <Link to="/entrar">Voltar</Link>
      </div>
    )
  return (
    <form className="cartao" onSubmit={f.enviar}>
      <h1>Recuperar senha</h1>
      <label>E-mail<input name="email" type="email" required autoComplete="email" /></label>
      <Captcha key={f.tentativa} aoResolver={f.setToken} />
      {f.erro && <p className="erro" role="alert">{f.erro}</p>}
      <button disabled={f.desligado}>Enviar link</button>
    </form>
  )
}

export function NovaSenha() {
  const { sessao, carregando } = useAuth()
  const navegar = useNavigate()
  const f = useEnvio(
    (c, v) => c.auth.updateUser({ password: v.password }),
    () => navegar('/assistente', { replace: true }),
  )
  if (carregando) return <p role="status">Carregando…</p>
  if (!sessao)
    return (
      <div className="cartao">
        <p>O link expirou ou é inválido.</p>
        <Link to="/recuperar-senha">Pedir outro link</Link>
      </div>
    )
  return (
    <form className="cartao" onSubmit={f.enviar}>
      <h1>Nova senha</h1>
      <label>
        Nova senha (mínimo de 10 caracteres)
        <input name="password" type="password" required minLength={10} autoComplete="new-password" />
      </label>
      {f.erro && <p className="erro" role="alert">{f.erro}</p>}
      <button disabled={f.desligado}>Salvar</button>
    </form>
  )
}
