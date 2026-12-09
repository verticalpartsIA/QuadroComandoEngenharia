// Envio para a Zebra pelo Zebra Browser Print (programa local do computador) e plano B pelo diálogo do navegador.
export const ERRO_BROWSER_PRINT = 'O Zebra Browser Print não respondeu. Abra o programa no computador ou use o plano B (diálogo do navegador). Sua seleção foi mantida.'

const BASES = ['https://localhost:9101', 'http://localhost:9100']

export type Impressora = { nome: string; uid: string; bruto?: Record<string, unknown> }
type Busca = typeof fetch

async function chamar(caminho: string, opcoes: RequestInit | undefined, f: Busca): Promise<Response> {
  for (const base of BASES) {
    try {
      const resposta = await f(base + caminho, opcoes)
      if (resposta.ok) return resposta
    } catch {
      // tenta a próxima porta
    }
  }
  throw new Error(ERRO_BROWSER_PRINT)
}

export async function listarImpressoras(f: Busca = fetch): Promise<Impressora[]> {
  const resposta = await chamar('/available', { method: 'GET' }, f)
  const dados = await resposta.json() as { printer?: Record<string, unknown>[] }
  return (dados.printer ?? []).map(p => ({ nome: String(p.name ?? 'Impressora sem nome'), uid: String(p.uid ?? p.name ?? ''), bruto: p }))
}

export async function enviarZpl(zpl: string, impressora: Impressora, f: Busca = fetch): Promise<void> {
  // O Browser Print espera de volta o mesmo objeto de impressora que ele devolveu em /available.
  const device = impressora.bruto ?? { name: impressora.nome, uid: impressora.uid }
  await chamar('/write', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify({ device, data: zpl }) }, f)
}

/** Lê o que a impressora respondeu ao último comando (por exemplo ~HS). */
export async function lerDaImpressora(impressora: Impressora, f: Busca = fetch): Promise<string> {
  const device = impressora.bruto ?? { name: impressora.nome, uid: impressora.uid }
  const resposta = await chamar('/read', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify({ device }) }, f)
  return resposta.text()
}

/** Pede o status (~HS) e devolve o texto cru da resposta. */
export async function pedirStatus(impressora: Impressora, f: Busca = fetch, esperaMs = 600): Promise<string> {
  await enviarZpl('~HS', impressora, f)
  await new Promise(resolve => setTimeout(resolve, esperaMs))
  return lerDaImpressora(impressora, f)
}

type JanelaImpressao = Pick<Window, 'focus' | 'print'> & { document: Pick<Document, 'write' | 'close'> & Partial<Pick<Document, 'querySelector'>> }

export function imprimirPlanoB(html: string, janela: JanelaImpressao | null = window.open('', '_blank')): void {
  if (!janela) throw new Error('O navegador bloqueou a janela de impressão. Libere os pop-ups deste site e tente de novo.')
  janela.document.write(html)
  janela.document.close()
  const imprimir = () => { janela.focus(); janela.print() }
  // O estilo vem de um arquivo do próprio site: imprime só depois que ele carregar (ou após 1,5 s, para não travar).
  const estilo = janela.document.querySelector?.('link[rel=stylesheet]') as HTMLLinkElement | null | undefined
  if (!estilo) { imprimir(); return }
  let feito = false
  const uma = () => { if (!feito) { feito = true; imprimir() } }
  estilo.addEventListener('load', uma)
  estilo.addEventListener('error', uma)
  setTimeout(uma, 1500)
}
