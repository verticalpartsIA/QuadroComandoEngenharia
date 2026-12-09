// Leitura do status da Zebra (~HS) e tradução para o que o operador precisa fazer.
// Formato do ~HS (guia de programação ZPL): linha 1 `aaa,b,c,dddd,eee,f,g,h,iii,j,k,l` (b sem etiqueta, c pausa, dddd comprimento, eee formatos no buffer, f buffer cheio, k cabeça fria, l cabeça quente) e linha 2 `mmm,n,o,p,q,r,s,tttttttt,u,v`.

export type StatusZebra = {
  semEtiqueta: boolean
  pausada: boolean
  comprimentoEtiquetaPontos: number
  formatosNoBuffer: number
  bufferCheio: boolean
  cabecaAberta: boolean
  semRibbon: boolean
  transferenciaTermica: boolean
  subtemperatura: boolean
  sobretemperatura: boolean
}

const sim = (v: string | undefined) => (v ?? '').trim() === '1'
const numero = (v: string | undefined) => Number.parseInt((v ?? '0').trim(), 10) || 0

/** Lê a resposta do ~HS. Devolve null se não houver as duas linhas esperadas. */
export function lerStatusHS(texto: string): StatusZebra | null {
  const linhas = texto.split(/[\r\n]+/).map(l => l.replace(/[\x02\x03]/g, '').trim()).filter(Boolean)
  const um = linhas[0]?.split(',')
  const dois = linhas[1]?.split(',')
  if (!um || !dois || um.length < 12 || dois.length < 5) return null
  return {
    semEtiqueta: sim(um[1]),
    pausada: sim(um[2]),
    comprimentoEtiquetaPontos: numero(um[3]),
    formatosNoBuffer: numero(um[4]),
    bufferCheio: sim(um[5]),
    subtemperatura: sim(um[10]),
    sobretemperatura: sim(um[11]),
    cabecaAberta: sim(dois[2]),
    semRibbon: sim(dois[3]),
    transferenciaTermica: sim(dois[4])
  }
}

/** Frases para o operador, a causa mais provável primeiro. Lista vazia = a impressora não acusa problema. */
export function explicarStatus(s: StatusZebra): string[] {
  const m: string[] = []
  if (s.cabecaAberta) m.push('A tampa (cabeça de impressão) está aberta. Feche até travar.')
  if (s.semRibbon) m.push('Sem ribbon: acabou, está solto ou mal enrolado. Confira o rolo do ribbon e o lado da tinta, depois aperte PAUSE.')
  if (s.semEtiqueta) m.push('Sem etiqueta: acabou o rolo ou o sensor não acha o espaço entre as etiquetas. Confira o rolo e rode a calibração (PAUSE + CANCEL por 2 segundos). Com etiquetas lado a lado, o sensor móvel precisa ficar sobre o espaço entre elas, e não sobre uma coluna vazia.')
  if (s.subtemperatura) m.push('Cabeça fria demais. Espere a impressora aquecer.')
  if (s.sobretemperatura) m.push('Cabeça quente demais. Deixe esfriar.')
  if (s.bufferCheio) m.push('O buffer da impressora está cheio. Espere imprimir ou aperte CANCEL para descartar.')
  if (s.pausada && !m.length) m.push('Impressora em pausa sem erro aparente: aperte PAUSE para continuar.')
  else if (s.pausada) m.push('Depois de corrigir, aperte PAUSE para tirar a pausa. Os dados que esperam no buffer saem sozinhos.')
  if (s.formatosNoBuffer > 0) m.push(`${s.formatosNoBuffer} trabalho(s) esperando no buffer.`)
  if (!s.transferenciaTermica) m.push('Atenção: a impressora está em térmica direta, mas o site manda transferência térmica (ribbon). Use "Preparar impressora para este rolo".')
  return m
}

/** Comprimento da etiqueta que a impressora mediu na calibração (12 pontos por mm). */
export function medidaEtiqueta(s: StatusZebra): string {
  const mm = (s.comprimentoEtiquetaPontos / 12).toFixed(1).replace('.', ',')
  return `A impressora mede a etiqueta com ${mm} mm de comprimento (${s.comprimentoEtiquetaPontos} pontos).`
}
