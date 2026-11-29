-- Pedido de acesso: todo cadastro nasce pendente; só um administrador aprovado libera.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null check (char_length(full_name) between 1 and 120),
  company text not null default '' check (char_length(company) <= 160),
  requested_type text not null check (requested_type in ('cliente', 'tecnico', 'producao')),
  order_ref text not null default '' check (char_length(order_ref) <= 60),
  status text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado', 'suspenso')),
  role text check (role in ('cliente', 'tecnico', 'producao', 'admin')),
  privacy_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null,
  constraint aprovado_exige_perfil check (status <> 'aprovado' or role is not null)
);

create index profiles_status_idx on public.profiles (status, created_at);
create index profiles_decided_by_idx on public.profiles (decided_by);

alter table public.profiles enable row level security;

-- Privilégios mínimos: o RLS filtra linhas, os grants limitam operações e colunas.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (status, role) on public.profiles to authenticated;

-- SECURITY DEFINER fora do schema exposto, para a policy não consultar a si mesma em laço.
create function private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and status = 'aprovado' and role = 'admin'
  )
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to authenticated;

create policy "ler o proprio ou admin le todos" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id or (select private.is_admin()));

create policy "admin decide o acesso de outros" on public.profiles
  for update to authenticated
  using ((select private.is_admin()) and id <> (select auth.uid()))
  with check ((select private.is_admin()) and id <> (select auth.uid()));

create function private.registrar_decisao() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.decided_at := now();
  new.decided_by := auth.uid();
  return new;
end
$$;

create trigger profiles_registrar_decisao
  before update of status, role on public.profiles
  for each row execute function private.registrar_decisao();

-- raw_user_meta_data é editável pelo usuário: daqui só saem dados de cadastro, nunca status ou perfil.
create function private.novo_usuario() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, email, full_name, company, requested_type, order_ref, privacy_accepted_at)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(
      nullif(left(trim(m ->> 'full_name'), 120), ''),
      nullif(left(split_part(coalesce(new.email, ''), '@', 1), 120), ''),
      'sem nome'
    ),
    left(trim(coalesce(m ->> 'company', '')), 160),
    case when m ->> 'requested_type' in ('cliente', 'tecnico', 'producao') then m ->> 'requested_type' else 'cliente' end,
    left(trim(coalesce(m ->> 'order_ref', '')), 60),
    case when m ->> 'privacy_accepted' = 'true' then now() end
  );
  return new;
end
$$;
revoke all on function private.novo_usuario() from public;

create trigger quadro_novo_usuario
  after insert on auth.users
  for each row execute function private.novo_usuario();
