import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuadro } from '../app.tsx'
import { MAXIMO_PARADAS, MINIMO_PARADAS, validarParadas } from '../pedido.ts'
import { blocosDe, editarEtiqueta, montarEtiquetas, removerEtiqueta, selecionar } from '../etiquetas.ts'
import { enviarZpl, escolherParaStatus, imprimirPlanoB, listarImpressoras, pedirStatus } from '../impressao.ts'
import { explicarStatus, lerStatusHS, medidaEtiqueta } from '../status-zebra.ts'
import type { Impressora } from '../impressao.ts'
import { acharRolo, zplConfigurarRolo } from '../rolos.ts'
import type { Rolo } from '../rolos.ts'
import type { Etiqueta, Pedido } from '../tipos.ts'
import { MINIMO_QUADRO_MM, cabosZpl, etiquetaQuadroZpl, etiquetaZpl, fiosZpl, paginasHtml, testeZpl, vaiNoRoloDeCabos } from '../zpl.ts'
import { gravarAjustes, lerAjustes, limparAjuste } from '../ajuste.ts'
import { LOCAIS, TAMANHOS_FILTRO, filtrar } from '../filtro.ts'
import type { Filtro } from '../filtro.ts'
import type { Ajuste } from '../ajuste.ts'

const TAMANHOS = { '150': acharRolo('quadro-150'), '100': acharRolo('quadro-100') } as const
type Tamanho = keyof typeof TAMANHOS | 'outro'
type Alvo = 'fios' | 'cabos' | 'quadro'

const NOME_ALVO: Record<Alvo, string> = { fios: 'fios, componentes e pinos (rolo 15 × 25 mm)', cabos: 'cabos PP (rolo 30 × 50 mm)', quadro: 'etiqueta do quadro' }
// Material por código (terminal, abraçadeira, metro de cabo) são centenas de etiquetas: só marcando o bloco.
const BLOCO_MATERIAL = 'material-sem-tag'

const TITULO_BLOCO: Record<string, string> = {
  quadro: 'Etiqueta do quadro',
  'comp-a-inversor': 'Componentes · N2-A inversor e PG',
  'comp-b-placas': 'Componentes · N2-B placas KCB-B4A e PCB-D1',
  'comp-c-liberacao-freio': 'Componentes · N2-C liberação de freio (ERB)',
  'comp-d-botoeira-inspecao': 'Botoeira de inspeção · 17 blocos WEG',
  'bandeiras-botoeira-inspecao': 'Botoeira de inspeção · bandeiras dos terminais (34)',
  'destinos-botoeira-inspecao': 'Botoeira de inspeção · bandeiras de destino (34)',
  'comp-e-h-disjuntores': 'Componentes · N2-E/H disjuntores e chave geral',
  'comp-f-contatores': 'Componentes · N2-F contatores (BY, FX, SW)',
  'comp-g-transformador': 'Componentes · N2-G transformador',
  'comp-j-tomada-e-luz': 'Componentes · N2-J tomada, luz e interfone',
  'comp-outros': 'Componentes · outros',
  'fios-1-pe': 'Fios 1 · PE (aterramento)',
  'fios-2-potencia': 'Fios 2 · potência',
  'fios-3-220vca': 'Fios 3 · 220 VCA',
  'fios-4-110vca-freio': 'Fios 4 · 110 VCA e freio',
  'fios-5-24vcc': 'Fios 5 · 24 VCC',
  'fios-6-botoeira': 'Fios 6 · botoeira',
  'fios-7-can-jumpers': 'Fios 7 · CAN e jumpers',
  'cabos-1-ultima-altura': '1 · Última altura (máquina)',
  'cabos-2-caixa-de-corrida': '2 · Caixa de corrida',
  'cabos-3-poco': '3 · Poço',
  'cabos-4-cabina': '4 · Cabina',
  // Blocos das revisões 5 e 6: pedidos que ainda não foram atualizados.
  'cabos-pavimento': 'Portas e botoeiras de pavimento',
  'cabos-fim-de-curso': 'Desaceleração e limites',
  'cabos-poco': 'Do quadro à caixa de inspeção do poço',
  'cabos-cabina': 'Topo da cabina (da caixa de inspeção do carro)',
  'cabos-caixa-poco': 'Da caixa de inspeção do poço aos dispositivos',
  'vias-maquina': 'Última altura · vias da máquina e do limitador',
  'vias-caixa-de-corrida': 'Caixa de corrida · vias dos micros',
  'vias-portas': 'Pavimentos · vias das portas',
  'vias-displays': 'Pavimentos · vias dos displays e botoeiras',
  'vias-manobra': 'Cabo de manobra · vias',
  'vias-cabina': 'Topo da cabina · vias',
  'conectores-poco': 'Caixa de inspeção do poço · pinos dos conectores',
  'material-sem-tag': 'VPMP · material por código (nem sempre se imprime)'
}

function MarcaBloco({ titulo, ligadas, total, onChange }: { titulo: string; ligadas: number; total: number; onChange: (ligar: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (ref.current) ref.current.indeterminate = ligadas > 0 && ligadas < total }, [ligadas, total])
  return <label className="quadros-marca"><input ref={ref} type="checkbox" checked={ligadas === total} onChange={e => onChange(e.target.checked)} /> {titulo} ({ligadas}/{total})</label>
}

export function Etiquetas({ pedido: aberto }: { pedido: Pedido }) {
  const { catalogo, store } = useQuadro()
  const [pedido, setPedido] = useState<Pedido>(() => store.listar().find(p => p.id === aberto.id) ?? aberto)
  const todas = useMemo(() => montarEtiquetas(pedido, catalogo), [pedido, catalogo])
  const daLinha = useMemo(() => todas.filter(e => e.familia !== 'quadro'), [todas])
  // Tudo começa desmarcado para não gastar rolo à toa, inclusive o que surgir ao informar as paradas.
  const [selecionadas, setSelecionadas] = useState<Set<string>>(() => new Set())
  const [paradas, setParadas] = useState(String(pedido.paradas ?? ''))
  const [erroParadas, setErroParadas] = useState<string | null>(null)
  const [tamanho, setTamanho] = useState<Tamanho>('150')
  const [ajustes, setAjustes] = useState(lerAjustes)
  const [status, setStatus] = useState<{ linhas: string[]; bruto: string } | null>(null)
  const [outro, setOutro] = useState({ larguraMm: 100, alturaMm: 100 })
  const [impressoras, setImpressoras] = useState<Impressora[]>([])
  const [impressora, setImpressora] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  // Em qual cartão aparece a mensagem: no do último botão apertado.
  const [onde, setOnde] = useState<Alvo | 'impressora'>('impressora')
  const [aviso, setAviso] = useState<string | null>(null)
  const [editando, setEditando] = useState<{ itemId: string; texto: string; nota: string } | null>(null)

  const [filtro, setFiltro] = useState<Filtro>({ tamanho: 'todos', local: 'todos' })
  // Só o que está no filtro aparece, é marcado e sai na impressora.
  const visiveis = filtrar(daLinha, filtro)
  const marcadas = visiveis.filter(e => selecionadas.has(e.id))
  const marcadasForaDoFiltro = daLinha.filter(e => selecionadas.has(e.id)).length - marcadas.length
  const marcadasCabos = marcadas.filter(vaiNoRoloDeCabos)
  const marcadasFios = marcadas.filter(e => !vaiNoRoloDeCabos(e))
  const medida = tamanho === 'outro' ? outro : TAMANHOS[tamanho]
  const excedem = marcadas.filter(e => etiquetaZpl(e, 0).excede)
  const pendentes = marcadas.filter(e => e.pendente)
  const blocos = blocosDe(visiveis)
  const mostraQuadro = filtro.tamanho === 'todos' && (filtro.local === 'todos' || filtro.local === 'quadro')

  const alternar = (ids: string[], ligar: boolean) => setSelecionadas(atual => {
    const novo = new Set(atual)
    for (const id of ids) ligar ? novo.add(id) : novo.delete(id)
    return novo
  })
  const gravar = (novo: Pedido, itemId: string, nota: string, o: string) => {
    store.salvar(novo)
    if (nota.trim()) store.registrar({ id: `obs-${crypto.randomUUID()}`, pedidoId: novo.id, itemId, texto: `${o}: ${nota.trim()}`, em: new Date().toISOString() })
    setPedido(novo)
  }
  const salvarEdicao = () => {
    if (!editando) return
    const linhas = editando.texto.split('\n').map(l => l.trim()).filter(Boolean)
    if (!linhas.length) { setErro('A etiqueta precisa de pelo menos uma linha de texto.'); return }
    setErro(null)
    gravar(editarEtiqueta(pedido, editando.itemId, linhas), editando.itemId, editando.nota, 'Etiqueta editada')
    setEditando(null)
  }
  const salvarParadas = () => {
    try {
      const novo = { ...pedido, paradas: validarParadas(Number(paradas)) }
      store.salvar(novo); setPedido(novo); setErroParadas(null)
    } catch (e) { setErroParadas(e instanceof Error ? e.message : String(e)) }
  }
  const remover = (e: Etiqueta) => gravar(removerEtiqueta(pedido, e.itemId), e.itemId, 'etiqueta removida da impressão', 'Removida')

  const quadro = todas.find(e => e.familia === 'quadro')
  const zplQuadro = () => etiquetaQuadroZpl({ numero: pedido.numero, cliente: pedido.cliente, obra: pedido.obra, destino: pedido.destino, tensao: pedido.variante.tensao, potenciaKw: pedido.variante.potenciaKw, paradas: pedido.paradas }, medida)
  // Componentes (30 × 50 mm), fios (15 × 25 mm) e quadro usam rolos diferentes: cada um é um trabalho de impressão.
  const zplDe = (alvo: Alvo) => alvo === 'cabos' ? cabosZpl(marcadasCabos, ajustes.cabos) : alvo === 'fios' ? fiosZpl(marcadasFios, ajustes.fios) : zplQuadro()

  async function detectar() {
    setErro(null); setAviso(null); setOnde('impressora')
    try {
      const lista = await listarImpressoras()
      setImpressoras(lista)
      setImpressora(lista[0]?.uid ?? '')
      if (!lista.length) setErro('O Browser Print respondeu, mas não achou nenhuma impressora. Use o plano B (diálogo do navegador). Sua seleção foi mantida.')
    } catch (e) { setErro(e instanceof Error ? e.message : String(e)) }
  }
  async function acharDestino(): Promise<Impressora | null> {
    const alvo = impressoras.find(i => i.uid === impressora)
    const lista = alvo ? [alvo] : await listarImpressoras()
    if (!alvo) { setImpressoras(lista); setImpressora(lista[0]?.uid ?? '') }
    const destino = lista[0]
    if (!destino) setErro('Nenhuma impressora encontrada. Use o plano B (diálogo do navegador). Sua seleção foi mantida.')
    return destino ?? null
  }
  async function imprimir(grupo: Alvo) {
    setErro(null); setAviso(null); setOnde(grupo)
    try {
      const destino = await acharDestino()
      if (!destino) return
      await enviarZpl(zplDe(grupo), destino)
      setAviso(`Enviado para ${destino.nome}: ${NOME_ALVO[grupo]}. Antes do próximo trabalho, troque o rolo da Zebra.`)
    } catch (e) { setErro(e instanceof Error ? e.message : String(e)) } // a seleção continua marcada
  }
  async function prepararRolo(alvo: Alvo, escolhido: Rolo) {
    setErro(null); setAviso(null); setOnde(alvo)
    try {
      const destino = await acharDestino()
      if (!destino) return
      await enviarZpl(zplConfigurarRolo(escolhido), destino)
      setAviso(`Ajuste do rolo ${escolhido.nome} enviado para ${destino.nome}. A impressora calibra o sensor: espere ela parar e imprima.`)
    } catch (e) { setErro(e instanceof Error ? e.message : String(e)) }
  }
  async function verStatus() {
    setErro(null); setAviso(null); setStatus(null); setOnde('impressora')
    try {
      // Só a conexão direta (USB) devolve o status; a fila do driver do Windows não responde ao ~HS.
      const lista = await listarImpressoras()
      setImpressoras(lista)
      if (!lista.some(i => i.uid === impressora)) setImpressora(lista[0]?.uid ?? '')
      const escolha = escolherParaStatus(lista, impressora)
      if ('motivo' in escolha) { setErro(escolha.motivo); return }
      const bruto = await pedirStatus(escolha.destino)
      const lido = lerStatusHS(bruto)
      setStatus(lido
        ? { linhas: [...(explicarStatus(lido).length ? explicarStatus(lido) : ['A impressora não acusa problema: sem erro, sem pausa e sem trabalho parado.']), medidaEtiqueta(lido)], bruto }
        : { linhas: ['A impressora não respondeu ao status. Confira o cabo e o Browser Print.'], bruto })
    } catch (e) { setErro(e instanceof Error ? e.message : String(e)) }
  }
  const ajustar = (alvo: 'fios' | 'cabos', campo: keyof Ajuste, texto: string) => {
    if (texto.trim() === '' || !Number.isFinite(Number(texto))) return
    const novo = { ...ajustes, [alvo]: limparAjuste(alvo, { ...ajustes[alvo], [campo]: Number(texto) }) }
    setAjustes(novo); gravarAjustes(novo)
  }
  async function imprimirTeste(alvo: 'fios' | 'cabos') {
    setErro(null); setAviso(null); setOnde(alvo)
    try {
      const destino = await acharDestino()
      if (!destino) return
      await enviarZpl(testeZpl(alvo === 'cabos', ajustes[alvo]), destino)
      setAviso(`Linha de teste enviada para ${destino.nome}. Os contornos devem cair em cima das etiquetas.`)
    } catch (e) { setErro(e instanceof Error ? e.message : String(e)) }
  }
  const planoB = () => {
    try { imprimirPlanoB(paginasHtml(marcadas)); setErro(null) } catch (e) { setErro(e instanceof Error ? e.message : String(e)) }
  }

  const mensagens = (alvo: Alvo | 'impressora') => onde !== alvo ? null : <>
    {erro && <div className="quadros-aviso" role="alert"><p>{erro}</p><button className="quadros-secundario" onClick={planoB} disabled={!marcadas.length}>Plano B: imprimir pelo navegador</button></div>}
    {aviso && <p role="status">{aviso}</p>}
  </>

  /** Um cartão por rolo: o operador coloca o rolo, prepara a impressora e imprime tudo dele. */
  const cartaoDoRolo = (alvo: 'fios' | 'cabos', passo: string, titulo: string, rolo: Rolo, doRolo: Etiqueta[], marcadasDoRolo: Etiqueta[]) => {
    const dosBlocos = blocosDe(doRolo).sort((a, b) => Number(a.bloco === BLOCO_MATERIAL) - Number(b.bloco === BLOCO_MATERIAL))
    return <section className="quadros-cartao quadros-rolo">
      <span className="quadros-eyebrow">{passo}</span><h2>{titulo}</h2>
      <p className="muted">Marcadas: {marcadasDoRolo.length} de {doRolo.length}.</p>
      <div className="quadros-assinaturas">
        <button className="quadros-secundario" onClick={() => alternar(doRolo.filter(e => e.bloco !== BLOCO_MATERIAL).map(e => e.id), true)}>Marcar todos</button>
        <button className="quadros-secundario" onClick={() => alternar(doRolo.map(e => e.id), false)}>Limpar</button>
      </div>
      <div className="quadros-grade-blocos">
        {dosBlocos.map(b => {
          const ids = doRolo.filter(e => e.bloco === b.bloco).map(e => e.id)
          const ligadas = ids.filter(id => selecionadas.has(id)).length
          return <MarcaBloco key={b.bloco} titulo={TITULO_BLOCO[b.bloco] ?? b.bloco} ligadas={ligadas} total={b.total} onChange={ligar => alternar(ids, ligar)} />
        })}
      </div>
      <div className="quadros-assinaturas">
        <button className="quadros-secundario" onClick={() => prepararRolo(alvo, rolo)}>Preparar impressora para este rolo</button>
        <button className="quadros-primario" disabled={!marcadasDoRolo.length} onClick={() => imprimir(alvo)}>Imprimir ({marcadasDoRolo.length})</button>
      </div>
      <details>
        <summary>Texto fora do centro? Ajuste este rolo</summary>
        <div className="quadros-assinaturas">
          <label>Mover para a direita (mm)<input type="number" step="0.5" key={`d${ajustes[alvo].deslocamentoMm}`} defaultValue={ajustes[alvo].deslocamentoMm} onBlur={e => ajustar(alvo, 'deslocamentoMm', e.target.value)} /></label>
          <label>Distância entre colunas (mm)<input type="number" step="0.5" key={`p${ajustes[alvo].passoMm}`} defaultValue={ajustes[alvo].passoMm} onBlur={e => ajustar(alvo, 'passoMm', e.target.value)} /></label>
          <button className="quadros-secundario" onClick={() => imprimirTeste(alvo)}>Imprimir linha de teste</button>
        </div>
        <p className="muted">Contorno à esquerda da etiqueta: aumente “Mover para a direita”. Erro que cresce da 1ª para a última coluna: mude a distância entre colunas.</p>
      </details>
      {mensagens(alvo)}
    </section>
  }

  return <div className="quadros-etiquetas">
    <section className="quadros-cartao quadros-nao-imprimir">
      <span className="quadros-eyebrow">Antes de imprimir</span><h2>Pedido e impressora</h2>
      <div className="quadros-assinaturas">
        <label>Quantidade de paradas<input type="number" min={MINIMO_PARADAS} max={MAXIMO_PARADAS} value={paradas} onChange={e => setParadas(e.target.value)} /></label>
        <button className="quadros-secundario" onClick={salvarParadas}>Salvar paradas</button>
      </div>
      {!pedido.paradas && <p className="quadros-aviso" role="status">Informe as paradas: sem elas os cabos e as vias das portas e displays de pavimento não aparecem.</p>}
      {erroParadas && <p className="quadros-erro" role="alert">{erroParadas}</p>}
      <div className="quadros-assinaturas">
        <button className="quadros-secundario" onClick={detectar}>Procurar impressoras</button>
        <label>Impressora<select value={impressora} onChange={e => setImpressora(e.target.value)}>
          {impressoras.length === 0 && <option value="">(nenhuma detectada)</option>}
          {impressoras.map(i => <option key={i.uid} value={i.uid}>{i.nome}</option>)}
        </select></label>
        <button className="quadros-secundario" onClick={verStatus}>Ver status da impressora</button>
      </div>
      {status && <div className="quadros-aviso" role="status">
        {status.linhas.length ? <ul>{status.linhas.map(l => <li key={l}>{l}</li>)}</ul> : <p>A impressora não acusa problema: sem erro, sem pausa e sem trabalho parado.</p>}
        <details><summary>Resposta da impressora</summary><pre>{status.bruto}</pre></details>
      </div>}
      {mensagens('impressora')}
      <p className="muted">Ao trocar de rolo, use “Preparar impressora” no cartão dele: ajusta largura, comprimento, sensor e ribbon, e calibra.</p>
      {pendentes.length > 0 && <p className="quadros-aviso" role="alert">{pendentes.length} etiqueta(s) PENDENTE(S): falta o código da peça. Confira com a Engenharia antes de colar.</p>}
      {excedem.length > 0 && <p className="quadros-aviso" role="alert">{excedem.length} etiqueta(s) com texto grande demais: mesmo na fonte mínima de 2 mm não cabe na etiqueta. Edite o texto antes de imprimir.</p>}
    </section>

    <section className="quadros-cartao quadros-nao-imprimir">
      <span className="quadros-eyebrow">Filtro</span><h2>O que vou imprimir</h2>
      {([['tamanho', 'Tamanho', TAMANHOS_FILTRO], ['local', 'Local', LOCAIS]] as const).map(([campo, nome, opcoes]) =>
        <div key={campo} className="quadros-filtro" role="group" aria-label={nome}>
          <span>{nome}</span>
          {[['todos', 'Todos'] as const, ...opcoes].map(([valor, rotulo]) =>
            <button key={valor} type="button" aria-pressed={filtro[campo] === valor} onClick={() => setFiltro(f => ({ ...f, [campo]: valor }) as Filtro)}>{rotulo}</button>)}
        </div>)}
      {marcadasForaDoFiltro > 0 && <p className="quadros-aviso" role="status">{marcadasForaDoFiltro} etiqueta(s) marcada(s) fora do filtro: não serão impressas.</p>}
      {!visiveis.length && !mostraQuadro && <p className="muted">Não há etiqueta desse tamanho nesse local.</p>}
    </section>

    {visiveis.some(e => !vaiNoRoloDeCabos(e)) && cartaoDoRolo('fios', 'Rolo 1 · 15 × 25 mm', 'Pontas de fio, componentes e pinos', acharRolo('fios-25x15'), visiveis.filter(e => !vaiNoRoloDeCabos(e)), marcadasFios)}
    {visiveis.some(vaiNoRoloDeCabos) && cartaoDoRolo('cabos', 'Rolo 2 · 30 × 50 mm', 'Cabos PP', acharRolo('cabos-30x50'), visiveis.filter(vaiNoRoloDeCabos), marcadasCabos)}

    {quadro && mostraQuadro && <section className="quadros-cartao quadros-rolo">
      <span className="quadros-eyebrow">Rolo 3 · etiqueta grande</span><h2>Quadro de comando</h2>
      <label>Tamanho da etiqueta do quadro
        <select value={tamanho} onChange={e => setTamanho(e.target.value as Tamanho)}>
          <option value="150">150 × 150 mm</option><option value="100">100 × 100 mm</option><option value="outro">Personalizado</option>
        </select></label>
      {tamanho === 'outro' && <div className="quadros-assinaturas">
        <label>Largura (mm)<input type="number" min={MINIMO_QUADRO_MM} value={outro.larguraMm} onChange={e => setOutro({ ...outro, larguraMm: Number(e.target.value) || 0 })} onBlur={() => setOutro(o => ({ ...o, larguraMm: Math.max(MINIMO_QUADRO_MM, o.larguraMm) }))} /></label>
        <label>Altura (mm)<input type="number" min={MINIMO_QUADRO_MM} value={outro.alturaMm} onChange={e => setOutro({ ...outro, alturaMm: Number(e.target.value) || 0 })} onBlur={() => setOutro(o => ({ ...o, alturaMm: Math.max(MINIMO_QUADRO_MM, o.alturaMm) }))} /></label>
      </div>}
      <div className="quadros-assinaturas">
        <button className="quadros-secundario" onClick={() => prepararRolo('quadro', { id: 'quadro', nome: `${medida.larguraMm} × ${medida.alturaMm} mm`, uso: 'Etiqueta do quadro', larguraMm: Math.max(MINIMO_QUADRO_MM, medida.larguraMm), alturaMm: Math.max(MINIMO_QUADRO_MM, medida.alturaMm) })}>Preparar impressora para este rolo</button>
        <button className="quadros-primario" onClick={() => imprimir('quadro')}>Imprimir etiqueta do quadro (1)</button>
      </div>
      {mensagens('quadro')}
    </section>}

    <section className="quadros-cartao">
      <span className="quadros-eyebrow">Etiquetas</span><h2>{marcadas.length} de {visiveis.length} marcadas</h2>
      {blocos.filter(b => marcadas.some(e => e.bloco === b.bloco)).map(b => <div key={b.bloco}>
        <h3 className="quadros-titulo-bloco">{TITULO_BLOCO[b.bloco] ?? b.bloco}</h3>
      <ul className="quadros-lista-etiquetas">
        {visiveis.filter(e => e.bloco === b.bloco).map(e => {
          const ex = etiquetaZpl(e, 0).excede
          return <li key={e.id}>
            <label><input type="checkbox" checked={selecionadas.has(e.id)} onChange={ev => alternar([e.id], ev.target.checked)} />
              <b>{e.linhas[0]}</b> <span className="muted">{e.linhas.slice(1).join(' · ')}</span>{e.endereco && <span className="muted"> · {e.endereco}</span>}</label>
            {e.pendente && <span className="quadros-selo-pendente">PENDENTE</span>}
            {e.aviso && <span className="quadros-selo-pendente" title={e.aviso}>CONFERIR</span>}
            {ex && <span className="quadros-selo-pendente">EXCEDE</span>}
            {e.editada && <span className="muted">editada</span>}
            <button className="quadros-link" onClick={() => setEditando({ itemId: e.itemId, texto: (e.modelo ?? e.linhas).join('\n'), nota: '' })}>Editar</button>
            <button className="quadros-link" onClick={() => remover(e)}>Remover</button>
          </li>
        })}
      </ul></div>)}
      {!marcadas.length && <p className="muted">Marque um ou mais blocos nos cartões acima para ver as etiquetas.</p>}
      {editando && <div className="quadros-cartao" role="group" aria-label="Editar etiqueta">
        <label>Texto (uma linha por linha da etiqueta)<textarea rows={4} value={editando.texto} onChange={e => setEditando({ ...editando, texto: e.target.value })} /></label>
        {editando.texto.includes('{n}') && <p className="muted">Deixe o {'{n}'} no texto: ele vira o número de cada pavimento.</p>}
        {editando.texto.includes('{de}') && <p className="muted">Deixe {'{de}'} e {'{para}'} no texto: viram os dois pontos de cada trecho. {editando.texto.includes('{fio}') && <>O {'{fio}'} vira o nome do fio.</>}</p>}
        <label>Por que mudou? (vira observação para a Engenharia)<input value={editando.nota} onChange={e => setEditando({ ...editando, nota: e.target.value })} /></label>
        <button className="quadros-primario" onClick={salvarEdicao}>Salvar etiqueta</button>{' '}
        <button className="quadros-link" onClick={() => setEditando(null)}>Cancelar</button>
      </div>}
    </section>

    <section className="quadros-cartao">
      <span className="quadros-eyebrow">Pré-visualização</span><h2>Como sai no rolo (cabos 30 × 50 mm, 2 por linha · demais 15 × 25 mm, 4 por linha; altura × largura)</h2>
      <iframe title="Pré-visualização das etiquetas" className="quadros-previa" srcDoc={paginasHtml(marcadas)} />
    </section>
  </div>
}
