import { useState } from 'react'
import { useQuadro } from '../app.tsx'
import { avisos, exportarRevisao, promoverRevisao } from '../aprendizado.ts'
import { acharRevisao } from '../catalogo.ts'
import { pedidoGravado } from '../store.ts'
import { marcarItem, observar, progresso } from '../pedido.ts'
import type { Pedido } from '../tipos.ts'

export function Checklist({ pedido: inicial }: { pedido: Pedido }) {
  const { catalogo, store } = useQuadro()
  const [pedido, setPedido] = useState(() => pedidoGravado(store, inicial))
  const [erro, setErro] = useState('')
  const [proposta, setProposta] = useState('')
  const [, atualizar] = useState(0)
  const revisao = acharRevisao(catalogo, pedido.variante, pedido.revisao)

  function aplicar(novo: Pedido) {
    try {
      store.salvar(novo)
      setPedido(novo)
      setErro('')
    } catch (falha) {
      setErro((falha as Error).message)
    }
  }

  function anotar(itemId: string | null, texto: string) {
    const atual = itemId === null ? pedido.observacaoGeral : pedido.itens.find(i => i.itemId === itemId)?.observacao ?? ''
    const limpo = texto.trim()
    if (limpo === atual) return
    aplicar(observar(pedido, itemId, limpo))
    if (limpo) {
      try {
        store.registrar({ id: `obs-${crypto.randomUUID()}`, pedidoId: pedido.id, itemId, texto: limpo, em: new Date().toISOString() })
        atualizar(n => n + 1)
      } catch (falha) {
        setErro((falha as Error).message)
      }
    }
  }

  const { feitos, total } = progresso(pedido)
  const blocos = [...new Set(revisao.itens.filter(i => !i.soEtiqueta).map(i => i.bloco))]
  const alertas = avisos(store.observacoes()).map(a => ({ ...a, tag: revisao.itens.find(i => i.id === a.itemId)?.tag })).filter(a => a.tag)

  return <div className="quadros-checklist">
    <p><strong>{feitos} de {total}</strong> itens feitos</p>
    {erro && <p className="quadros-erro" role="alert">{erro}</p>}
    {blocos.map(bloco => <section key={bloco} className="quadros-cartao">
      <h2>{bloco}</h2>
      <ul className="quadros-itens">
        {revisao.itens.filter(i => i.bloco === bloco).map(item => {
          const doPedido = pedido.itens.find(i => i.itemId === item.id)
          return <li key={item.id}>
            <label className="quadros-marca"><input type="checkbox" checked={doPedido?.feito ?? false}
              onChange={e => aplicar(marcarItem(pedido, item.id, e.target.checked))} />
              <span><strong>{item.tag}</strong> {item.descricao}{item.endereco && <span className="muted"> · {item.endereco}</span>}</span></label>
            <input className="quadros-obs" aria-label={`Observação de ${item.tag}`} placeholder="Observação"
              defaultValue={doPedido?.observacao ?? ''} onBlur={e => anotar(item.id, e.target.value)} />
          </li>
        })}
      </ul>
    </section>)}
    <section className="quadros-cartao">
      <h2>Observação geral do pedido</h2>
      <textarea aria-label="Observação geral" rows={3} defaultValue={pedido.observacaoGeral} onBlur={e => anotar(null, e.target.value)} />
    </section>
    {alertas.length > 0 && <section className="quadros-aviso" aria-label="A bancada anotou">
      <h2>A bancada anotou</h2>
      <ul>{alertas.map(a => <li key={a.itemId}>{a.tag}: {a.total} observações. Vale rever a lista de peças.</li>)}</ul>
      <button className="quadros-primario" onClick={() => setProposta(exportarRevisao(promoverRevisao(revisao, [])))}>Propor nova revisão</button>
      {proposta && <>
        <p>Rascunho da revisão {revisao.revisao + 1}. Ajuste os itens e leve ao repositório; os pedidos já criados continuam na revisão {pedido.revisao}.</p>
        <textarea readOnly rows={8} value={proposta} aria-label="Rascunho da nova revisão" />
      </>}
    </section>}
  </div>
}
