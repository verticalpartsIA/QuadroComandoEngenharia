import { useState, type FormEvent } from 'react'
import { useQuadro } from '../app.tsx'
import { acharRevisao } from '../catalogo.ts'
import { criarPedido } from '../pedido.ts'
import type { Pedido, Variante } from '../tipos.ts'

const POTENCIAS = ['7.5', '15', '30', 'personalizada'] as const
const TENSOES = [220, 380, 440] as const

export function Entrevista({ onCriado }: { onCriado: (p: Pedido) => void }) {
  const { catalogo, store } = useQuadro()
  const [numero, setNumero] = useState('')
  const [cliente, setCliente] = useState('')
  const [obra, setObra] = useState('')
  const [destino, setDestino] = useState('')
  const [paradas, setParadas] = useState('')
  const [casaMaquinas, setCasaMaquinas] = useState(false)
  const [tensao, setTensao] = useState<220 | 380 | 440>(220)
  const [potencia, setPotencia] = useState<typeof POTENCIAS[number]>('7.5')
  const [erro, setErro] = useState('')

  const personalizada = potencia === 'personalizada'
  const variante: Variante = { casaMaquinas, tensao, potenciaKw: personalizada ? 0 : Number(potencia) }
  let semLista = ''
  if (personalizada) {
    semLista = 'Potência personalizada ainda não tem lista de peças. Peça à Engenharia para montá-la a partir da variante mais próxima.'
  } else {
    try { acharRevisao(catalogo, variante) } catch (falha) { semLista = (falha as Error).message }
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    setErro('')
    try {
      const pedido = criarPedido(catalogo, { numero, cliente, obra, destino, variante, paradas: Number(paradas) }, store.listar())
      store.salvar(pedido)
      onCriado(pedido)
    } catch (falha) {
      setErro((falha as Error).message)
    }
  }

  return <form className="quadros-cartao quadros-form" onSubmit={enviar} noValidate>
    <h2>Novo pedido</h2>
    <label>Número do pedido<input value={numero} onChange={e => setNumero(e.target.value)} autoComplete="off" /></label>
    <label>Cliente<input value={cliente} onChange={e => setCliente(e.target.value)} autoComplete="off" /></label>
    <label>Obra<input value={obra} onChange={e => setObra(e.target.value)} autoComplete="off" /></label>
    <label>Destino<input value={destino} onChange={e => setDestino(e.target.value)} autoComplete="off" /></label>
    <label>Quantidade de paradas<input type="number" min="2" max="30" value={paradas} onChange={e => setParadas(e.target.value)} /></label>
    <label>Casa de máquinas
      <select value={casaMaquinas ? 'sim' : 'nao'} onChange={e => setCasaMaquinas(e.target.value === 'sim')}>
        <option value="nao">Sem casa de máquinas (MRL)</option>
        <option value="sim">Com casa de máquinas (MR)</option>
      </select></label>
    <label>Tensão
      <select value={tensao} onChange={e => setTensao(Number(e.target.value) as 220 | 380 | 440)}>
        {TENSOES.map(t => <option key={t} value={t}>{t} V</option>)}
      </select></label>
    <label>Potência
      <select value={potencia} onChange={e => setPotencia(e.target.value as typeof POTENCIAS[number])}>
        {POTENCIAS.map(p => <option key={p} value={p}>{p === 'personalizada' ? 'Personalizada' : `${p} kW`}</option>)}
      </select></label>
    {semLista && <p className="quadros-aviso" role="status">{semLista}</p>}
    {erro && <p className="quadros-erro" role="alert">{erro}</p>}
    <button className="quadros-primario" type="submit" disabled={Boolean(semLista)}>Criar pedido</button>
  </form>
}
