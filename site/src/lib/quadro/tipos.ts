// Linhas das tabelas quadro_* (supabase/migrations/20261130000001_quadro.sql), como chegam ao navegador.
export type Estado = 'viagem' | 'parado' | 'resgate'
export type Situacao = 'a_conferir' | 'confirmada' | 'em_conflito' | 'arquivada'

export interface Componente {
  id: number
  codigo: string
  nome: string
  tipo_desenho: 'contatos' | 'conector' | 'equipamento' | 'carga'
  niveis: number[]
  apelidos: string[]
}

export interface Borne {
  id: number
  componente_id: number
  marcacao: string
  /** O que está gravado na peça, quando difere da posição. */
  rotulo?: string
  par: number
  lado: 0 | 1
}

export interface Ligacao {
  id: number
  borne_a: number
  borne_b: number
  tipo: 'fio' | 'jumper' | 'trilha' | 'contato'
  fechado_em: Estado[]
  cor: string | null
  secao_mm2: number | null
  comprimento_cm: number | null
  numero_lista: number | null
  situacao: Situacao
  confirmada_por_nome: string | null
  confirmada_em: string | null
}

export const NIVEIS: { numero: number; titulo: string }[] = [
  'Entrada de força',
  'Inversor NICE-L-C-40XX',
  'Saída ao motor',
  'Placa MCB-C3, sobre o inversor',
  'Cartão PG e encoder',
  'Alimentação de comando',
  'Placa KCB-B4A',
  'Contatores e freio',
  'Segurança e inspeção',
  'Resgate',
  'Caixa de teto e cabina',
  'Chamadas e display',
  'Poço e caixa de corrida',
  'Conferência antes de energizar',
  'Comissionamento e falhas',
].map((titulo, i) => ({ numero: i + 1, titulo }))
