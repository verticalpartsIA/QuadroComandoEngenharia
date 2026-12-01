// Conexões por obra: a pessoa escolhe a obra e marca cada ligação montada, com observações.
// O ✓ é "montado nesta obra", não aprovação de engenharia. Nenhum dado de ligação está no código: tudo vem do banco.
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useAuthStore } from '../../store/authStore'
import { criarObra, lerObra, listarObras, type Bloco, type Modelo, type Obra } from '../../lib/conexoes/dados.ts'
import { filtrar, indicadores } from '../../lib/conexoes/regras.ts'
import { situacaoDe } from '../../lib/conexoes/salvamento.ts'
import { PAPEIS_PRODUCAO } from '../producao/Guarda'
import BlocoTabela from './BlocoTabela'
import Indicadores from './Indicadores'
import { ClienteConexoes, salvamentoDe, usePendentes, useSalvamento } from './useSalvamento'
import './conexoes.css'

const AVISO = '✓ significa montado nesta obra. Não é aprovação de engenharia.'
/** Quanto a troca de obra espera a gravação antes de perguntar. */
const ESPERA_NA_TROCA_MS = 8000
// Voltar à tela dispara "focus" e "visibilitychange" quase juntos.
const JANELA_DE_RELEITURA_MS = 2000

export default function Conexoes() {
  const papel = useAuthStore((s) => s.role)
  const usuario = useAuthStore((s) => s.user_id)
  const cliente = useContext(ClienteConexoes)
  if (!papel || !PAPEIS_PRODUCAO.includes(papel)) return <Navigate to="/assets" replace />
  if (!cliente || !usuario) return <p role="alert" className="p-4">Acesso não configurado.</p>
  return <Pagina cliente={cliente} usuario={usuario} />
}

/** Chama `voltou` quando a página volta a ficar visível ou a janela recebe o foco. */
function useAoVoltar(voltou: () => void) {
  useEffect(() => {
    let ultima = Date.now()
    const conferir = () => {
      if (document.visibilityState === 'hidden' || Date.now() - ultima < JANELA_DE_RELEITURA_MS) return
      ultima = Date.now()
      voltou()
    }
    document.addEventListener('visibilitychange', conferir)
    window.addEventListener('focus', conferir)
    return () => {
      document.removeEventListener('visibilitychange', conferir)
      window.removeEventListener('focus', conferir)
    }
  }, [voltou])
}

function Pagina({ cliente, usuario }: { cliente: SupabaseClient; usuario: string }) {
  const [params, setParams] = useSearchParams()
  const pedida = Number(params.get('obra'))
  const obraId = Number.isInteger(pedida) && pedida > 0 ? pedida : null
  const [obras, setObras] = useState<Obra[] | null>(null)
  const [erroObras, setErroObras] = useState(false)
  const [criando, setCriando] = useState(false)
  const [trocando, setTrocando] = useState(false)
  const pendentes = usePendentes(usuario).filter((p) => p.obraId !== obraId)

  const pedido = useRef(0)
  const lerObras = useCallback(() => {
    const este = ++pedido.current
    listarObras(cliente).then(
      (lidas) => {
        if (este !== pedido.current) return
        setObras(lidas)
        setErroObras(false)
      },
      () => este === pedido.current && setErroObras(true),
    )
  }, [cliente])
  useEffect(lerObras, [lerObras])
  useAoVoltar(lerObras)

  /** Antes de sair de uma obra, grava o que falta; se não der, pergunta. */
  async function trocar(nova: number | null) {
    const atual = obraId === null ? undefined : salvamentoDe(usuario, obraId)
    if (atual?.haPendente()) {
      setTrocando(true)
      await Promise.race([atual.gravarTudo(), new Promise((ok) => setTimeout(ok, ESPERA_NA_TROCA_MS))])
      setTrocando(false)
      if (
        atual.haPendente() &&
        !window.confirm(
          'Há alteração não salva nesta obra. Trocar mesmo assim?\n\n' +
            'Ela continua guardada nesta aba, sem estar salva. Fechar a aba ou entrar com outra conta a descarta.',
        )
      )
        return false
    }
    setParams(nova === null ? {} : { obra: String(nova) })
    return true
  }

  return (
    <div className="cx">
      <div className="cx-barra-obra">
        <label>
          Obra
          <select
            value={obraId ?? ''}
            disabled={!obras || trocando}
            onChange={(e) => void trocar(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">Escolha a obra…</option>
            {obras?.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome}
                {o.encerrada ? ' (encerrada)' : ''}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="cx-botao" disabled={trocando} onClick={() => setCriando(true)}>
          + Nova obra
        </button>
        {trocando && <span role="status">Salvando antes de trocar…</span>}
        {!obras && !erroObras && <span role="status">Carregando…</span>}
      </div>

      {erroObras && (
        <div role="alert" className="cx-aviso-erro">
          Não foi possível ler a lista de obras.{' '}
          <button type="button" onClick={lerObras}>Tentar de novo</button>
        </div>
      )}
      {pendentes.map((p) => (
        <div key={p.obraId} role="alert" className="cx-aviso-erro">
          Há alteração não salva na obra {p.nome || `nº ${p.obraId}`}.{' '}
          <button type="button" onClick={() => void trocar(p.obraId)}>Abrir essa obra</button>
        </div>
      ))}

      {criando && (
        <NovaObra
          cliente={cliente}
          fechar={() => setCriando(false)}
          relerLista={lerObras}
          criada={async (id) => {
            setCriando(false)
            lerObras()
            await trocar(id)
          }}
        />
      )}

      {obraId === null ? (
        <p className="cx-explicacao">
          Escolha a obra do quadro, ou crie uma nova. Cada obra tem a própria lista de conexões. Sem obra escolhida,
          nada se marca.
        </p>
      ) : (
        <ObraAberta key={obraId} cliente={cliente} usuario={usuario} obraId={obraId} />
      )}
    </div>
  )
}

const ERROS_DE_CRIACAO = {
  nome_repetido: 'Já existe uma obra com esse nome. Veja a lista de obras.',
  sem_modelo: 'Ainda não há modelo de conexões carregado.',
  falhou: 'Não foi possível criar a obra. Confira a lista de obras antes de tentar de novo.',
}

function NovaObra({
  cliente, fechar, relerLista, criada,
}: {
  cliente: SupabaseClient
  fechar: () => void
  relerLista: () => void
  criada: (id: number) => void
}) {
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')

  async function criar(evento: React.FormEvent) {
    evento.preventDefault()
    if (enviando) return
    if (!nome.trim()) return setErro('Informe o nome da obra.')
    setEnviando(true)
    setErro('')
    const resposta = await criarObra(cliente, nome.trim(), descricao.trim())
    setEnviando(false)
    if ('id' in resposta) return criada(resposta.id)
    setErro(ERROS_DE_CRIACAO[resposta.erro])
    // a resposta pode ter se perdido depois de a obra ser criada
    relerLista()
  }

  return (
    <form className="cx-nova" onSubmit={criar}>
      <label>
        Nome da obra (obrigatório)
        <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} />
      </label>
      <label>
        Descrição
        <input value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      </label>
      <div className="cx-acoes">
        <button type="submit" className="cx-botao" disabled={enviando}>
          {enviando ? 'Criando…' : 'Criar obra'}
        </button>
        <button type="button" className="cx-botao cx-botao-secundario" disabled={enviando} onClick={fechar}>
          Cancelar
        </button>
      </div>
      {erro && <p role="alert" className="cx-erro">{erro}</p>}
    </form>
  )
}

interface DadosDaObra {
  obra: Obra
  modelo: Modelo
  blocos: Bloco[]
  lidoEm: Date
}

const hora = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

function ObraAberta({ cliente, usuario, obraId }: { cliente: SupabaseClient; usuario: string; obraId: number }) {
  const { salvamento, estados, nomear } = useSalvamento(cliente, usuario, obraId)
  const [dados, setDados] = useState<DadosDaObra | null>(null)
  const [falhaLeitura, setFalhaLeitura] = useState(false)
  const [busca, setBusca] = useState('')
  const [aba, setAba] = useState<number | 'todos'>('todos')
  const [fechados, setFechados] = useState<ReadonlySet<number>>(new Set())

  const pedido = useRef(0)
  const ler = useCallback(() => {
    const este = ++pedido.current
    const lidoEm = new Date()
    lerObra(cliente, obraId).then(
      ({ linhas, ...resto }) => {
        // as linhas podem entrar mesmo de uma resposta atrasada: a versão decide
        salvamento.receber(linhas)
        if (este !== pedido.current) return
        setDados({ ...resto, lidoEm })
        setFalhaLeitura(false)
      },
      () => este === pedido.current && setFalhaLeitura(true),
    )
  }, [cliente, obraId, salvamento])
  useEffect(ler, [ler])
  useAoVoltar(ler)

  const nome = dados?.obra.nome
  useEffect(() => {
    if (nome) nomear(nome)
  })

  const tentarDeNovo = useCallback(
    (id: number) => {
      salvamento.tentarDeNovo(id)
      ler()
    },
    [salvamento, ler],
  )

  // mesma ordem da leitura: bloco, ordem e id
  const todos = useMemo(
    () =>
      [...estados.values()].sort(
        (a, b) => a.banco.bloco - b.banco.bloco || a.banco.ordem - b.banco.ordem || a.banco.id - b.banco.id,
      ),
    [estados],
  )

  if (!dados)
    return falhaLeitura ? (
      <div role="alert" className="cx-aviso-erro">
        Não foi possível abrir a obra. <button type="button" onClick={ler}>Tentar de novo</button>
      </div>
    ) : (
      <p role="status" className="cx-explicacao">Carregando…</p>
    )

  const { obra, modelo, blocos } = dados
  const linhas = todos.map((e) => e.banco)
  const visiveis = new Set(filtrar(linhas, aba, busca).map((l) => l.id))
  const comProblema = todos.filter((e) => ['falhou', 'conflito'].includes(situacaoDe(e)))
  const abaDe = (numero: number | 'todos') => {
    const n = indicadores(numero === 'todos' ? linhas : linhas.filter((l) => l.bloco === numero))
    return (
      <button
        key={numero}
        type="button"
        className="cx-aba"
        aria-pressed={aba === numero}
        onClick={() => setAba(numero)}
      >
        {numero === 'todos' ? '📋 Todos' : `B${numero}`}{' '}
        <span className="cx-contagem">{n.concluidos}/{n.total}</span>
      </button>
    )
  }

  function mostrarProblema() {
    const primeiro = comProblema[0]
    if (!primeiro) return
    setBusca('')
    setAba('todos')
    setFechados(new Set())
    requestAnimationFrame(() =>
      document.getElementById(`cx-linha-${primeiro.banco.id}`)?.scrollIntoView({ block: 'center' }),
    )
  }

  return (
    <>
      {falhaLeitura && (
        <div role="alert" className="cx-aviso-erro">
          Não foi possível atualizar. Esta tela mostra o que foi lido às {hora(dados.lidoEm)}.{' '}
          <button type="button" onClick={ler}>Tentar de novo</button>
        </div>
      )}

      <header className="cx-cabecalho">
        <h1>{modelo.titulo}</h1>
        {modelo.subtitulo && <p>{modelo.subtitulo}</p>}
        {modelo.rodape && <p className="cx-rodape">{modelo.rodape}</p>}
      </header>

      <div className="cx-obra">
        <strong>Obra: {obra.nome}</strong>
        {obra.descricao && <span>{obra.descricao}</span>}
        {obra.encerrada && <span role="status" className="cx-encerrada">Obra encerrada: só leitura.</span>}
      </div>

      <Indicadores linhas={linhas} />

      <div className="cx-ferramentas">
        <input
          type="search"
          aria-label="Buscar"
          placeholder="🔍 Buscar por tag, componente, borne..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <button type="button" className="cx-botao" onClick={() => setFechados(new Set())}>
          📂 Expandir todos
        </button>
        <button type="button" className="cx-botao" onClick={() => setFechados(new Set(blocos.map((b) => b.numero)))}>
          📁 Recolher
        </button>
      </div>

      <div className="cx-abas" role="group" aria-label="Blocos">
        {abaDe('todos')}
        {blocos.map((b) => abaDe(b.numero))}
      </div>

      {visiveis.size === 0 && <p className="cx-explicacao">Nenhuma linha encontrada.</p>}
      {blocos.map((bloco) => {
        const doBloco = todos.filter((e) => e.banco.bloco === bloco.numero)
        const aVista = doBloco.filter((e) => visiveis.has(e.banco.id))
        if (!aVista.length) return null
        return (
          <BlocoTabela
            key={bloco.id}
            bloco={bloco}
            todas={doBloco}
            visiveis={aVista}
            aberto={!fechados.has(bloco.numero)}
            alternar={() => {
              const novos = new Set(fechados)
              if (!novos.delete(bloco.numero)) novos.add(bloco.numero)
              setFechados(novos)
            }}
            somenteLeitura={obra.encerrada}
            salvamento={salvamento}
            tentarDeNovo={tentarDeNovo}
          />
        )
      })}

      {/* sempre à vista, junto da tabela, mesmo com filtro ou bloco recolhido escondendo a linha com problema */}
      <div className="cx-aviso-fixo">
        <p>{AVISO}</p>
        {comProblema.length > 0 && (
          <p role="alert" className="cx-erro">
            Não salvou em {comProblema.length === 1 ? '1 linha' : `${comProblema.length} linhas`}:{' '}
            {comProblema.slice(0, 5).map((e) => e.banco.tag).join(', ')}
            {comProblema.length > 5 ? '…' : ''}{' '}
            <button type="button" onClick={mostrarProblema}>Mostrar</button>
          </p>
        )}
      </div>
    </>
  )
}
