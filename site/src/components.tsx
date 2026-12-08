import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { toDataURL } from 'qrcode'
import { optimizedImage, type Payload } from './data'
import { isDemoOrder } from './demo'
import { useWorkspaceRequest } from './workspace-api'

export function Brand() {
  return <div className="brand"><span className="mark" aria-hidden="true">VP</span><div><strong>Bancada Digital</strong><small>VerticalParts</small></div></div>
}

export function ErrorMessage({ message }: { message: string }) {
  return message ? <p className="error" role="alert">{message}</p> : null
}

export function SaveForm({ children, label, onSave, disabled }: {
  children?: ReactNode
  label: string
  onSave: (values: FormData) => Promise<void>
  disabled?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onSave(new FormData(event.currentTarget))
    } catch (failure) {
      setError((failure as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return <form className="form" onSubmit={submit}>
    <fieldset disabled={busy}>{children}</fieldset>
    <ErrorMessage message={error} />
    <button className="primary" disabled={busy || disabled}>{busy ? 'Salvando…' : label}</button>
  </form>
}

export function PhotoInput({ label, onChange }: { label: string; onChange: (value: string | null) => void }) {
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const [inputKey, setInputKey] = useState(0)
  const pending = useRef(0)
  return <div>
    <label>{label}<input key={inputKey} type="file" accept="image/jpeg,image/png,image/webp" onChange={async event => {
      const input = event.currentTarget
      const file = input.files?.[0]
      const selection = ++pending.current
      setError('')
      setPreview(null)
      onChange(null)
      input.setCustomValidity('')
      if (!file) return
      input.setCustomValidity('Aguarde o processamento da imagem.')
      try {
        const value = await optimizedImage(file)
        if (selection !== pending.current) return
        setPreview(value)
        onChange(value)
        input.setCustomValidity('')
      } catch (failure) {
        if (selection !== pending.current) return
        const message = (failure as Error).message
        setError(message)
        input.setCustomValidity(message)
      }
    }} /></label>
    <ErrorMessage message={error} />
    {preview && <img className="evidence thumbnail" alt="Prévia da imagem anexada" src={preview} />}
    {(preview || error) && <button type="button" className="text-button" onClick={() => {
      pending.current += 1
      setInputKey(inputKey + 1)
      setPreview(null)
      setError('')
      onChange(null)
    }}>Remover imagem</button>}
  </div>
}

export function ImageViewer({ action, payload, label }: { action: string; payload: Payload; label: string }) {
  const api = useWorkspaceRequest()
  const [image, setImage] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <div className="image-viewer">
    <button className="secondary" type="button" disabled={busy} onClick={async () => {
      if (image !== undefined) {
        setImage(undefined)
        return
      }
      setBusy(true)
      setError('')
      try {
        setImage(await api<string | null>(action, payload) || '')
      } catch (failure) {
        setError((failure as Error).message)
      } finally {
        setBusy(false)
      }
    }}>{busy ? 'Carregando…' : image !== undefined ? 'Ocultar imagem' : label}</button>
    <ErrorMessage message={error} />
    {image === '' && <p className="muted">Sem imagem anexada.</p>}
    {image && <img className="evidence" alt={label} src={image} />}
  </div>
}

export function OrderQr({ id, code }: { id: string; code: string }) {
  const [image, setImage] = useState('')
  const [error, setError] = useState('')
  const demo = isDemoOrder(id)
  return <div className="qr">
    <button className="secondary" onClick={async () => {
      if (image) {
        setImage('')
        return
      }
      setError('')
      const link = new URL('/', location.origin)
      link.searchParams.set('ordem', id)
      try {
        setImage(await toDataURL(link.href, { width: 256, margin: 3 }))
      } catch {
        setError('Não foi possível gerar o QR Code.')
      }
    }}>{image ? 'Ocultar QR Code' : 'QR Code da ordem'}</button>
    <ErrorMessage message={error} />
    {image && <div className="qr-card"><img alt={`QR Code da ordem ${code}`} src={image} /><a download={`ordem-${id}.png`} href={image}>Baixar QR Code</a>{demo && <small>O QR abre um exemplo. Alterações locais não são compartilhadas.</small>}</div>}
  </div>
}
