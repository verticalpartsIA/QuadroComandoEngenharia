// O pedaço da API do Vitest usado pelos testes das fichas, sobre node:test e node:assert.
import assert from 'node:assert/strict'
import { it as caso } from 'node:test'
export { describe, before as beforeAll, beforeEach } from 'node:test'

type Fn = (...args: any[]) => unknown

export const it = Object.assign((nome: string, fn: Fn) => caso(nome, () => fn() as Promise<void>), {
  each: (casos: unknown[]) => (nome: string, fn: Fn) => {
    for (const c of casos) {
      const args = Array.isArray(c) ? c : [c]
      let i = 0
      caso(nome.replace(/%s/g, () => String(args[i++])), () => fn(...args) as Promise<void>)
    }
  },
})

export function expect(valor: any) {
  return {
    toBe: (e: unknown) => assert.strictEqual(valor, e),
    toEqual: (e: unknown) => assert.deepStrictEqual(valor, e),
    toMatchObject: (e: object) => assert.partialDeepStrictEqual(valor, e),
    toBeUndefined: () => assert.equal(valor, undefined),
    toBeNull: () => assert.equal(valor, null),
    toBeTruthy: () => assert.ok(valor),
    toHaveLength: (n: number) => assert.equal(valor.length, n),
    toContainEqual: (e: unknown) =>
      assert.ok(
        (valor as unknown[]).some((v) => { try { assert.deepStrictEqual(v, e); return true } catch { return false } }),
        `não contém ${JSON.stringify(e)}`,
      ),
    rejects: {
      toThrow: (re: RegExp) => assert.rejects(valor, re),
      toBeTruthy: () => assert.rejects(valor, (erro) => !!erro),
    },
    resolves: { toBeTruthy: async () => assert.ok(await valor) },
  }
}
