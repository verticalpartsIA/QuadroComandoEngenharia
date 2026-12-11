// Dados da folha "Como colar as etiquetas": o que vai em cada ponta dos cabos com identificação por ponta.
// Sai das próprias etiquetas do pedido, para a folha nunca divergir do que é impresso.
import type { Etiqueta } from './tipos.ts'

export type PontaVia = { sinal: string; de: string; para: string }
// Lado nulo: o fio só leva etiqueta na outra ponta (terra dos fins de curso; fios moldados nos sensores).
export type Via = { quadro: PontaVia | null; maquina: PontaVia | null }
export type CaboDaMaquina = { id: string; titulo: string; explicacao: string; quadro: string[] | null; maquina: string[] | null; vias: Via[]; colunas?: [string, string]; derivacoes: string[][] }

// pertence: diz, pela ponta do quadro, se a via é daquele cabo (o PE do motor e o do limitador têm o mesmo nome).
const CABOS: { id: string; titulo: string; explicacao: string; pertence: (qc: PontaVia, via: string) => boolean; colunas?: [string, string]; ramais?: string[] }[] = [
  { id: 'motor', titulo: 'Motor', explicacao: 'Força do motor de tração.', pertence: p => p.de.startsWith('QC ') },
  { id: 'freio1', titulo: 'Freio 1', explicacao: 'Bobina do freio 1: cabo PP 2 × 0,75 mm².', pertence: p => p.sinal.startsWith('ZQ1') },
  { id: 'freio2', titulo: 'Freio 2', explicacao: 'Bobina do freio 2: cabo PP 2 × 0,75 mm².', pertence: p => p.sinal.startsWith('ZQ2') },
  { id: 'sinais', titulo: 'Micros e térmico', explicacao: 'Micros dos freios e térmico do motor: cabo de 6 vias.', pertence: p => p.de.startsWith('MT ') && !p.sinal.startsWith('ZQ') },
  { id: 'encoder', titulo: 'Encoder', explicacao: 'O cabo vem pronto da máquina: só as etiquetas do cabo, sem etiquetas de via.', pertence: () => false },
  { id: 'limitador-chave', titulo: 'Limitador · chave', explicacao: 'Chave elétrica do limitador de velocidade: cabo de 3 vias.', pertence: p => p.de.startsWith('KCB OS') },
  { id: 'limitador-bobinas', titulo: 'Limitador · bobinas', explicacao: 'Bobinas de atuação (RTD) e rearme (RRD): cabo de 4 vias.', pertence: p => p.de.startsWith('XB ') },
  { id: 'ULS1', titulo: 'Desaceleração de subida', explicacao: 'Micro ULS1, na última parada: cabo PP 2 × 0,75 mm².', pertence: (p, via) => p.de.startsWith('KCB BD') && !via.startsWith('via-pit-') },
  { id: 'DLS1', titulo: 'Desaceleração de descida', explicacao: 'Micro DLS1, na primeira parada: cabo PP 2 × 0,75 mm².', pertence: (p, via) => p.de.startsWith('KCB BE') && !via.startsWith('via-pit-') },
  { id: 'poco-DA', titulo: 'Fim de curso e caixa do poço', explicacao: 'Cabo PP de 6 vias do quadro à caixa do poço, com uma derivação (2 vias e terra) para cada fim de curso.',
    pertence: (_, via) => via.startsWith('via-poco-'), colunas: ['Cole em uma ponta', 'Cole na outra ponta'], ramais: ['FLSU', 'FLSD'] },
  { id: 'manobra-AA', titulo: 'Cabo de manobra AA', explicacao: 'Do quadro (AA) ao topo da cabina (CA), pino a pino.',
    pertence: (_, via) => via.startsWith('via-manobra-aa-'), colunas: ['Cole no lado do QUADRO', 'Cole no topo da cabina'] },
  { id: 'manobra-AB', titulo: 'Cabo de manobra AB', explicacao: 'Do quadro (AB) ao topo da cabina (CB), pino a pino.',
    pertence: (_, via) => via.startsWith('via-manobra-ab-'), colunas: ['Cole no lado do QUADRO', 'Cole no topo da cabina'] },
  { id: 'manobra-AC', titulo: 'Cabo de manobra AC', explicacao: 'Do quadro (AC) ao topo da cabina (CC), pino a pino.',
    pertence: (_, via) => via.startsWith('via-manobra-ac-'), colunas: ['Cole no lado do QUADRO', 'Cole no topo da cabina'] },
  { id: 'portas-prumada', titulo: 'Prumada de portas (PPP)', explicacao: 'Cabo PP de 3 vias do quadro (BA) até o primeiro pavimento; de cada andar sai uma derivação para o contato da porta.',
    pertence: (_, via) => via.startsWith('via-prumada-porta-'), colunas: ['Cole no quadro', 'Cole na outra ponta'] },
  { id: 'portas-deriv', titulo: 'Derivação de portas (nDS)', explicacao: 'Um cabo PP de 3 vias por pavimento, da prumada ao contato da porta (1DS, 2DS…). As etiquetas de cada andar saem pelas paradas do pedido.',
    pertence: () => false, colunas: ['Cole na prumada', 'Cole no contato'] },
  { id: 'displays-prumada', titulo: 'Prumada de botoeiras (PPB)', explicacao: 'Cabo PP de 4 vias do quadro (BB) até o primeiro pavimento; de cada andar sai uma derivação para a botoeira.',
    pertence: (_, via) => via.startsWith('via-prumada-display-'), colunas: ['Cole no quadro', 'Cole na outra ponta'] },
  { id: 'displays-deriv', titulo: 'Derivação de botoeiras (nHCB)', explicacao: 'Um cabo PP de 4 vias por pavimento, da prumada à botoeira (1HCB, 2HCB…).',
    pertence: () => false, colunas: ['Cole na prumada', 'Cole na botoeira'] },
  { id: 'porta-forca', titulo: 'Operador de porta · força', explicacao: 'Da caixa de teto (DC1) ao operador.',
    pertence: (_, via) => via.startsWith('via-cab-forca-'), colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'porta-sinais', titulo: 'Operador de porta · sinais', explicacao: 'Da caixa de teto (DEN1) ao operador. No operador, ponte entre TA1 e TA3.',
    pertence: (_, via) => via.startsWith('via-cab-sinais-'), colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'barreira', titulo: 'Barreira infravermelha', explicacao: 'Barreira de 220 V, da caixa de teto (EDP1).',
    pertence: (_, via) => via.startsWith('via-cab-barreira-'), colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'GS1', titulo: 'Contato da porta de cabina', explicacao: 'Contato GS1: cabo PP 2 × 0,75 mm².',
    pertence: (_, via) => via.startsWith('via-cab-gs1-'), colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'SOS', titulo: 'Chave do freio de segurança', explicacao: 'Cabo PP 2 vias, com o terra num fio avulso verde/amarelo.',
    pertence: (_, via) => via.startsWith('via-cab-sos-'), colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'DZU', titulo: 'Sensor de subida DZU', explicacao: 'Cabo do fabricante: os fios levam etiqueta só na caixa de teto.',
    pertence: (_, via) => via.startsWith('via-cab-dzu-'), colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'DZD', titulo: 'Sensor de descida DZD', explicacao: 'Cabo do fabricante: os fios levam etiqueta só na caixa de teto.',
    pertence: (_, via) => via.startsWith('via-cab-dzd-'), colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'FL1', titulo: 'Zona de porta FL1', explicacao: 'Cabo do fabricante: os fios levam etiqueta só na caixa de teto.',
    pertence: (_, via) => via.startsWith('via-cab-fl1-'), colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'FL2', titulo: 'Zona de porta FL2', explicacao: 'Cabo do fabricante: os fios levam etiqueta só na caixa de teto.',
    pertence: (_, via) => via.startsWith('via-cab-fl2-'), colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'alarme', titulo: 'Alarme de carga', explicacao: 'Da caixa de teto (SL) ao sinalizador.',
    pertence: (_, via) => via.startsWith('via-cab-sl-'), colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'pesagem', titulo: 'Pesagem digital', explicacao: 'Da caixa de teto (WT1) à pesagem.',
    pertence: (_, via) => via.startsWith('via-cab-wt1-'), colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'ventilador', titulo: 'Ventilador da cabina', explicacao: 'Da caixa de teto (conector FAN) ao ventilador.',
    pertence: (_, via) => via.startsWith('via-cab-vent-'), colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'luz', titulo: 'Iluminação da cabina', explicacao: 'Dos bornes 510 e 508 da caixa de teto à luz.',
    pertence: (_, via) => via.startsWith('via-cab-luz-'), colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'COB1', titulo: 'Botoeira de cabina', explicacao: 'Cabo pronto: só a etiqueta do cabo, nas duas pontas.',
    pertence: () => false, colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'COB2', titulo: 'Segunda botoeira (opcional)', explicacao: 'Cabo pronto: só a etiqueta do cabo, nas duas pontas.',
    pertence: () => false, colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'interfone-teto', titulo: 'Interfone', explicacao: 'Cabo pronto: só a etiqueta do cabo, nas duas pontas.',
    pertence: () => false, colunas: ['Cole na caixa de teto', 'Cole no componente'] },
  { id: 'DBR', titulo: 'Resistor de frenagem', explicacao: 'Do inversor ao resistor, dentro da caixa de corrida.',
    pertence: (_, via) => via.startsWith('via-ua-res-'), colunas: ['Cole no quadro', 'Cole no resistor'] },
  { id: 'entrada', titulo: 'Alimentação geral', explicacao: 'A obra entrega os 5 fios no quadro: etiquetas só no quadro.',
    pertence: (_, via) => via.startsWith('via-ua-xa-'), colunas: ['Cole no quadro', 'Obra'] },
  { id: 'luz-poco', titulo: 'Luz do poço', explicacao: 'Instalada na caixa de corrida, com sobra até o quadro de força da obra.',
    pertence: () => false, colunas: ['Cole na sobra', 'Cole na lâmpada'] },
  { id: 'interfone', titulo: 'Interfone até a portaria', explicacao: 'O fio fica no quadro; a obra leva até a portaria.',
    pertence: (_, via) => via.startsWith('via-ua-int-'), colunas: ['Cole no quadro', 'Cole na sobra'] },
  { id: 'ULS2', titulo: 'Segundo micro de subida (ULS2)', explicacao: 'Só em elevador acima de 1,5 m/s.',
    pertence: (_, via) => via.startsWith('via-pit-uls2-'), colunas: ['Cole no quadro', 'Cole no micro'] },
  { id: 'DLS2', titulo: 'Segundo micro de descida (DLS2)', explicacao: 'Só em elevador acima de 1,5 m/s.',
    pertence: (_, via) => via.startsWith('via-pit-dls2-'), colunas: ['Cole no quadro', 'Cole no micro'] },
  { id: 'GTS', titulo: 'Polia tensora', explicacao: 'Cabo PP 3 vias da caixa do poço (PT2).',
    pertence: (_, via) => via.startsWith('via-pit-gts-'), colunas: ['Cole na caixa do poço', 'Cole no micro'] },
  { id: 'BFS1', titulo: 'Amortecedor 1', explicacao: 'Cabo PP 3 vias. A emenda é o fio que liga os dois amortecedores em série.',
    pertence: (_, via) => via.startsWith('via-pit-bfs1-'), colunas: ['Cole na caixa do poço', 'Cole no micro'] },
  { id: 'BFS2', titulo: 'Amortecedor 2', explicacao: 'Cabo PP 3 vias. A emenda é o fio que liga os dois amortecedores em série.',
    pertence: (_, via) => via.startsWith('via-pit-bfs2-'), colunas: ['Cole na caixa do poço', 'Cole no micro'] },
  { id: 'botoeira-poco', titulo: 'Manete de inspeção do poço', explicacao: 'Cabo pronto: só a etiqueta do cabo, nas duas pontas.',
    pertence: () => false, colunas: ['Cole na caixa do poço', 'Cole na manete'] }
]

const semPrefixo = (texto: string | undefined, prefixo: string) => (texto ?? '').replace(prefixo, '').trim()
const ponta = (e: Etiqueta): PontaVia => ({ sinal: e.linhas[0] ?? '', de: semPrefixo(e.linhas[1], 'DE:'), para: semPrefixo(e.linhas[2], 'PARA:') })

// Cabos de andar em andar: bastam os dois primeiros trechos para mostrar o padrão.
const PAVIMENTOS = [{ cabo: 'cabo-portas-pavimento', bloco: 'vias-portas', titulo: 'Portas de pavimento' }, { cabo: 'cabo-displays-pavimento', bloco: 'vias-displays', titulo: 'Displays e botoeiras' }]

function trechosDePavimento(todas: Etiqueta[]): CaboDaMaquina[] {
  return PAVIMENTOS.flatMap(p => [1, 2].map(trecho => {
    const cabo = (ponta: string) => todas.find(e => e.itemId === p.cabo && e.id.endsWith(`#${trecho}${ponta}`))?.linhas.slice(0, 3) ?? null
    const fios = todas.filter(e => e.bloco === p.bloco && e.trecho === trecho)
    const vias = fios.filter(e => e.id.endsWith('A')).map(a => ({ quadro: ponta(a), maquina: ponta(fios.find(b => b.id === `${a.id.slice(0, -1)}B`)!) }))
    return {
      id: `${p.bloco}-${trecho}`, titulo: `${p.titulo} · trecho ${trecho}`, vias, derivacoes: [], quadro: cabo('A'), maquina: cabo('B'),
      explicacao: trecho === 1 ? 'Do quadro ao último pavimento.' : 'Do último pavimento ao de baixo. Os trechos seguintes repetem o padrão, descendo.',
      colunas: ['Cole na ponta de cima', 'Cole na ponta de baixo'] as [string, string]
    }
  })).filter(c => c.quadro || c.vias.length)
}

export function cabosDaMaquina(todas: Etiqueta[]): CaboDaMaquina[] {
  // Cada via tem dois itens, "…-qc" e "…-maquina"; o par é o mesmo fio.
  const pares = new Map<string, Partial<Via>>()
  for (const e of todas.filter(x => x.bloco.startsWith('vias-'))) {
    const achado = e.itemId.match(/^(.*)-(qc|maquina)$/)
    if (!achado) continue
    pares.set(achado[1], { ...pares.get(achado[1]), [achado[2] === 'qc' ? 'quadro' : 'maquina']: ponta(e) })
  }
  const vias = [...pares].map(([id, v]): [string, Via] => [id, { quadro: v.quadro ?? null, maquina: v.maquina ?? null }])
  const doCabo = (itemId: string) => todas.find(e => e.itemId === itemId)?.linhas.slice(0, 3) ?? null
  return CABOS.map(({ pertence, ramais = [], ...c }) => ({
    ...c, quadro: doCabo(`cabo-${c.id}-qc`), maquina: doCabo(`cabo-${c.id}-maquina`),
    vias: vias.filter(([id, v]) => pertence(v.quadro ?? { ...v.maquina!, de: v.maquina!.para, para: v.maquina!.de }, id)).map(([, v]) => v),
    derivacoes: ramais.map(r => doCabo(`cabo-${r}-maquina`)).filter(l => l !== null)
  })).filter(c => c.quadro || c.maquina || c.vias.length).concat(trechosDePavimento(todas))
}
