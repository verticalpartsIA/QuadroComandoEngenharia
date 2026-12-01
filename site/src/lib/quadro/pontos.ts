import type { Ponto } from './dados.ts'
import type { Borne } from './tipos.ts'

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
