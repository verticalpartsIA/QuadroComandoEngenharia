import { useState } from 'react'
import { PADRAO_CABOS, calcularCaboManobra } from '../cabos.ts'

const texto = (v: number | string | undefined) => String(v ?? '')
const metros = (n: number) => n.toFixed(2).replace('.', ',')

export function Calculadora() {
  const [tipo, setTipo] = useState<'MR' | 'MRL'>('MRL')
  const [campos, setCampos] = useState({
    paradas: texto(PADRAO_CABOS.paradas), pisoAPiso: texto(PADRAO_CABOS.pisoAPiso), profundidadePoco: texto(PADRAO_CABOS.profundidadePoco),
    overhead: texto(PADRAO_CABOS.overhead), margemMrl: texto(PADRAO_CABOS.margemMrl), distanciaMr: texto(PADRAO_CABOS.distanciaMr)
  })
  const resultado = calcularCaboManobra({ tipo, ...campos })
  const campo = (nome: keyof typeof campos, rotulo: string) =>
    <label>{rotulo}<input inputMode="decimal" value={campos[nome]} onChange={e => setCampos({ ...campos, [nome]: e.target.value })} /></label>

  return <section className="quadros-cartao quadros-form">
    <h2>Calculadora de cabos</h2>
    <label>Casa de máquinas
      <select value={tipo} onChange={e => setTipo(e.target.value as 'MR' | 'MRL')}>
        <option value="MRL">Sem casa de máquinas (MRL)</option>
        <option value="MR">Com casa de máquinas (MR)</option>
      </select></label>
    {campo('paradas', 'Paradas')}
    {campo('pisoAPiso', 'Piso a piso (m)')}
    {campo('profundidadePoco', 'Profundidade do poço (m)')}
    {campo('overhead', 'Overhead (m)')}
    {tipo === 'MRL' ? campo('margemMrl', 'Margem exterior (m)') : campo('distanciaMr', 'Distância quadro → furo da laje (m)')}
    {resultado.ok ? <dl className="quadros-resultado">
      <dt>Curso</dt><dd>{metros(resultado.curso)} m</dd>
      <dt>Seio no poço</dt><dd>{metros(resultado.seio)} m</dd>
      <dt>Cabine</dt><dd>{metros(resultado.cabine)} m</dd>
      <dt>{resultado.extraRotulo}</dt><dd>{metros(resultado.extra)} m</dd>
      <dt>Total</dt><dd>{metros(resultado.total)} m</dd>
      <dt>Comprar</dt><dd><strong>{resultado.comprar} m</strong></dd>
    </dl> : <p className="quadros-aviso" role="status">{resultado.erro}</p>}
  </section>
}
