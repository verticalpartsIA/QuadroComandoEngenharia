import { useQuadro } from '../app.tsx'
import { montarEtiquetas } from '../etiquetas.ts'
import { cabosDaMaquina } from '../instrucoes.ts'
import type { PontaVia } from '../instrucoes.ts'
import type { Pedido } from '../tipos.ts'

const Etiqueta = ({ linhas }: { linhas: string[] }) =>
  <span className="quadros-exemplo">{linhas.map((l, i) => i === 0 ? <b key={i}>{l}</b> : <span key={i}>{l}</span>)}</span>

const daVia = (p: PontaVia) => [p.sinal, `DE: ${p.de}`, `PARA: ${p.para}`]

export function Instrucoes({ pedido: aberto }: { pedido: Pedido }) {
  const { catalogo, store } = useQuadro()
  const pedido = store.listar().find(p => p.id === aberto.id) ?? aberto
  const cabos = cabosDaMaquina(montarEtiquetas(pedido, catalogo))
  const temVias = cabos.some(c => c.vias.length)
  return <div className="quadros-folha-tela">
    <div className="quadros-nao-imprimir">
      <button className="quadros-primario" onClick={() => window.print()}>Imprimir instruções (A4)</button>
    </div>
    <article className="quadros-folha-a4 quadros-instrucoes">
      <h1>Como colar as etiquetas · Pedido {pedido.numero}</h1>
      <p>{pedido.cliente} · {pedido.obra}</p>

      <section>
        <h2>A regra que vale para tudo</h2>
        <p className="quadros-regra">Cole a etiqueta na ponta escrita em <b>DE:</b>. A linha <b>PARA:</b> diz onde está a outra ponta.</p>
        <div className="quadros-fio-exemplo">
          <div><strong>Lado do QUADRO</strong><Etiqueta linhas={['301', 'DE: MT 9', 'PARA: COM1']} /></div>
          <span aria-hidden="true">════ mesmo fio ════</span>
          <div><strong>Lado da MÁQUINA</strong><Etiqueta linhas={['301', 'DE: COM1', 'PARA: MT 9']} /></div>
        </div>
      </section>

      <section>
        <h2>Passo a passo</h2>
        <ol>
          <li>Separe um cabo por vez, com as etiquetas dele.</li>
          <li>Cole a etiqueta grande (30 × 50) na capa do cabo, uma em cada ponta.</li>
          <li>Em cada fio de dentro do cabo, cole a etiqueta pequena (15 × 25) daquela ponta, perto do terminal.</li>
          <li>Antes de ligar, confira: o borne onde o fio vai entrar é o que está em <b>DE:</b>.</li>
        </ol>
      </section>

      <section>
        <h2>O que vai em cada ponta, cabo por cabo</h2>
        {!temVias && <p><strong>Este pedido está numa revisão antiga do catálogo.</strong> Use o botão de atualizar o pedido para ver as vias.</p>}
        <p>Atenção: o fio <b>301</b> aparece várias vezes. Não troque um pelo outro: confira o número que vem em <b>DE:</b>.</p>
        <p>No limitador há dois fios <b>202</b>: um vai à bobina RTD e o outro à RRD. Confira o <b>PARA:</b> (no quadro) ou o <b>DE:</b> (no limitador).</p>
        {cabos.map(c => <table key={c.id}>
          <caption><b>{c.titulo}</b> · {c.explicacao}</caption>
          <thead><tr><th>Etiqueta</th><th>{c.colunas?.[0] ?? 'Cole no lado do QUADRO'}</th><th>{c.colunas?.[1] ?? 'Cole na outra ponta (máquina, limitador ou micro)'}</th></tr></thead>
          <tbody>
            <tr><th scope="row">Do cabo (30 × 50)</th>
              <td>{c.quadro && <Etiqueta linhas={c.quadro} />}</td>
              <td>{c.maquina && <Etiqueta linhas={c.maquina} />}</td></tr>
            {c.derivacoes.map(d => <tr key={d.join()}><th scope="row">Da derivação (30 × 50)</th>
              <td></td>
              <td><Etiqueta linhas={d} /></td></tr>)}
            {c.vias.map(v => <tr key={daVia((v.maquina ?? v.quadro)!).join()}><th scope="row">Do fio {(v.maquina ?? v.quadro)!.sinal} (15 × 25)</th>
              <td>{v.quadro && <Etiqueta linhas={daVia(v.quadro)} />}</td>
              <td>{v.maquina && <Etiqueta linhas={daVia(v.maquina)} />}</td></tr>)}
          </tbody>
        </table>)}
      </section>

      <section>
        <h2>As outras etiquetas</h2>
        <table>
          <thead><tr><th>Como ela é</th><th>Onde colar</th></tr></thead>
          <tbody>
            <tr><td>Fio do quadro: o borne nas duas laterais e o componente no meio</td><td>No fio, na ponta que liga naquele borne daquele componente.</td></tr>
            <tr><td>Só o nome do componente (ex.: SW)</td><td>No componente com esse nome, dentro do quadro.</td></tr>
            <tr><td>Caixa do poço: conector e pino (ex.: DA:3) e o sinal</td><td>No fio que entra naquele pino.</td></tr>
            <tr><td>Cabo PP com duas etiquetas iguais</td><td>Uma em cada ponta do cabo. <b>DE:</b> e <b>PARA:</b> dizem de onde até onde ele vai.</td></tr>
            <tr><td>Etiqueta grande 150 × 150 com cliente e obra</td><td>No quadro de comando.</td></tr>
          </tbody>
        </table>
      </section>
    </article>
  </div>
}
