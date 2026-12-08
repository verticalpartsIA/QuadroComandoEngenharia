import { useRef, useState } from 'react'
import { ProcedureContent } from './board'
import { ImageViewer, OrderQr, PhotoInput, SaveForm } from './components'
import { date, stepName, steps, type Board, type Detail, type Issue, type Mutate } from './data'

export function OrderDetail({ board, detail, mutate, onBack }: { board: Board; detail: Detail; mutate: Mutate; onBack: () => void }) {
  const { order, executions, issues } = detail
  const engineer = board.member.role === 'engenharia'
  const [serial, setSerial] = useState(false)
  const [report, setReport] = useState(false)
  const [reference, setReference] = useState('')
  const [tab, setTab] = useState<'execution' | 'history' | 'issues'>('execution')
  const execution = executions.find(item => item.step === order.step)
  const procedure = execution
    ? board.procedures.find(item => item.id === execution.procedure_id)
    : board.procedures.find(item => item.step === order.step && item.model === order.model)
  const openIssues = issues.filter(issue => !issue.resolved_at).length
  const orderPayload = { order_id: order.id, step: order.step }

  return <>
    <button className="text-button back" onClick={onBack}>‹ Todas as ordens</button>
    <div className="heading order-heading"><div><span className="eyebrow">Ordem de produção</span><h1>{order.code}</h1>
      <p className="muted">{order.model}{order.serial && ` · Série ${order.serial}`}</p></div>
      <OrderQr id={order.id} code={order.code} />
    </div>
    {engineer && !order.released_at && <div className="serial-form">
      <button className="text-button" onClick={() => setSerial(!serial)}>{serial ? 'Fechar edição da série' : 'Editar número de série'}</button>
      {serial && <SaveForm label="Salvar série" onSave={async values => {
        await mutate('set_serial', { order_id: order.id, serial: values.get('serial') })
        setSerial(false)
      }}><label>Número de série<input name="serial" defaultValue={order.serial || ''} maxLength={100} /></label></SaveForm>}
    </div>}
    <ol className="progress" aria-label="Etapas da ordem">
      {steps.map((name, index) => {
        const position = index + 1
        const complete = order.step > position || Boolean(order.released_at)
        return <li key={name} className={complete ? 'done' : position === order.step ? 'active' : ''}
          aria-current={position === order.step && !order.released_at ? 'step' : undefined}>
          <span aria-hidden="true">{complete ? '✓' : position}</span>{name}
        </li>
      })}
    </ol>
    <div className="tabs" aria-label="Seções da ordem">
      <button aria-pressed={tab === 'execution'} onClick={() => setTab('execution')}>Execução</button>
      <button aria-pressed={tab === 'history'} onClick={() => setTab('history')}>Histórico</button>
      <button aria-pressed={tab === 'issues'} onClick={() => setTab('issues')}>Desvios {openIssues ? `(${openIssues})` : ''}</button>
    </div>
    {tab === 'execution' && <section className="panel">
      <h2>{stepName(order.step)}</h2>
      {order.released_at && <p className="success">Liberada para expedição por {order.released_by} em {date(order.released_at)}.</p>}
      {order.step === 6 && !order.released_at && <>
        <p>Inspeção concluída. {openIssues ? 'A Engenharia precisa tratar os desvios em aberto.' : 'Aguardando liberação da Engenharia.'}</p>
        {engineer && <SaveForm label="Liberar para expedição" disabled={openIssues > 0}
          onSave={() => mutate('release', orderPayload)} />}
      </>}
      {order.step < 6 && !procedure && <p className="muted">Aguardando a Engenharia publicar o procedimento para este modelo e etapa.</p>}
      {procedure && <div key={procedure.id}>
        <h3>{procedure.title}</h3><ProcedureContent procedure={procedure} />
        {execution ? <ExecutionForm key={execution.procedure_id} checklist={procedure.checklist} needsPhoto={procedure.needs_photo}
          onSave={(checked, image) => mutate('complete', { ...orderPayload, checked, image })} />
          : <SaveForm label="Iniciar etapa" onSave={() => mutate('begin', { ...orderPayload, procedure_id: procedure.id })}>
            <h3>Checklist desta etapa</h3><ul>{procedure.checklist.map(item => <li key={item}>{item}</li>)}</ul>
          </SaveForm>}
      </div>}
    </section>}
    {tab === 'history' && <section className="panel">
      <h2>Histórico do quadro</h2>
      {!executions.length && <p className="muted">Nenhuma etapa iniciada.</p>}
      <div className="history">{executions.map(item => {
        const used = board.procedures.find(procedure => procedure.id === item.procedure_id)
        return <article className="history-item" key={item.step}>
          <h3>{stepName(item.step)} {used && <span className="badge">Rev. {used.revision}</span>}</h3>
          <p>Iniciada por {item.started_by} em {date(item.started_at)}.</p>
          {item.completed_at && <p>Concluída por {item.completed_by} em {date(item.completed_at)}.</p>}
          {item.checked && <ul>{item.checked.map(label => <li key={label}>{label}</li>)}</ul>}
          {used && <button className="text-button" onClick={() => setReference(reference === used.id ? '' : used.id)}>
            {reference === used.id ? 'Ocultar procedimento usado' : 'Ver procedimento usado'}
          </button>}
          {used && reference === used.id && <ProcedureContent procedure={used} />}
          {item.has_photo && <ImageViewer label="Ver foto da execução" action="execution_image" payload={{ order_id: order.id, step: item.step }} />}
        </article>
      })}</div>
      {order.released_at && <p className="success">Liberada por {order.released_by} em {date(order.released_at)}.</p>}
    </section>}
    {tab === 'issues' && <section className="panel">
      <div className="heading compact"><h2>Desvios da ordem</h2>
        {!order.released_at && <button className="secondary" onClick={() => setReport(!report)}>{report ? 'Cancelar' : '+ Registrar desvio'}</button>}
      </div>
      {report && <IssueForm key={order.step} onSave={async (id, description, image) => {
        await mutate('raise', { ...orderPayload, id, description, image })
        setReport(false)
      }} />}
      {!issues.length && <p className="muted">Nenhum desvio registrado.</p>}
      <div className="history">{issues.map(issue => <IssueCard key={issue.id} issue={issue} engineer={engineer} mutate={mutate} />)}</div>
    </section>}
  </>
}

function ExecutionForm({ checklist, needsPhoto, onSave }: {
  checklist: string[]; needsPhoto: boolean; onSave: (checked: string[], image: string | null) => Promise<void>
}) {
  const [checked, setChecked] = useState<string[]>([])
  const [image, setImage] = useState<string | null>(null)
  return <SaveForm label="Concluir etapa" disabled={checked.length !== checklist.length || (needsPhoto && !image)}
    onSave={() => onSave(checked, image)}>
    <h3>Checklist de execução</h3>
    {checklist.map(item => <label className="check checklist-item" key={item}><input type="checkbox" checked={checked.includes(item)}
      onChange={event => setChecked(event.target.checked ? [...checked, item] : checked.filter(label => label !== item))} />{item}</label>)}
    <PhotoInput label={needsPhoto ? 'Foto da execução (obrigatória)' : 'Foto da execução (opcional)'} onChange={setImage} />
  </SaveForm>
}

function IssueForm({ onSave }: { onSave: (id: string, description: FormDataEntryValue | null, image: string | null) => Promise<void> }) {
  const id = useRef(crypto.randomUUID())
  const [image, setImage] = useState<string | null>(null)
  return <SaveForm label="Registrar desvio" onSave={values => onSave(id.current, values.get('description'), image)}>
    <label>O que aconteceu?<textarea name="description" rows={3} required maxLength={2000} /></label>
    <PhotoInput label="Foto do desvio (opcional)" onChange={setImage} />
  </SaveForm>
}

function IssueCard({ issue, engineer, mutate }: { issue: Issue; engineer: boolean; mutate: Mutate }) {
  const [answer, setAnswer] = useState(false)
  return <article className="history-item">
    <div className="heading compact"><h3>{stepName(issue.step)}</h3>
      <span className={issue.resolved_at ? 'badge green' : 'badge amber'}>{issue.resolved_at ? 'Tratado' : 'Em aberto'}</span>
    </div>
    <p className="instructions">{issue.description}</p>
    <p className="muted">{issue.raised_by} · {date(issue.raised_at)}</p>
    {issue.has_photo && <ImageViewer label="Ver foto do desvio" action="issue_image" payload={{ order_id: issue.order_id, id: issue.id }} />}
    {issue.resolved_at && <><strong>Decisão da Engenharia</strong><p className="instructions">{issue.resolution}</p><p className="muted">{issue.resolved_by} · {date(issue.resolved_at)}</p></>}
    {!issue.resolved_at && engineer && <>
      <button className="secondary" onClick={() => setAnswer(!answer)}>{answer ? 'Cancelar tratamento' : 'Tratar desvio'}</button>
      {answer && <SaveForm label="Salvar tratamento" onSave={async values => {
        await mutate('resolve', { order_id: issue.order_id, id: issue.id, resolution: values.get('resolution') })
        setAnswer(false)
      }}><label>Decisão da Engenharia<textarea name="resolution" rows={3} required maxLength={2000} /></label></SaveForm>}
    </>}
  </article>
}
