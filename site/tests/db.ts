// Postgres em memória (PGlite) com as migrações reais. Não toca no Supabase.
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

// Imita o mínimo do Supabase: papéis, privilégios padrão do schema público, auth.users e auth.uid().
const BASE = `
  create role anon nologin;
  create role authenticated nologin;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`

export async function criarBanco() {
  const db = new PGlite()
  await db.exec(BASE)
  const pasta = new URL('../supabase/migrations/', import.meta.url)
  for (const f of readdirSync(pasta).sort()) await db.exec(readFileSync(new URL(f, pasta), 'utf8'))

  /** Executa como a pessoa informada (ou como visitante, com null), sujeito a grants e RLS. */
  async function como<T>(uid: string | null, sql: string) {
    await db.exec(`set test.uid = '${uid ?? ''}'; set role ${uid ? 'authenticated' : 'anon'};`)
    try {
      return await db.query<T>(sql)
    } finally {
      await db.exec(`reset role; set test.uid = '';`)
    }
  }

  const novo = (id: string, email: string, meta: object) =>
    db.query('insert into auth.users values ($1, $2, $3)', [id, email, JSON.stringify(meta)])

  return { db, como, novo }
}

export type Banco = Awaited<ReturnType<typeof criarBanco>>
