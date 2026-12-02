// Liga o salvamento.ts à tela. O estado de gravação de cada obra vive fora dos componentes, enquanto a aba durar:
// trocar de obra, ir a outra tela, filtrar ou recolher um bloco não apaga o que foi digitado.
import { createContext, useEffect, useState, useSyncExternalStore } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../auth/cliente'
import { gravarLinha, lerObra } from '../../lib/conexoes/dados.ts'
import { useAuthStore } from '../../store/authStore'
import { criarRegistro } from '../../lib/conexoes/registro.ts'
import { criarSalvamento } from '../../lib/conexoes/salvamento.ts'

/** De onde vêm e para onde vão os dados. Trocável só para conferir a tela com dados inventados. */
export const ClienteConexoes = createContext<SupabaseClient | null>(supabase)

// as regras de o que fica guardado estão no registro.ts
const registro = criarRegistro<SupabaseClient>((cliente, obraId) =>
  criarSalvamento(obraId, {
    gravar: (id, versao, campos) => gravarLinha(cliente, id, versao, campos),
    reler: async () => (await lerObra(cliente, obraId)).linhas,
  }),
)

useAuthStore.subscribe(({ user_id }) => registro.trocarConta(user_id))

/** O salvamento da obra aberta. O componente que usa deve ter `key` na obra: um salvamento nunca troca de obra. */
export function useSalvamento(cliente: SupabaseClient, usuario: string, obraId: number) {
  const [guardado] = useState(() => registro.obter(cliente, usuario, obraId))
  const { salvamento } = guardado

  useEffect(() => registro.montar(guardado), [guardado])

  const estados = useSyncExternalStore(salvamento.assinar, salvamento.estados)
  return { salvamento, estados, nomear: (nome: string) => void (guardado.nome = nome) }
}

/** O salvamento já aberto de uma obra, se houver. */
export const salvamentoDe = registro.salvamentoDe

/** Obras com algo ainda não salvo nesta aba. */
export function usePendentes(usuario: string): { obraId: number; nome: string }[] {
  const texto = useSyncExternalStore(registro.assinar, () => JSON.stringify(registro.pendentes(usuario)))
  return JSON.parse(texto)
}

/** Antes de sair da conta: grava o que falta; se algo não gravar, pede confirmação para não perder o texto. */
export async function podeSair(): Promise<boolean> {
  if (!registro.haPendente()) return true
  if (await registro.gravarTodosEsperar()) return true
  return window.confirm('Há texto ou marcação de Conexões que não foi salvo. Se sair agora, será perdido. Sair mesmo assim?')
}

// Valem enquanto a aba durar, mesmo com a tela de conexões fechada.
window.addEventListener('beforeunload', (evento) => {
  if (!registro.haPendente()) return
  registro.gravarTodos()
  evento.preventDefault()
  evento.returnValue = ''
})
// no celular, o aplicativo pode ser fechado sem o campo perder o foco
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') registro.gravarTodos()
})
