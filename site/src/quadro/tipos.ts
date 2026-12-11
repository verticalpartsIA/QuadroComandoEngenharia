// Tipos do domínio de quadros de comando. Só tipos: nada aqui é executado.

export type Variante = { casaMaquinas: boolean; tensao: 220 | 380 | 440; potenciaKw: number }

export type FamiliaEtiqueta = 'componente' | 'fio' | 'quadro' | 'cabo'

export type PontaFio = { borne: string; componente: string }

// Comprimento do cabo, em metros: fixo, por parada (paradas × fator + mais) ou o cabo de manobra pela Calculadora de cabos.
export type Metragem = { fixo: number } | { porParada: number; mais: number } | { manobra: true }

export type EtiquetaCatalogo =
  | { familia: 'componente'; linhas: string[] }
  // umaPonta: só a pontaA vira etiqueta (bandeira de destino, uma por terminal).
  // dePara: em vez de bandeira, sai o sinal e "DE: / PARA:" (pontaA é o lado da etiqueta).
  | { familia: 'fio'; pontaA: PontaFio; pontaB: PontaFio; umaPonta?: boolean; dePara?: boolean; porTrecho?: boolean; serie?: boolean
      // Fio da derivação de cada pavimento: uma etiqueta por andar, em cada ponta ("PPP" ↔ "2DS"). papel: o fio da série dos contatos de porta (131, 131B…), que muda de andar para andar.
      porAndar?: { sufixo: string; papel?: 'entrada' | 'saida' } }
  | { familia: 'quadro' }
  // Cabo PP: uma etiqueta em cada ponta. porParada repete o par por pavimento; {n} vira o número do pavimento.
  | { familia: 'cabo'; linhas: string[]; porParada?: boolean; umaPonta?: boolean; porTrecho?: string; vias?: string; metros?: Metragem }

export type ItemCatalogo = {
  id: string
  tag: string
  descricao: string
  bloco: string
  // Endereço da peça no painel (foto N2 da Engenharia, por exemplo N2-F3). Ausente quando a peça não aparece na foto.
  endereco?: string
  // Motivo para conferir antes de colar a etiqueta (borne que não existe na peça montada, jumper só de bancada...).
  aviso?: string
  local: string
  codigoPeca: string | null
  quantidade: number
  tipo: 'fixo' | 'variavel'
  folhaEsquema: string | null
  fonte: 'zl' | 'jh' | 'csv' | 'conexoes' | 'botoeira'
  conferidoPor: string | null
  conferidoEm: string | null
  // Material de campo (cabo PP, pino da caixa do poço): só vira etiqueta; fica fora do checklist, do progresso e da folha.
  soEtiqueta?: boolean
  etiqueta: EtiquetaCatalogo
}

export type Revisao = {
  chave: string
  variante: Variante
  revisao: number
  diagrama: 'ZL' | 'JH'
  publicadaEm: string
  itens: ItemCatalogo[]
}

export type Catalogo = { revisoes: Revisao[] }

export type ItemPedido = {
  itemId: string
  feito: boolean
  feitoEm: string | null
  observacao: string
  etiquetaEditada: { linhas: string[] | null; removida: boolean }
  soEtiqueta?: boolean
}

export type Pedido = {
  id: string
  numero: string
  cliente: string
  obra: string
  destino: string
  // Quantidade de paradas; pedidos antigos não têm.
  paradas?: number
  variante: Variante
  revisao: number
  chave: string
  criadoEm: string
  itens: ItemPedido[]
  observacaoGeral: string
  demo: boolean
}

export type Etiqueta = {
  id: string
  // Texto editável quando as linhas impressas são geradas a partir dele (cabos).
  modelo?: string[]
  itemId: string
  familia: FamiliaEtiqueta
  bloco: string
  endereco?: string
  aviso?: string
  linhas: string[]
  pontaA?: PontaFio
  pontaB?: PontaFio
  dePara?: boolean
  // Cabo de andar em andar: 1 é o trecho que sai do quadro.
  trecho?: number
  pendente: boolean
  excede: boolean
  editada: boolean
}

export type Observacao = { id: string; pedidoId: string; itemId: string | null; texto: string; em: string }
