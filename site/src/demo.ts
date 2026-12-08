import type { Board, BoardOrder, Detail, Execution, Issue, Order, Payload, Procedure } from './data'

type DemoProcedure = Procedure & { image?: string }
type DemoExecution = Execution & { image?: string }
type DemoIssue = Issue & { image?: string }
type DemoOrder = Order & { executions: DemoExecution[]; issues: DemoIssue[] }
type DemoState = { orders: DemoOrder[]; procedures: DemoProcedure[] }

const storageKey = 'vp-bancada-demonstracao-v1'
const actor = 'Engenharia · Demonstração'
const model = 'CAIXA DEMO 48'
export const isDemoOrder = (id: string | null) => id?.startsWith('demo-') ?? false
const now = () => new Date().toISOString()
const generatedId = () => `demo-${crypto.randomUUID()}`
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const photo = (value: unknown) => {
  if (value == null) return undefined
  if (typeof value !== 'string' || value.length > 1400000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw new Error('Selecione uma imagem JPG, PNG ou WebP válida.')
  }
  return value
}

export function defaultDemo(): DemoState {
  const time = now()
  const examples: [string, string, string[]][] = [
    ['Conferência de furação', 'Nesta simulação, confira a identificação da caixa com a ordem e compare os pontos fictícios com o gabarito de 48 furos. Use o checklist para registrar a conferência.', ['Identificação da caixa conferida', 'Posições previstas no gabarito conferidas']],
    ['Conferência de calhas e trilhos DIN', 'Compare a identificação dos conjuntos com o layout de exemplo vinculado à ordem.', ['Conjuntos identificados', 'Posições conferidas com o layout']],
    ['Conferência de montagem', 'Confira a lista de componentes do quadro de exemplo e registre qualquer divergência para a Engenharia.', ['Componentes comparados com a lista', 'Divergências registradas quando aplicável']],
    ['Registro de conferência da eletrificação', 'Simule o registro de uma conferência já realizada por uma equipe autorizada. Use dados fictícios.', ['Identificações confrontadas com o registro', 'Conferência registrada na ordem']],
    ['Registro de inspeção final', 'Revise as etapas anteriores e anexe uma foto de teste, como um papel identificado com o código da ordem.', ['Histórico conferido', 'Identificação da ordem conferida']]
  ]
  const procedures = examples.map(([title, instructions, checklist], index): DemoProcedure => ({
    id: `demo-procedimento-${index + 1}`, model, step: index + 1, revision: 1, title, instructions, checklist,
    needs_photo: index === 4, has_image: false, published_at: time, published_by: actor
  }))
  const order = (id: string, code: string, step: number): DemoOrder => ({
    id, code, model, serial: code.replace('DEMO', 'SERIE'), step, released_at: null, released_by: null,
    issues: [], executions: procedures.slice(0, step - 1).map(p => ({
      step: p.step, procedure_id: p.id, started_by: actor, started_at: time,
      completed_by: actor, completed_at: time, checked: p.checklist, has_photo: false
    }))
  })
  const pending = order('demo-expedicao', 'DEMO-003', 5)
  pending.issues.push({
    id: 'demo-desvio-1', order_id: pending.id, step: 5, description: 'Etiqueta de identificação fictícia aguardando conferência.',
    raised_by: actor, raised_at: time, resolution: null, resolved_at: null, resolved_by: null, has_photo: false
  })
  return { procedures, orders: [order('demo-furacao', 'DEMO-001', 1), order('demo-montagem', 'DEMO-002', 3), pending] }
}

const orderInfo = ({ executions: _executions, issues: _issues, ...order }: DemoOrder): Order => order
const noImage = <T extends { image?: string }>({ image: _image, ...value }: T) => value

function board(state: DemoState): Board {
  const orders = state.orders.map((order): BoardOrder => ({
    ...orderInfo(order), started: order.executions.some(x => x.step === order.step),
    open_issues: order.issues.filter(x => !x.resolved_at).length
  }))
  return { member: { name: actor, role: 'engenharia' }, orders, procedures: state.procedures.map(noImage),
    issues: state.orders.flatMap(order => order.issues.map(noImage)) }
}

function publish(state: DemoState, payload: Payload) {
  const model = text(payload.model).toUpperCase()
  const step = Number(payload.step)
  const title = text(payload.title)
  const instructions = text(payload.instructions)
  const checklist = Array.isArray(payload.checklist) ? payload.checklist.map(text) : []
  if (!model || !title || !instructions || ![1, 2, 3, 4, 5].includes(step) ||
    !checklist.length || checklist.length > 30 || checklist.some(item => !item || item.length > 240) ||
    new Set(checklist).size !== checklist.length) {
    throw new Error('Preencha as instruções e o checklist com itens distintos.')
  }
  const latest = state.procedures.find(x => x.model === model && x.step === step)
  const previous = latest?.revision ?? 0
  if (previous !== payload.previous_revision) throw new Error('Já existe outra revisão publicada.')
  const origin = state.procedures.find(x => x.id === payload.reference_from && x.model === model && x.step === step)
  const image = photo(payload.image) ?? origin?.image
  const procedure = { id: generatedId(), model, step, revision: previous + 1, title, instructions, checklist,
    needs_photo: payload.needs_photo === true, has_image: Boolean(image), image, published_at: now(), published_by: actor }
  state.procedures.unshift(procedure)
  return noImage(procedure)
}

function createOrder(state: DemoState, payload: Payload) {
  const model = text(payload.model).toUpperCase()
  const code = text(payload.code).toUpperCase()
  const serial = text(payload.serial).toUpperCase() || null
  if (!code) throw new Error('Informe o código da ordem.')
  if (!state.procedures.some(x => x.model === model && x.step === 1)) throw new Error('Publique o procedimento de furação para este modelo.')
  if (state.orders.some(x => x.code === code || (serial && x.serial === serial))) throw new Error('Já existe uma ordem com este código ou número de série.')
  const order = { id: generatedId(), code, model, serial, step: 1, released_at: null, released_by: null, executions: [], issues: [] }
  state.orders.unshift(order)
  return orderInfo(order)
}

export function runDemo(state: DemoState, action: string, payload: Payload = {}) {
  if (action === 'board') return board(state)
  if (action === 'procedure_image') return state.procedures.find(x => x.id === payload.id)?.image ?? null
  if (action === 'publish') return publish(state, payload)
  if (action === 'create_order') return createOrder(state, payload)

  const order = state.orders.find(x => x.id === payload.order_id)
  if (!order) throw new Error('Ordem de demonstração indisponível neste navegador.')
  const execution = order.executions.find(x => x.step === order.step)
  const issue = order.issues.find(x => x.id === payload.id)
  if (action === 'detail') {
    const detail: Detail = { order: orderInfo(order), executions: order.executions.map(noImage), issues: order.issues.map(noImage) }
    return detail
  }
  if (action === 'execution_image') return order.executions.find(x => x.step === payload.step)?.image ?? null
  if (action === 'issue_image') return issue?.image ?? null
  if (order.released_at) throw new Error('Ordem já liberada.')
  if (['begin', 'complete', 'raise'].includes(action) && payload.step !== order.step) {
    throw new Error('A etapa mudou. Atualize a ordem antes de continuar.')
  }

  switch (action) {
    case 'begin': {
      if (execution) break
      const procedure = state.procedures.find(x => x.model === order.model && x.step === order.step)
      if (!procedure || procedure.id !== payload.procedure_id) throw new Error('Confira a revisão atual antes de iniciar.')
      order.executions.push({ step: order.step, procedure_id: procedure.id, started_at: now(), started_by: actor,
        completed_at: null, completed_by: null, has_photo: false, checked: null })
      break
    }
    case 'complete': {
      const procedure = state.procedures.find(x => x.id === execution?.procedure_id)
      if (!execution || !procedure) throw new Error('Inicie a etapa antes de concluir.')
      const checked = Array.isArray(payload.checked) ? payload.checked.map(text) : []
      if (checked.length !== procedure.checklist.length || !procedure.checklist.every(item => checked.includes(item))) {
        throw new Error('Confira todos os itens do checklist.')
      }
      const image = photo(payload.image)
      if (procedure.needs_photo && !image) throw new Error('Anexe a foto obrigatória.')
      Object.assign(execution, { completed_by: actor, completed_at: now(), checked: [...procedure.checklist], image, has_photo: Boolean(image) })
      order.step += 1
      break
    }
    case 'raise': {
      if (issue) break
      const description = text(payload.description)
      if (!description) throw new Error('Descreva o desvio.')
      const image = photo(payload.image)
      order.issues.unshift({ id: text(payload.id) || generatedId(), order_id: order.id, step: order.step, description,
        raised_by: actor, raised_at: now(), resolution: null, resolved_at: null, resolved_by: null, image, has_photo: Boolean(image) })
      break
    }
    case 'resolve': {
      const resolution = text(payload.resolution)
      if (!issue || issue.resolved_at || !resolution) throw new Error('Informe a decisão para um desvio em aberto.')
      Object.assign(issue, { resolution, resolved_at: now(), resolved_by: actor })
      break
    }
    case 'set_serial': {
      const serial = text(payload.serial).toUpperCase() || null
      if (serial && state.orders.some(x => x.id !== order.id && x.serial === serial)) throw new Error('Número de série já usado.')
      order.serial = serial
      break
    }
    case 'release':
      if (order.step !== 6) throw new Error('Conclua todas as etapas antes de liberar.')
      if (order.issues.some(x => !x.resolved_at)) throw new Error('Trate os desvios em aberto antes de liberar.')
      Object.assign(order, { released_at: now(), released_by: actor })
      break
    default:
      throw new Error('Operação inválida.')
  }
  return { id: order.id }
}

const reads = new Set(['board', 'detail', 'procedure_image', 'execution_image', 'issue_image'])
let sessionState: DemoState | undefined

export async function demoRequest<T>(action: string, payload: Payload = {}): Promise<T> {
  let persistent = true
  let saved: string | null = null
  try { saved = localStorage.getItem(storageKey) } catch { persistent = false }

  const state = saved ? JSON.parse(saved) as DemoState : structuredClone(sessionState ??= defaultDemo())
  const result = runDemo(state, action, payload)
  if (!reads.has(action)) {
    if (persistent) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(state))
      } catch (error) {
        if (error instanceof DOMException && error.name === 'QuotaExceededError') {
          throw new Error('O armazenamento da demonstração está cheio. Reinicie a demonstração ou use uma foto menor.')
        }
        if (saved !== null) throw new Error('O navegador bloqueou a gravação da demonstração.')
      }
    }
    sessionState = state
  }
  return result as T
}

export function resetDemo() {
  try { localStorage.removeItem(storageKey) } catch { /* The demo can also run in memory. */ }
  sessionState = undefined
}
