import type { Ponto, PontoRecorte, Recorte } from './dados.ts'
import type { Borne } from './tipos.ts'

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
