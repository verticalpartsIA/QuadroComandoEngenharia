import { Fragment, useState, type ReactNode } from 'react'
import { readProcedureLink } from './procedure-links'
import { ImageViewer, PhotoInput, SaveForm } from './components'
import { currentProcedures, date, stepName, steps, type Board, type BoardOrder, type Mutate, type Procedure } from './data'

export function Kanban({ board, onOrder, onCreate, guide }: { board: Board; onOrder: (id: string) => void; onCreate: () => void; guide?: ReactNode }) {
  const [search, setSearch] = useState('')
  const pending = board.issues.filter(issue => !issue.resolved_at).length
  const filter = search.trim().toLowerCase()
  const orders = board.orders.filter(order => [order.code, order.model, order.serial].some(value => value?.toLowerCase().includes(filter)))

  return <>
    <div className="heading"><div><span className="eyebrow">Engenharia e produção</span><h1>Ordens de produção</h1></div>
      {board.member.role === 'engenharia' && <button className="primary" onClick={onCreate}>+ Nova ordem</button>}
    </div>
    {guide}
    <div className="stats">
      <Metric label="Ordens ativas" value={board.orders.filter(order => !order.released_at).length} />
      <Metric label="Aguardando expedição" value={board.orders.filter(order => order.step === 6 && !order.released_at).length} />
      <Metric label="Desvios em aberto" value={pending} />
      <Metric label="Liberadas" value={board.orders.filter(order => order.released_at).length} />
    </div>
    <section className="kanban-section" aria-label="Quadros por etapa">
      <div className="heading compact"><h2>Quadros por etapa</h2>
        <label className="search"><span className="sr-only">Buscar ordem</span><input type="search" placeholder="Buscar ordem, modelo ou série" value={search} onChange={event => setSearch(event.target.value)} /></label>
      </div>
      {filter && !orders.length && <p className="muted" role="status">Nenhuma ordem corresponde à busca.</p>}
      <div className="kanban" tabIndex={0} aria-label="Colunas de produção">
        {steps.map((step, index) => {
          const matching = orders.filter(order => order.step === index + 1)
          return <section className="lane" key={step}>
            <h3>{step}<span>{matching.length}</span></h3>
            {matching.map(order => <OrderCard key={order.id} order={order} onOrder={onOrder} />)}
            {!matching.length && <p className="lane-empty">Sem ordens nesta etapa</p>}
          </section>
        })}
      </div>
    </section>
  </>
}

function Metric({ label, value }: { label: string; value: number }) {
  return <div className="metric"><span>{label}</span><strong>{value}</strong></div>
}

function OrderCard({ order, onOrder }: { order: BoardOrder; onOrder: (id: string) => void }) {
  const status = order.released_at ? 'Liberada' : order.step === 6 ? 'Aguardando liberação' : order.started ? 'Em execução' : 'A iniciar'
  return <button className="order-card" onClick={() => onOrder(order.id)}>
    <span className={order.released_at ? 'badge green' : 'badge'}>{status}</span>
    <strong>{order.code}</strong><span>{order.model}</span>
    {order.serial && <small>Série {order.serial}</small>}
    {order.open_issues > 0 && <small className="warning">{order.open_issues} {order.open_issues === 1 ? 'desvio aberto' : 'desvios abertos'}</small>}
  </button>
}

export function NewOrder({ procedures, onCreate, onBack }: {
  procedures: Procedure[]; onCreate: (payload: Record<string, unknown>) => Promise<void>; onBack: () => void
}) {
  const models = currentProcedures(procedures).filter(procedure => procedure.step === 1)
  return <section className="panel form-panel">
    <button className="text-button" onClick={onBack}>‹ Voltar às ordens</button>
    <h1>Nova ordem</h1>
    {!models.length && <p>Publique o procedimento de furação de um modelo para cadastrá-lo em uma ordem.</p>}
    <SaveForm label="Criar ordem" disabled={!models.length} onSave={async values => {
      await onCreate({ code: values.get('code'), model: values.get('model'), serial: values.get('serial') })
    }}>
      <label>Ordem de produção<input name="code" placeholder="Ex. OP-0248" required maxLength={60} /></label>
      <div className="field"><label htmlFor="order-model">Modelo</label><select id="order-model" name="model" required defaultValue="">
        <option value="" disabled>Selecione o modelo</option>
        {models.map(model => <option key={model.id}>{model.model}</option>)}
      </select></div>
      <label>Número de série (opcional)<input name="serial" maxLength={100} /></label>
    </SaveForm>
  </section>
}

export function Procedures({ board, mutate }: { board: Board; mutate: Mutate }) {
  const [selected, setSelected] = useState<Procedure | null>(null)
  const [editor, setEditor] = useState<Procedure | 'new' | null>(null)
  const [history, setHistory] = useState(false)
  const [search, setSearch] = useState('')
  const engineer = board.member.role === 'engenharia'
  const catalog = history ? board.procedures : currentProcedures(board.procedures)
  const term = search.trim().toLocaleLowerCase('pt-BR')
  const procedures = catalog.filter(procedure => [procedure.title, procedure.model, stepName(procedure.step)]
    .some(value => value.toLocaleLowerCase('pt-BR').includes(term)))

  return <>
    <div className="heading"><div><span className="eyebrow">Engenharia</span><h1>Procedimentos</h1></div>
      {engineer && <button className="primary" onClick={() => { setEditor('new'); setSelected(null) }}>+ Publicar procedimento</button>}
    </div>
    {editor && <ProcedureEditor key={editor === 'new' ? editor : editor.id} origin={editor === 'new' ? null : editor} procedures={board.procedures}
      onCancel={() => setEditor(null)} onSave={async payload => { await mutate('publish', payload); setEditor(null); setSelected(null) }} />}
    {selected && !editor && <section className="panel" key={selected.id}>
      <div className="heading compact"><h2>{selected.title}</h2><button className="text-button" onClick={() => setSelected(null)}>Fechar</button></div>
      <ProcedureContent procedure={selected} />
      <ProcedureChecklist procedure={selected} />
      {engineer && <button className="secondary" onClick={() => setEditor(selected)}>Criar revisão</button>}
    </section>}
    <section className="panel">
      <div className="heading compact procedure-filters">
        <label className="search"><span className="sr-only">Buscar procedimentos</span>
          <input type="search" placeholder="Buscar por título, modelo ou etapa" value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <label className="check"><input type="checkbox" checked={history} onChange={event => setHistory(event.target.checked)} /> Exibir revisões anteriores</label>
      </div>
      <div className="list">
        {procedures.map(procedure => <button className="list-row" key={procedure.id} onClick={() => { setSelected(procedure); setEditor(null) }}>
          <span><strong>{procedure.title}</strong><small>{procedure.model} · {stepName(procedure.step)}</small></span>
          <span className="badge">Rev. {procedure.revision}</span>
        </button>)}
        {!procedures.length && <p className="muted" role="status">{term ? 'Nenhum procedimento corresponde à busca.' : 'Nenhum procedimento publicado.'}</p>}
      </div>
    </section>
  </>
}

function ProcedureEditor({ origin, procedures, onCancel, onSave }: {
  origin: Procedure | null; procedures: Procedure[]; onCancel: () => void; onSave: (payload: Record<string, unknown>) => Promise<void>
}) {
  const [model, setModel] = useState(origin?.model || '')
  const [step, setStep] = useState(origin?.step || 1)
  const [image, setImage] = useState<string | null>(null)
  const [publicationBase] = useState(procedures)
  const current = publicationBase.find(procedure => procedure.model === model.trim().toUpperCase() && procedure.step === step)
  const live = procedures.find(procedure => procedure.model === model.trim().toUpperCase() && procedure.step === step)
  const changed = live?.id !== current?.id
  return <section className="panel form-panel">
    <div className="heading compact"><h2>Publicar revisão {(current?.revision || 0) + 1}</h2><button className="text-button" onClick={onCancel}>Cancelar</button></div>
    {changed && <p className="error" role="alert">Uma revisão foi publicada enquanto você editava. Guarde seu texto e reabra o editor a partir da revisão atual.</p>}
    <SaveForm label="Publicar revisão" disabled={changed} onSave={async values => {
      const checklist = String(values.get('checklist')).split(/\r?\n/).map(line => line.trim()).filter(Boolean)
      if (!checklist.length || checklist.length > 30) throw new Error('Informe de 1 a 30 itens de checklist.')
      await onSave({ model, step, previous_revision: current?.revision || 0, title: values.get('title'),
        instructions: values.get('instructions'), checklist, needs_photo: values.has('needs_photo'), image,
        reference_from: origin && !image && values.has('reuse_image') ? origin.id : null })
    }}>
      <label>Modelo<input value={model} required readOnly={!!origin} maxLength={60} onChange={event => setModel(event.target.value)} /></label>
      <div className="field"><label htmlFor="procedure-step">Etapa</label><select id="procedure-step" value={step} disabled={!!origin} onChange={event => setStep(Number(event.target.value))}>
        {steps.slice(0, 5).map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
      </select></div>
      <label>Título<input name="title" required maxLength={160} defaultValue={origin?.title} /></label>
      <label>Instruções<textarea name="instructions" rows={6} required maxLength={12000} defaultValue={origin?.instructions} aria-describedby="procedure-reference-format" /></label>
      <small id="procedure-reference-format">Para incluir um desenho ou vídeo, use uma linha no formato [Nome da referência](https://endereço).</small>
      <label>Itens do checklist (um por linha)<textarea name="checklist" rows={4} required maxLength={7200} defaultValue={origin?.checklist.join('\n')} /></label>
      <PhotoInput label="Imagem de referência (opcional)" onChange={setImage} />
      {origin?.has_image && !image && <label className="check"><input type="checkbox" name="reuse_image" defaultChecked /> Manter imagem da revisão de origem</label>}
      <label className="check"><input type="checkbox" name="needs_photo" defaultChecked={origin?.needs_photo} /> Exigir foto ao concluir a etapa</label>
    </SaveForm>
  </section>
}

export function ProcedureContent({ procedure }: { procedure: Procedure }) {
  return <>
    <p className="muted">{procedure.model} · {stepName(procedure.step)} · Rev. {procedure.revision} · Publicada por {procedure.published_by} em {date(procedure.published_at)}</p>
    <p className="instructions">{procedure.instructions.split(/\r?\n/).map((line, index) => {
      const link = readProcedureLink(line)
      return <Fragment key={index}>{index > 0 && '\n'}{link
        ? <a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>
        : line}</Fragment>
    })}</p>
    {procedure.has_image && <ImageViewer action="procedure_image" payload={{ id: procedure.id }} label="Ver imagem de referência" />}
  </>
}

export function ProcedureChecklist({ procedure }: { procedure: Procedure }) {
  return <div className="procedure-checklist">
    <h3>Checklist da revisão</h3>
    <ul>{procedure.checklist.map(item => <li key={item}>{item}</li>)}</ul>
    {procedure.needs_photo && <p>Foto obrigatória ao concluir a etapa.</p>}
  </div>
}

export function Deviations({ board, onOrder }: { board: Board; onOrder: (id: string) => void }) {
  const [openOnly, setOpenOnly] = useState(true)
  const orders = new Map(board.orders.map(order => [order.id, order.code]))
  const visible = board.issues.filter(issue => !openOnly || !issue.resolved_at)
  return <>
    <div className="heading"><div><span className="eyebrow">Qualidade</span><h1>Desvios</h1></div></div>
    <section className="panel"><label className="check"><input type="checkbox" checked={openOnly} onChange={event => setOpenOnly(event.target.checked)} /> Somente desvios em aberto</label>
      <div className="list">
        {visible.map(issue => <button className="list-row" key={issue.id} onClick={() => onOrder(issue.order_id)}>
          <span><strong>{issue.description}</strong><small>{orders.get(issue.order_id)} · {stepName(issue.step)} · {date(issue.raised_at)}</small></span>
          <span className={issue.resolved_at ? 'badge green' : 'badge amber'}>{issue.resolved_at ? 'Tratado' : 'Em aberto'}</span>
        </button>)}
        {!visible.length && <p className="muted">Nenhum desvio para exibir.</p>}
      </div>
    </section>
  </>
}
