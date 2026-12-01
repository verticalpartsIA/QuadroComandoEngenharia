import { useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../auth/cliente'
import { useAuthStore } from '../../store/authStore'
import {
  criarRecorte, fotoDePecaAceita, mudarComponenteDoRecorte, publicarRecorte, salvarPontoRecorte, tirarDoAr,
  trocarImagemDoRecorte, type Quadro,
} from '../../lib/quadro/dados.ts'
import {
  avisoDeRetirada, avisoDeTrocaDeImagem, bornesPorComponente, bornesSemPontoNoRecorte, componentesDoNivelPrimeiro,
  escolhaDepoisDeGravar, podePublicarFoto, proximoSemPonto,
} from '../../lib/quadro/pontos.ts'
import { NIVEIS, type Componente } from '../../lib/quadro/tipos.ts'
import { ENTRADA, ROTULO } from '../acesso/comum'
import { BOTAO_PRINCIPAL, BOTAO_SECUNDARIO, Carregando, ErroDeLeitura, nomeBorne, useLeitura } from './Guarda'
import { rotuloDoPonto } from './FotoPeca'
import RecorteDesenho from './RecorteDesenho'

const TIPOS = 'image/jpeg,image/png,image/webp'
const IMAGEM_RECUSADA = 'Use uma imagem JPG, PNG ou WebP de até 10 MB.'
const NAO_APLICADA = 'A alteração não foi aplicada.'

const medir = (arquivo: File) =>
  createImageBitmap(arquivo).then((img) => ({ largura: img.width, altura: img.height }))

type Aviso = { texto: string; erro: boolean }

function Moldura({ nivel, aviso, children }: { nivel?: number; aviso: Aviso | null; children: ReactNode }) {
  return (
    <div className="p-4 max-w-3xl mx-auto w-full space-y-4 break-words">
      <Link to={nivel ? `/producao/nivel/${nivel}` : '/producao'} className="text-sm font-medium text-blue-800 underline">
        {nivel ? `← Nível ${nivel}` : '← Níveis'}
      </Link>
      {aviso && (
        // fica à vista: a marcação é feita com a página rolada até o desenho
        <p role="alert" className={`sticky top-2 z-20 p-3 rounded-lg border shadow ${aviso.erro ? 'bg-red-50 border-red-300 text-red-800' : 'bg-green-50 border-green-300 text-green-900'}`}>
          {aviso.texto}
        </p>
      )}
      {children}
    </div>
  )
}

/** Só o administrador: cria um recorte do desenho num nível. Os componentes e os pontos vêm na tela seguinte. */
export function NovoRecorte() {
  const admin = useAuthStore((s) => s.role) === 'admin'
  const { nivel: parametro } = useParams()
  const navigate = useNavigate()
  const [titulo, setTitulo] = useState('')
  const [folha, setFolha] = useState('')
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [ocupado, setOcupado] = useState(false)

  if (!admin) return <Navigate to="/producao" replace />
  const nivel = NIVEIS.find((n) => String(n.numero) === parametro)
  if (!nivel) return <Moldura aviso={null}><p>Nível não encontrado.</p></Moldura>

  async function criar(e: FormEvent) {
    e.preventDefault()
    if (ocupado || !supabase) return
    const erro = (texto: string) => setAviso({ texto, erro: true })
    if (!titulo.trim() || !folha.trim() || !arquivo) return erro('Preencha o título, a folha e escolha a imagem.')
    if (!fotoDePecaAceita(arquivo)) return erro(IMAGEM_RECUSADA)
    setOcupado(true)
    setAviso(null)
    const campos = { nivel: nivel!.numero, titulo: titulo.trim(), folha: folha.trim() }
    const id = await medir(arquivo)
      .then((tamanho) => criarRecorte(supabase!, campos, arquivo, tamanho))
      .catch(() => null)
    setOcupado(false)
    if (id === null) return erro(NAO_APLICADA)
    navigate(`/producao/recorte/${id}`, { replace: true, state: { criado: true } })
  }

  return (
    <Moldura nivel={nivel.numero} aviso={aviso}>
      <h1 className="text-2xl font-bold text-slate-900">Novo recorte · Nível {nivel.numero}</h1>
      <form onSubmit={criar} className="space-y-3">
        <label className={ROTULO}>
          Título
          <input className={ENTRADA} value={titulo} onChange={(e) => setTitulo(e.target.value)} required disabled={ocupado} />
        </label>
        <label className={ROTULO}>
          Folha do desenho
          <input className={ENTRADA} value={folha} onChange={(e) => setFolha(e.target.value)} required disabled={ocupado} />
        </label>
        <label className={ROTULO}>
          Imagem do recorte (JPG, PNG ou WebP, até 10 MB)
          <input
            type="file"
            accept={TIPOS}
            required
            disabled={ocupado}
            onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
            className="mt-1 block w-full text-sm"
          />
        </label>
        <button className={`${BOTAO_PRINCIPAL} disabled:opacity-50`} disabled={ocupado}>
          {ocupado ? 'Enviando…' : 'Criar recorte'}
        </button>
      </form>
    </Moldura>
  )
}

/** Só o administrador: escolhe os componentes do recorte, marca onde está cada borne e publica ou tira do ar. */
export default function RecorteEditor() {
  const { id } = useParams()
  // outro recorte começa do zero: nada de um aparece no outro
  return <Edicao key={id} parametro={id} />
}

function Edicao({ parametro }: { parametro: string | undefined }) {
  const admin = useAuthStore((s) => s.role) === 'admin'
  const criado = !!(useLocation().state as { criado?: boolean } | null)?.criado
  const [versao, setVersao] = useState(0)
  const [escolhido, setEscolhido] = useState<number | null>(null)
  const [aviso, setAviso] = useState<Aviso | null>(
    criado ? { texto: 'Recorte criado. Agora escolha os componentes.', erro: false } : null,
  )
  const [ocupado, setOcupado] = useState(false)
  const [imagemAberta, setImagemAberta] = useState<string | null>(null)
  // pausado: abrir o seletor de arquivo dispara foco, e reler no meio apagaria a escolha. Relê após cada ação.
  const leitura = useLeitura(`recorte:${parametro}:${versao}`, admin, true)
  // Durante a releitura a última leitura continua na tela, com tudo travado: se o desenho saísse da tela a cada
  // ponto, a ampliação e a rolagem voltariam ao começo. Se a releitura falhar, nada dela fica.
  const [ultimo, setUltimo] = useState<Quadro | null>(null)
  const lido = leitura && (leitura.q === 'erro' ? null : leitura.q)
  if (leitura && lido !== ultimo) setUltimo(lido)

  if (!admin) return <Navigate to="/producao" replace />
  if (leitura?.q === 'erro')
    return <Moldura aviso={aviso}><ErroDeLeitura tentar={() => setVersao((v) => v + 1)} /></Moldura>
  const quadro = leitura ? leitura.q : ultimo
  if (!quadro) return <Moldura aviso={aviso}><Carregando /></Moldura>
  const recorte = quadro.recortes.find((r) => String(r.id) === parametro)
  if (!recorte) return <Moldura aviso={aviso}><p>Recorte não encontrado.</p></Moldura>

  const travado = ocupado || !leitura
  const { doNivel, outros } = componentesDoNivelPrimeiro(quadro.componentes, recorte.nivel)
  const grupos = bornesPorComponente([...doNivel, ...outros], quadro.bornes, recorte.componentes)
  const ordem = grupos.flatMap((g) => g.bornes)
  const pontos = quadro.pontosRecorte.filter((p) => p.recorte_id === recorte.id)
  const marcados = new Set(pontos.map((p) => p.borne_id))
  const faltam = bornesSemPontoNoRecorte(ordem, recorte, pontos)
  // o componente do borne escolhido pode ter sido retirado
  const alvo = ordem.some((b) => b.id === escolhido) ? escolhido : null
  const nome = (id: number) => nomeBorne(id, quadro.bornes, quadro.componentes)
  const saiu = recorte.publicado ? ' O recorte saiu do ar.' : ''

  async function executar(acao: () => Promise<boolean>, certo: string): Promise<boolean> {
    if (travado) return false
    setOcupado(true)
    setAviso(null)
    const ok = await acao().catch(() => false)
    setAviso(ok ? { texto: certo, erro: false } : { texto: NAO_APLICADA, erro: true })
    setOcupado(false)
    setVersao((v) => v + 1)
    return ok
  }

  async function trocarImagem(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0]
    e.target.value = ''
    if (!arquivo || !supabase) return
    if (!fotoDePecaAceita(arquivo)) return setAviso({ texto: IMAGEM_RECUSADA, erro: true })
    if (!window.confirm(avisoDeTrocaDeImagem(pontos.length))) return
    await executar(
      async () => trocarImagemDoRecorte(supabase!, recorte!.id, arquivo, await medir(arquivo)),
      `Imagem trocada. Marque os bornes.${saiu}`,
    )
  }

  function mudarComponente(componente: Componente, incluir: boolean) {
    if (!supabase || travado) return
    if (!incluir) {
      const comPonto = ordem.filter((b) => b.componente_id === componente.id && marcados.has(b.id)).map(rotuloDoPonto)
      const pergunta = avisoDeRetirada(componente.codigo, comPonto)
      if (pergunta && !window.confirm(pergunta)) return
    }
    void executar(
      () => mudarComponenteDoRecorte(supabase!, recorte!.id, componente.id, incluir),
      `${componente.codigo} ${incluir ? 'incluído no' : 'retirado do'} recorte.${saiu}`,
    )
  }

  function marcar(x: number, y: number) {
    if (!supabase || travado) return
    if (alvo === null) return setAviso({ texto: 'Escolha primeiro o borne na lista.', erro: true })
    const proximo = proximoSemPonto(ordem, marcados, alvo)
    void executar(
      () => salvarPontoRecorte(supabase!, { recorte_id: recorte!.id, borne_id: alvo, x, y }),
      `Ponto marcado: ${nome(alvo)}.${saiu}`,
    ).then((ok) => ok && setEscolhido((atual) => escolhaDepoisDeGravar(atual, alvo, proximo)))
  }

  const podePublicar = podePublicarFoto({
    peca: { arquivo: recorte.arquivo, publicada: recorte.publicado },
    aberta: imagemAberta,
    total: ordem.length,
    faltam: faltam.length,
  })

  function publicar() {
    if (!supabase || travado || !podePublicar) return
    if (!window.confirm(`Conferiu que cada ponto está sobre o borne certo? O recorte "${recorte!.titulo}" passa a aparecer para a equipe, e as linhas do desenho ficarão visíveis a ela. Publicar?`))
      return
    void executar(() => publicarRecorte(supabase!, recorte!.id, recorte!.arquivo), 'Recorte publicado.')
  }

  const caixas = (rotulo: string, lista: Componente[]) =>
    lista.length > 0 && (
      <div role="group" aria-label={rotulo} className="space-y-1">
        <p className="text-sm text-slate-600">{rotulo}</p>
        <div className="flex flex-wrap gap-2">
          {lista.map((c) => (
            <label key={c.id} className="flex items-center gap-2 min-w-0 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm">
              <input
                type="checkbox"
                checked={recorte.componentes.includes(c.id)}
                disabled={travado}
                onChange={(e) => mudarComponente(c, e.target.checked)}
              />
              <span className="font-mono font-semibold">{c.codigo}</span>
            </label>
          ))}
        </div>
      </div>
    )

  return (
    <Moldura nivel={recorte.nivel} aviso={aviso}>
      <h1 className="text-2xl font-bold text-slate-900">Editar recorte · {recorte.titulo}</h1>
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm font-semibold text-slate-800">
          Folha {recorte.folha}. {recorte.publicado ? 'Publicado.' : 'Não publicado: só o administrador vê.'}{' '}
          {ordem.length - faltam.length} de {ordem.length} bornes marcados.
        </p>
        {recorte.publicado && (
          <button
            type="button"
            className={`${BOTAO_SECUNDARIO} disabled:opacity-50`}
            disabled={travado}
            onClick={() =>
              supabase &&
              void executar(
                () => tirarDoAr(supabase!, 'quadro_recortes', recorte.id),
                'Recorte fora do ar. Os pontos continuam marcados.',
              )
            }
          >
            Tirar do ar
          </button>
        )}
      </div>
      <label className="block text-sm font-medium text-slate-700">
        Trocar a imagem
        <input type="file" accept={TIPOS} disabled={travado} onChange={trocarImagem} className="mt-1 block w-full text-sm" />
      </label>

      <section aria-label="Componentes do recorte" className="space-y-2">
        <h2 className="font-semibold text-slate-900">1. Componentes que aparecem no desenho</h2>
        {caixas('Deste nível', doNivel)}
        {caixas('De outros níveis', outros)}
      </section>

      <section aria-label="Bornes do recorte" className="space-y-2">
        <h2 className="font-semibold text-slate-900">2. Escolha o borne e toque no desenho sobre ele</h2>
        {grupos.length === 0 && <p className="text-sm text-slate-600">Nenhum componente escolhido.</p>}
        {grupos.map((g) => (
          <div key={g.componente.id} role="group" aria-label={`Bornes de ${g.componente.codigo}`} className="space-y-1">
            <p className="font-mono font-bold text-blue-950">{g.componente.codigo}</p>
            <div className="flex flex-wrap gap-2">
              {g.bornes.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={alvo === b.id}
                  onClick={() => setEscolhido(b.id)}
                  className={`px-3 py-1.5 rounded-lg border-2 font-mono text-sm font-semibold ${
                    alvo === b.id ? 'bg-yellow-400 border-yellow-500' : 'bg-white border-slate-300'
                  }`}
                >
                  {marcados.has(b.id) ? '✓ ' : ''}{rotuloDoPonto(b)}
                </button>
              ))}
              {g.bornes.length === 0 && <p className="text-sm text-slate-600">Sem bornes cadastrados.</p>}
            </div>
          </div>
        ))}
      </section>

      <p role="status" className="text-sm font-semibold text-slate-800">
        {travado ? 'Gravando…' : alvo === null ? 'Nenhum borne escolhido.' : `Marcando agora: ${nome(alvo)}`}
      </p>
      <RecorteDesenho
        // outra imagem começa ajustada à tela
        key={recorte.arquivo}
        recorte={recorte}
        pontos={pontos}
        componentes={quadro.componentes}
        bornes={quadro.bornes}
        marcados={alvo === null ? [] : [alvo]}
        aoTocarImagem={marcar}
        aoAbrir={setImagemAberta}
      />

      {faltam.length > 0 && (
        <p className="text-sm font-medium text-red-700">
          Para publicar, falta marcar: {faltam.map((b) => nome(b.id)).join(', ')}
        </p>
      )}
      {ordem.length === 0 && (
        <p className="text-sm font-medium text-red-700">Para publicar, escolha ao menos um componente com bornes.</p>
      )}
      <button
        type="button"
        className={`${BOTAO_PRINCIPAL} disabled:opacity-50`}
        disabled={travado || !podePublicar}
        onClick={publicar}
      >
        Publicar recorte
      </button>
    </Moldura>
  )
}
