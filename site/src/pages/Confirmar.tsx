import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { lerLink } from '../lib/access'
import { supabase } from '../lib/supabase'

/**
 * Destino dos links de e-mail. O código só é usado no clique: verificadores automáticos de e-mail
 * que apenas abrem o link não o gastam. Nunca chamar verifyOtp ao carregar a página.
 */
export function Confirmar() {
  const link = lerLink(useLocation().hash)
  const navegar = useNavigate()
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')

  const outroLink = (
    <p>
      <Link to="/entrar">Ir para a entrada</Link> · <Link to="/recuperar-senha">Pedir link de nova senha</Link>
    </p>
  )

  if (!link)
    return (
      <div className="cartao">
        <h1>Link incompleto</h1>
        <p>Abra novamente o link do e-mail.</p>
        {outroLink}
      </div>
    )

  const novaSenha = link.tipo === 'recovery'

  async function continuar() {
    if (!supabase || !link) return
    setEnviando(true)
    setErro('')
    try {
      const { error } = await supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: link.tipo })
      if (!error) {
        navegar(novaSenha ? '/nova-senha' : '/assistente', { replace: true })
        return
      }
      setErro(
        novaSenha
          ? 'Este link expirou ou já foi usado. Peça um novo link.'
          : 'Este link expirou ou já foi usado. Se você já confirmou o e-mail, é só entrar.',
      )
    } catch {
      setErro('Sem conexão com o servidor. Tente novamente.')
    }
    setEnviando(false)
  }

  return (
    <div className="cartao">
      <h1>{novaSenha ? 'Criar nova senha' : 'Confirmar e-mail'}</h1>
      <p>Clique em Continuar para {novaSenha ? 'escolher sua nova senha' : 'confirmar seu e-mail'}.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button onClick={continuar} disabled={enviando || !supabase}>
        {enviando ? 'Aguarde…' : 'Continuar'}
      </button>
      {erro && outroLink}
    </div>
  )
}
