import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth'
import type { Ficha, Resultado } from '../lib/codigo'
import { buscarPorCodigo } from '../lib/fichas'
import { supabase } from '../lib/supabase'

export function Assistente() {
  const { cadastro } = useAuth()
  const [texto, setTexto] = useState('')
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [falha, setFalha] = useState(false)

  async function buscar(e: FormEvent) {
    e.preventDefault()
    setBuscando(true)
    setFalha(false)
    setResultado(null)
    try {
      setResultado(await buscarPorCodigo(supabase!, texto))
    } catch {
      setFalha(true)
    }
    setBuscando(false)
  }

  return (
    <section>
      <h1>Dúvidas sobre o quadro</h1>
      <p className="nota">Olá, {cadastro?.full_name}.</p>
      <p className="aviso">Em caso de risco, pare o serviço e fale com o responsável técnico.</p>
      <form className="cartao larga" onSubmit={buscar}>
        <label>
          Escreva sua dúvida
          <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={500} required />
        </label>
        <button disabled={buscando || !texto.trim()}>{buscando ? 'Buscando…' : 'Buscar'}</button>
      </form>
      <div aria-live="polite">
        {falha && <p className="erro">Não foi possível buscar. Tente novamente.</p>}
        {/* a chave reinicia a escolha de equipamento a cada nova busca */}
        {resultado && <Resposta key={JSON.stringify(resultado)} resultado={resultado} />}
      </div>
    </section>
  )
}

function Resposta({ resultado: r }: { resultado: Resultado }) {
  const [equipamento, setEquipamento] = useState('')

  if (r.tipo === 'sem_codigo') return <p>Por enquanto a busca funciona pelo código de erro. Exemplo: erro 39.</p>
  if (r.tipo === 'nao_encontrado')
    return (
      <p>
        Ainda não há resposta aprovada para esse código. O envio da dúvida à equipe ainda não está disponível.
      </p>
    )
  if (r.tipo === 'qual_equipamento') {
    const equipamentos = [...new Set(r.fichas.map((f) => f.equipamento))]
    return (
      <>
        <p>Esse código aparece em mais de um equipamento. Qual é o seu?</p>
        <div className="acoes">
          {equipamentos.map((nome) => (
            <button
              key={nome}
              className={nome === equipamento ? '' : 'secundario'}
              aria-pressed={nome === equipamento}
              onClick={() => setEquipamento(nome)}
            >
              {nome}
            </button>
          ))}
        </div>
        {r.fichas.filter((f) => f.equipamento === equipamento).map((f) => <Cartao key={f.id} ficha={f} />)}
      </>
    )
  }
  return (
    <>
      {r.fichas.map((f) => <Cartao key={f.id} ficha={f} />)}
      {r.faltando.length > 0 && <p>Ainda não há resposta aprovada para: {r.faltando.join(', ')}.</p>}
    </>
  )
}

function Cartao({ ficha: f }: { ficha: Ficha }) {
  return (
    <article className="cartao larga">
      <p className="nota">{f.equipamento}{f.codigo && ` · ${f.codigo}`}</p>
      <h2>{f.titulo}</h2>
      <p className="resposta">{f.resposta}</p>
    </article>
  )
}
