import type { SupabaseClient } from '@supabase/supabase-js'
import type { Borne, Componente, Ligacao, Situacao } from './tipos.ts'

/** Foto de uma peça. Fora do administrador, só chega a publicada. */
export interface Peca {
  id: number
  componente_id: number
  arquivo: string
  largura: number
  altura: number
  publicada: boolean
}

/** Onde está um borne na foto: x e y são frações da largura e da altura. */
export interface Ponto {
  id: number
  peca_id: number
  borne_id: number
  x: number
  y: number
}

/** Recorte do desenho do fabricante, com vários componentes. Fora do administrador, só chega o publicado. */
export interface Recorte {
  id: number
  nivel: number
  titulo: string
  folha: string
  arquivo: string
  largura: number
  altura: number
  publicado: boolean
  /** Ids dos componentes escolhidos (tabela quadro_recorte_componentes). */
  componentes: number[]
}

/** Onde está um borne no recorte: x e y são frações da largura e da altura. */
export interface PontoRecorte {
  id: number
  recorte_id: number
  borne_id: number
  x: number
  y: number
}

export interface Texto {
  id: number
  componente_id: number | null
  borne_id: number | null
  texto: string
  situacao: Situacao
}

export interface Referencia {
  id: number
  nivel: number
  tipo: 'desenho' | 'manual'
  documento: string
  pagina: string
  descricao: string
}

/** Fonte e observação de uma ligação. Só o administrador as lê; para os outros a lista vem vazia. */
export interface Nota {
  ligacao_id: number
  fonte: string
  nota: string
}

export interface Quadro {
  componentes: Componente[]
  bornes: Borne[]
  ligacoes: Ligacao[]
  textos: Texto[]
  referencias: Referencia[]
  notas: Nota[]
  pecas: Peca[]
  pontos: Ponto[]
  recortes: Recorte[]
  pontosRecorte: PontoRecorte[]
  /** Bornes com ligação ainda não liberada. */
  ocultos: Set<number>
}

// Linhas pedidas por vez. O servidor pode entregar menos (max rows do Supabase).
const PAGINA = 1000

type Faixa = (de: number, ate: number) => PromiseLike<{ data: unknown; error: unknown }>

/**
 * Lê página a página até a página vazia. A chave de cada linha tem de crescer sempre, dentro da página e de uma
 * página para a outra: um servidor que ignore o range devolve de novo o começo, e isso tem de ser erro, não um laço
 * sem fim nem linhas repetidas.
 */
export async function lerPaginas<T>(nome: string, faixa: Faixa, chave: (linha: unknown) => unknown): Promise<T[]> {
  const todas: T[] = []
  let ultima = -Infinity
  // Uma página curta pode ser só o corte do servidor: avança pelo que chegou e só a página vazia encerra.
  for (let de = 0; ; ) {
    const { data, error } = await faixa(de, de + PAGINA - 1)
    if (error) throw error
    if (!Array.isArray(data)) throw new Error(`Leitura de ${nome} sem dados.`)
    if (!data.length) return todas
    for (const linha of data) {
      const k = linha === null || linha === undefined ? undefined : chave(linha)
      if (typeof k !== 'number' || !Number.isFinite(k))
        throw new Error(`Leitura de ${nome} em formato inesperado.`)
      if (k <= ultima)
        throw new Error(`Leitura de ${nome} fora de ordem: o servidor pode ter ignorado a paginação.`)
      ultima = k
    }
    todas.push(...(data as T[]))
    de += data.length
  }
}

/** Tudo ou nada: qualquer erro lança, porque um quadro parcial esconderia ramos ou o aviso de caminho incompleto. */
export async function lerQuadro(cliente: SupabaseClient): Promise<Quadro> {
  const ler = <T>(tabela: string, colunas: string, chave = 'id') =>
    lerPaginas<T>(
      tabela,
      (de, ate) => cliente.from(tabela).select(colunas).order(chave).range(de, ate),
      (linha) => (linha as Record<string, unknown>)[chave],
    )

  const lerOcultos = async () => {
    const nome = 'quadro_bornes_incompletos'
    // Sem .order(): a função devolve números, sem coluna "id", e ela mesma já ordena.
    // A própria chave é o número: lerPaginas já recusa o que não for número crescente.
    return lerPaginas<number>(nome, (de, ate) => cliente.rpc(nome).range(de, ate), (id) => id)
  }

  // São requisições separadas e a aprovação pode mudar entre elas. Os ocultos são lidos antes e depois das
  // ligações: quem mudou de situação no meio fica com o aviso, em vez de sumir do caminho sem aviso.
  const ocultosAntes = await lerOcultos()
  const [
    componentes, bornes, ligacoes, textos, referencias, notas, pecas, pontos,
    linhasDeRecorte, doRecorte, pontosRecorte,
  ] = await Promise.all([
    ler<Componente>('quadro_componentes', 'id, codigo, nome, tipo_desenho, niveis, apelidos'),
    ler<Borne>('quadro_bornes', 'id, componente_id, marcacao, rotulo, par, lado'),
    ler<Ligacao>(
      'quadro_ligacoes',
      'id, borne_a, borne_b, tipo, fechado_em, cor, secao_mm2, comprimento_cm, numero_lista, situacao, ' +
        'confirmada_por_nome, confirmada_em',
    ),
    ler<Texto>('quadro_textos', 'id, componente_id, borne_id, texto, situacao'),
    ler<Referencia>('quadro_referencias', 'id, nivel, tipo, documento, pagina, descricao'),
    ler<Nota>('quadro_ligacao_notas', 'ligacao_id, fonte, nota', 'ligacao_id'),
    ler<Peca>('quadro_pecas', 'id, componente_id, arquivo, largura, altura, publicada'),
    ler<Ponto>('quadro_pontos', 'id, peca_id, borne_id, x, y'),
    ler<Omit<Recorte, 'componentes'>>(
      'quadro_recortes',
      'id, nivel, titulo, folha, arquivo, largura, altura, publicado',
    ),
    // o id só serve à paginação
    ler<{ id: number; recorte_id: number; componente_id: number }>(
      'quadro_recorte_componentes',
      'id, recorte_id, componente_id',
    ),
    ler<PontoRecorte>('quadro_recorte_pontos', 'id, recorte_id, borne_id, x, y'),
  ])
  const ocultos = new Set([...ocultosAntes, ...(await lerOcultos())])
  const recortes = linhasDeRecorte.map((r) => ({
    ...r,
    componentes: doRecorte.filter((c) => c.recorte_id === r.id).map((c) => c.componente_id),
  }))

  return {
    componentes, bornes, ligacoes, textos, referencias, notas, pecas, pontos, recortes, pontosRecorte, ocultos,
  }
}

/**
 * O que o administrador viu de uma linha. Uma gravação com o visto só vale se a linha ainda estiver assim no banco:
 * se outra aba ou outro administrador a mudou, nada é gravado e a tela avisa, em vez de confirmar o que ninguém viu.
 */
export type Visto = Record<string, string | number | null | readonly string[]>

export type ConteudoLigacao = Pick<
  Ligacao,
  'borne_a' | 'borne_b' | 'tipo' | 'fechado_em' | 'cor' | 'secao_mm2' | 'comprimento_cm' | 'numero_lista'
>

export const vistoDaLigacao = (l: Ligacao): Visto => ({
  borne_a: l.borne_a,
  borne_b: l.borne_b,
  tipo: l.tipo,
  fechado_em: l.fechado_em,
  cor: l.cor,
  secao_mm2: l.secao_mm2,
  comprimento_cm: l.comprimento_cm,
  numero_lista: l.numero_lista,
  situacao: l.situacao,
})

export const vistoDoTexto = (t: Texto): Visto => ({
  componente_id: t.componente_id,
  borne_id: t.borne_id,
  texto: t.texto,
  situacao: t.situacao,
})

type Resposta = { data: unknown[] | null; error: unknown }
interface Filtro {
  eq(coluna: string, valor: unknown): Filtro
  is(coluna: string, valor: null): Filtro
  select(colunas: string): PromiseLike<Resposta>
}

// Literal de array do Postgres, na ordem em que a lista chegou: é a mesma ordem que está gravada.
const literalDeLista = (lista: readonly string[]) =>
  `{${lista.map((v) => `"${v.replace(/["\\]/g, '\\$&')}"`).join(',')}}`

function comoVisto(filtro: Filtro, visto: Visto | undefined): Filtro {
  for (const [coluna, valor] of Object.entries(visto ?? {})) {
    if (valor === null) filtro = filtro.is(coluna, null)
    else if (Array.isArray(valor)) filtro = filtro.eq(coluna, literalDeLista(valor))
    else filtro = filtro.eq(coluna, valor)
  }
  return filtro
}

// Com RLS uma negação não é erro: só se a linha voltar a mudança foi aplicada.
const voltou = ({ data, error }: Resposta) => !error && !!data?.length

function alterar(cliente: SupabaseClient, tabela: string, id: number, campos: object, visto?: Visto) {
  const filtro = cliente.from(tabela).update(campos).eq('id', id) as unknown as Filtro
  return comoVisto(filtro, visto).select('id')
}

/** true só se o banco gravou. Com o visto, só grava se a linha ainda estiver como foi vista. */
export async function mudarSituacao(
  cliente: SupabaseClient,
  tabela: 'quadro_ligacoes' | 'quadro_textos',
  id: number,
  campos: { situacao: Situacao; observacao_confirmacao?: string; foto_path?: string | null },
  visto?: Visto,
): Promise<boolean> {
  return voltou(await alterar(cliente, tabela, id, campos, visto))
}

/** Cria (id null) ou altera uma ligação. Devolve o id só se a linha voltou: é com ele que a fonte é gravada. */
export async function salvarLigacao(
  cliente: SupabaseClient,
  id: number | null,
  campos: Partial<ConteudoLigacao>,
  visto?: Visto,
): Promise<number | null> {
  const resposta = (
    id === null
      ? await cliente.from('quadro_ligacoes').insert(campos).select('id')
      : await alterar(cliente, 'quadro_ligacoes', id, campos, visto)
  ) as Resposta
  return voltou(resposta) ? (resposta.data![0] as { id: number }).id : null
}

/** Cria (id null) ou altera um texto "o que faz". true só se a linha voltou. */
export async function salvarTexto(
  cliente: SupabaseClient,
  id: number | null,
  campos: Partial<Pick<Texto, 'componente_id' | 'borne_id' | 'texto'>>,
  visto?: Visto,
): Promise<boolean> {
  const resposta =
    id === null
      ? await cliente.from('quadro_textos').insert(campos).select('id')
      : await alterar(cliente, 'quadro_textos', id, campos, visto)
  return voltou(resposta as Resposta)
}

/**
 * Fonte e nota de uma ligação (só o administrador). true só se a linha voltou.
 * `anterior` é o que a tela leu: sem nota antes, só cria; com nota, só altera se ela continuar igual.
 * Assim um formulário antigo não grava por cima do que outra pessoa registrou depois.
 */
export async function salvarNota(
  cliente: SupabaseClient,
  ligacaoId: number,
  campos: { fonte: string; nota: string },
  anterior: { fonte: string; nota: string } | null,
): Promise<boolean> {
  const tabela = cliente.from('quadro_ligacao_notas')
  if (!anterior) {
    return voltou((await tabela.insert({ ligacao_id: ligacaoId, ...campos }).select('ligacao_id')) as Resposta)
  }
  const filtro = tabela.update(campos).eq('ligacao_id', ligacaoId) as unknown as Filtro
  return voltou(await comoVisto(filtro, { fonte: anterior.fonte, nota: anterior.nota }).select('ligacao_id'))
}

/**
 * true só se a ligação ainda está como a tela a mostrou. Usado quando só a fonte ou a nota mudam, para a
 * evidência não ficar presa a uma fiação diferente da que a pessoa estava vendo.
 */
export async function ligacaoComoVista(cliente: SupabaseClient, id: number, visto: Visto): Promise<boolean> {
  const filtro = cliente.from('quadro_ligacoes').select('id').eq('id', id) as unknown as Filtro & PromiseLike<Resposta>
  // comoVisto só acrescenta filtros: o resultado continua sendo a mesma consulta, que se pode aguardar.
  return voltou(await (comoVisto(filtro, visto) as typeof filtro))
}

export const FOTO_BUCKET = 'quadro-fotos'
/** Os mesmos limites do bucket (migração 20261130000002_quadro_fotos.sql). */
export const FOTO_MAXIMO = 10 * 1024 * 1024
const FOTO_EXTENSAO: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
}

export const fotoAceita = (arquivo: Blob) => arquivo.type in FOTO_EXTENSAO && arquivo.size <= FOTO_MAXIMO

/**
 * Envia a foto de conferência de uma ligação ao bucket privado e devolve o caminho, ou null se não foi enviada.
 * O nome é sempre novo e nada é sobrescrito: a foto de uma confirmação anterior continua no histórico.
 */
export async function enviarFoto(cliente: SupabaseClient, ligacaoId: number, arquivo: Blob): Promise<string | null> {
  if (!fotoAceita(arquivo)) return null
  const caminho = `ligacoes/${ligacaoId}/${crypto.randomUUID()}.${FOTO_EXTENSAO[arquivo.type]}`
  try {
    const { error } = await cliente.storage
      .from(FOTO_BUCKET)
      .upload(caminho, arquivo, { upsert: false, contentType: arquivo.type })
    return error ? null : caminho
  } catch {
    return null
  }
}

export const PECAS_BUCKET = 'quadro-pecas'
const PECA_EXTENSAO: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

export const fotoDePecaAceita = (arquivo: Blob) => arquivo.type in PECA_EXTENSAO && arquivo.size <= FOTO_MAXIMO

// O endereço assinado vale sozinho até vencer: "Tirar do ar" não o cancela. A tela o usa assim que o recebe,
// para desenhar a imagem, e pede outro quando volta a montar.
const VALIDADE_DO_ENDERECO_S = 60

/** Endereço temporário (1 minuto) da imagem privada, ou null. O RLS decide quem consegue. */
export async function urlDaPeca(cliente: SupabaseClient, arquivo: string): Promise<string | null> {
  const { data, error } = await cliente.storage.from(PECAS_BUCKET).createSignedUrl(arquivo, VALIDADE_DO_ENDERECO_S)
  return error ? null : (data?.signedUrl ?? null)
}

/** Envia uma imagem aceita ao bucket das peças, sempre com nome novo. Devolve o caminho, ou null se não foi enviada. */
async function enviarImagem(cliente: SupabaseClient, pasta: string, arquivo: Blob): Promise<string | null> {
  if (!fotoDePecaAceita(arquivo)) return null
  const caminho = `${pasta}/${crypto.randomUUID()}.${PECA_EXTENSAO[arquivo.type]}`
  const { error } = await cliente.storage
    .from(PECAS_BUCKET)
    .upload(caminho, arquivo, { upsert: false, contentType: arquivo.type })
  return error ? null : caminho
}

/** Envia a foto de um componente (nova ou no lugar da atual). Trocar a foto apaga os pontos e despublica (gatilho). */
export async function enviarPeca(
  cliente: SupabaseClient,
  componenteId: number,
  pecaId: number | null,
  arquivo: Blob,
  tamanho: { largura: number; altura: number },
): Promise<boolean> {
  const caminho = await enviarImagem(cliente, `componentes/${componenteId}`, arquivo)
  if (!caminho) return false
  const campos = { arquivo: caminho, ...tamanho }
  const tabela = cliente.from('quadro_pecas')
  const gravar =
    pecaId === null ? tabela.insert({ componente_id: componenteId, ...campos }) : tabela.update(campos).eq('id', pecaId)
  return voltou((await gravar.select('id')) as Resposta)
}

/** Marca ou move o ponto de um borne. Tira a foto do ar até ser publicada de novo (gatilho). */
export async function salvarPonto(
  cliente: SupabaseClient,
  ponto: { peca_id: number; borne_id: number; x: number; y: number },
): Promise<boolean> {
  const resposta = await cliente.from('quadro_pontos').upsert(ponto, { onConflict: 'peca_id,borne_id' }).select('id')
  return voltou(resposta as Resposta)
}

/** Publica só se a foto ainda for a que a pessoa conferiu. */
export async function publicarPeca(cliente: SupabaseClient, id: number, arquivo: string): Promise<boolean> {
  const resposta = await cliente
    .from('quadro_pecas')
    .update({ publicada: true })
    .eq('id', id)
    .eq('arquivo', arquivo)
    .select('id')
  return voltou(resposta as Resposta)
}

/**
 * Cria um recorte, ainda fora do ar: envia a imagem e grava a linha. Devolve o id só se a linha voltou.
 * Os limites da imagem são os de fotoDePecaAceita, e o endereço dela sai de urlDaPeca.
 */
export async function criarRecorte(
  cliente: SupabaseClient,
  campos: { nivel: number; titulo: string; folha: string },
  arquivo: Blob,
  tamanho: { largura: number; altura: number },
): Promise<number | null> {
  const caminho = await enviarImagem(cliente, 'recortes', arquivo)
  if (!caminho) return null
  const resposta = (await cliente
    .from('quadro_recortes')
    .insert({ ...campos, arquivo: caminho, ...tamanho })
    .select('id')) as Resposta
  return voltou(resposta) ? (resposta.data![0] as { id: number }).id : null
}

/** Trocar a imagem apaga os pontos do recorte e o tira do ar (gatilho). */
export async function trocarImagemDoRecorte(
  cliente: SupabaseClient,
  id: number,
  arquivo: Blob,
  tamanho: { largura: number; altura: number },
): Promise<boolean> {
  const caminho = await enviarImagem(cliente, 'recortes', arquivo)
  if (!caminho) return false
  return voltou((await alterar(cliente, 'quadro_recortes', id, { arquivo: caminho, ...tamanho })) as Resposta)
}

/** Inclui ou retira um componente. Tira o recorte do ar; ao retirar, os pontos dos bornes dele são apagados (gatilho). */
export async function mudarComponenteDoRecorte(
  cliente: SupabaseClient,
  recorteId: number,
  componenteId: number,
  incluir: boolean,
): Promise<boolean> {
  const tabela = cliente.from('quadro_recorte_componentes')
  const gravar = incluir
    ? tabela.insert({ recorte_id: recorteId, componente_id: componenteId })
    : tabela.delete().eq('recorte_id', recorteId).eq('componente_id', componenteId)
  return voltou((await gravar.select('id')) as Resposta)
}

/** Marca ou move o ponto de um borne no recorte. Tira o recorte do ar até ser publicado de novo (gatilho). */
export async function salvarPontoRecorte(
  cliente: SupabaseClient,
  ponto: { recorte_id: number; borne_id: number; x: number; y: number },
): Promise<boolean> {
  const resposta = await cliente
    .from('quadro_recorte_pontos')
    .upsert(ponto, { onConflict: 'recorte_id,borne_id' })
    .select('id')
  return voltou(resposta as Resposta)
}

/** Publica só se a imagem ainda for a que a pessoa conferiu. false também se o banco recusar por faltar ponto. */
export async function publicarRecorte(cliente: SupabaseClient, id: number, arquivo: string): Promise<boolean> {
  const resposta = await cliente
    .from('quadro_recortes')
    .update({ publicado: true })
    .eq('id', id)
    .eq('arquivo', arquivo)
    .select('id')
  return voltou(resposta as Resposta)
}

/** Tira do ar uma foto de peça ou um recorte. Os pontos ficam. */
export async function tirarDoAr(
  cliente: SupabaseClient,
  tabela: 'quadro_pecas' | 'quadro_recortes',
  id: number,
): Promise<boolean> {
  const campos = tabela === 'quadro_pecas' ? { publicada: false } : { publicado: false }
  return voltou((await alterar(cliente, tabela, id, campos)) as Resposta)
}
