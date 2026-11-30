import { createContext, useContext, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router-dom'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../auth/cliente'
import { useAuthStore } from '../../store/authStore'
import { acharBornes } from '../../lib/quadro/busca.ts'
import {
  enviarFoto, fotoAceita, mudarSituacao, ligacaoComoVista, salvarLigacao, salvarNota, salvarTexto, vistoDaLigacao, vistoDoTexto,
  type ConteudoLigacao, type Nota, type Quadro, type Texto, type Visto,
} from '../../lib/quadro/dados.ts'
import { NIVEIS, type Estado, type Ligacao, type Situacao } from '../../lib/quadro/tipos.ts'
import { ENTRADA, Erro, ROTULO } from '../acesso/comum'
import {
  BOTAO_PRINCIPAL, BOTAO_SECUNDARIO, Carregando, ESTADOS, ErroDeLeitura, LidoAs, Selo, nomeBorne, useLeitura,
} from './Guarda'

/** Quem grava. Trocável só para conferir a tela com dados inventados. */
export const ClienteQuadro = createContext<SupabaseClient | null>(supabase)

const NAO_APLICADA = 'A alteração não foi aplicada.'
const SITUACOES: { valor: Situacao; rotulo: string; situacao: string }[] = [
  { valor: 'a_conferir', rotulo: 'A conferir', situacao: 'a conferir' },
  { valor: 'em_conflito', rotulo: 'Em conflito', situacao: 'em conflito' },
  { valor: 'confirmada', rotulo: 'Confirmadas', situacao: 'confirmada' },
  { valor: 'arquivada', rotulo: 'Arquivadas', situacao: 'arquivada' },
]
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const TIPOS: Ligacao['tipo'][] = ['fio', 'jumper', 'trilha', 'contato']
const PEQUENO = 'px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium disabled:opacity-50'
const PERIGO = 'px-3 py-1.5 rounded-lg border border-red-300 bg-white text-red-800 text-sm font-medium disabled:opacity-50'
const CARTAO = 'bg-white rounded-xl border border-slate-200 p-4 space-y-2 break-words'

type Aviso = { texto: string; erro: boolean }
type Aberto =
  | { acao: 'confirmar' | 'editar'; ligacao: number }
  | { acao: 'editar-texto'; texto: number }
  | { acao: 'nova' }
  | null

const normalizar = (s: string) => s.replace(/\s+/g, ' ').trim().toUpperCase()
const numero = (n: number | null, unidade = '') => (n === null ? '—' : `${n.toLocaleString('pt-BR')}${unidade}`)

/** Conferência das ligações, uma a uma. Só o administrador; quem protege os dados é o RLS. */
export default function Conferencia() {
  const papel = useAuthStore((s) => s.role)
  const admin = papel === 'admin'
  const cliente = useContext(ClienteQuadro)
  // Toda ação termina numa leitura nova; até ela chegar a lista some, para nada da leitura anterior parecer atual.
  const [leitura, setLeitura] = useState(0)
  const [aberto, setAberto] = useState<Aberto>(null)
  const [ocupado, setOcupado] = useState(false)
  // Com um painel aberto (edição ou confirmação) ou gravando, voltar à tela não relê: abrir o seletor de foto dispara
  // foco e visibilidade, e a releitura apagaria o que foi digitado. A releitura fica para quando o painel fechar; uma
  // gravação feita antes disso é barrada pelo visto se a linha mudou no banco.
  const lido = useLeitura(`conferencia:${leitura}`, admin, aberto !== null || ocupado)
  const quadro = lido ? lido.q : null
  const [aba, setAba] = useState<'ligacoes' | 'textos'>('ligacoes')
  const [situacao, setSituacao] = useState<Situacao>('a_conferir')
  const [nivel, setNivel] = useState(0)
  const [procura, setProcura] = useState('')
  const [aviso, setAviso] = useState<Aviso | null>(null)

  if (!admin) return <Navigate to="/producao" replace />

  /** Roda uma gravação, mostra o resultado e lê tudo de novo, dê certo ou não. */
  async function executar(gravar: (c: SupabaseClient) => Promise<Aviso>) {
    if (!cliente) return setAviso({ texto: 'Acesso não configurado.', erro: true })
    setOcupado(true)
    setAviso(null)
    try {
      setAviso(await gravar(cliente))
    } catch {
      setAviso({ texto: NAO_APLICADA, erro: true })
    } finally {
      setOcupado(false)
      setAberto(null)
      setLeitura((n) => n + 1)
    }
  }

  return (
    <div className="p-4 max-w-3xl mx-auto w-full break-words space-y-4">
      <Link to="/producao" className="text-sm font-medium text-blue-800 underline">
        ← Níveis
      </Link>
      <h1 className="text-2xl font-bold text-slate-900">Conferência das ligações</h1>
      <p className="text-sm text-slate-600">
        Confira cada ligação no quadro, uma a uma. Só o que for confirmado aparece para o chão de fábrica.
      </p>
      <div role="group" aria-label="O que conferir" className="flex flex-wrap gap-2">
        {(['ligacoes', 'textos'] as const).map((a) => (
          <button
            key={a}
            aria-pressed={aba === a}
            className={aba === a ? BOTAO_PRINCIPAL : BOTAO_SECUNDARIO}
            onClick={() => (setAba(a), setAberto(null))}
          >
            {a === 'ligacoes' ? 'Ligações' : 'Textos "o que faz"'}
          </button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={ROTULO}>
          Nível
          <select className={ENTRADA} value={nivel} onChange={(e) => setNivel(Number(e.target.value))}>
            <option value={0}>Todos os níveis</option>
            {NIVEIS.map((n) => (
              <option key={n.numero} value={n.numero}>
                {n.numero} · {n.titulo}
              </option>
            ))}
          </select>
        </label>
        <label className={ROTULO}>
          Procurar (componente, borne, cor, fonte)
          <input className={ENTRADA} value={procura} onChange={(e) => setProcura(e.target.value)} />
        </label>
      </div>
      {aviso && (
        <p
          role={aviso.erro ? 'alert' : 'status'}
          className={`p-3 rounded-lg border ${aviso.erro ? 'border-red-300 bg-red-50 text-red-800' : 'border-green-300 bg-green-50 text-green-900'}`}
        >
          {aviso.texto}
        </p>
      )}
      {quadro === null && <Carregando />}
      {quadro === 'erro' && <ErroDeLeitura tentar={() => setLeitura((n) => n + 1)} />}
      {lido && quadro && quadro !== 'erro' && <LidoAs quando={lido.lidoEm} />}
      {quadro && quadro !== 'erro' && (
        <Lista
          quadro={quadro}
          aba={aba}
          situacao={situacao}
          mudarSituacaoFiltro={(s) => (setSituacao(s), setAberto(null))}
          nivel={nivel}
          procura={procura}
          aberto={aberto}
          abrir={setAberto}
          ocupado={ocupado}
          executar={executar}
        />
      )}
    </div>
  )
}

interface PropsLista {
  quadro: Quadro
  aba: 'ligacoes' | 'textos'
  situacao: Situacao
  mudarSituacaoFiltro: (s: Situacao) => void
  nivel: number
  procura: string
  aberto: Aberto
  abrir: (a: Aberto) => void
  ocupado: boolean
  executar: (gravar: (c: SupabaseClient) => Promise<Aviso>) => void
}

function Lista(p: PropsLista) {
  const { quadro } = p
  const nome = (id: number) => nomeBorne(id, quadro.bornes, quadro.componentes)
  const componenteDoBorne = (id: number) => {
    const b = quadro.bornes.find((x) => x.id === id)
    return quadro.componentes.find((c) => c.id === b?.componente_id)
  }
  const noNivel = (ids: (number | null)[], componenteId: number | null = null) =>
    !p.nivel ||
    [...ids.map((id) => (id === null ? undefined : componenteDoBorne(id))), quadro.componentes.find((c) => c.id === componenteId)]
      .some((c) => c?.niveis.includes(p.nivel))
  const termo = normalizar(p.procura)
  const casa = (...partes: (string | number | null | undefined)[]) =>
    !termo || normalizar(partes.filter((x) => x !== null && x !== undefined).join(' ')).includes(termo)
  const notaDe = (id: number) => quadro.notas.find((n) => n.ligacao_id === id)
  const rotulo = (l: Ligacao) => `${nome(l.borne_a)} ↔ ${nome(l.borne_b)}`

  const ligacoes = quadro.ligacoes.filter((l) => {
    const ca = componenteDoBorne(l.borne_a)
    const cb = componenteDoBorne(l.borne_b)
    return (
      noNivel([l.borne_a, l.borne_b]) &&
      casa(rotulo(l), ca?.nome, cb?.nome, ...(ca?.apelidos ?? []), ...(cb?.apelidos ?? []), l.cor, l.numero_lista,
        notaDe(l.id)?.fonte, notaDe(l.id)?.nota)
    )
  })
  const alvoDoTexto = (t: Texto) => {
    if (t.borne_id !== null) return nome(t.borne_id)
    const c = quadro.componentes.find((x) => x.id === t.componente_id)
    return c ? `${c.codigo} (${c.nome})` : `componente nº ${t.componente_id}`
  }
  const textos = quadro.textos.filter((t) => noNivel([t.borne_id], t.componente_id) && casa(alvoDoTexto(t), t.texto))

  const linhas = p.aba === 'ligacoes' ? ligacoes : textos
  const contagem = (s: Situacao) => linhas.filter((l) => l.situacao === s).length

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Situação" className="flex flex-wrap gap-2">
        {SITUACOES.map((s) => (
          <button
            key={s.valor}
            aria-pressed={p.situacao === s.valor}
            className={p.situacao === s.valor ? BOTAO_PRINCIPAL : BOTAO_SECUNDARIO}
            onClick={() => p.mudarSituacaoFiltro(s.valor)}
          >
            {s.rotulo} ({contagem(s.valor)})
          </button>
        ))}
      </div>
      {p.aba === 'ligacoes' && (
        <>
          {p.aberto?.acao === 'nova' ? (
            <EditorLigacao {...p} ligacao={null} nota={undefined} />
          ) : (
            <button className={BOTAO_SECUNDARIO} disabled={p.ocupado} onClick={() => p.abrir({ acao: 'nova' })}>
              Nova ligação
            </button>
          )}
          {ligacoes.filter((l) => l.situacao === p.situacao).map((l) => (
            <CartaoLigacao key={l.id} ligacao={l} rotulo={rotulo(l)} nota={notaDe(l.id)} {...p} />
          ))}
        </>
      )}
      {p.aba === 'textos' &&
        textos.filter((t) => t.situacao === p.situacao).map((t) => (
          <CartaoTexto
            key={t.id}
            texto={t}
            alvo={alvoDoTexto(t)}
            pendentes={pendentesDoAlvo(quadro, t).map(rotulo)}
            {...p}
          />
        ))}
      {linhas.filter((l) => l.situacao === p.situacao).length === 0 && <p className="text-slate-600">Nada aqui.</p>}
    </div>
  )
}

/** Ligações do alvo de um texto que o chão de fábrica ainda não vê: o texto não pode citá-las. */
function pendentesDoAlvo(quadro: Quadro, t: Texto): Ligacao[] {
  const bornes = new Set(
    t.borne_id !== null ? [t.borne_id] : quadro.bornes.filter((b) => b.componente_id === t.componente_id).map((b) => b.id),
  )
  return quadro.ligacoes.filter(
    (l) => (l.situacao === 'a_conferir' || l.situacao === 'em_conflito') && (bornes.has(l.borne_a) || bornes.has(l.borne_b)),
  )
}

/** Muda a situação, perguntando antes quando a linha sai do chão de fábrica ou vai para o arquivo. */
function mudarPara(
  p: PropsLista,
  alvo: { tabela: 'quadro_ligacoes' | 'quadro_textos'; id: number; rotulo: string; situacao: Situacao; visto: Visto },
  para: Situacao,
) {
  const { rotulo } = alvo
  if (alvo.situacao === 'confirmada' && !window.confirm(`${maiuscula(rotulo)} deixa de aparecer para o chão de fábrica. Continuar?`))
    return
  if (alvo.situacao !== 'confirmada' && para === 'arquivada' && !window.confirm(`Arquivar ${rotulo}? Sai da conferência.`))
    return
  const nova = SITUACOES.find((s) => s.valor === para)!.situacao
  p.executar(async (c) =>
    (await mudarSituacao(c, alvo.tabela, alvo.id, { situacao: para }, alvo.visto))
      ? { texto: `${maiuscula(rotulo)} agora está ${nova}.`, erro: false }
      : { texto: NAO_APLICADA, erro: true },
  )
}

function Acoes({
  situacao, ocupado, confirmar, editar, mudar,
}: { situacao: Situacao; ocupado: boolean; confirmar: () => void; editar?: () => void; mudar: (s: Situacao) => void }) {
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      {(situacao === 'a_conferir' || situacao === 'em_conflito') && (
        <button className={BOTAO_PRINCIPAL + ' disabled:opacity-50'} disabled={ocupado} onClick={confirmar}>
          Confirmar
        </button>
      )}
      {situacao !== 'em_conflito' && situacao !== 'arquivada' && (
        <button className={PERIGO} disabled={ocupado} onClick={() => mudar('em_conflito')}>
          Marcar conflito
        </button>
      )}
      {situacao !== 'a_conferir' && (
        <button className={PEQUENO} disabled={ocupado} onClick={() => mudar('a_conferir')}>
          Voltar a conferir
        </button>
      )}
      {editar && situacao !== 'arquivada' && (
        <button className={PEQUENO} disabled={ocupado} onClick={editar}>
          Editar
        </button>
      )}
      {situacao !== 'arquivada' && (
        <button className={PEQUENO} disabled={ocupado} onClick={() => mudar('arquivada')}>
          Arquivar
        </button>
      )}
    </div>
  )
}

function CartaoLigacao(p: PropsLista & { ligacao: Ligacao; rotulo: string; nota: Nota | undefined }) {
  const { ligacao: l, rotulo, nota, quadro } = p
  const componente = (id: number) =>
    quadro.componentes.find((c) => c.id === quadro.bornes.find((b) => b.id === id)?.componente_id)
  const nomes = [...new Set([componente(l.borne_a), componente(l.borne_b)])]
    .map((c) => (c ? `${c.codigo}: ${c.nome}` : ''))
    .filter(Boolean)
    .join(' · ')
  const aberto = p.aberto && 'ligacao' in p.aberto && p.aberto.ligacao === l.id ? p.aberto.acao : null
  const alvo = { tabela: 'quadro_ligacoes' as const, id: l.id, rotulo, situacao: l.situacao, visto: vistoDaLigacao(l) }

  return (
    <article className={CARTAO}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold text-slate-900">{rotulo}</h2>
        <Selo situacao={l.situacao} />
      </div>
      {nomes && <p className="text-sm text-slate-600">{nomes}</p>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
        <Dado nome="Tipo">{l.tipo}</Dado>
        {l.tipo === 'contato' && (
          <Dado nome="Fechado em">{l.fechado_em.map((e) => ESTADOS.find((x) => x.valor === e)?.rotulo ?? e).join(', ')}</Dado>
        )}
        <Dado nome="Cor">{l.cor ?? '—'}</Dado>
        <Dado nome="Seção">{numero(l.secao_mm2, ' mm²')}</Dado>
        <Dado nome="Comprimento">{numero(l.comprimento_cm, ' cm')}</Dado>
        <Dado nome="Nº na lista">{numero(l.numero_lista)}</Dado>
        <Dado nome="Fonte">{nota?.fonte || <span className="text-red-800">não informada</span>}</Dado>
        {nota?.nota && <Dado nome="Nota">{nota.nota}</Dado>}
      </dl>
      {l.situacao === 'confirmada' && (
        <p className="text-sm text-slate-600">
          Confirmada por {l.confirmada_por_nome ?? '?'}
          {l.confirmada_em && ` em ${new Date(l.confirmada_em).toLocaleString('pt-BR')}`}
        </p>
      )}
      {aberto === 'confirmar' && <PainelConfirmar {...p} />}
      {aberto === 'editar' && <EditorLigacao {...p} />}
      {!aberto && (
        <Acoes
          situacao={l.situacao}
          ocupado={p.ocupado}
          confirmar={() => p.abrir({ acao: 'confirmar', ligacao: l.id })}
          editar={() => p.abrir({ acao: 'editar', ligacao: l.id })}
          mudar={(s) => mudarPara(p, alvo, s)}
        />
      )}
    </article>
  )
}

function Dado({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-slate-500">{nome}</dt>
      <dd className="text-slate-900 min-w-0">{children}</dd>
    </>
  )
}

function PainelConfirmar(p: PropsLista & { ligacao: Ligacao; rotulo: string }) {
  const { ligacao: l, rotulo } = p
  const [observacao, setObservacao] = useState('')
  const [foto, setFoto] = useState<File | null>(null)
  const [erro, setErro] = useState('')

  function confirmar(e: FormEvent) {
    e.preventDefault()
    if (foto && !fotoAceita(foto)) return setErro('Foto não aceita: use JPG, PNG, WEBP ou HEIC de até 10 MB.')
    if (!window.confirm(`Confirmar ${rotulo}? Passa a aparecer para o chão de fábrica.`)) return
    p.executar(async (c) => {
      const caminho = foto ? await enviarFoto(c, l.id, foto) : null
      if (foto && !caminho) return { texto: 'A foto não foi enviada. A ligação não foi confirmada.', erro: true }
      // Observação e foto vão sempre juntas com a confirmação: nada gravado antes vale como prova desta.
      const campos = { situacao: 'confirmada' as const, observacao_confirmacao: observacao.trim(), foto_path: caminho }
      return (await mudarSituacao(c, 'quadro_ligacoes', l.id, campos, vistoDaLigacao(l)))
        ? { texto: `${rotulo}: confirmada.`, erro: false }
        : { texto: NAO_APLICADA, erro: true }
    })
  }

  return (
    <form className="space-y-3 border-t border-slate-200 pt-3" onSubmit={confirmar}>
      <label className={ROTULO}>
        Observação (opcional)
        <textarea className={ENTRADA} rows={2} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
      </label>
      <label className={ROTULO}>
        Foto (opcional)
        <input
          className={ENTRADA}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          capture="environment"
          onChange={(e) => (setFoto(e.target.files?.[0] ?? null), setErro(''))}
        />
      </label>
      <Erro texto={erro} />
      <div className="flex flex-wrap gap-2">
        <button className={BOTAO_PRINCIPAL + ' disabled:opacity-50'} disabled={p.ocupado}>
          {p.ocupado ? 'Confirmando…' : 'Confirmar ligação'}
        </button>
        <button type="button" className={BOTAO_SECUNDARIO} onClick={() => p.abrir(null)}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

function EditorLigacao(p: PropsLista & { ligacao: Ligacao | null; nota: Nota | undefined }) {
  const { quadro, ligacao: l, nota } = p
  const nome = (id: number) => nomeBorne(id, quadro.bornes, quadro.componentes)
  const [campos, setCampos] = useState({
    a: l ? nome(l.borne_a) : '',
    b: l ? nome(l.borne_b) : '',
    tipo: l?.tipo ?? ('fio' as Ligacao['tipo']),
    cor: l?.cor ?? '',
    secao: l?.secao_mm2 === null || !l ? '' : String(l.secao_mm2).replace('.', ','),
    comprimento: l?.comprimento_cm === null || !l ? '' : String(l.comprimento_cm),
    numero: l?.numero_lista === null || !l ? '' : String(l.numero_lista),
    fonte: nota?.fonte ?? '',
    nota: nota?.nota ?? '',
  })
  const [estados, setEstados] = useState<Estado[]>(l?.fechado_em ?? [])
  const [erro, setErro] = useState('')
  const campo = (k: keyof typeof campos) => ({
    value: campos[k],
    onChange: (e: { target: { value: string } }) => setCampos((c) => ({ ...c, [k]: e.target.value })),
  })
  const lista = `bornes-${l?.id ?? 'nova'}`

  function borne(texto: string, qual: string): number | string {
    if (normalizar(texto).split(' ').length < 2) return `Borne ${qual}: escreva o componente e a marcação, ex.: AA 1.`
    const achados = acharBornes(texto, quadro.componentes, quadro.bornes)
    if (achados.length !== 1) return `Borne ${qual} não encontrado: ${texto.trim()}.`
    return achados[0].id
  }

  function numeroOuNulo(texto: string, qual: string, inteiro: boolean): number | null | string {
    const t = texto.trim().replace(',', '.')
    if (!t) return null
    const n = Number(t)
    if (!Number.isFinite(n) || n <= 0 || (inteiro && !Number.isInteger(n))) return `${qual} inválido.`
    return n
  }

  function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    const a = borne(campos.a, 'A')
    const b = borne(campos.b, 'B')
    const secao = numeroOuNulo(campos.secao, 'Seção', false)
    const comprimento = numeroOuNulo(campos.comprimento, 'Comprimento', true)
    const numeroLista = numeroOuNulo(campos.numero, 'Número na lista', true)
    const problema = [a, b, secao, comprimento, numeroLista].find((x) => typeof x === 'string')
    if (typeof problema === 'string') return setErro(problema)
    if (a === b) return setErro('Os dois bornes são o mesmo.')
    const fechado_em = campos.tipo === 'contato' ? ESTADOS.map((x) => x.valor).filter((v) => estados.includes(v)) : []
    if (campos.tipo === 'contato' && !fechado_em.length) return setErro('Contato: marque em que estado ele fecha.')
    const fonte = campos.fonte.trim()
    const textoNota = campos.nota.trim()
    if (!l && !fonte) return setErro('Informe a fonte da ligação (documento, página ou medição).')
    if ((nota || textoNota) && !fonte) return setErro('Informe a fonte.')

    const conteudo: ConteudoLigacao = {
      borne_a: a as number, borne_b: b as number, tipo: campos.tipo, fechado_em, cor: campos.cor.trim() || null,
      secao_mm2: secao as number | null, comprimento_cm: comprimento as number | null, numero_lista: numeroLista as number | null,
    }
    const rotulo = `${nome(conteudo.borne_a)} ↔ ${nome(conteudo.borne_b)}`
    const mudou = !l || (Object.keys(conteudo) as (keyof ConteudoLigacao)[]).some(
      (k) => JSON.stringify(conteudo[k]) !== JSON.stringify(l[k]),
    )
    const notaMudou = fonte !== (nota?.fonte ?? '') || textoNota !== (nota?.nota ?? '')
    if (l?.situacao === 'confirmada' && mudou && !window.confirm('Salvar tira a ligação do chão de fábrica até você confirmar de novo.'))
      return
    const repetida = quadro.ligacoes.find(
      (x) => x.id !== l?.id && x.situacao !== 'arquivada' &&
        [x.borne_a, x.borne_b].sort().join() === [conteudo.borne_a, conteudo.borne_b].sort().join(),
    )
    if (mudou && repetida && !window.confirm(`Já existe uma ligação ${rotulo}. Salvar mesmo assim?`)) return

    p.executar(async (c) => {
      if (!l) {
        const id = await salvarLigacao(c, null, conteudo)
        if (id === null) return { texto: 'A ligação não foi criada.', erro: true }
        return (await salvarNota(c, id, { fonte, nota: textoNota }, null))
          ? { texto: `${rotulo}: criada. Fica a conferir.`, erro: false }
          : { texto: `${rotulo} foi salva sem a fonte. Abra a ligação em Editar e informe a fonte de novo.`, erro: true }
      }
      if (!mudou && !notaMudou) return { texto: 'Nada mudou.', erro: false }
      if (mudou && (await salvarLigacao(c, l.id, conteudo, vistoDaLigacao(l))) === null)
        return { texto: NAO_APLICADA, erro: true }
      // Só fonte ou nota: a gravação acima não conferiu a ligação, então confere aqui.
      if (!mudou && !(await ligacaoComoVista(c, l.id, vistoDaLigacao(l))))
        return { texto: NAO_APLICADA, erro: true }
      if (notaMudou && !(await salvarNota(c, l.id, { fonte, nota: textoNota }, nota ?? null)))
        return { texto: `${mudou ? 'A ligação foi salva, mas a' : 'A'} fonte e a nota não foram salvas.`, erro: true }
      return { texto: `${rotulo}: salva.${mudou ? ' Fica a conferir.' : ''}`, erro: false }
    })
  }

  return (
    <form className={l ? 'space-y-3 border-t border-slate-200 pt-3' : `${CARTAO} space-y-3`} onSubmit={salvar}>
      {!l && <h2 className="text-lg font-semibold text-slate-900">Nova ligação</h2>}
      <datalist id={lista}>
        {quadro.bornes.map((b) => (
          <option key={b.id} value={nome(b.id)} />
        ))}
      </datalist>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={ROTULO}>
          Borne A
          <input className={ENTRADA} list={lista} placeholder="AA 1" required {...campo('a')} />
        </label>
        <label className={ROTULO}>
          Borne B
          <input className={ENTRADA} list={lista} placeholder="BB 1" required {...campo('b')} />
        </label>
        <label className={ROTULO}>
          Tipo
          <select className={ENTRADA} {...campo('tipo')}>
            {TIPOS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className={ROTULO}>
          Cor
          <input className={ENTRADA} maxLength={40} {...campo('cor')} />
        </label>
        <label className={ROTULO}>
          Seção (mm²)
          <input className={ENTRADA} inputMode="decimal" {...campo('secao')} />
        </label>
        <label className={ROTULO}>
          Comprimento (cm)
          <input className={ENTRADA} inputMode="numeric" {...campo('comprimento')} />
        </label>
        <label className={ROTULO}>
          Nº na lista
          <input className={ENTRADA} inputMode="numeric" {...campo('numero')} />
        </label>
      </div>
      {campos.tipo === 'contato' && (
        <fieldset className="space-y-1">
          <legend className={ROTULO}>Fecha em</legend>
          <div className="flex flex-wrap gap-3">
            {ESTADOS.map((x) => (
              <label key={x.valor} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="w-5 h-5"
                  checked={estados.includes(x.valor)}
                  onChange={(e) => setEstados((s) => (e.target.checked ? [...s, x.valor] : s.filter((v) => v !== x.valor)))}
                />
                {x.rotulo}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className={ROTULO}>
        Fonte {l ? '' : '(obrigatória) '}· só o administrador vê
        <input className={ENTRADA} maxLength={260} placeholder="Documento e página, ou medição no quadro" {...campo('fonte')} />
      </label>
      <label className={ROTULO}>
        Nota (opcional)
        <textarea className={ENTRADA} rows={2} maxLength={2000} {...campo('nota')} />
      </label>
      {l?.situacao === 'confirmada' && (
        <p className="text-sm text-amber-900">Mudar bornes, tipo, estados ou dados do fio tira a ligação do chão de fábrica.</p>
      )}
      <Erro texto={erro} />
      <div className="flex flex-wrap gap-2">
        <button className={BOTAO_PRINCIPAL + ' disabled:opacity-50'} disabled={p.ocupado}>
          {p.ocupado ? 'Salvando…' : 'Salvar'}
        </button>
        <button type="button" className={BOTAO_SECUNDARIO} onClick={() => p.abrir(null)}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

function CartaoTexto(p: PropsLista & { texto: Texto; alvo: string; pendentes: string[] }) {
  const { texto: t, alvo, pendentes } = p
  const aberto = p.aberto?.acao === 'editar-texto' && p.aberto.texto === t.id
  const rotulo = `o texto de ${alvo}`
  const visto = vistoDoTexto(t)

  function confirmar() {
    const aviso = pendentes.length
      ? `\n\nAtenção: ${alvo} tem ${pendentes.length} ligação(ões) ainda não confirmada(s): ${pendentes.join(', ')}.`
      : ''
    const pergunta =
      `Confirmar o texto de ${alvo}? Passa a aparecer para o chão de fábrica.\n\n` +
      `O texto não pode citar ligação que ainda não está confirmada.${aviso}`
    if (!window.confirm(pergunta)) return
    p.executar(async (c) =>
      (await mudarSituacao(c, 'quadro_textos', t.id, { situacao: 'confirmada' }, visto))
        ? { texto: `${maiuscula(rotulo)} agora está confirmado.`, erro: false }
        : { texto: NAO_APLICADA, erro: true },
    )
  }

  return (
    <article className={CARTAO}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold text-slate-900">O que faz · {alvo}</h2>
        <Selo situacao={t.situacao} />
      </div>
      {!aberto && <p className="whitespace-pre-wrap">{t.texto}</p>}
      {pendentes.length > 0 && t.situacao !== 'arquivada' && (
        <p className="text-sm text-amber-900">
          Ligações deste alvo ainda não confirmadas: {pendentes.join(', ')}. O texto não pode citá-las.
        </p>
      )}
      {aberto ? (
        <EditorTexto {...p} />
      ) : (
        <Acoes
          situacao={t.situacao}
          ocupado={p.ocupado}
          confirmar={confirmar}
          editar={() => p.abrir({ acao: 'editar-texto', texto: t.id })}
          mudar={(s) => mudarPara(p, { tabela: 'quadro_textos', id: t.id, rotulo, situacao: t.situacao, visto }, s)}
        />
      )}
    </article>
  )
}

function EditorTexto(p: PropsLista & { texto: Texto; alvo: string }) {
  const { texto: t, alvo } = p
  const [valor, setValor] = useState(t.texto)
  const [erro, setErro] = useState('')

  function salvar(e: FormEvent) {
    e.preventDefault()
    const novo = valor.trim()
    if (!novo) return setErro('Escreva o texto.')
    const mudou = novo !== t.texto
    if (t.situacao === 'confirmada' && mudou && !window.confirm('Salvar tira o texto do chão de fábrica até você confirmar de novo.'))
      return
    p.executar(async (c) => {
      if (!mudou) return { texto: 'Nada mudou.', erro: false }
      return (await salvarTexto(c, t.id, { texto: novo }, vistoDoTexto(t)))
        ? { texto: `O texto de ${alvo}: salvo. Fica a conferir.`, erro: false }
        : { texto: NAO_APLICADA, erro: true }
    })
  }

  return (
    <form className="space-y-3" onSubmit={salvar}>
      <label className={ROTULO}>
        Texto
        <textarea className={ENTRADA} rows={5} maxLength={4000} value={valor} onChange={(e) => setValor(e.target.value)} />
      </label>
      <Erro texto={erro} />
      <div className="flex flex-wrap gap-2">
        <button className={BOTAO_PRINCIPAL + ' disabled:opacity-50'} disabled={p.ocupado}>
          {p.ocupado ? 'Salvando…' : 'Salvar'}
        </button>
        <button type="button" className={BOTAO_SECUNDARIO} onClick={() => p.abrir(null)}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
