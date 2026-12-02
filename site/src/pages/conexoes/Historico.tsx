// Histórico de uma linha, só para o administrador (para os outros o banco devolve a lista vazia).
import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { lerHistorico, type Evento, type Linha } from '../../lib/conexoes/dados.ts'
import { mudancasDe } from '../../lib/conexoes/regras.ts'

export const dataHora = (d: Date) => d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

const ORIGENS = { tela: 'tela', ia_chat: 'IA pelo chat', banco: 'banco de dados' }

interface Props {
  cliente: SupabaseClient
  linha: Linha
  fechar: () => void
}

/** Quem usa deve dar `key` na linha: a lista de uma não aparece em outra. */
export default function Historico({ cliente, linha, fechar }: Props) {
  const janela = useRef<HTMLDialogElement>(null)
  const [eventos, setEventos] = useState<Evento[] | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    const d = janela.current!
    d.showModal()
    return () => d.close()
  }, [])

  // a versão na lista: se a linha mudar com a janela aberta, o histórico é lido de novo
  useEffect(() => {
    let vale = true
    setFalhou(false)
    lerHistorico(cliente, linha.id).then(
      (lidos) => vale && setEventos(lidos),
      () => vale && setFalhou(true),
    )
    return () => {
      vale = false
    }
  }, [cliente, linha.id, linha.versao, tentativa])

  return (
    <dialog
      ref={janela}
      className="cx-historico"
      aria-label={`Histórico da linha ${linha.tag}`}
      // o aviso de fechamento chega atrasado: se a janela foi reaberta nesse meio tempo, não vale
      onClose={() => !janela.current?.open && fechar()}
    >
      <div className="cx-historico-topo">
        <h2>Histórico da linha {linha.tag}</h2>
        <button type="button" className="cx-botao cx-botao-secundario" onClick={fechar}>Fechar</button>
      </div>
      {falhou && (
        <div role="alert" className="cx-aviso-erro">
          Não foi possível ler o histórico{eventos ? '; a lista abaixo pode estar desatualizada' : ''}.{' '}
          <button type="button" onClick={() => setTentativa(tentativa + 1)}>Tentar de novo</button>
        </div>
      )}
      {!eventos && !falhou && <p role="status">Carregando…</p>}
      {eventos?.length === 0 && <p>Nenhuma mudança registrada nesta linha.</p>}
      <ol>
        {eventos?.map((evento) => (
          <li key={evento.id}>
            <div className="cx-meta">
              <strong>{dataHora(new Date(evento.quando))}</strong>
              {' · '}
              {evento.origem === 'ia_chat' ? 'aprovado por ' : ''}
              {evento.quem_nome || 'nome não registrado'}
              {' · origem: '}
              {ORIGENS[evento.origem] ?? evento.origem}
            </div>
            <ul>
              {mudancasDe(evento.antes, evento.depois).map((m) => (
                <li key={m.campo}>
                  <strong>{m.campo}:</strong> <span className="cx-valor-antes">{m.antes}</span> →{' '}
                  <span className="cx-valor-depois">{m.depois}</span>
                </li>
              ))}
            </ul>
            {evento.motivo && <div className="cx-motivo">Motivo: {evento.motivo}</div>}
          </li>
        ))}
      </ol>
    </dialog>
  )
}
