import { useState } from 'react';

interface WiringSegment {
  id: string;
  circuit: string;
  description: string;
  cableSpec: string;
  baseMm: number;
  slackMm: number;
  totalMm: number;
  totalMeters: number;
  internalConductorsMeters?: number;
  pieces: number;
  confidence: 'confirmado_regra' | 'estimado_comercial' | 'pendente_engenharia';
  formula: string;
}

export default function WiringConfiguratorPage() {
  const [orderCode, setOrderCode] = useState('QC-2026-0014');
  const [clientName, setClientName] = useState('Condomínio Edifício Aurora');
  const [application, setApplication] = useState<'MRL' | 'MR'>('MRL');
  const [variant, setVariant] = useState<'7.5kW_380V' | '15kW_380V' | '7.5kW_220V' | '15kW_220V'>('7.5kW_380V');
  const [stops, setStops] = useState(3);
  const [intervalMm, setIntervalMm] = useState(3000);
  const [pitMm, setPitMm] = useState(1500);
  const [overheadMm, setOverheadMm] = useState(4400);
  const [shaftWidthMm, setShaftWidthMm] = useState(1500);
  const [shaftDepthMm, setShaftDepthMm] = useState(1500);
  const [slackMm, setSlackMm] = useState(5000);
  const [applySlack, setApplySlack] = useState(true);
  const [oppositeDoors, setOppositeDoors] = useState(false);
  const [landingDoor, setLandingDoor] = useState<'T2240' | 'T2200'>('T2240');
  const [carDoor, setCarDoor] = useState<'J2240' | 'J4210'>('J2240');
  const [buttonType, setButtonType] = useState<'Normal' | 'Braille' | 'Especial' | 'Bombeiro'>('Normal');
  const [displayType, setDisplayType] = useState<'LED' | 'Segmento' | 'LCD'>('LED');
  const [buttonVoltage, setButtonVoltage] = useState<'220V' | '110V'>('220V');
  const [encoderModel, setEncoderModel] = useState<'EI53C9.25-2048 (Sin/Cos 5V)' | 'HEIDENHAIN-ECN (EnDat)'>(
    'EI53C9.25-2048 (Sin/Cos 5V)',
  );

  // Cálculos determinísticos em milímetros conforme SPEC instrucaoPedidoQC.md
  const intervalsCount = Math.max(1, stops - 1);
  const travelMm = intervalsCount * intervalMm;
  const totalHeightMm = pitMm + travelMm + overheadMm;
  const shaftPerimeterMm = 2 * (shaftWidthMm + shaftDepthMm);
  const maxFixedContourMm = 2 * shaftPerimeterMm;
  const fixedExtremeBaseMm = totalHeightMm + maxFixedContourMm;
  const effectiveSlackMm = applySlack ? slackMm : 0;
  const fixedExtremeWithSlackMm = fixedExtremeBaseMm + effectiveSlackMm;

  // Cabo de manobra 28 vias (AA/AB → CA/CB): 1 peça física (Lição 002)
  const travelingCableBaseMm = Math.round(totalHeightMm * 0.55 + shaftPerimeterMm + 3000);
  const travelingCableTotalMm = travelingCableBaseMm + effectiveSlackMm;

  // Barramento de botoeiras de pavimento BB (centro a 1.115 mm sobre o piso acabado)
  const lopBusBaseMm = travelMm + shaftPerimeterMm + 1115;
  const lopBusTotalMm = lopBusBaseMm + effectiveSlackMm;

  // Validações e alertas de engenharia (instrucaoPedidoQC.md + CURADORIA_Formulario_Botoeiras_Portas.md)
  const alerts: string[] = [];
  if (overheadMm > 4400) {
    alerts.push(
      `FORA DO PADRÃO DE ESTIMATIVA: Última altura real (${overheadMm} mm) excede 4.400 mm. O comprimento físico real foi calculado sem truncamento silencioso — requer validação de engenharia.`,
    );
  }
  if (buttonType === 'Bombeiro' && landingDoor !== 'T2240') {
    alerts.push(
      'REGRA DE BOTOEIRA (CURADORIA #1): Botoeiras de Bombeiro são homologadas somente para portas de pavimento T2240.',
    );
  }
  if (displayType === 'LCD' && buttonVoltage === '110V') {
    alerts.push('REGRA DE DISPLAY (CURADORIA #2): Display LCD requer alimentação mínima de 220 V.');
  }
  if (encoderModel.includes('EnDat')) {
    alerts.push(
      'PENDÊNCIA TÉCNICA DE ENCODER (QC-2026-0014): Encoder HEIDENHAIN-ECN (protocolo EnDat) diverge do padrão incremental Sin/Cos 5 V (EI53C9.25-2048); validar cartão PG antes de liberar corte/fabricação.',
    );
  }

  const segments: WiringSegment[] = [
    {
      id: 'TR-01',
      circuit: 'AA/AB → CA/CB',
      description: 'Cabo de Manobra Comercial 28 Vias (Quadro → Caixa de Teto MCTC-CTW-B3)',
      cableSpec: 'Cabo Chato Flexível 28 Vias (1 peça física — não multiplicar por 28 na compra)',
      baseMm: travelingCableBaseMm,
      slackMm: effectiveSlackMm,
      totalMm: travelingCableTotalMm,
      totalMeters: Number((travelingCableTotalMm / 1000).toFixed(2)),
      internalConductorsMeters: Number(((travelingCableTotalMm / 1000) * 28).toFixed(2)),
      pieces: 1,
      confidence: alerts.length === 0 ? 'confirmado_regra' : 'pendente_engenharia',
      formula: '0,55 × altura_total + 1 perímetro_laje + 3.000 mm (seio móvel) + folga',
    },
    {
      id: 'TR-02',
      circuit: 'BA (110 VCA)',
      description: 'Ramal Extremo Fixo — Cadeia de Segurança, Poço MBT-PIB e Amortecedores BFS1/BFS2',
      cableSpec: 'Chicote Passadiço 0,75 mm² (Série 110 VCA — bornes BA / X25-X27)',
      baseMm: fixedExtremeBaseMm,
      slackMm: effectiveSlackMm,
      totalMm: fixedExtremeWithSlackMm,
      totalMeters: Number((fixedExtremeWithSlackMm / 1000).toFixed(2)),
      pieces: 1,
      confidence: 'estimado_comercial',
      formula: `poço (${pitMm}) + percurso (${travelMm}) + última_altura (${overheadMm}) + 2 perímetros (${maxFixedContourMm}) + folga (${effectiveSlackMm})`,
    },
    {
      id: 'TR-03',
      circuit: 'BB (MOD1± / 24V)',
      description: `Barramento de Botoeiras de Pavimento LOP (${stops} paradas, centro a 1.115 mm)`,
      cableSpec: 'Cabo Modular Blindado 4 Vias (24 VCC, GND, MOD1+, MOD1-)',
      baseMm: lopBusBaseMm,
      slackMm: effectiveSlackMm,
      totalMm: lopBusTotalMm,
      totalMeters: Number((lopBusTotalMm / 1000).toFixed(2)),
      pieces: oppositeDoors ? 2 : 1,
      confidence: 'confirmado_regra',
      formula: `percurso (${travelMm}) + 1 perímetro (${shaftPerimeterMm}) + 1.115 mm (centro LOP) + folga`,
    },
    {
      id: 'TR-04',
      circuit: 'BD / BE (X14–X17)',
      description: 'Limites de Desaceleração Superior e Inferior (LS1U, LS1D, LS2U, LS2D)',
      cableSpec: 'Cabo Flexível 0,75 mm² Preto (VPMP-057) com identificação por anilha',
      baseMm: totalHeightMm + shaftPerimeterMm,
      slackMm: effectiveSlackMm,
      totalMm: totalHeightMm + shaftPerimeterMm + effectiveSlackMm,
      totalMeters: Number(((totalHeightMm + shaftPerimeterMm + effectiveSlackMm) / 1000).toFixed(2)),
      pieces: 1,
      confidence: 'confirmado_regra',
      formula: 'altura_total + 1 perímetro + folga',
    },
    {
      id: 'TR-05',
      circuit: 'U/V/W + PE & MT',
      description: 'Potência da Máquina de Tração, Bobina do Freio (VPB-157) e Micros BK1/BK2 (X18/X22)',
      cableSpec:
        variant === '15kW_220V'
          ? 'Cabo 10,0 mm² (VPMP-702) + Terra 10,0 mm² (VPMP-886) + Cabo Freio/Encoder'
          : 'Cabo 6,0 mm² (VPMP-263) + Terra 6,0 mm² (VPMP-884) + Cabo Freio/Encoder',
      baseMm: application === 'MRL' ? 10000 : 14000,
      slackMm: 0,
      totalMm: application === 'MRL' ? 10000 : 14000,
      totalMeters: application === 'MRL' ? 10.0 : 14.0,
      pieces: 1,
      confidence: 'estimado_comercial',
      formula: application === 'MRL' ? 'Padrão MRL: máquina atrás do quadro = 10,0 m' : 'Rota Casa de Máquinas MR = 14,0 m',
    },
    {
      id: 'TR-06',
      circuit: 'OS (220 VCA)',
      description: 'Limitador de Velocidade (Acionamento/Reset AC 220 V — Decisão Q69 STANDBY.md)',
      cableSpec: 'Cabo 0,75 mm² (Fios 201/202 até XB 203/205)',
      baseMm: 10000,
      slackMm: 0,
      totalMm: 10000,
      totalMeters: 10.0,
      pieces: 1,
      confidence: 'confirmado_regra',
      formula: 'Trajeto real 7,6 m arredondado para 10,0 m de reserva nesse circuito (instrucaoPedidoQC.md)',
    },
  ];

  function applyPreset(preset: '3stops_3m' | '4stops_3_2m' | 'qc_2026_0014') {
    if (preset === '3stops_3m') {
      setOrderCode('TESTE-SPEC-3P');
      setStops(3);
      setIntervalMm(3000);
      setPitMm(1500);
      setOverheadMm(4400);
      setShaftWidthMm(1500);
      setShaftDepthMm(1500);
      setSlackMm(5000);
      setApplySlack(true);
      setEncoderModel('EI53C9.25-2048 (Sin/Cos 5V)');
    } else if (preset === '4stops_3_2m') {
      setOrderCode('TESTE-SPEC-4P');
      setStops(4);
      setIntervalMm(3200);
      setPitMm(1500);
      setOverheadMm(4400);
      setShaftWidthMm(1500);
      setShaftDepthMm(1500);
      setSlackMm(5000);
      setApplySlack(true);
      setEncoderModel('EI53C9.25-2048 (Sin/Cos 5V)');
    } else {
      setOrderCode('QC-2026-0014');
      setStops(3);
      setIntervalMm(3000);
      setPitMm(1500);
      setOverheadMm(4650);
      setShaftWidthMm(1600);
      setShaftDepthMm(1500);
      setSlackMm(5000);
      setApplySlack(true);
      setEncoderModel('HEIDENHAIN-ECN (EnDat)');
    }
  }

  return (
    <div className="p-4 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Configurador de Pedido QDC, Botoeiras & Cálculo de Fiação do Passadiço
          </h1>
          <p className="text-sm text-slate-500">
            Implementação integral das specs <code className="font-mono">instrucaoPedidoQC.md</code> e{' '}
            <code className="font-mono">CURADORIA_Formulario_Botoeiras_Portas.md</code>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => applyPreset('3stops_3m')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            Preset Spec: 3 Paradas × 3,0 m (11,9 m / 23,9 m)
          </button>
          <button
            onClick={() => applyPreset('4stops_3_2m')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            Preset Spec: 4 Paradas × 3,2 m (15,5 m)
          </button>
          <button
            onClick={() => applyPreset('qc_2026_0014')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-900 text-white hover:bg-blue-800"
          >
            Caso Real: QC-2026-0014 (EnDat + Altura &gt; 4,4 m)
          </button>
        </div>
      </div>

      {/* Alertas de Engenharia */}
      {alerts.length > 0 && (
        <div className="bg-red-50 border-l-4 border-red-600 rounded-r-xl p-4 mb-5 space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-red-800">
            Bloqueios / Alertas de Engenharia Detectados ({alerts.length})
          </p>
          {alerts.map((a, i) => (
            <p key={i} className="text-sm text-red-900">
              • {a}
            </p>
          ))}
        </div>
      )}

      {/* Formulário em Grid */}
      <div className="grid gap-4 lg:grid-cols-3 mb-6">
        {/* Coluna 1: Identificação & Quadro */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-blue-900">
            1. Quadro de Comando & Máquina
          </h2>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Código do Pedido / Obra</label>
            <input
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Cliente / Empreendimento</label>
            <input
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Aplicação</label>
              <select
                value={application}
                onChange={(e) => setApplication(e.target.value as 'MRL' | 'MR')}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
              >
                <option value="MRL">MRL (Sem Casa de Máquinas)</option>
                <option value="MR">MR (Com Casa de Máquinas)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Variante BOM NICE3000new</label>
              <select
                value={variant}
                onChange={(e) => setVariant(e.target.value as typeof variant)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
              >
                <option value="7.5kW_380V">7,5 kW / 380 V (Ref.)</option>
                <option value="15kW_380V">15 kW / 380 V (VPEL-704b)</option>
                <option value="7.5kW_220V">7,5 kW / 220 V (VPEL-702b)</option>
                <option value="15kW_220V">15 kW / 220 V (VPEL-709b)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Encoder da Máquina de Tração</label>
            <select
              value={encoderModel}
              onChange={(e) => setEncoderModel(e.target.value as typeof encoderModel)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
            >
              <option value="EI53C9.25-2048 (Sin/Cos 5V)">EI53C9.25-2048 (Incremental Sin/Cos 5V — Padrão)</option>
              <option value="HEIDENHAIN-ECN (EnDat)">HEIDENHAIN-ECN (EnDat — Exige Validação Engenharia)</option>
            </select>
          </div>
        </div>

        {/* Coluna 2: Geometria da Caixa */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-blue-900">
            2. Geometria da Caixa de Corrida (mm)
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Nº de Paradas (N)</label>
              <input
                type="number"
                min={2}
                max={40}
                value={stops}
                onChange={(e) => setStops(Math.max(2, Number(e.target.value)))}
                className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Intervalo Piso a Piso (mm)</label>
              <input
                type="number"
                step={100}
                value={intervalMm}
                onChange={(e) => setIntervalMm(Math.max(2000, Number(e.target.value)))}
                className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Poço (mm) [Padrão 1500]</label>
              <input
                type="number"
                step={100}
                value={pitMm}
                onChange={(e) => setPitMm(Math.max(500, Number(e.target.value)))}
                className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Última Altura (mm) [Padrão 4400]</label>
              <input
                type="number"
                step={100}
                value={overheadMm}
                onChange={(e) => setOverheadMm(Math.max(2500, Number(e.target.value)))}
                className={`w-full border rounded-lg px-3 py-1.5 text-sm font-mono ${
                  overheadMm > 4400 ? 'border-red-500 bg-red-50 text-red-900 font-bold' : 'border-slate-300'
                }`}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Largura da Caixa (mm)</label>
              <input
                type="number"
                step={100}
                value={shaftWidthMm}
                onChange={(e) => setShaftWidthMm(Math.max(800, Number(e.target.value)))}
                className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Profundidade da Caixa (mm)</label>
              <input
                type="number"
                step={100}
                value={shaftDepthMm}
                onChange={(e) => setShaftDepthMm(Math.max(800, Number(e.target.value)))}
                className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-mono"
              />
            </div>
          </div>
          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={applySlack}
                onChange={(e) => setApplySlack(e.target.checked)}
              />
              Incluir folga de 5.000 mm (5 m) por trecho
            </label>
            <input
              type="number"
              step={500}
              value={slackMm}
              onChange={(e) => setSlackMm(Math.max(0, Number(e.target.value)))}
              className="w-24 border border-slate-300 rounded px-2 py-1 text-xs font-mono"
            />
          </div>
        </div>

        {/* Coluna 3: Portas e Botoeiras (CURADORIA) */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-blue-900">
            3. Portas (GLORY) & Botoeiras (NICE900)
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Porta de Pavimento</label>
              <select
                value={landingDoor}
                onChange={(e) => setLandingDoor(e.target.value as 'T2240' | 'T2200')}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
              >
                <option value="T2240">GLORY T2240 (Padrão)</option>
                <option value="T2200">T2200 Abertura Lateral</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Porta de Cabina</label>
              <select
                value={carDoor}
                onChange={(e) => setCarDoor(e.target.value as 'J2240' | 'J4210')}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
              >
                <option value="J2240">GLORY J2240 (NICE900)</option>
                <option value="J4210">Operador J4210-T2</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tipo de Botoeira</label>
              <select
                value={buttonType}
                onChange={(e) => setButtonType(e.target.value as typeof buttonType)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
              >
                <option value="Normal">Normal (Microcurso)</option>
                <option value="Braille">Braille Acessibilidade</option>
                <option value="Especial">Especial Inox</option>
                <option value="Bombeiro">Bombeiro (Exige T2240)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Display & Alimentação</label>
              <div className="flex gap-1">
                <select
                  value={displayType}
                  onChange={(e) => setDisplayType(e.target.value as typeof displayType)}
                  className="w-1/2 border border-slate-300 rounded-lg px-2 py-1.5 text-sm"
                >
                  <option value="LED">LED</option>
                  <option value="Segmento">7 Seg.</option>
                  <option value="LCD">LCD TFT</option>
                </select>
                <select
                  value={buttonVoltage}
                  onChange={(e) => setButtonVoltage(e.target.value as '220V' | '110V')}
                  className="w-1/2 border border-slate-300 rounded-lg px-2 py-1.5 text-sm"
                >
                  <option value="220V">220 V</option>
                  <option value="110V">110 V</option>
                </select>
              </div>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 font-medium pt-2">
            <input
              type="checkbox"
              checked={oppositeDoors}
              onChange={(e) => setOppositeDoors(e.target.checked)}
            />
            Cabina com Portas Opostas (Frente + Fundo — duplica ramal LOP e remove jumper 67 AA/14-6)
          </label>
        </div>
      </div>

      {/* Memória de Cálculo KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 mb-6">
        <div className="bg-slate-900 text-white rounded-xl p-4">
          <p className="text-xs text-slate-400 uppercase">Percurso ({intervalsCount} intervalos)</p>
          <p className="text-2xl font-bold font-mono mt-1">{(travelMm / 1000).toFixed(2)} m</p>
          <p className="text-[11px] text-slate-400 font-mono">{travelMm} mm</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 uppercase">Altura Total da Caixa</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1">{(totalHeightMm / 1000).toFixed(2)} m</p>
          <p className="text-[11px] text-slate-500 font-mono">
            {pitMm} + {travelMm} + {overheadMm} = {totalHeightMm} mm
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 uppercase">Perímetro (1x / 2x)</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {(shaftPerimeterMm / 1000).toFixed(1)} m / {(maxFixedContourMm / 1000).toFixed(1)} m
          </p>
          <p className="text-[11px] text-slate-500 font-mono">
            Caixa {shaftWidthMm}×{shaftDepthMm} mm
          </p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
          <p className="text-xs text-blue-800 uppercase font-semibold">Base Extrema Fixa</p>
          <p className="text-2xl font-bold font-mono text-blue-950 mt-1">
            {(fixedExtremeBaseMm / 1000).toFixed(2)} m
          </p>
          <p className="text-[11px] text-blue-700 font-mono">
            Com folga: {(fixedExtremeWithSlackMm / 1000).toFixed(2)} m
          </p>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <p className="text-xs text-amber-900 uppercase font-semibold">Cabo Manobra 28 Vias</p>
          <p className="text-2xl font-bold font-mono text-amber-950 mt-1">
            1 pç × {(travelingCableTotalMm / 1000).toFixed(2)} m
          </p>
          <p className="text-[11px] text-amber-800 font-mono">
            Condutores int.: {((travelingCableTotalMm / 1000) * 28).toFixed(1)} m
          </p>
        </div>
      </div>

      {/* Tabela de Relação de Corte por Trecho */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Relação de Corte de Cabos e Fiação por Trecho — Pedido {orderCode}
            </h2>
            <p className="text-xs text-slate-500">
              Conciliada com os conectores da placa MCTC-KCB-B4A (AA/AB, BA, BB, BD/BE, MT, OS) e da caixa de teto MCTC-CTW-B3 (CA/CB).
            </p>
          </div>
          <span className="text-xs font-mono bg-slate-100 text-slate-800 px-2.5 py-1 rounded">
            Variante: {variant} ({application})
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3">Trecho / Circuito</th>
                <th className="text-left px-4 py-3">Descrição & Especificação</th>
                <th className="text-right px-3 py-3">Base (m)</th>
                <th className="text-right px-3 py-3">Folga (m)</th>
                <th className="text-right px-4 py-3">Corte Final</th>
                <th className="text-center px-3 py-3">Peças</th>
                <th className="text-left px-4 py-3">Memória / Fórmula</th>
              </tr>
            </thead>
            <tbody>
              {segments.map((seg) => (
                <tr key={seg.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold text-blue-900">{seg.id}</div>
                    <div className="font-mono text-xs text-slate-500">{seg.circuit}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{seg.description}</div>
                    <div className="text-xs text-slate-500">{seg.cableSpec}</div>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-slate-700">
                    {(seg.baseMm / 1000).toFixed(2)} m
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-slate-600">
                    {(seg.slackMm / 1000).toFixed(2)} m
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-blue-950">
                    {seg.totalMeters.toFixed(2)} m
                  </td>
                  <td className="px-3 py-3 text-center font-mono font-semibold text-slate-900">
                    {seg.pieces}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-slate-600">{seg.formula}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
