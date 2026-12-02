// Quais obras têm estado de gravação guardado nesta aba. Sem tela: quem liga ao React é o useSalvamento.ts.
import type { Salvamento } from './salvamento.ts'

export interface Guardado<C> {
  chave: string
  usuario: string
  obraId: number
  /** Para avisar, em outra tela, de qual obra é o que falta salvar. */
  nome: string
  cliente: C
  salvamento: Salvamento
  /** Quantas telas abertas usam esta obra agora. Com alguma, ela não sai do registro. */
  montagens: number
}

export function criarRegistro<C>(criar: (cliente: C, obraId: number) => Salvamento) {
  const guardados = new Map<string, Guardado<C>>()
  const ouvintes = new Set<() => void>()
  const avisar = () => {
    for (const ouvinte of ouvintes) ouvinte()
  }
  /** A última conta que entrou nesta aba; sair não a troca. */
  let conta: string | null = null

  return {
    obter(cliente: C, usuario: string, obraId: number): Guardado<C> {
      conta = usuario
      const chave = `${usuario}:${obraId}`
      let g = guardados.get(chave)
      if (!g || g.cliente !== cliente) {
        const salvamento = criar(cliente, obraId)
        salvamento.assinar(avisar)
        g = { chave, usuario, obraId, nome: '', cliente, salvamento, montagens: 0 }
        guardados.set(chave, g)
      }
      return g
    },

    /** A tela abriu a obra. Devolve o que chamar quando ela sair. */
    montar(g: Guardado<C>): () => void {
      g.montagens++
      guardados.set(g.chave, g)
      avisar()
      return () => {
        g.montagens--
        // com algo por salvar, tem de continuar ao alcance (a não ser que outra conta já tenha entrado)
        if (g.salvamento.haPendente() && g.usuario === conta && !guardados.has(g.chave)) guardados.set(g.chave, g)
        // ao sair da obra, grava sem esperar a pausa; o que não gravar continua guardado
        void g.salvamento.gravarTudo().then(() => {
          // a gravação pode terminar depois de a tela ter voltado a esta obra
          if (g.montagens === 0 && !g.salvamento.haPendente() && guardados.get(g.chave) === g) {
            guardados.delete(g.chave)
          }
          avisar()
        })
      }
    },

    /** Assim que outra conta entra nesta aba, o que a anterior deixou é descartado. */
    trocarConta(usuario: string | null) {
      if (!usuario) return
      conta = usuario
      for (const [chave, g] of guardados)
        if (g.usuario !== usuario) {
          g.salvamento.descartar()
          guardados.delete(chave)
        }
    },

    /** O salvamento já aberto de uma obra, se houver. */
    salvamentoDe: (usuario: string, obraId: number) => guardados.get(`${usuario}:${obraId}`)?.salvamento,

    /** Obras da conta com algo ainda não salvo. */
    pendentes: (usuario: string) =>
      [...guardados.values()]
        .filter((g) => g.usuario === usuario && g.salvamento.haPendente())
        .map((g) => ({ obraId: g.obraId, nome: g.nome })),

    haPendente: () => [...guardados.values()].some((g) => g.salvamento.haPendente()),

    gravarTodos() {
      for (const g of guardados.values()) void g.salvamento.gravarTudo()
    },

    /** Grava tudo e espera. false se sobrou algo sem salvar (falha de rede, conflito). */
    async gravarTodosEsperar(): Promise<boolean> {
      const resultados = await Promise.all([...guardados.values()].map((g) => g.salvamento.gravarTudo()))
      return resultados.every(Boolean)
    },

    assinar(ouvinte: () => void) {
      ouvintes.add(ouvinte)
      return () => {
        ouvintes.delete(ouvinte)
      }
    },
  }
}
