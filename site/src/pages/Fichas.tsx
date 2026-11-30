import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { normalizarCodigo, type Ficha } from '../lib/codigo'
import { aprovarFichas, type FichaCompleta } from '../lib/fichas'
import { supabase } from '../lib/supabase'

interface Origem {
  arquivo: string
  pagina: number | null
  nota: string
}
type Linha = FichaCompleta & { ficha_origens: Origem | Origem[] | null }

const SITUACOES: Ficha['status'][] = ['rascunho', 'aprovada', 'arquivada']
const origemDe = (f: Linha | null) =>
  (Array.isArray(f?.ficha_origens) ? f.ficha_origens[0] : f?.ficha_origens) ?? null

export function Fichas() {
  const [filtro, setFiltro] = useState<Ficha['status']>('rascunho')
  const [procura, setProcura] = useState('')
  const [lista, setLista] = useState<Linha[] | null>(null)
  const [marcadas, setMarcadas] = useState<number[]>([])
  const [editando, setEditando] = useState<Linha | 'nova' | null>(null)
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const pedido = useRef(0)

  const carregar = useCallback(async () => {
    const este = ++pedido.current
    const { data, error } = await supabase!
      .from('fichas')
      .select('*, ficha_origens(arquivo, pagina, nota)')
      .eq('status', filtro)
      .order('codigo')
      .order('id')
    if (este !== pedido.current) return // chegou depois de trocar o filtro
    if (error) setAviso('Não foi possível carregar as fichas.')
    setLista((data as Linha[] | null) ?? [])
  }, [filtro])

  useEffect(() => {
    setLista(null)
    setMarcadas([])
    carregar()
  }, [carregar])

  const termo = procura.trim().toLowerCase()
  const visiveis = lista?.filter((f) => !termo || `${f.codigo ?? ''} ${f.titulo}`.toLowerCase().includes(termo))
  // Só se aprova o que está na tela: uma marcada que a busca escondeu fica de fora.
  const selecionadas = visiveis?.filter((f) => marcadas.includes(f.id)).map((f) => f.id) ?? []

  async function aprovar() {
    const n = selecionadas.length
    if (!window.confirm(`Aprovar ${n} ficha(s)? Elas passam a aparecer para quem pergunta.`)) return
    setOcupado(true)
    const { falharam } = await aprovarFichas(supabase!, selecionadas)
    setAviso(falharam.length ? `${falharam.length} de ${n} não foram aprovadas.` : `${n} ficha(s) aprovada(s).`)
    setMarcadas([])
    await carregar()
    setOcupado(false)
  }

  async function mudarSituacao(f: Linha, status: Ficha['status']) {
    if (status === 'arquivada' && !window.confirm('Arquivar esta ficha? Ela deixa de aparecer.')) return
    const { data, error } = await supabase!.from('fichas').update({ status }).eq('id', f.id).select('id')
    setAviso(error || !data?.length ? 'A alteração não foi aplicada.' : '')
    await carregar()
  }

  if (editando)
    return (
      <Editor
        ficha={editando === 'nova' ? null : editando}
        fechar={(mensagem) => {
          setEditando(null)
          setAviso(mensagem)
          carregar()
        }}
      />
    )

  return (
    <section>
      <h1>Fichas de resposta</h1>
      <div className="acoes">
        {SITUACOES.map((s) => (
          <button key={s} className={s === filtro ? '' : 'secundario'} aria-pressed={s === filtro} onClick={() => setFiltro(s)}>
            {s}
          </button>
        ))}
        <button className="secundario" onClick={() => setEditando('nova')}>Nova ficha</button>
      </div>
      <div className="acoes">
        <label>
          Procurar por código ou título
          <input value={procura} onChange={(e) => setProcura(e.target.value)} />
        </label>
        {filtro === 'rascunho' && (
          <button disabled={!selecionadas.length || ocupado} onClick={aprovar}>
            Aprovar selecionadas ({selecionadas.length})
          </button>
        )}
      </div>
      {aviso && <p className="aviso" role="status">{aviso}</p>}
      {!visiveis && <p role="status">Carregando…</p>}
      {visiveis?.length === 0 && <p>Nenhuma ficha aqui.</p>}
      {visiveis?.map((f) => {
        const origem = origemDe(f)
        return (
          <article key={f.id} className="cartao larga">
            {filtro === 'rascunho' && (
              <label className="marcar">
                <input
                  type="checkbox"
                  checked={marcadas.includes(f.id)}
                  onChange={(e) =>
                    setMarcadas((m) => (e.target.checked ? [...m, f.id] : m.filter((i) => i !== f.id)))
                  }
                />
                Selecionar para aprovar
              </label>
            )}
            <h2>{f.codigo && `${f.codigo} · `}{f.titulo}</h2>
            <p className="resposta">{f.resposta}</p>
            <p className="nota">
              {f.equipamento} · quem pode ver: {f.publico === 'todos' ? 'todos' : 'só técnicos e produção'}
              <br />
              Origem: {origem ? `${origem.arquivo}${origem.pagina ? `, página ${origem.pagina}` : ''}` : 'não informada'}
              {origem?.nota && (
                <>
                  <br />
                  Nota: {origem.nota}
                </>
              )}
            </p>
            <div className="acoes">
              <button className="secundario" onClick={() => setEditando(f)}>Editar</button>
              {filtro !== 'arquivada' && (
                <button className="secundario" onClick={() => mudarSituacao(f, 'arquivada')}>Arquivar</button>
              )}
              {filtro === 'arquivada' && (
                <button className="secundario" onClick={() => mudarSituacao(f, 'rascunho')}>Voltar a rascunho</button>
              )}
            </div>
          </article>
        )
      })}
    </section>
  )
}

function Editor({ ficha, fechar }: { ficha: Linha | null; fechar: (mensagem: string) => void }) {
  const origem = origemDe(ficha)
  // Depois de criada, um novo "Salvar" altera a mesma ficha em vez de criar outra.
  const [id, setId] = useState(ficha?.id ?? null)
  const [campos, setCampos] = useState({
    equipamento: ficha?.equipamento ?? 'NICE3000new',
    codigo: ficha?.codigo ?? '',
    titulo: ficha?.titulo ?? '',
    termos: ficha?.termos ?? '',
    resposta: ficha?.resposta ?? '',
    publico: ficha?.publico ?? 'todos',
    arquivo: origem?.arquivo ?? '',
    pagina: origem?.pagina ? String(origem.pagina) : '',
    nota: origem?.nota ?? '',
  })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const campo = (nome: keyof typeof campos) => ({
    value: campos[nome],
    onChange: (e: { target: { value: string } }) => setCampos((c) => ({ ...c, [nome]: e.target.value })),
  })

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    const codigo = normalizarCodigo(campos.codigo)
    if (codigo === undefined) return setErro('Código inválido. Use o formato Err39, ou deixe vazio.')
    const { arquivo, pagina, nota, ...resto } = campos
    if (!arquivo.trim() && (pagina || nota)) return setErro('Para guardar página ou nota, informe o arquivo.')
    const conteudo = { ...resto, equipamento: resto.equipamento.trim(), titulo: resto.titulo.trim(), codigo }
    if (!conteudo.equipamento || !conteudo.titulo) return setErro('Preencha equipamento e título.')
    const mudou =
      !ficha || (Object.keys(conteudo) as (keyof typeof conteudo)[]).some((k) => (ficha[k] ?? '') !== (conteudo[k] ?? ''))
    if (ficha?.status === 'aprovada' && mudou && !window.confirm('Salvar tira a ficha do ar até você aprovar de novo.'))
      return
    setSalvando(true)
    const tabela = supabase!.from('fichas')
    const { data, error } = await (id ? tabela.update(conteudo).eq('id', id) : tabela.insert(conteudo)).select('id')
    if (error || !data?.length) {
      setSalvando(false)
      return setErro(
        error?.code === '23505'
          ? 'Já existe uma ficha ativa com esse equipamento e código.'
          : 'A ficha não foi salva.',
      )
    }
    const salvo = (data[0] as { id: number }).id
    setId(salvo)
    if (arquivo.trim()) {
      const r = await supabase!
        .from('ficha_origens')
        .upsert({ ficha_id: salvo, arquivo: arquivo.trim(), pagina: pagina ? Number(pagina) : null, nota })
        .select('ficha_id')
      if (r.error || !r.data?.length) {
        setSalvando(false)
        return setErro('A ficha foi salva, mas a origem não. Tente salvar de novo.')
      }
    }
    fechar('Ficha salva.')
  }

  return (
    <form className="cartao larga" onSubmit={salvar}>
      <h1>{ficha ? 'Editar ficha' : 'Nova ficha'}</h1>
      <label>Equipamento<input {...campo('equipamento')} maxLength={80} required /></label>
      <label>Código (vazio se não houver)<input {...campo('codigo')} maxLength={20} placeholder="Err39" /></label>
      <label>Título<input {...campo('titulo')} maxLength={160} required /></label>
      <label>Palavras que as pessoas usam<input {...campo('termos')} maxLength={500} /></label>
      <label>Resposta<textarea {...campo('resposta')} rows={12} maxLength={6000} required /></label>
      <label>
        Quem pode ver
        <select {...campo('publico')}>
          <option value="todos">Todos os aprovados</option>
          <option value="interno">Só técnicos e produção</option>
        </select>
      </label>
      <h2>Origem (só você vê)</h2>
      <label>Arquivo<input {...campo('arquivo')} maxLength={260} /></label>
      <label>Página<input {...campo('pagina')} type="number" min={1} /></label>
      <label>Nota<textarea {...campo('nota')} rows={3} maxLength={2000} /></label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="acoes">
        <button disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        <button type="button" className="secundario" onClick={() => fechar('')}>Cancelar</button>
      </div>
    </form>
  )
}
