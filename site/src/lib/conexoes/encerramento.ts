// Encerrar uma obra. Depois de encerrada nada mais se grava nela, então o que falta é gravado antes; o que não
// gravar só fica de fora se a pessoa confirmar sabendo. Sem tela e sem banco.
import type { Salvamento } from './salvamento.ts'

export interface PortasEncerramento {
  salvamento: Pick<Salvamento, 'haPendente' | 'gravarTudo'>
  /** O limite da espera pela gravação. */
  esperar: () => Promise<unknown>
  /** A obra continua na tela: a pessoa pode ter saído durante a espera. */
  aindaAqui: () => boolean
  confirmar: (sobrouPendencia: boolean) => boolean
  /** true só se o banco confirmou. */
  mudar: () => Promise<boolean>
}

export async function encerrar(p: PortasEncerramento): Promise<'encerrada' | 'cancelada' | 'falhou'> {
  if (p.salvamento.haPendente()) await Promise.race([p.salvamento.gravarTudo(), p.esperar()])
  if (!p.aindaAqui() || !p.confirmar(p.salvamento.haPendente())) return 'cancelada'
  return (await p.mudar()) ? 'encerrada' : 'falhou'
}
