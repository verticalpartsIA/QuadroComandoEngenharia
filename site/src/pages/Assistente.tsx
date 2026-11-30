import { useState, type FormEvent } from 'react'
import { doEquipamento, type Ficha, type Resultado } from '../lib/codigo.ts'
import { buscarPorCodigo } from '../lib/fichas.ts'
import { supabase } from '../auth/cliente'
import { BOTAO, ENTRADA, Erro, ROTULO } from './acesso/comum'

export default function Assistente() {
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
    <div className="p-4 max-w-4xl mx-auto w-full">
      <h1 className="text-2xl font-bold text-slate-900 mb-3">Dúvidas sobre o quadro</h1>
      <p className="my-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-slate-800">Em caso de risco, pare o serviço e fale com o responsável técnico.</p>
      <form className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 break-words mb-4" onSubmit={buscar}>
        <label className={ROTULO}>
          Escreva sua dúvida
          <input className={ENTRADA} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={500} required />
        </label>
        <button className={BOTAO} disabled={buscando || !texto.trim()}>{buscando ? 'Buscando…' : 'Buscar'}</button>
      </form>
      <div aria-live="polite">
        <Erro texto={falha ? 'Não foi possível buscar. Tente novamente.' : ''} />
        {/* a chave reinicia a escolha de equipamento a cada nova busca */}
        {resultado && <Resposta key={JSON.stringify(resultado)} resultado={resultado} />}
      </div>
    </div>
  )
}

const PRINCIPAL = 'px-4 py-2 rounded-lg bg-blue-950 text-white font-semibold'
const SECUNDARIO = 'px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium'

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
        <div className="flex flex-wrap items-end gap-2 mb-3">
          {equipamentos.map((nome) => (
            <button
              key={nome}
              className={nome === equipamento ? PRINCIPAL : SECUNDARIO}
              aria-pressed={nome === equipamento}
              onClick={() => setEquipamento(nome)}
            >
              {nome}
            </button>
          ))}
        </div>
        {equipamento && <Fichas {...doEquipamento(r.codigos, r.fichas, equipamento)} />}
      </>
    )
  }
  return <Fichas fichas={r.fichas} faltando={r.faltando} />
}

function Fichas({ fichas, faltando }: { fichas: Ficha[]; faltando: string[] }) {
  return (
    <>
      {fichas.map((f) => <Cartao key={f.id} ficha={f} />)}
      {faltando.length > 0 && <p>Ainda não há resposta aprovada para: {faltando.join(', ')}.</p>}
    </>
  )
}

function Cartao({ ficha: f }: { ficha: Ficha }) {
  return (
    <article className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 break-words mb-4">
      <p className="text-sm text-slate-600">{f.equipamento}{f.codigo && ` · ${f.codigo}`}</p>
      <h2 className="font-semibold text-slate-900">{f.titulo}</h2>
      <p className="whitespace-pre-wrap">{f.resposta}</p>
    </article>
  )
}
