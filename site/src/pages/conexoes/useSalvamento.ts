// Liga o salvamento.ts à tela. O estado de gravação de cada obra vive fora dos componentes, enquanto a aba durar:
// trocar de obra, ir a outra tela, filtrar ou recolher um bloco não apaga o que foi digitado.
import { createContext, useEffect, useState, useSyncExternalStore } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../auth/cliente'
import { gravarLinha, lerObra } from '../../lib/conexoes/dados.ts'
import { useAuthStore } from '../../store/authStore'
import { criarSalvamento, type Salvamento } from '../../lib/conexoes/salvamento.ts'

/** De onde vêm e para onde vão os dados. Trocável só para conferir a tela com dados inventados. */
export const ClienteConexoes = createContext<SupabaseClient | null>(supabase)

interface Guardado {
  chave: string
  usuario: string
  obraId: number
  /** Para avisar, em outra tela, de qual obra é o que falta salvar. */
  nome: string
  cliente: SupabaseClient
  salvamento: Salvamento
}

const guardados = new Map<string, Guardado>()
const ouvintes = new Set<() => void>()
const avisar = () => {
  for (const ouvinte of ouvintes) ouvinte()
}

// Assim que outra conta entra nesta aba, o que a anterior deixou é descartado: não aparece para quem entrou nem é
// gravado no nome dele.
useAuthStore.subscribe(({ user_id }) => {
  if (!user_id) return
  for (const [chave, g] of guardados)
    if (g.usuario !== user_id) {
      g.salvamento.descartar()
      guardados.delete(chave)
    }
})

function obter(cliente: SupabaseClient, usuario: string, obraId: number): Guardado {
  const chave = `${usuario}:${obraId}`
  let g = guardados.get(chave)
  if (!g || g.cliente !== cliente) {
    const salvamento = criarSalvamento(obraId, {
      gravar: (id, versao, campos) => gravarLinha(cliente, id, versao, campos),
      reler: async () => (await lerObra(cliente, obraId)).linhas,
    })
    salvamento.assinar(avisar)
    g = { chave, usuario, obraId, nome: '', cliente, salvamento }
    guardados.set(chave, g)
  }
  return g
}

/** O salvamento da obra aberta. O componente que usa deve ter `key` na obra: um salvamento nunca troca de obra. */
export function useSalvamento(cliente: SupabaseClient, usuario: string, obraId: number) {
  const [guardado] = useState(() => obter(cliente, usuario, obraId))
  const { salvamento } = guardado

  useEffect(() => {
    guardados.set(guardado.chave, guardado)
    avisar()
    return () => {
      // ao sair da obra, grava sem esperar a pausa; o que não gravar continua guardado
      void salvamento.gravarTudo().then(() => {
        if (!salvamento.haPendente() && guardados.get(guardado.chave) === guardado) guardados.delete(guardado.chave)
        avisar()
      })
    }
  }, [guardado, salvamento])

  const estados = useSyncExternalStore(salvamento.assinar, salvamento.estados)
  return { salvamento, estados, nomear: (nome: string) => void (guardado.nome = nome) }
}

/** O salvamento já aberto de uma obra, se houver. */
export const salvamentoDe = (usuario: string, obraId: number) => guardados.get(`${usuario}:${obraId}`)?.salvamento

const assinarTodos = (ouvinte: () => void) => {
  ouvintes.add(ouvinte)
  return () => {
    ouvintes.delete(ouvinte)
  }
}

/** Obras com algo ainda não salvo nesta aba. */
export function usePendentes(usuario: string): { obraId: number; nome: string }[] {
  const texto = useSyncExternalStore(assinarTodos, () =>
    JSON.stringify(
      [...guardados.values()]
        .filter((g) => g.usuario === usuario && g.salvamento.haPendente())
        .map((g) => ({ obraId: g.obraId, nome: g.nome })),
    ),
  )
  return JSON.parse(texto)
}

const gravarTodos = () => {
  for (const g of guardados.values()) void g.salvamento.gravarTudo()
}

// Valem enquanto a aba durar, mesmo com a tela de conexões fechada.
window.addEventListener('beforeunload', (evento) => {
  if (![...guardados.values()].some((g) => g.salvamento.haPendente())) return
  gravarTodos()
  evento.preventDefault()
  evento.returnValue = ''
})
// no celular, o aplicativo pode ser fechado sem o campo perder o foco
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') gravarTodos()
})
