import type { Ponto, PontoRecorte, Recorte } from './dados.ts'
import type { Borne, Componente } from './tipos.ts'

/** Vai junto de todo recorte, para qualquer papel: o desenho do fabricante não vale como instrução de ligação. */
export const AVISO_RECORTE = 'Desenho do fabricante. Para ligar, vale a resposta confirmada.'

/** Bornes do componente que ainda não têm ponto nesta foto. Com algum faltando, a foto não é publicada. */
export function bornesSemPonto(doComponente: Borne[], pontos: Ponto[], pecaId: number): Borne[] {
  const marcados = new Set(pontos.filter((p) => p.peca_id === pecaId).map((p) => p.borne_id))
  return doComponente.filter((b) => !marcados.has(b.id))
}

/** Publicar é afirmar que cada ponto está no borne certo: só com a foto atual na tela e nenhum borne faltando. */
export function podePublicarFoto(
  { peca, aberta, total, faltam }: { peca: { arquivo: string; publicada: boolean }; aberta: string | null; total: number; faltam: number },
): boolean {
  return !peca.publicada && aberta === peca.arquivo && total > 0 && faltam === 0
}

/** Bornes dos componentes do recorte que ainda não têm ponto nele. Com algum faltando, o recorte não é publicado. */
export function bornesSemPontoNoRecorte(bornes: Borne[], recorte: Recorte, pontos: PontoRecorte[]): Borne[] {
  const marcados = new Set(pontos.filter((p) => p.recorte_id === recorte.id).map((p) => p.borne_id))
  return bornes.filter((b) => recorte.componentes.includes(b.componente_id) && !marcados.has(b.id))
}

/** O que sobra fora do administrador: recortes publicados e os pontos deles. */
export function soPublicados(
  recortes: Recorte[],
  pontos: PontoRecorte[],
): { recortes: Recorte[]; pontosRecorte: PontoRecorte[] } {
  const noAr = recortes.filter((r) => r.publicado)
  const ids = new Set(noAr.map((r) => r.id))
  return { recortes: noAr, pontosRecorte: pontos.filter((p) => ids.has(p.recorte_id)) }
}

/** Para escolher os componentes do recorte: os do nível dele vêm primeiro. */
export function componentesDoNivelPrimeiro(
  componentes: Componente[],
  nivel: number,
): { doNivel: Componente[]; outros: Componente[] } {
  return {
    doNivel: componentes.filter((c) => c.niveis.includes(nivel)),
    outros: componentes.filter((c) => !c.niveis.includes(nivel)),
  }
}

/** Bornes dos componentes escolhidos, agrupados na ordem em que os componentes vieram. */
export function bornesPorComponente(
  componentes: Componente[],
  bornes: Borne[],
  escolhidos: number[],
): { componente: Componente; bornes: Borne[] }[] {
  return componentes
    .filter((c) => escolhidos.includes(c.id))
    .map((componente) => ({
      componente,
      bornes: bornes.filter((b) => b.componente_id === componente.id).sort((a, b) => a.par - b.par || a.lado - b.lado),
    }))
}

/** O próximo borne sem ponto depois do que acabou de ser marcado, dando a volta na lista; null se não sobrou. */
export function proximoSemPonto(ordem: Borne[], marcados: ReadonlySet<number>, atual: number): number | null {
  const i = ordem.findIndex((b) => b.id === atual)
  const depois = [...ordem.slice(i + 1), ...ordem.slice(0, Math.max(i, 0))]
  return depois.find((b) => !marcados.has(b.id))?.id ?? null
}

/**
 * O borne escolhido quando a gravação de um ponto termina. Só avança se a escolha ainda é o borne gravado: se a
 * pessoa escolheu outro durante a gravação, o próximo toque tem de marcar esse, e não o próximo da lista.
 */
export function escolhaDepoisDeGravar(atual: number | null, gravado: number, proximo: number | null): number | null {
  return atual === gravado ? proximo : atual
}

/** Pergunta antes de retirar um componente; null quando nenhum ponto seria apagado. */
export function avisoDeRetirada(codigo: string, comPonto: string[]): string | null {
  if (!comPonto.length) return null
  return `Retirar ${codigo} apaga os pontos dele neste recorte (${comPonto.length}: ${comPonto.join(', ')}) e tira o recorte do ar. Continuar?`
}

export function avisoDeTrocaDeImagem(pontos: number): string {
  const apaga =
    pontos === 0
      ? 'tira o recorte do ar. Não há pontos marcados para apagar'
      : `apaga ${pontos === 1 ? 'o ponto marcado' : 'todos os pontos marcados'} (${pontos}) e tira o recorte do ar`
  return `Trocar a imagem ${apaga}. Continuar?`
}

/** O que a lista de níveis diz de cada um; null quando ainda não há nada para ver nele. */
export function contagemDoNivel(componentes: number, recortes: number): string | null {
  const [quantos, nome] = componentes ? [componentes, 'componente'] : [recortes, 'recorte']
  return quantos ? `${quantos} ${nome}${quantos > 1 ? 's' : ''}` : null
}

/** Algum dos desenhos na tela tem ponto de borne com ligação não liberada: a borda vermelha precisa de legenda. */
export function temPontoOculto(recortes: { id: number }[], pontos: PontoRecorte[], ocultos: ReadonlySet<number>): boolean {
  return pontos.some((p) => ocultos.has(p.borne_id) && recortes.some((r) => r.id === p.recorte_id))
}
