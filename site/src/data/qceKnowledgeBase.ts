import type {
  Asset,
  WorkOrder,
  Document,
  FiveWhys,
  ChatCitation,
  DashboardSummary,
  DowntimeReport,
} from '../types';

export interface Nice3000Fault {
  code: string;
  mcbCode: string;
  level: string;
  title: string;
  cause: string;
  action: string;
  source: string;
}

export interface KcbTerminal {
  terminal: string;
  signal: string;
  destination: string;
  circuit: string;
  source: string;
}

export interface BomItem {
  code: string;
  description: string;
  category: 'comum' | 'variante';
  qty_7_5_380: string;
  qty_15_380: string;
  qty_7_5_220: string;
  qty_15_220: string;
}

export interface BomDivergence {
  item: string;
  bomValue: string;
  manualOrSchematic: string;
  resolution: string;
}

export interface BookDiagram {
  id: string;
  chapter: string;
  title: string;
  path: string;
  source: string;
}

export const INITIAL_ASSETS: Asset[] = [
  {
    id: 1,
    asset_id: 'VPEL-701A',
    name: 'Quadro de Comando Monarch NICE3000new — 7,5 kW / 380 V (MRL Referência)',
    description:
      'Quadro de referência do Livro Rev. 12: MRL, 3 paradas, 1 porta, 7,5 kW / 380 V Trifásico. Inversor NICE-L-C-4007-KZG (VPB-223), Placa Principal MCTC-MCB-C3, Placa Interface MCTC-KCB-B4A (VPB-156), Fonte de Freio VPB-157, Resgate Elétrico MCTC-ERB-A1 (VPB-381), Contator CWB25 (VPMP-846), Resistor 75 Ω / 2500 W (VPMP-901).',
    location: 'Bancada PCP / Obra Edifício Aurora — MRL 3 Paradas',
    plc_ip_address: '192.168.10.101',
    plc_rack: 0,
    plc_slot: 1,
    qr_code_url: '/logos/logo-mark.png',
    is_active: true,
    created_at: '2026-11-14T09:00:00Z',
    updated_at: '2026-11-29T14:00:00Z',
  },
  {
    id: 2,
    asset_id: 'VPEL-702B',
    name: 'Quadro de Comando Monarch NICE3000new — 7,5 kW / 220 V (MRL)',
    description:
      'Estrutura ERP VPEL-702b: 7,5 kW / 220 V Trifásico. Inversor 220-NICE-L-C-4015 (auditoria B.4: revisar código VPB-196), Placa Interface MCTC-KCB-B4A (VPB-156), Contator CWB40 (VPMP-847), Resistor 25 Ω / 4500 W (VPMP-899).',
    location: 'Linha de Produção PCP — Lote Modernização SP',
    plc_ip_address: '192.168.10.102',
    plc_rack: 0,
    plc_slot: 1,
    qr_code_url: '/logos/logo-mark.png',
    is_active: true,
    created_at: '2026-11-14T10:00:00Z',
    updated_at: '2026-11-29T14:10:00Z',
  },
  {
    id: 3,
    asset_id: 'VPEL-704B',
    name: 'Quadro de Comando Monarch NICE3000new — 15 kW / 380 V (MRL Alta Capacidade)',
    description:
      'Estrutura ERP VPEL-704b: 15 kW / 380 V Trifásico (até 1.500 kg / 16+ paradas). Inversor NICE-L-C-4015-KZG (VPB-225), Placa MCTC-KCB-B4A (VPB-156), Contator CWB40 (VPMP-847), Resistor 40 Ω / 4500 W (VPMP-902).',
    location: 'Torre Work / Salvador Prime — Elevador Social 15 kW',
    plc_ip_address: '192.168.10.104',
    plc_rack: 0,
    plc_slot: 1,
    qr_code_url: '/logos/logo-mark.png',
    is_active: true,
    created_at: '2026-11-15T11:00:00Z',
    updated_at: '2026-11-29T14:20:00Z',
  },
  {
    id: 4,
    asset_id: 'VPEL-709B',
    name: 'Quadro de Comando Monarch NICE3000new — 15 kW / 220 V (MRL)',
    description:
      'Variante 15 kW / 220 V Trifásico. Inversor 220-NICE-L-C-4022 (auditoria B.4: VPB-224), Disjuntor QF 80 A (Tabela 3-2 manual), Contator CWB50 (VPMP-848), Cabo de potência 10 mm² (VPMP-702), Resistor 13 Ω / 4500 W (VPMP-900).',
    location: 'Bancada de Testes CQ — VerticalParts Matriz',
    plc_ip_address: '192.168.10.109',
    plc_rack: 0,
    plc_slot: 1,
    qr_code_url: '/logos/logo-mark.png',
    is_active: true,
    created_at: '2026-11-15T14:00:00Z',
    updated_at: '2026-11-29T14:30:00Z',
  },
  {
    id: 5,
    asset_id: 'QC-2026-0014',
    name: 'Pedido Real QC-2026-0014 — Modernização Comando & Fiação Passadiço',
    description:
      'Caso real de referência (instrucaoPedidoQC.md): Comando NICE3000new, Operador NICE900/AD30, Portas GLORY T2240/J2240, Caixa de Teto MCTC-CTW-B3, Cabo de Manobra 28 vias (AA/AB → CA/CB). Pendência de engenharia: validar compatibilidade do encoder HEIDENHAIN-ECN (EnDat) com o cartão PG.',
    location: 'Condomínio Residencial Paulista — Modernização',
    plc_ip_address: '192.168.10.114',
    plc_rack: 0,
    plc_slot: 1,
    qr_code_url: '/logos/logo-mark.png',
    is_active: true,
    created_at: '2026-11-16T08:30:00Z',
    updated_at: '2026-11-29T15:00:00Z',
  },
];

export const INITIAL_WORK_ORDERS: WorkOrder[] = [
  {
    id: 101,
    wo_id: 'OS-CQ-2026-0101',
    asset_id: 1,
    assigned_user_id: 1,
    status: 'in_progress',
    description:
      'Teste de Bancada CQ e Diagnóstico Err35 (Dados anormais no estudo de poço) + Conferência de Jumpers 61 a 67 nos bornes BA e AA da placa MCTC-KCB-B4A.',
    corrective_action_raw:
      'Verificado limite inferior LS1D no borne X15 da KCB-B4A, posicionada cabina no 1º pavimento, conferida sequência X1(UL), X2(DZ), X3(DL) e jumpers de bancada 62-66.',
    corrective_action_refined:
      'Laudo Técnico CQ (NICE3000new — Err35): Realizada inspeção dos sinais de poço na placa de interface MCTC-KCB-B4A (Esquema 19060918-ZL, pág. 13/37). Confirmada atuação do limite de desaceleração inferior 1 (LS1D) no borne X15, ordem física dos sensores ópticos X1 (UL), X2 (DZ) e X3 (DL) e parâmetro F6-00 = 3 paradas. Jumpers de bancada 62 a 66 identificados para remoção em campo; mantidos jumpers 61 (BA/8-9) e 67 (AA/14-6) para configuração de porta única.',
    sign_on_at: '2026-11-29T11:00:00Z',
    sign_off_at: null,
    downtime_minutes: 135,
    five_whys_triggered: true,
    created_at: '2026-11-29T10:45:00Z',
    updated_at: '2026-11-29T14:30:00Z',
  },
  {
    id: 102,
    wo_id: 'OS-CAMPO-2026-0102',
    asset_id: 1,
    assigned_user_id: 1,
    status: 'completed',
    description:
      'Alarme E22-101 no teclado da MCB-C3 (Err22 no painel) e verificação de feedback do freio nos bornes X18 e X22 (Err37).',
    corrective_action_raw:
      'Realinhado sensor óptico DZ (X2) na caixa de teto MCTC-CTW-B3 e ajustado micro BK1 (X18) do braço do freio.',
    corrective_action_refined:
      'Intervenção concluída conforme Manual NICE3000new (Seção 7.1/7.4, págs. 265 e 275): corrigido o alinhamento do sensor de zona de porta DZ (borne X2 da MCTC-KCB-B4A) na caixa de teto MCTC-CTW-B3 e recalibrado o microinterruptor de confirmação mecânica do freio BK1 (borne X18). Operação normalizada sem reincidência de E22-101 / Err22.',
    sign_on_at: '2026-11-28T13:00:00Z',
    sign_off_at: '2026-11-28T15:30:00Z',
    downtime_minutes: 150,
    five_whys_triggered: true,
    created_at: '2026-11-28T12:40:00Z',
    updated_at: '2026-11-28T15:35:00Z',
  },
  {
    id: 103,
    wo_id: 'OS-BOM-2026-0103',
    asset_id: 2,
    assigned_user_id: 1,
    status: 'open',
    description:
      'Auditoria de BOM & Conciliação ERP VPEL-702b (7,5 kW / 220 V): validar inversor 220-NICE-L-C-4015 (VPB-196) e disjuntor geral QF conforme Tabela 3-2 do manual.',
    corrective_action_raw: null,
    corrective_action_refined: null,
    sign_on_at: null,
    sign_off_at: null,
    downtime_minutes: null,
    five_whys_triggered: false,
    created_at: '2026-11-29T09:00:00Z',
    updated_at: '2026-11-29T09:00:00Z',
  },
  {
    id: 104,
    wo_id: 'OS-CAMPO-2026-0104',
    asset_id: 3,
    assigned_user_id: 1,
    status: 'in_progress',
    description:
      'Diagnóstico Err02 (Sobrecorrente na aceleração) e conferência de autossintonia do motor síncrono 15 kW + encoder sin/cos EI53C9.25-2048.',
    corrective_action_raw:
      'Aguardando 10 minutos após desligamento para descarga do barramento CC antes de medir isolação UVW e conferir aterramento da malha do encoder.',
    corrective_action_refined: null,
    sign_on_at: '2026-11-29T13:20:00Z',
    sign_off_at: null,
    downtime_minutes: 95,
    five_whys_triggered: false,
    created_at: '2026-11-29T13:00:00Z',
    updated_at: '2026-11-29T14:55:00Z',
  },
  {
    id: 105,
    wo_id: 'OS-MOD-2026-0014',
    asset_id: 5,
    assigned_user_id: 1,
    status: 'open',
    description:
      'Validação de Engenharia do Pedido QC-2026-0014: liberar lista de corte do cabo de manobra 28 vias (AA/AB) e fiação fixa (BA-BE) e validar compatibilidade do encoder EnDat.',
    corrective_action_raw: null,
    corrective_action_refined: null,
    sign_on_at: null,
    sign_off_at: null,
    downtime_minutes: null,
    five_whys_triggered: false,
    created_at: '2026-11-29T08:00:00Z',
    updated_at: '2026-11-29T08:00:00Z',
  },
];

export const INITIAL_FIVE_WHYS: Record<string, FiveWhys> = {
  'OS-CQ-2026-0101': {
    id: 1,
    work_order_id: 101,
    why_1:
      'Por que o controlador NICE3000new abortou o estudo de poço com a falha Err35 (E35 na MCB-C3)? Porque os dados de referência de pavimento e limites recebidos durante a rotina F1-11=3 foram considerados inválidos.',
    why_2:
      'Por que os dados de referência foram considerados inválidos? Porque ao iniciar o autoajuste o sinal do limite de desaceleração inferior LS1D (borne X15 da placa MCTC-KCB-B4A) e a transição dos sensores X1 (UL) / X3 (DL) não seguiram a sequência esperada.',
    why_3:
      'Por que a transição dos sensores X1 e X3 não seguiu a sequência esperada? Porque os cabos dos sensores de nivelamento superior (UL → X1) e inferior (DL → X3) estavam invertidos no conector da caixa de teto MCTC-CTW-B3.',
    why_4:
      'Por que os fios de UL e DL foram invertidos na interligação? Porque a conferência pré-energização foi feita apenas por continuidade do cabo de manobra AA/AB, sem simular a passagem da aleta na ordem física de subida.',
    why_5:
      'Por que o teste de direção dos sensores não estava bloqueando a etapa de estudo de poço no checklist de bancada? Porque o checklist de pré-comissionamento não exigia validação individual dos LEDs X1, X2 e X3 na placa KCB-B4A antes de acionar F1-11=3.',
    root_cause:
      'Inversão física entre os sinais UL (X1) e DL (X3) na chegada da caixa de teto MCTC-CTW-B3 combinada à ausência de gate obrigatório de conferência visual dos LEDs X1–X3 e X15 na placa MCTC-KCB-B4A antes do estudo de poço.',
    corrective_action_recommendation:
      '1) Padronizar no Checklist de Bancada CQ (Capítulo 5 do Livro Rev. 12) o teste individual dos LEDs X1 (UL), X2 (DZ), X3 (DL), X14 (LS1U) e X15 (LS1D) na placa MCTC-KCB-B4A. 2) Confirmar F6-00 igual ao número real de paradas antes de executar F1-11=3 (Manual NICE3000new, pág. PDF 278).',
    generated_by_model: 'gemini-2.5-flash (RAG NICE3000new Grounded)',
    generated_at: '2026-11-29T14:40:00Z',
  },
  'OS-CAMPO-2026-0102': {
    id: 2,
    work_order_id: 102,
    why_1:
      'Por que o elevador apresentou os alarmes E22-101 (Err22) e Err37 durante a operação? Porque o controlador detectou perda momentânea da confirmação de zona de porta (X2) e divergência no tempo de retorno do micro de freio BK1 (X18).',
    why_2:
      'Por que o retorno X18 atrasou em relação ao comando Y2 do contator de freio BY? Porque o microinterruptor mecânico do braço do freio estava com folga excessiva no suporte.',
    why_3:
      'Por que o microinterruptor desenvolveu folga? Porque a contraporca de travamento do suporte não recebeu torque e trava química após a regulagem inicial em campo.',
    why_4:
      'Por que o desalinhamento do sensor óptico X2 (DZ) ocorreu simultaneamente? Porque o suporte do sensor na caixa de teto MCTC-CTW-B3 sofreu vibração ao passar pelas emendas de guia.',
    why_5:
      'Por que ambos os desvios não foram detectados preventivamente? Porque a leitura dos registradores de histórico de falhas (F-2=2 / grupos E0–E9) não havia sido cruzada com a verificação mecânica de curso dos micros X18/X22.',
    root_cause:
      'Afrouxamento mecânico por vibração no suporte do micro de confirmação do freio BK1 (borne X18) e no suporte do sensor indutor DZ (borne X2) sem aplicação de trava rosca.',
    corrective_action_recommendation:
      'Reajustar curso dos micros de freio BK1/BK2 (bornes X18 e X22 da KCB-B4A), aplicar trava química de médio torque nos fixadores e validar estabilidade de abertura (48–207 VCC na placa VPB-157) em 10 viagens completas.',
    generated_by_model: 'gemini-2.5-flash (RAG NICE3000new Grounded)',
    generated_at: '2026-11-28T15:32:00Z',
  },
};

export const INITIAL_DOCUMENTS: Document[] = [
  {
    id: 1,
    asset_id: 1,
    doc_type: 'manual',
    title: 'Manual_Usuario_Controlador_NICE3000new_Completo.pdf (368 páginas — Código 19010735-A01)',
    filename: 'Manual_Usuario_Controlador_NICE3000new_Completo.pdf',
    file_size_bytes: 14680064,
    content_hash: 'sha256:nice3000new-368p-verified',
    indexed_at: '2026-11-14T16:00:00Z',
    synced_at: '2026-11-14T16:00:00Z',
  },
  {
    id: 2,
    asset_id: 1,
    doc_type: 'electrical_drawing',
    title: 'Esquema Elétrico Elevadores Verticalparts.pdf (19060918-ZL — 37 páginas, Mapa KCB-B4A pág. 13/37)',
    filename: 'Esquema_Eletrico_Elevadores_Verticalparts_19060918-ZL.pdf',
    file_size_bytes: 4820400,
    content_hash: 'sha256:19060918-zl-37p-verified',
    indexed_at: '2026-11-14T16:05:00Z',
    synced_at: '2026-11-14T16:05:00Z',
  },
  {
    id: 3,
    asset_id: 1,
    doc_type: 'electrical_drawing',
    title: 'Diagrama Completo Vitinho NICE3000-B&W-B4A(GBT).pdf (19061867-ZL)',
    filename: 'Diagrama_Completo_Vitinho_NICE3000_B4A_19061867-ZL.pdf',
    file_size_bytes: 5120300,
    content_hash: 'sha256:19061867-zl-verified',
    indexed_at: '2026-11-14T16:10:00Z',
    synced_at: '2026-11-14T16:10:00Z',
  },
  {
    id: 4,
    asset_id: 1,
    doc_type: 'manual',
    title: 'Manual_Caixa_de_Teto_MCTC-CTW-B3_EN.pdf (19010849-SC_A02)',
    filename: 'Manual_Caixa_de_Teto_MCTC-CTW-B3_EN.pdf',
    file_size_bytes: 2940120,
    content_hash: 'sha256:ctw-b3-verified',
    indexed_at: '2026-11-14T16:15:00Z',
    synced_at: '2026-11-14T16:15:00Z',
  },
  {
    id: 5,
    asset_id: 1,
    doc_type: 'safety_document',
    title: 'Manual_Dispositivo_Resgate_Eletrico_ERB-A1_EN.pdf (19010850-SC_B01)',
    filename: 'Manual_Dispositivo_Resgate_Eletrico_ERB-A1_EN.pdf',
    file_size_bytes: 1850200,
    content_hash: 'sha256:erb-a1-verified',
    indexed_at: '2026-11-14T16:20:00Z',
    synced_at: '2026-11-14T16:20:00Z',
  },
  {
    id: 6,
    asset_id: 1,
    doc_type: 'work_instruction',
    title: 'Manual_Comissionamento_NICE900_VerticalParts.pdf & Parametrização AD30 (Motor Síncrono)',
    filename: 'Manual_Comissionamento_NICE900_VerticalParts.pdf',
    file_size_bytes: 3410000,
    content_hash: 'sha256:nice900-ad30-verified',
    indexed_at: '2026-11-14T16:25:00Z',
    synced_at: '2026-11-14T16:25:00Z',
  },
  {
    id: 7,
    asset_id: 1,
    doc_type: 'work_instruction',
    title: 'Livro Quadro de Comando Monarch NICE3000new e BST Inovance — Rev. 12 (Capítulos 1 a 14 + Apêndices A-F)',
    filename: 'Livro_Quadro_Comando_NICE3000new_Rev12.pdf',
    file_size_bytes: 8920000,
    content_hash: 'sha256:livro-rev12-verified',
    indexed_at: '2026-11-15T18:00:00Z',
    synced_at: '2026-11-15T18:00:00Z',
  },
];

export const NICE3000_FAULTS_CATALOG: Nice3000Fault[] = [
  {
    code: 'Err02',
    mcbCode: 'E02',
    level: '5A',
    title: 'Sobrecorrente durante a aceleração (Overcurrent during acceleration)',
    cause:
      'Saída do circuito principal (U/V/W) aterrada ou em curto; autossintonia do motor inadequada; sinal do encoder EI53C9.25-2048 incorreto; sequência de fases invertida ou tempo de aceleração muito curto.',
    action:
      '1) Desligar alimentação e aguardar 10 min. 2) Verificar cabos U/V/W, aterramento e contator de curto do estator FX (CWC012). 3) Conferir PPR, malha (shield aterrado em 1 ponta) e acoplamento do encoder. 4) Refazer autossintonia do motor (grupo F1).',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 268',
  },
  {
    code: 'Err03',
    mcbCode: 'E03',
    level: '5A',
    title: 'Sobrecorrente durante a desaceleração (Overcurrent during deceleration)',
    cause:
      'Curto-circuito na saída U/V/W; autossintonia incorreta; ruído/falha no encoder ou taxa de desaceleração muito curta.',
    action:
      'Verificar isolação do motor e contator FX, conferir sinal do encoder sin/cos e reduzir a taxa de desaceleração nos parâmetros do grupo F3.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 269',
  },
  {
    code: 'Err04',
    mcbCode: 'E04',
    level: '5A',
    title: 'Sobrecorrente em velocidade constante (Overcurrent at constant speed)',
    cause:
      'Curto-circuito ou falha de isolação nos cabos do motor; perda de estabilidade ou interferência eletromagnética no cabo do encoder durante a marcha.',
    action:
      'Garantir que o cabo do encoder passe em eletroduto exclusivo separado da potência e refazer a autossintonia do motor.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 269',
  },
  {
    code: 'Err05',
    mcbCode: 'E05',
    level: '5A',
    title: 'Sobretensão durante a aceleração (Overvoltage during acceleration)',
    cause:
      'Tensão de entrada muito alta (barramento CC normal: 540–580 V para rede 380 V); resistência do resistor de frenagem muito alta, cabo do resistor rompido ou falha na unidade de frenagem.',
    action:
      'Medir resistência do resistor de frenagem (75 Ω / 2500 W em 7,5kW/380V; 40 Ω / 4500 W em 15kW/380V; 25 Ω em 7,5kW/220V; 13 Ω em 15kW/220V) e checar F2-01 / F2-04.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 270',
  },
  {
    code: 'Err06',
    mcbCode: 'E06',
    level: '5A',
    title: 'Sobretensão durante a desaceleração (Overvoltage during deceleration)',
    cause:
      'Barramento CC acima do limite na frenagem regenerativa; resistor de frenagem desconectado dos bornes (+) e PB ou coeficiente de balanceamento fora da faixa.',
    action:
      'Inspecionar conexão física e valor ôhmico do resistor de frenagem (Tabela 3-12 do manual) e balanceamento do contrapeso.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 270',
  },
  {
    code: 'Err19',
    mcbCode: 'E19',
    level: '5A',
    title: 'Falha na autossintonia do motor (Motor auto-tuning fault)',
    cause:
      'Parâmetros de placa do motor (F1-01 a F1-05) incorretos; cabo do encoder aberto; freio não abriu durante sintonia com carga ou fases UVW invertidas.',
    action:
      'Conferir dados do motor no grupo F1, pinagem do cartão PG e abertura do freio durante o comando de autoajuste.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 274',
  },
  {
    code: 'Err20',
    mcbCode: 'E20',
    level: '5A',
    title: 'Falha de realimentação de velocidade / Encoder (Speed feedback Incorrect)',
    cause:
      'Perda dos sinais A/A-, B/B-, Z/Z-, C/C-, D/D- do encoder EI53C9.25-2048; acoplamento mecânico solto ou freio mecânico travado.',
    action:
      'Verificar alimentação 5 V e sinais sin/cos do encoder, aperto mecânico do eixo e abertura real das sapatas do freio.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 274',
  },
  {
    code: 'Err22',
    mcbCode: 'E22-101',
    level: '1A',
    title: 'Sinal de nivelamento anormal (Leveling signal abnormal)',
    cause:
      'Sensores ópticos/magnéticos UL (X1), DZ (X2) ou DL (X3) com falha, desalinhados com as aletas indutoras ou travados ativos.',
    action:
      'Verificar os LEDs X1, X2 e X3 na placa MCTC-KCB-B4A e a ligação dos sensores na caixa de teto MCTC-CTW-B3.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.1 e 7.4, págs. PDF 265 e 275',
  },
  {
    code: 'Err30',
    mcbCode: 'E30',
    level: '4A',
    title: 'Posição do elevador anormal (Elevator position abnormal)',
    cause:
      'Escorregamento de cabos de tração, perda de contagem de pulsos do encoder ou atuação inesperada dos limites de desaceleração LS1U/LS1D (X14/X15).',
    action:
      'Conferir posição das réguas/ímãs de limite BD/BE na caixa de corrida e integridade do sinal do encoder.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 277',
  },
  {
    code: 'Err35',
    mcbCode: 'E35',
    level: '4A',
    title: 'Dados anormais no estudo de poço (Shaft auto-tuning data abnormal)',
    cause:
      'Limite inferior LS1D (X15) não estava aberto na partida do estudo, ordem dos sensores X1(UL)-X2(DZ)-X3(DL) invertida, F6-00 diferente do número de pisos ou percurso executado em inspeção.',
    action:
      'Posicionar cabina no pavimento extremo inferior com X15 atuado, validar ordem X1/X2/X3 na KCB-B4A, ajustar F6-00 e iniciar F1-11=3.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 278',
  },
  {
    code: 'Err36',
    mcbCode: 'E36',
    level: '5A',
    title: 'Falha de feedback do contator principal SW (RUN contactor feedback abnormal)',
    cause:
      'Contator SW (CWB25/CWB40/CWB50) não atracou quando a saída Y1 foi acionada, ou contato auxiliar ligado ao borne X6 da KCB-B4A está aberto/colado.',
    action:
      'Testar bobina 110 VCA do contator SW, relé Y1 da KCB-B4A e continuidade do bloco auxiliar BC10F-CSW no borne X6.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 279',
  },
  {
    code: 'Err37',
    mcbCode: 'E37',
    level: '5A',
    title: 'Falha de feedback do contator ou micros do freio (Brake contactor feedback abnormal)',
    cause:
      'Retorno do contator BY (borne X7) ou dos micros mecânicos dos braços do freio BK1/BK2 (bornes X18 e X22) divergente do comando Y2.',
    action:
      'Conferir placa de freio VPB-157 (48–207 VCC), contator BY (CAWB-32), ajuste mecânico dos micros BK1/BK2 e parâmetros de monitoramento do freio.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 279',
  },
  {
    code: 'Err41',
    mcbCode: 'E41',
    level: '5A',
    title: 'Cadeia de segurança desconectada (Safety circuit disconnected)',
    cause:
      'Abertura na série de segurança 110 VCA (ausência de sinal em X25): botão STOP do quadro, poço MBT-PIB, amortecedores BFS1/BFS2, tensor, limitador OS, para-quedas SOS ou botão de teto.',
    action:
      'Rastrear queda dos 110 VCA (secundário do trafo VPMP-898) nos bornes BA e AA. Nunca jumpear a cadeia de segurança em operação.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 281',
  },
  {
    code: 'Err42',
    mcbCode: 'E42',
    level: '5A',
    title: 'Circuito de fechaduras aberto durante a marcha (Door lock disconnected during running)',
    cause:
      'Perda do sinal 110 VCA nos bornes X26/X27 durante viagem por abertura momentânea de contato de porta de cabina (GS) ou trinco de pavimento (DS T2240).',
    action:
      'Inspecionar alinhamento mecânico entre o espadim/rampa da porta de cabina J2240 e os roletes dos trincos de pavimento T2240.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 281',
  },
  {
    code: 'Err51',
    mcbCode: 'E51',
    level: '1A',
    title: 'Falha de comunicação CAN com a cabina (CAN communication abnormal)',
    cause:
      'Interrupção ou ruído no par CAN+/CAN- entre a placa MCTC-KCB-B4A e a caixa de teto MCTC-CTW-B3 através do cabo de manobra (conector AA/CA).',
    action:
      'Conferir tensão 24 VCC (fios 301/302), continuidade de CAN+/CAN- no cabo de manobra e chave de resistor de terminação.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 284',
  },
  {
    code: 'Err52',
    mcbCode: 'E52',
    level: '1A',
    title: 'Falha de comunicação serial Modbus com botoeiras LOP (HCB communication abnormal)',
    cause:
      'Perda de comunicação MOD1+/MOD1- no conector BB entre a placa MCTC-KCB-B4A e as botoeiras de pavimento LOP.',
    action:
      'Verificar alimentação 24 VCC e barramento MOD1+/MOD1- no conector BB, além dos endereços configurados em cada LOP.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 284',
  },
  {
    code: 'Err53',
    mcbCode: 'E53',
    level: '4A',
    title: 'Falha de travamento de porta (Door lock fault)',
    cause:
      'Porta comandada pelo NICE900/AD30 não confirmou fechamento das fechaduras (X26/X27) dentro do tempo limite.',
    action:
      'Verificar obstrução na soleira, cortina de luz 24 V, ajuste do operador NICE900 e contatos elétricos das fechaduras J2240/T2240.',
    source: 'Manual NICE3000new (368 págs.), Seção 7.4, pág. PDF 285',
  },
];

export const KCB_TERMINALS_CATALOG: KcbTerminal[] = [
  { terminal: 'X1', signal: 'UL — Sensor óptico/magnético de nivelamento superior', destination: 'Carro (Caixa de Teto MCTC-CTW-B3)', circuit: 'AA/AB (Cabo de Manobra)', source: 'Esquema 19060918-ZL, pág. 13/37' },
  { terminal: 'X2', signal: 'DZ — Sensor de zona de porta (Door Zone)', destination: 'Carro (Caixa de Teto MCTC-CTW-B3)', circuit: 'AA/AB (Cabo de Manobra)', source: 'Esquema 19060918-ZL, pág. 13/37' },
  { terminal: 'X3', signal: 'DL — Sensor óptico/magnético de nivelamento inferior', destination: 'Carro (Caixa de Teto MCTC-CTW-B3)', circuit: 'AA/AB (Cabo de Manobra)', source: 'Esquema 19060918-ZL, pág. 13/37' },
  { terminal: 'X4', signal: 'DBP — Monitoramento de chave de bypass de porta (Plugue S2)', destination: 'Comando (Placa MCTC-KCB-B4A)', circuit: 'Interno Quadro (pág. 8)', source: 'Esquema 19060918-ZL, pág. 8 e 13/37' },
  { terminal: 'X6', signal: 'SW — Feedback do contator principal de saída (RUN)', destination: 'Comando (Contator SW CWB25/40/50)', circuit: 'Interno Quadro (pág. 4)', source: 'Esquema 19060918-ZL, pág. 13/37' },
  { terminal: 'X7', signal: 'BY — Feedback do contator do freio', destination: 'Comando (Contator BY CAWB-32)', circuit: 'Interno Quadro (pág. 5)', source: 'Esquema 19060918-ZL, pág. 13/37' },
  { terminal: 'X8', signal: 'FX — Feedback do contator de curto do estator (Star-sealing)', destination: 'Comando (Minicontator FX CWC012)', circuit: 'Interno Quadro (pág. 4)', source: 'Esquema 19060918-ZL, pág. 13/37' },
  { terminal: 'X9', signal: 'INSP — Chave seletora Normal / Inspeção (NC)', destination: 'Carro e Comando (Botoeira de Inspeção)', circuit: 'AA/AB + Comando (pág. 6)', source: 'Esquema 19060918-ZL, pág. 13/37' },
  { terminal: 'X10', signal: 'UP — Botão de subida em inspeção', destination: 'Carro e Comando', circuit: 'AA/AB + Comando', source: 'Esquema 19060918-ZL, pág. 13/37' },
  { terminal: 'X11', signal: 'DN — Botão de descida em inspeção', destination: 'Carro e Comando', circuit: 'AA/AB + Comando', source: 'Esquema 19060918-ZL, pág. 13/37' },
  { terminal: 'X14', signal: 'LS1U — Limite de desaceleração superior 1 (Corte de alta)', destination: 'Caixa de Corrida (Topo)', circuit: 'BD/BE (Fiação Fixa)', source: 'Esquema 19060918-ZL, pág. 13 e 32/37' },
  { terminal: 'X15', signal: 'LS1D — Limite de desaceleração inferior 1 (Corte de alta)', destination: 'Caixa de Corrida (Fundo)', circuit: 'BD/BE (Fiação Fixa)', source: 'Esquema 19060918-ZL, pág. 13 e 32/37' },
  { terminal: 'X16', signal: 'LS2U — Limite de desaceleração superior 2', destination: 'Caixa de Corrida (Topo)', circuit: 'BD/BE (Fiação Fixa)', source: 'Esquema 19060918-ZL, pág. 13 e 32/37' },
  { terminal: 'X17', signal: 'LS2D — Limite de desaceleração inferior 2', destination: 'Caixa de Corrida (Fundo)', circuit: 'BD/BE (Fiação Fixa)', source: 'Esquema 19060918-ZL, pág. 13 e 32/37' },
  { terminal: 'X18', signal: 'BK1 — Micro de confirmação mecânica do braço do freio 1', destination: 'Casa de Máquinas / Máquina MRL', circuit: 'MT (Cabo do Freio)', source: 'Esquema 19060918-ZL, pág. 5 e 13/37' },
  { terminal: 'X19', signal: 'DZ1 — Retorno do módulo de pré-abertura/renivelamento (MCTC-SCB-A4/D4)', destination: 'Comando (Módulo SCB)', circuit: 'Interno Quadro (pág. 7)', source: 'Esquema 19060918-ZL, pág. 7 e 13/37' },
  { terminal: 'X20', signal: 'THM — Proteção de sobretemperatura do motor (PTC)', destination: 'Máquina de Tração', circuit: 'MT (Cabo da Máquina)', source: 'Esquema 19060918-ZL, pág. 13/37' },
  { terminal: 'X21', signal: 'FIRE — Chave de operação de emergência em incêndio (Bombeiro)', destination: 'Pavimento Principal (LOP)', circuit: 'BB (Fiação de Pavimento)', source: 'Esquema 19060918-ZL, pág. 13 e 33/37' },
  { terminal: 'X22', signal: 'BK2 — Micro de confirmação mecânica do braço do freio 2', destination: 'Casa de Máquinas / Máquina MRL', circuit: 'MT (Cabo do Freio)', source: 'Esquema 19060918-ZL, pág. 5 e 13/37' },
  { terminal: 'X25 / X26 / X27', signal: '110 VCA — Monitoramento da Cadeia de Segurança e Circuito de Fechaduras', destination: 'Poço, Caixa, Cabina e Portas', circuit: 'BA + AA (Série 110 VCA)', source: 'Esquema 19060918-ZL, págs. 10, 25, 30-31/37' },
];

export const BOM_COMPARISON_CATALOG: BomItem[] = [
  { code: 'VPB-223', description: 'Inversor de Frequência Trifásico 7,5kW/380V — NICE-L-C-4007-KZG', category: 'variante', qty_7_5_380: '1', qty_15_380: '-', qty_7_5_220: '-', qty_15_220: '-' },
  { code: 'VPB-225', description: 'Inversor de Frequência Trifásico 15kW/380V — NICE-L-C-4015-KZG', category: 'variante', qty_7_5_380: '-', qty_15_380: '1', qty_7_5_220: '-', qty_15_220: '-' },
  { code: 'VPB-196', description: 'Inversor 7,5kW/220V — Manual: 220-NICE-L-C-4015 (Divergência B.4 no ERP)', category: 'variante', qty_7_5_380: '-', qty_15_380: '-', qty_7_5_220: '1', qty_15_220: '-' },
  { code: 'VPB-224', description: 'Inversor 15kW/220V — Manual: 220-NICE-L-C-4022 (Divergência B.4 no ERP)', category: 'variante', qty_7_5_380: '-', qty_15_380: '-', qty_7_5_220: '-', qty_15_220: '1' },
  { code: 'VPB-156', description: 'Placa de Interface MCTC-KCB-B4A para Quadro de Comando MRL — Ref.: BST', category: 'comum', qty_7_5_380: '1', qty_15_380: '1', qty_7_5_220: '1', qty_15_220: '1' },
  { code: 'VPB-383', description: 'Cabo Flat de 40 Pinos para Conexão entre Placas MCB-C3 e KCB-B4A', category: 'comum', qty_7_5_380: '1', qty_15_380: '1', qty_7_5_220: '1', qty_15_220: '1' },
  { code: 'VPB-157', description: 'Placa de Freio com Ajuste de Tensão 48~207 Vcc — Ref.: BST', category: 'comum', qty_7_5_380: '1', qty_15_380: '1', qty_7_5_220: '1', qty_15_220: '1' },
  { code: 'VPB-381', description: 'Dispositivo de Resgate Elétrico MCTC-ERB-A1 no Comando MRL — Ref.: BST', category: 'comum', qty_7_5_380: '1', qty_15_380: '1', qty_7_5_220: '1', qty_15_220: '1' },
  { code: 'VPMP-846', description: 'Contator de Potência Principal SW — CWB25-11-30D13 (25 A)', category: 'variante', qty_7_5_380: '1', qty_15_380: '-', qty_7_5_220: '-', qty_15_220: '-' },
  { code: 'VPMP-847', description: 'Contator de Potência Principal SW — CWB40-11-30D13 (38/40 A)', category: 'variante', qty_7_5_380: '-', qty_15_380: '1', qty_7_5_220: '1', qty_15_220: '-' },
  { code: 'VPMP-848', description: 'Contator de Potência Principal SW — CWB50-11-30D13 (50 A)', category: 'variante', qty_7_5_380: '-', qty_15_380: '-', qty_7_5_220: '-', qty_15_220: '1' },
  { code: 'VPMP-849', description: 'Contator Auxiliar do Freio BY — CAWB-32-00D13', category: 'comum', qty_7_5_380: '1', qty_15_380: '1', qty_7_5_220: '1', qty_15_220: '1' },
  { code: 'VPMP-850', description: 'Minicontator de Curto do Estator FX — CWC012-01-30D13', category: 'comum', qty_7_5_380: '1', qty_15_380: '1', qty_7_5_220: '1', qty_15_220: '1' },
  { code: 'VPMP-901', description: 'Resistor de Frenagem — 75 Ω / 2500 W', category: 'variante', qty_7_5_380: '1', qty_15_380: '-', qty_7_5_220: '-', qty_15_220: '-' },
  { code: 'VPMP-902', description: 'Resistor de Frenagem — 40 Ω / 4500 W', category: 'variante', qty_7_5_380: '-', qty_15_380: '1', qty_7_5_220: '-', qty_15_220: '-' },
  { code: 'VPMP-899', description: 'Resistor de Frenagem — 25 Ω / 4500 W', category: 'variante', qty_7_5_380: '-', qty_15_380: '-', qty_7_5_220: '1', qty_15_220: '-' },
  { code: 'VPMP-900', description: 'Resistor de Frenagem — 13 Ω / 4500 W', category: 'variante', qty_7_5_380: '-', qty_15_380: '-', qty_7_5_220: '-', qty_15_220: '1' },
  { code: 'VPMP-865', description: 'Minidisjuntor Tripolar QF — MDWS-C50-3-10kA (IEC 60947-2)', category: 'variante', qty_7_5_380: '1', qty_15_380: '1', qty_7_5_220: '1', qty_15_220: '-' },
  { code: 'VPMP-864', description: 'Minidisjuntor Tripolar QF — MDWS-C70-3-10kA (IEC 60947-2)', category: 'variante', qty_7_5_380: '-', qty_15_380: '-', qty_7_5_220: '-', qty_15_220: '1' },
  { code: 'VPMP-898', description: 'Transformador Isolador Entrada 220 VCA / Saída 110 VCA — 150 VA', category: 'comum', qty_7_5_380: '1', qty_15_380: '1', qty_7_5_220: '1', qty_15_220: '1' },
  { code: 'VPMP-761', description: 'Interruptor Diferencial Residual DR — RDWS-AC-30-25-2', category: 'comum', qty_7_5_380: '3', qty_15_380: '3', qty_7_5_220: '3', qty_15_220: '3' },
  { code: 'VPMP-333', description: 'Minidisjuntor Monopolar MDWP-C6 Curva C', category: 'comum', qty_7_5_380: '3', qty_15_380: '3', qty_7_5_220: '3', qty_15_220: '3' },
  { code: 'VPMP-841', description: 'Caixa Metálica para Quadro de Comando 1 — Ref.: VerticalParts', category: 'comum', qty_7_5_380: '1', qty_15_380: '1', qty_7_5_220: '1', qty_15_220: '1' },
  { code: 'VPMP-843', description: 'Caixa Metálica para Quadro de Comando 2 — Ref.: VerticalParts', category: 'comum', qty_7_5_380: '1', qty_15_380: '1', qty_7_5_220: '1', qty_15_220: '1' },
];

export const BOM_DIVERGENCES_AUDIT: BomDivergence[] = [
  {
    item: 'Disjuntor Geral QF',
    bomValue: 'C50 em 7,5/380, 15/380 e 7,5/220; C70 em 15/220',
    manualOrSchematic: 'Manual NICE3000new Tabela 3-2: 32 A (4007), 50 A (4015), 50 A (220-4015) e 80 A (220-4022)',
    resolution: 'Vale o Manual (80 A na 15kW/220V e 32 A na 7,5kW/380V; conferir etiqueta real Q82).',
  },
  {
    item: 'Inversor 7,5 kW / 220 V (VPB-196)',
    bomValue: 'Descrito na planilha com potência e tensão conflitantes (15kW/380V)',
    manualOrSchematic: 'Manual NICE3000new Tabela 1-1: modelo correto é 220-NICE-L-C-4015',
    resolution: 'Vale o Manual; corrigir descrição do SKU VPB-196 no ERP Omie (Pendência P1).',
  },
  {
    item: 'Inversor 15 kW / 220 V (VPB-224)',
    bomValue: 'Descrito como NICE-L-C-2015-KZG',
    manualOrSchematic: 'Manual NICE3000new Tabela 1-1: modelo correto é 220-NICE-L-C-4022 ("2015" não existe)',
    resolution: 'Vale o Manual; atualizar cadastro VPB-224 no Omie (Pendência P1).',
  },
  {
    item: 'Cabo de Potência 15 kW / 220 V',
    bomValue: 'Cabo preto 6,0 mm² (VPMP-263) com terminal de 10,0 mm² (VPMP-663)',
    manualOrSchematic: 'Manual NICE3000new Tabela 3-2: exige cabo de 10,0 mm² para o 220-NICE-L-C-4022',
    resolution: 'Vale o Manual; substituir por cabo 10,0 mm² (VPMP-702 já existente na estrutura 702b).',
  },
  {
    item: 'Transformador de Comando (VPMP-898)',
    bomValue: '220 VCA / 110 VCA — 150 VA',
    manualOrSchematic: 'Esquema Vitinho folha /10: 63 VA, primário 220V/0P, secundário 125V/0S',
    resolution: 'Vale o esquema para os bornes; etiqueta física do quadro define a potência instalada (P3).',
  },
];

export const BOOK_DIAGRAMS_SVG: BookDiagram[] = [
  { id: 'fig-1-1', chapter: 'Cap. 01', title: 'Diagrama em blocos da cadeia de segurança', path: '/figuras/fig-1-1-blocos.svg', source: 'Esquema 19060918-ZL, pág. 10/37' },
  { id: 'fig-1-2', chapter: 'Cap. 01', title: 'Cadeia de segurança por local físico (Quadro, Cabina, Poço)', path: '/figuras/fig-1-2-cadeia-por-local.svg', source: 'Esquema 19060918-ZL, págs. 10, 25, 30-31/37' },
  { id: 'fig-2-1', chapter: 'Cap. 02', title: 'Visão geral da arquitetura Monarch NICE3000new MRL', path: '/figuras/fig-2-1-sistema.svg', source: 'Manual NICE3000new, Cap. 2' },
  { id: 'fig-3-1', chapter: 'Cap. 03', title: 'Layout físico e zonas do Quadro de Comando VerticalParts', path: '/figuras/fig-3-1-layout-zonas.svg', source: 'Quadro físico 7,5 kW / 380 V' },
  { id: 'fig-3-2', chapter: 'Cap. 03', title: 'Mapa completo de conectores e bornes da placa MCTC-KCB-B4A', path: '/figuras/fig-3-2-mapa-kcb.svg', source: 'Esquema 19060918-ZL, pág. 13/37' },
  { id: 'fig-3-3', chapter: 'Cap. 03', title: 'Circuito de alimentação, proteções QF/QFB e transformador', path: '/figuras/fig-3-3-alimentacao-protecao.svg', source: 'Esquema 19061867-ZL, folhas /8 e /10' },
  { id: 'fig-3-4', chapter: 'Cap. 03', title: 'Circuito de potência (SW/FX) e alimentação do freio (BY / VPB-157)', path: '/figuras/fig-3-4-potencia-freio.svg', source: 'Esquema 19060918-ZL, págs. 4-5/37' },
  { id: 'fig-4-1', chapter: 'Cap. 04', title: 'Fluxo de montagem e pré-energização do quadro', path: '/figuras/fig-4-1-ordem-montagem.svg', source: 'POP-ISO-PCP VerticalParts' },
  { id: 'fig-5-1', chapter: 'Cap. 05', title: 'Fluxo de testes de bancada e aprovação do Controle de Qualidade (CQ)', path: '/figuras/fig-5-1-fluxo-testes-cq.svg', source: 'POP-ISO-PCP 6.1.13' },
  { id: 'fig-7-1', chapter: 'Cap. 07', title: 'Ligação do encoder seno/cosseno EI53C9.25-2048 ao cartão PG', path: '/figuras/fig-7-1-encoder-pg.svg', source: 'Manual Encoder EI53C9.25-2048 & Manual NICE3000new' },
  { id: 'fig-8-1', chapter: 'Cap. 08', title: 'Caixa de teto integrada MCTC-CTW-B3 e conexões de cabina', path: '/figuras/fig-8-1-caixa-de-teto.svg', source: 'Manual MCTC-CTW-B3 (19010849-SC_A02)' },
  { id: 'fig-9-1', chapter: 'Cap. 09', title: 'Interface do operador de porta NICE900 / AD30', path: '/figuras/fig-9-1-interface-operador.svg', source: 'Manual Comissionamento NICE900 VerticalParts' },
  { id: 'fig-10-1', chapter: 'Cap. 10', title: 'Distribuição do cabo de manobra (AA/AB) e chicotes da caixa de corrida', path: '/figuras/fig-10-1-cabos.svg', source: 'Esquema 19060918-ZL' },
  { id: 'fig-11-1', chapter: 'Cap. 11', title: 'Dispositivos do poço, caixa MBT-PIB e amortecedores BFS1/BFS2', path: '/figuras/fig-11-1-poco.svg', source: 'Esquema 19060918-ZL, pág. 30/37' },
  { id: 'fig-13-1', chapter: 'Cap. 13', title: 'Exibição de código de falha: E22-101 na MCB-C3 vs. Err22 no painel', path: '/figuras/fig-13-1-codigo-na-tela.svg', source: 'Manual NICE3000new, pág. PDF 265' },
  { id: 'fig-13-3', chapter: 'Cap. 13', title: 'Os 5 níveis de gravidade de falha do controlador NICE3000new', path: '/figuras/fig-13-3-niveis.svg', source: 'Manual NICE3000new, Tabela 7-1, pág. PDF 267' },
  { id: 'fig-14-1', chapter: 'Cap. 14', title: 'Ligação do dispositivo de resgate elétrico MCTC-ERB-A1', path: '/figuras/fig-14-1-erb-ligacao.svg', source: 'Manual MCTC-ERB-A1 (19010850-SC_B01)' },
];

export function buildLocalRagResponse(
  question: string,
  workOrderId: number,
): { message: string; model: string; citations: ChatCitation[] } {
  const q = question.toUpperCase();
  const citations: ChatCitation[] = [];
  const matchedFaults = NICE3000_FAULTS_CATALOG.filter(
    (f) =>
      q.includes(f.code.toUpperCase()) ||
      q.includes(f.mcbCode.toUpperCase()) ||
      q.includes(f.title.toUpperCase().slice(0, 14)),
  );
  const matchedTerminals = KCB_TERMINALS_CATALOG.filter(
    (t) => q.includes(t.terminal.toUpperCase()) || (q.includes('KCB') && q.includes(t.terminal)),
  );

  const lines: string[] = [
    '⚠️ **REGRA DE SEGURANÇA (NR-10 / Manual NICE3000new, págs. 20–21):** Antes de abrir o quadro ou tocar em qualquer borne de potência/segurança, desligue toda a alimentação e aguarde no mínimo **10 minutos** para descarga do barramento CC. Nunca ponteie a cadeia de segurança (BA) ou o circuito de fechaduras.',
  ];

  if (matchedFaults.length > 0) {
    for (const f of matchedFaults.slice(0, 2)) {
      lines.push(
        `\n### Diagnóstico Oficial — ${f.code} (Teclado MCB-C3: \`${f.mcbCode}\` | Nível \`${f.level}\`)\n` +
          `**Título:** ${f.title}\n` +
          `**Causa possível:** ${f.cause}\n` +
          `**Ação corretiva recomendada:** ${f.action}\n` +
          `**Fonte:** ${f.source}`,
      );
      citations.push({
        kind: 'nice3000_manual',
        title: `Manual NICE3000new — ${f.code} (${f.mcbCode})`,
        detail: f.source,
      });
    }
  }

  if (matchedTerminals.length > 0) {
    for (const t of matchedTerminals.slice(0, 3)) {
      lines.push(
        `\n### Borne \`${t.terminal}\` — Placa de Interface MCTC-KCB-B4A (VPB-156)\n` +
          `- **Sinal:** ${t.signal}\n` +
          `- **Destino físico:** ${t.destination}\n` +
          `- **Circuito/Conector:** ${t.circuit}\n` +
          `- **Fonte:** ${t.source}`,
      );
      citations.push({
        kind: 'electrical_schematic',
        title: `Placa MCTC-KCB-B4A — Borne ${t.terminal}`,
        detail: t.source,
      });
    }
  }

  if (matchedFaults.length === 0 && matchedTerminals.length === 0) {
    lines.push(
      `\n### Orientação Técnica RAG (OS #${workOrderId} — Monarch NICE3000new)\n` +
        `1. **Leitura de Falhas:** No teclado da placa principal \`MCTC-MCB-C3\`, consulte as últimas 10 falhas ajustando \`F-2 = 2\` (o código aparece como \`ENN-subcódigo\`, ex.: \`E22-101\`; no painel de operação aparece como \`Err22\`).\n` +
        `2. **Conferência na Placa MCTC-KCB-B4A (Esquema 19060918-ZL, pág. 13/37):**\n` +
        `   - Nivelamento: \`X1\` (UL), \`X2\` (DZ), \`X3\` (DL)\n` +
        `   - Retorno de Contatores: \`X6\` (SW), \`X7\` (BY), \`X8\` (FX)\n` +
        `   - Limites de Desaceleração: \`X14\` (LS1U), \`X15\` (LS1D), \`X16\` (LS2U), \`X17\` (LS2D)\n` +
        `   - Micros de Freio: \`X18\` (BK1) e \`X22\` (BK2)\n` +
        `   - Série 110 VCA (Cadeia de Segurança e Fechaduras): \`X25\`, \`X26\`, \`X27\` (conectores \`BA\` e \`AA\`).`,
    );
    citations.push(
      {
        kind: 'nice3000_manual',
        title: 'Manual_Usuario_Controlador_NICE3000new_Completo.pdf',
        detail: 'Capítulo 7 — Diagnóstico de Falhas, págs. PDF 265–289',
      },
      {
        kind: 'electrical_schematic',
        title: 'Esquema Elétrico Elevadores Verticalparts.pdf (19060918-ZL)',
        detail: 'Folha 13/37 — Mapa da Placa MCTC-KCB-B4A',
      },
    );
  }

  return {
    message: lines.join('\n'),
    model: 'gemini-2.5-flash (RAG Local Parent-Child Fallback)',
    citations,
  };
}

export function getLocalDashboardSummary(assets: Asset[], workOrders: WorkOrder[]): DashboardSummary {
  return {
    asset_count: assets.length,
    document_count: INITIAL_DOCUMENTS.length + BOOK_DIAGRAMS_SVG.length,
    open_work_orders: workOrders.filter((w) => w.status === 'open').length,
    in_progress_work_orders: workOrders.filter((w) => w.status === 'in_progress').length,
    completed_work_orders_7d: workOrders.filter((w) => w.status === 'completed' || w.status === 'closed').length,
    plc_events_24h: 8,
    five_whys_ready: Object.keys(INITIAL_FIVE_WHYS).length,
  };
}

export function getLocalDowntimeReport(days: number): DowntimeReport {
  const now = new Date();
  const from = new Date(now.getTime() - days * 86400000);
  const rows = [
    {
      asset_id: 'VPEL-701A',
      asset_name: 'Quadro Monarch NICE3000new — 7,5 kW / 380 V (MRL Referência)',
      work_order_count: 2,
      total_downtime_minutes: 285,
      five_whys_count: 2,
    },
    {
      asset_id: 'VPEL-704B',
      asset_name: 'Quadro Monarch NICE3000new — 15 kW / 380 V (MRL Alta Capacidade)',
      work_order_count: 1,
      total_downtime_minutes: 95,
      five_whys_count: 0,
    },
    {
      asset_id: 'VPEL-702B',
      asset_name: 'Quadro Monarch NICE3000new — 7,5 kW / 220 V (MRL)',
      work_order_count: 1,
      total_downtime_minutes: 45,
      five_whys_count: 0,
    },
  ];
  return {
    from_date: from.toISOString().slice(0, 10),
    to_date: now.toISOString().slice(0, 10),
    rows,
    total_downtime_minutes: rows.reduce((acc, r) => acc + r.total_downtime_minutes, 0),
  };
}
