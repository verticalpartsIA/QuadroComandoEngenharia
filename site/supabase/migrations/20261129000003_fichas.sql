-- Fichas de resposta: só o administrador escreve; os demais leem apenas as aprovadas que podem ver.
create table public.fichas (
  id bigint generated always as identity primary key,
  -- sem espaço sobrando: "E " e "E" passariam pelo índice único como equipamentos diferentes
  equipamento text not null check (char_length(equipamento) between 1 and 80 and equipamento = btrim(equipamento)),
  codigo text check (char_length(codigo) between 1 and 20 and codigo = btrim(codigo)),
  titulo text not null check (char_length(titulo) between 1 and 160),
  termos text not null default '' check (char_length(termos) <= 500),
  resposta text not null check (char_length(resposta) between 1 and 6000),
  publico text not null default 'todos' check (publico in ('todos', 'interno')),
  status text not null default 'rascunho' check (status in ('rascunho', 'aprovada', 'arquivada')),
  versao int not null default 0,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index fichas_codigo_ativo_idx on public.fichas (equipamento, codigo)
  where codigo is not null and status <> 'arquivada';
create index fichas_status_codigo_idx on public.fichas (status, codigo);
create index fichas_approved_by_idx on public.fichas (approved_by);

-- A origem fica à parte porque só o administrador pode vê-la (grant de coluna não distingue administrador).
create table public.ficha_origens (
  ficha_id bigint primary key references public.fichas (id) on delete cascade,
  arquivo text not null check (char_length(arquivo) between 1 and 260),
  pagina int check (pagina > 0),
  nota text not null default '' check (char_length(nota) <= 2000)
);

-- Cópia de cada versão aprovada. Só o gatilho escreve aqui.
create table public.ficha_versoes (
  ficha_id bigint not null references public.fichas (id) on delete cascade,
  versao int not null,
  equipamento text not null,
  codigo text,
  titulo text not null,
  termos text not null,
  resposta text not null,
  publico text not null,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  primary key (ficha_id, versao)
);
create index ficha_versoes_approved_by_idx on public.ficha_versoes (approved_by);

alter table public.fichas enable row level security;
alter table public.ficha_origens enable row level security;
alter table public.ficha_versoes enable row level security;

revoke all on public.fichas, public.ficha_origens, public.ficha_versoes from anon, authenticated;
grant select on public.fichas, public.ficha_origens, public.ficha_versoes to authenticated;
grant insert (equipamento, codigo, titulo, termos, resposta, publico, status) on public.fichas to authenticated;
grant update (equipamento, codigo, titulo, termos, resposta, publico, status) on public.fichas to authenticated;
grant insert, update on public.ficha_origens to authenticated;

create function private.pode_ver(publico text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'aprovado'
      and (pode_ver.publico = 'todos' or p.role in ('tecnico', 'producao', 'admin'))
  )
$$;
revoke all on function private.pode_ver(text) from public;
grant execute on function private.pode_ver(text) to authenticated;

create policy "ler aprovada permitida ou admin le todas" on public.fichas
  for select to authenticated
  using ((select private.is_admin()) or (status = 'aprovada' and private.pode_ver(publico)));
create policy "admin cria ficha" on public.fichas
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin altera ficha" on public.fichas
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "admin le origem" on public.ficha_origens
  for select to authenticated using ((select private.is_admin()));
create policy "admin cria origem" on public.ficha_origens
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin altera origem" on public.ficha_origens
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "admin le historico" on public.ficha_versoes
  for select to authenticated using ((select private.is_admin()));

-- Toda ficha nasce rascunho; mudar o conteúdo de uma aprovada tira-a do ar.
create function private.ficha_antes() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'rascunho';
    new.versao := 0;
    new.approved_by := null;
    new.approved_at := null;
    return new;
  end if;

  new.updated_at := now();
  if old.status = 'aprovada' and new.status = 'aprovada'
     and (new.equipamento, new.codigo, new.titulo, new.termos, new.resposta, new.publico)
         is distinct from (old.equipamento, old.codigo, old.titulo, old.termos, old.resposta, old.publico) then
    new.status := 'rascunho';
  end if;

  if new.status <> 'aprovada' then
    new.approved_by := null;
    new.approved_at := null;
  elsif old.status <> 'aprovada' then
    new.approved_by := auth.uid();
    new.approved_at := now();
    new.versao := old.versao + 1;
  end if;
  return new;
end
$$;

create trigger fichas_antes
  before insert or update on public.fichas
  for each row execute function private.ficha_antes();

create function private.guardar_versao() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.ficha_versoes
    (ficha_id, versao, equipamento, codigo, titulo, termos, resposta, publico, approved_by, approved_at)
  values
    (new.id, new.versao, new.equipamento, new.codigo, new.titulo, new.termos, new.resposta, new.publico,
     new.approved_by, new.approved_at);
  return null;
end
$$;
revoke all on function private.guardar_versao() from public;

create trigger fichas_guardar_versao
  after update on public.fichas
  for each row when (new.status = 'aprovada' and old.status <> 'aprovada')
  execute function private.guardar_versao();
