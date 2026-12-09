import { useState } from 'react'
import { useQuadro } from '../app.tsx'
import { dadosFolha } from '../folha.ts'
import type { Pedido } from '../tipos.ts'

export function Folha({ pedido: aberto }: { pedido: Pedido }) {
  const { catalogo, store } = useQuadro()
  const pedido = store.listar().find(p => p.id === aberto.id) ?? aberto // o checklist grava no store; a folha mostra o que foi gravado
  const folha = dadosFolha(pedido, catalogo)
  const [montadoPor, setMontadoPor] = useState('')
  const [conferidoPor, setConferidoPor] = useState('')
  const [data, setData] = useState('')
  return <div className="quadros-folha-tela">
    <div className="quadros-nao-imprimir">
      {folha.bloqueada && <div className="quadros-aviso" role="alert">
        <strong>Folha bloqueada: falta código de peça.</strong>
        <ul>{folha.motivos.map(m => <li key={m}>{m}</li>)}</ul>
      </div>}
      <button className="quadros-primario" disabled={folha.bloqueada} onClick={() => window.print()}>Imprimir folha A4</button>
    </div>
    <article className="quadros-folha-a4">
      <h1>Checklist de montagem · Pedido {pedido.numero}</h1>
      <p>{pedido.cliente} · {pedido.obra} · {pedido.destino}</p>
      <p>{pedido.variante.casaMaquinas ? 'MR' : 'MRL'} · {pedido.variante.tensao} V · {pedido.variante.potenciaKw} kW · revisão {pedido.revisao}</p>
      <table>
        <thead><tr><th>Feito</th><th>Tag</th><th>Descrição</th><th>Endereço</th><th>Código</th><th>Observação</th></tr></thead>
        <tbody>{folha.linhas.map(l => <tr key={l.tag}>
          <td>{l.feito ? '☑' : '☐'}</td><td>{l.tag}</td><td>{l.descricao}</td><td>{l.endereco}</td><td>{l.codigoPeca}</td><td>{l.observacao}</td></tr>)}</tbody>
      </table>
      {pedido.observacaoGeral && <p><strong>Observação geral:</strong> {pedido.observacaoGeral}</p>}
      <h2>Autotuning em obra</h2><p>{folha.autotuning}</p>
      <h2>Procedimentos</h2><p>{folha.procedimentos}</p>
      <div className="quadros-assinaturas">
        <label>Montado por<input value={montadoPor} onChange={e => setMontadoPor(e.target.value)} /></label>
        <label>Conferido por<input value={conferidoPor} onChange={e => setConferidoPor(e.target.value)} /></label>
        <label>Data<input value={data} onChange={e => setData(e.target.value)} placeholder="dd/mm/aaaa" /></label>
      </div>
    </article>
  </div>
}
