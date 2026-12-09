import { useState } from 'react'
import { useQuadro } from '../app.tsx'
import { atualizarRevisao, revisaoMaisNova } from '../pedido.ts'
import type { Atualizacao } from '../pedido.ts'
import type { Pedido } from '../tipos.ts'

/** Aviso no topo do pedido quando o catálogo tem revisão mais nova; o botão leva o pedido para ela. */
export function AtualizarCatalogo({ pedido, onAtualizado }: { pedido: Pedido; onAtualizado: (p: Pedido) => void }) {
  const { catalogo, store } = useQuadro()
  const [previa, setPrevia] = useState<Atualizacao | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const nova = revisaoMaisNova(pedido, catalogo)
  if (nova === null) return null

  const preparar = () => {
    try {
      // O pedido aberto pode estar atrás do gravado (checklist e etiquetas gravam direto no armazém).
      setPrevia(atualizarRevisao(store.listar().find(p => p.id === pedido.id) ?? pedido, catalogo))
      setErro(null)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível atualizar o pedido.')
    }
  }
  const confirmar = () => {
    if (!previa) return
    try {
      store.salvar(previa.pedido)
      onAtualizado(previa.pedido)
      setPrevia(null)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível gravar o pedido.')
    }
  }
  const perdem = previa?.saem.filter(s => s.feito || s.editada || s.observacao) ?? []

  return <div className="quadros-aviso quadros-atualizar" role="status">
    <p>Este pedido usa a revisão {pedido.revisao} do catálogo. A revisão {nova} é a mais nova.</p>
    {!previa && <button className="quadros-primario" onClick={preparar}>Atualizar para a revisão {nova}</button>}
    {previa && <>
      <p>Ao atualizar: {previa.mantidos} itens ficam como estão, {previa.entram} entram novos e {previa.saem.length} saem do pedido.</p>
      {previa.saem.length > 0 && <p>Saem: {previa.saem.map(s => s.tag).join(', ')}.</p>}
      {perdem.length > 0 && <p><strong>Perde o que foi feito em:</strong> {perdem.map(s => s.tag).join(', ')} (marcação, texto editado ou observação).</p>}
      <button className="quadros-primario" onClick={confirmar}>Confirmar atualização</button>{' '}
      <button onClick={() => setPrevia(null)}>Cancelar</button>
    </>}
    {erro && <p className="quadros-erro" role="alert">{erro}</p>}
  </div>
}
