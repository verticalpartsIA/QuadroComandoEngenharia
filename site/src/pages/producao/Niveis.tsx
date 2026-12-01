import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { acharBornes } from '../../lib/quadro/busca.ts'
import { contagemDoNivel } from '../../lib/quadro/pontos.ts'
import { NIVEIS, type Borne } from '../../lib/quadro/tipos.ts'
import { ENTRADA, ROTULO } from '../acesso/comum'
import { BOTAO_PRINCIPAL, nomeBorne, useVisao } from './Guarda'

export default function Niveis() {
  const { quadro, admin } = useVisao()
  const navigate = useNavigate()
  const [texto, setTexto] = useState('')
  const [achados, setAchados] = useState<Borne[] | null>(null)

  function procurar(e: FormEvent) {
    e.preventDefault()
    if (!texto.trim()) return setAchados(null)
    const lista = acharBornes(texto, quadro.componentes, quadro.bornes)
    if (lista.length === 1) navigate(`/producao/borne/${lista[0].id}`)
    else setAchados(lista)
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Onde liga cada borne</h1>

      <form onSubmit={procurar} className="flex flex-wrap items-end gap-2">
        <label className={`${ROTULO} flex-1 min-w-0`}>
          Procurar borne (componente e marcação)
          <input
            className={ENTRADA}
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value)
              setAchados(null)
            }}
            placeholder="Ex.: KM1 13"
            autoCapitalize="characters"
            autoComplete="off"
          />
        </label>
        <button className={BOTAO_PRINCIPAL}>Procurar</button>
      </form>

      {achados?.length === 0 && (
        <p role="status" className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-slate-800">
          Borne não encontrado.
        </p>
      )}
      {achados && achados.length > 1 && (
        <section aria-label="Resultados da busca" className="space-y-2">
          <p className="text-slate-700">{achados.length} bornes encontrados. Escolha um:</p>
          <ul className="space-y-2">
            {achados.map((b) => {
              const componente = quadro.componentes.find((c) => c.id === b.componente_id)
              return (
                <li key={b.id}>
                  <Link
                    to={`/producao/borne/${b.id}`}
                    className="block p-3 rounded-lg border border-slate-200 bg-white hover:border-blue-950"
                  >
                    <span className="font-mono font-bold text-blue-950">
                      {nomeBorne(b.id, quadro.bornes, quadro.componentes)}
                    </span>{' '}
                    <span className="text-sm text-slate-600">{componente?.nome}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section aria-label="Níveis do quadro">
        <h2 className="font-semibold text-slate-900 mb-2">Níveis do quadro</h2>
        <ol className="space-y-2">
          {NIVEIS.map((n) => {
            const contagem = contagemDoNivel(
              quadro.componentes.filter((c) => c.niveis.includes(n.numero)).length,
              // fora do administrador, aqui só há recortes publicados
              quadro.recortes.filter((r) => r.nivel === n.numero).length,
            )
            const conteudo = (
              <>
                <span className="inline-flex shrink-0 items-center justify-center w-8 h-8 rounded-md bg-blue-950 text-yellow-400 font-mono font-bold">
                  {n.numero}
                </span>
                <span className="flex-1 min-w-0 font-medium">{n.titulo}</span>
                <span className="text-xs text-slate-600 shrink-0">
                  {contagem ?? 'em preparação'}
                </span>
              </>
            )
            return (
              <li key={n.numero}>
                {/* o administrador entra também no nível vazio, para criar nele o primeiro recorte */}
                {contagem || admin ? (
                  <Link
                    to={`/producao/nivel/${n.numero}`}
                    className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 bg-white text-slate-900 hover:border-blue-950"
                  >
                    {conteudo}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 p-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-500">
                    {conteudo}
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      </section>
    </div>
  )
}
