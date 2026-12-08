import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY
export const client = url && key ? createClient(url, key, { auth: { storageKey: 'vp-bancada-session' } }) : null

export const steps = ['Furação', 'Calhas e trilhos DIN', 'Montagem', 'Eletrificação', 'Inspeção final', 'Expedição']
export const stepName = (number: number) => steps[number - 1]

export interface Member {
  name: string
  role: 'engenharia' | 'operador'
}
export interface Order {
  id: string
  code: string
  model: string
  serial: string | null
  step: number
  released_at: string | null
  released_by: string | null
}
export interface BoardOrder extends Order {
  started: boolean
  open_issues: number
}
export interface Procedure {
  id: string
  model: string
  step: number
  revision: number
  title: string
  instructions: string
  checklist: string[]
  needs_photo: boolean
  has_image: boolean
  published_at: string
  published_by: string
}
export interface Execution {
  step: number
  procedure_id: string
  started_at: string
  started_by: string
  completed_at: string | null
  completed_by: string | null
  checked: string[] | null
  has_photo: boolean
}
export interface Issue {
  id: string
  order_id: string
  step: number
  description: string
  raised_by: string
  raised_at: string
  resolution: string | null
  resolved_at: string | null
  resolved_by: string | null
  has_photo: boolean
}
export interface Board {
  member: Member
  orders: BoardOrder[]
  procedures: Procedure[]
  issues: Issue[]
}
export interface Detail {
  order: Order
  executions: Execution[]
  issues: Issue[]
}
export type Payload = Record<string, unknown>
export type Mutate = (action: string, payload: Payload) => Promise<void>

export async function request<T>(action: string, payload: Payload = {}): Promise<T> {
  if (!client) throw new Error('A conexão da Bancada Digital precisa ser configurada.')
  const { data, error } = await client.rpc('vp_bancada_request', { action, payload })
  if (error) {
    if (error.code?.startsWith('23') || error.code === '22P02') {
      throw new Error('Confira os campos preenchidos e tente novamente.')
    }
    if (error.message === 'TypeError: Failed to fetch') throw new Error('Falha de conexão. Atualize a tela e tente novamente.')
    throw new Error(error.message)
  }
  return data as T
}

export function date(value: string | null) {
  return value ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(value)) : ''
}

export function currentProcedures(procedures: Procedure[]) {
  return [...new Map([...procedures].reverse().map(procedure => [
    `${procedure.model}:${procedure.step}`, procedure
  ])).values()].sort((left, right) => left.model.localeCompare(right.model) || left.step - right.step)
}

export async function optimizedImage(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Escolha uma imagem JPG, PNG ou WebP.')
  }
  if (file.size > 15 * 1024 * 1024) throw new Error('Escolha uma imagem de até 15 MB.')
  const bitmap = await createImageBitmap(file)
  try {
    const ratio = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Este navegador não conseguiu preparar a imagem.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const result = canvas.toDataURL('image/jpeg', 0.83)
    if (result.length > 1400000) throw new Error('A foto ficou grande demais. Selecione uma imagem menor.')
    return result
  } finally {
    bitmap.close()
  }
}
