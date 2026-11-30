// Sem o servidor, a plataforma avisa que está indisponível: não inventa resposta, laudo, relatório nem registro.
// Rodar com: node --test tests/*.test.ts
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer, type ViteDevServer } from 'vite';

type Mod = Record<string, any>;
let vite: ViteDevServer;
const mod: Record<string, Mod> = {};
const gravacoes: string[] = [];

before(async () => {
  const memoria = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => memoria.get(k) ?? null,
      setItem: (k: string, v: string) => (gravacoes.push(k), memoria.set(k, v)),
      removeItem: (k: string) => memoria.delete(k),
    },
  });
  vite = await createServer({ configFile: false, envDir: false, logLevel: 'silent', server: { middlewareMode: true, hmr: false } });
  for (const nome of ['client', 'chatbot', 'reports', 'workOrders', 'assets']) {
    mod[nome] = await vite.ssrLoadModule(`/src/api/${nome}.ts`);
  }
});

after(() => vite.close());

const CHAMADAS: [string, () => Promise<unknown>][] = [
  ['resposta do assistente', () => mod.chatbot.sendChat(101, [{ role: 'user', content: 'erro 39' }])],
  ['laudo', () => mod.chatbot.refineCorrectiveAction(101, 'troquei o relé')],
  ['5 porquês (ler)', () => mod.chatbot.getFiveWhys('OS-TESTE')],
  ['5 porquês (gerar)', () => mod.chatbot.triggerFiveWhys('OS-TESTE')],
  ['relatório resumo', () => mod.reports.getDashboardSummary()],
  ['relatório de parada', () => mod.reports.getDowntimeReport(30)],
  ['listar ordens', () => mod.workOrders.listWorkOrders()],
  ['abrir ordem', () => mod.workOrders.getWorkOrder('OS-TESTE')],
  ['criar ordem', () => mod.workOrders.createWorkOrder({ wo_id: 'OS-TESTE', asset_id: 1, description: 'x' })],
  ['iniciar atendimento', () => mod.workOrders.signOn(101)],
  ['encerrar atendimento', () => mod.workOrders.signOff(101, { corrective_action: 'x' })],
  ['salvar ação corretiva', () => mod.workOrders.submitCorrectiveAction(101, 'x')],
  ['ordens do quadro', () => mod.assets.getAssetWorkOrders('VP-TESTE')],
  ['enviar documento', () => mod.assets.uploadDocument('VP-TESTE', new Blob(['x']), 'manual')],
  ['reindexar documentos', () => mod.assets.reindexDocuments('VP-TESTE')],
];

const SERVIDOR: [string, (config: any) => Promise<any>][] = [
  ['fora do ar', async () => { throw new Error('Network Error'); }],
  // Hospedagem só das telas: qualquer endereço /api devolve a página do site com status 200.
  ['respondendo a página do site', async (config) => ({
    data: '<!doctype html><html></html>', status: 200, statusText: 'OK', headers: { 'content-type': 'text/html' }, config,
  })],
];

for (const [situacao, adaptador] of SERVIDOR) {
  for (const [nome, chamar] of CHAMADAS) {
    test(`servidor ${situacao}: ${nome} fica indisponível`, async () => {
      mod.client.default.defaults.adapter = adaptador;
      gravacoes.length = 0;
      await assert.rejects(chamar, /Indisponível sem o servidor/);
      assert.deepEqual(gravacoes, [], 'não pode gravar registro no navegador');
    });
  }
}

test('com o servidor respondendo, o resultado dele é entregue', async () => {
  mod.client.default.defaults.adapter = async (config: any) => ({
    data: { message: 'do servidor', model: 'x', citations: [] }, status: 200, statusText: 'OK',
    headers: { 'content-type': 'application/json' }, config,
  });
  assert.equal((await mod.chatbot.sendChat(1, [])).message, 'do servidor');
});
