import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Cadastro } from './lib/access'
import { supabase } from './lib/supabase'

interface Estado {
  carregando: boolean
  sessao: Session | null
  cadastro: Cadastro | null
  falha: boolean
  recarregar: () => void
  sair: () => Promise<void>
}

const Contexto = createContext<Estado>(null!)
export const useAuth = () => useContext(Contexto)

export function AuthProvider({ children }: { children: ReactNode }) {
  // undefined = ainda não sabemos
  const [sessao, setSessao] = useState<Session | null | undefined>(supabase ? undefined : null)
  const [lido, setLido] = useState<{ uid: string; cadastro: Cadastro | null; falha: boolean } | null>(null)
  const [versao, setVersao] = useState(0)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_evento, nova) => setSessao(nova))
    return () => data.subscription.unsubscribe()
  }, [])

  const uid = sessao?.user.id
  useEffect(() => {
    if (!supabase || !uid) return
    let vale = true
    supabase
      .from('profiles')
      .select('*')
      .eq('id', uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (vale) setLido({ uid, cadastro: data as Cadastro | null, falha: !!error })
      })
    return () => {
      vale = false
    }
  }, [uid, versao])

  const atual = lido && lido.uid === uid ? lido : null
  const recarregar = useCallback(() => setVersao((v) => v + 1), [])
  const sair = useCallback(async () => {
    await supabase?.auth.signOut()
  }, [])

  return (
    <Contexto.Provider
      value={{
        carregando: sessao === undefined || (!!uid && !atual),
        sessao: sessao ?? null,
        cadastro: atual?.cadastro ?? null,
        falha: atual?.falha ?? false,
        recarregar,
        sair,
      }}
    >
      {children}
    </Contexto.Provider>
  )
}
