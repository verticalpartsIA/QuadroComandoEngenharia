import { useState, type FormEvent } from 'react'
import { mensagemDeErro } from '../lib/access'
import { supabase } from '../lib/supabase'
import { captchaLigado } from './Captcha'

type Cliente = NonNullable<typeof supabase>

/** Envio de formulário de login/cadastro: trava o botão, trata erro e renova o CAPTCHA. */
export function useEnvio(
  acao: (c: Cliente, campos: Record<string, string>, captchaToken?: string) => Promise<{ error: { message: string } | null }>,
  aoDarCerto: () => void,
) {
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [token, setToken] = useState('')
  const [tentativa, setTentativa] = useState(0)

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase) return
    if (captchaLigado && !token) {
      setErro('Conclua a verificação de segurança.')
      return
    }
    setEnviando(true)
    setErro('')
    const campos = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    try {
      const { error } = await acao(supabase, campos, token || undefined)
      if (error) setErro(mensagemDeErro(error.message))
      else aoDarCerto()
    } catch {
      setErro('Sem conexão com o servidor. Tente novamente.')
    }
    setToken('')
    setTentativa((t) => t + 1)
    setEnviando(false)
  }

  return { enviar, erro, enviando, setToken, tentativa, desligado: enviando || !supabase }
}
