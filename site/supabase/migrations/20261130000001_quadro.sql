-- Telas de produção: cadastro de ligações com aprovação uma a uma.
-- Só o administrador escreve; o chão de fábrica lê apenas ligação e texto confirmados.
create table public.quadro_componentes (
  id bigint generated always as identity primary key,
  codigo text not null unique check (codigo <> '' and codigo = btrim(codigo)),
  nome text not null,
  tipo_desenho text not null check (tipo_desenho in ('contatos', 'conector', 'equipamento', 'carga')),
  niveis smallint[] not null,
  apelidos text[] not null default '{}'
);

create table public.quadro_bornes (
  id bigint generated always as identity primary key,
  componente_id bigint not null references public.quadro_componentes (id),
  marcacao text not null check (marcacao <> '' and marcacao = btrim(marcacao)),
  par smallint not null,
  lado smallint not null check (lado in (0, 1)),
  unique (componente_id, marcacao),
  unique (componente_id, par, lado)
);

create table public.quadro_ligacoes (
  id bigint generated always as identity primary key,
  borne_a bigint not null references public.quadro_bornes (id),
  borne_b bigint not null references public.quadro_bornes (id),
  tipo text not null check (tipo in ('fio', 'jumper', 'trilha', 'contato')),
  fechado_em text[] not null default '{}' check (fechado_em <@ array['viagem', 'parado', 'resgate']),
  cor text,
  secao_mm2 numeric,
  comprimento_cm int,
  numero_lista int,
  situacao text not null default 'a_conferir'
    check (situacao in ('a_conferir', 'confirmada', 'em_conflito', 'arquivada')),
  observacao_confirmacao text not null default '',
  foto_path text,
  confirmada_por uuid references auth.users (id) on delete set null,
  confirmada_por_nome text,
  confirmada_em timestamptz,
  versao int not null default 0,
  check (borne_a <> borne_b),
  check ((tipo = 'contato') = (cardinality(fechado_em) > 0))
);
create index quadro_ligacoes_borne_a_idx on public.quadro_ligacoes (borne_a);
create index quadro_ligacoes_borne_b_idx on public.quadro_ligacoes (borne_b);
create index quadro_ligacoes_confirmada_por_idx on public.quadro_ligacoes (confirmada_por);

-- Fonte e nota ficam à parte porque só o administrador pode vê-las.
create table public.quadro_ligacao_notas (
  ligacao_id bigint primary key references public.quadro_ligacoes (id) on delete cascade,
  fonte text not null,
  nota text not null default ''
);

-- Cópia de cada versão confirmada. Só o gatilho escreve aqui.
create table public.quadro_ligacao_versoes (
  ligacao_id bigint not null references public.quadro_ligacoes (id) on delete cascade,
  versao int not null,
  dados jsonb not null,
  primary key (ligacao_id, versao)
);

-- "O que faz": um texto por componente ou por borne.
create table public.quadro_textos (
  id bigint generated always as identity primary key,
  componente_id bigint unique references public.quadro_componentes (id),
  borne_id bigint unique references public.quadro_bornes (id),
  texto text not null,
  situacao text not null default 'a_conferir'
    check (situacao in ('a_conferir', 'confirmada', 'em_conflito', 'arquivada')),
  confirmada_por uuid references auth.users (id) on delete set null,
  confirmada_por_nome text,
  confirmada_em timestamptz,
  check (num_nonnulls(componente_id, borne_id) = 1)
);
create index quadro_textos_confirmada_por_idx on public.quadro_textos (confirmada_por);

create table public.quadro_referencias (
  id bigint generated always as identity primary key,
  nivel smallint not null,
  tipo text not null check (tipo in ('desenho', 'manual')),
  documento text not null,
  pagina text not null,
  descricao text not null default ''
);

alter table public.quadro_componentes enable row level security;
alter table public.quadro_bornes enable row level security;
alter table public.quadro_ligacoes enable row level security;
alter table public.quadro_ligacao_notas enable row level security;
alter table public.quadro_ligacao_versoes enable row level security;
alter table public.quadro_textos enable row level security;
alter table public.quadro_referencias enable row level security;

-- Ninguém apaga. Código, marcação e dono do borne não mudam: mudariam o sentido de ligações confirmadas.
-- Os campos de confirmação e a versão são só do gatilho.
revoke all on public.quadro_componentes, public.quadro_bornes, public.quadro_ligacoes, public.quadro_ligacao_notas,
  public.quadro_ligacao_versoes, public.quadro_textos, public.quadro_referencias from anon, authenticated;
grant select on public.quadro_componentes, public.quadro_bornes, public.quadro_ligacoes, public.quadro_ligacao_notas,
  public.quadro_ligacao_versoes, public.quadro_textos, public.quadro_referencias to authenticated;

grant insert (codigo, nome, tipo_desenho, niveis, apelidos) on public.quadro_componentes to authenticated;
grant update (nome, tipo_desenho, niveis, apelidos) on public.quadro_componentes to authenticated;

grant insert (componente_id, marcacao, par, lado) on public.quadro_bornes to authenticated;
grant update (par, lado) on public.quadro_bornes to authenticated;

grant
  insert (borne_a, borne_b, tipo, fechado_em, cor, secao_mm2, comprimento_cm, numero_lista, situacao,
    observacao_confirmacao, foto_path),
  update (borne_a, borne_b, tipo, fechado_em, cor, secao_mm2, comprimento_cm, numero_lista, situacao,
    observacao_confirmacao, foto_path)
  on public.quadro_ligacoes to authenticated;

grant insert, update on public.quadro_ligacao_notas to authenticated;

grant
  insert (componente_id, borne_id, texto, situacao),
  update (componente_id, borne_id, texto, situacao)
  on public.quadro_textos to authenticated;

grant
  insert (nivel, tipo, documento, pagina, descricao),
  update (nivel, tipo, documento, pagina, descricao)
  on public.quadro_referencias to authenticated;

create function private.pode_ver_quadro() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and status = 'aprovado' and role in ('tecnico', 'producao', 'admin')
  )
$$;
revoke all on function private.pode_ver_quadro() from public;
grant execute on function private.pode_ver_quadro() to authenticated;

create policy "quem pode ver le componente" on public.quadro_componentes
  for select to authenticated using ((select private.pode_ver_quadro()));
create policy "admin cria componente" on public.quadro_componentes
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin altera componente" on public.quadro_componentes
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "quem pode ver le borne" on public.quadro_bornes
  for select to authenticated using ((select private.pode_ver_quadro()));
create policy "admin cria borne" on public.quadro_bornes
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin altera borne" on public.quadro_bornes
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "ler ligacao confirmada ou admin le todas" on public.quadro_ligacoes
  for select to authenticated
  using ((select private.is_admin()) or (situacao = 'confirmada' and (select private.pode_ver_quadro())));
create policy "admin cria ligacao" on public.quadro_ligacoes
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin altera ligacao" on public.quadro_ligacoes
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "admin le nota" on public.quadro_ligacao_notas
  for select to authenticated using ((select private.is_admin()));
create policy "admin cria nota" on public.quadro_ligacao_notas
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin altera nota" on public.quadro_ligacao_notas
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "admin le historico de ligacao" on public.quadro_ligacao_versoes
  for select to authenticated using ((select private.is_admin()));

create policy "ler texto confirmado ou admin le todos" on public.quadro_textos
  for select to authenticated
  using ((select private.is_admin()) or (situacao = 'confirmada' and (select private.pode_ver_quadro())));
create policy "admin cria texto" on public.quadro_textos
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin altera texto" on public.quadro_textos
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "quem pode ver le referencia" on public.quadro_referencias
  for select to authenticated using ((select private.pode_ver_quadro()));
create policy "admin cria referencia" on public.quadro_referencias
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin altera referencia" on public.quadro_referencias
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- Nada nasce confirmado; mudar o conteúdo de uma ligação confirmada tira-a do ar.
create function private.quadro_ligacao_antes() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.situacao is distinct from 'em_conflito' then
      new.situacao := 'a_conferir';
    end if;
    new.versao := 0;
    new.confirmada_por := null;
    new.confirmada_por_nome := null;
    new.confirmada_em := null;
    return new;
  end if;

  if old.situacao = 'confirmada' and new.situacao = 'confirmada'
     and (new.borne_a, new.borne_b, new.tipo, new.fechado_em, new.cor, new.secao_mm2, new.comprimento_cm,
          new.numero_lista)
         is distinct from (old.borne_a, old.borne_b, old.tipo, old.fechado_em, old.cor, old.secao_mm2,
          old.comprimento_cm, old.numero_lista) then
    new.situacao := 'a_conferir';
  end if;

  -- observação e foto são prova da versão que saiu do ar (o histórico as guarda): não valem para a próxima
  if old.situacao = 'confirmada' and new.situacao <> 'confirmada' then
    new.observacao_confirmacao := '';
    new.foto_path := null;
  end if;

  if new.situacao <> 'confirmada' then
    new.confirmada_por := null;
    new.confirmada_por_nome := null;
    new.confirmada_em := null;
  elsif old.situacao <> 'confirmada' then
    -- editor SQL e chave de serviço passam por cima do RLS: sem administrador logado não há autor, e não se confirma
    if auth.uid() is null or not private.is_admin() then
      raise exception 'só um administrador logado confirma'
        using errcode = '42501', hint = 'Confirme pela tela de conferência.';
    end if;
    new.confirmada_por := auth.uid();
    new.confirmada_por_nome := (select full_name from public.profiles where id = auth.uid());
    new.confirmada_em := now();
    new.versao := old.versao + 1;
  end if;
  return new;
end
$$;

create trigger quadro_ligacoes_antes
  before insert or update on public.quadro_ligacoes
  for each row execute function private.quadro_ligacao_antes();

create function private.quadro_guardar_versao() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.quadro_ligacao_versoes (ligacao_id, versao, dados)
  values (new.id, new.versao, to_jsonb(new));
  return null;
end
$$;
revoke all on function private.quadro_guardar_versao() from public;

create trigger quadro_ligacoes_guardar_versao
  after update on public.quadro_ligacoes
  for each row when (new.situacao = 'confirmada' and old.situacao <> 'confirmada')
  execute function private.quadro_guardar_versao();

-- Mesma regra para os textos; o conteúdo é o texto e o alvo.
create function private.quadro_texto_antes() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.situacao is distinct from 'em_conflito' then
      new.situacao := 'a_conferir';
    end if;
    new.confirmada_por := null;
    new.confirmada_por_nome := null;
    new.confirmada_em := null;
    return new;
  end if;

  if old.situacao = 'confirmada' and new.situacao = 'confirmada'
     and (new.texto, new.componente_id, new.borne_id)
         is distinct from (old.texto, old.componente_id, old.borne_id) then
    new.situacao := 'a_conferir';
  end if;

  if new.situacao <> 'confirmada' then
    new.confirmada_por := null;
    new.confirmada_por_nome := null;
    new.confirmada_em := null;
  elsif old.situacao <> 'confirmada' then
    -- editor SQL e chave de serviço passam por cima do RLS: sem administrador logado não há autor, e não se confirma
    if auth.uid() is null or not private.is_admin() then
      raise exception 'só um administrador logado confirma'
        using errcode = '42501', hint = 'Confirme pela tela de conferência.';
    end if;
    new.confirmada_por := auth.uid();
    new.confirmada_por_nome := (select full_name from public.profiles where id = auth.uid());
    new.confirmada_em := now();
  end if;
  return new;
end
$$;

create trigger quadro_textos_antes
  before insert or update on public.quadro_textos
  for each row execute function private.quadro_texto_antes();

-- SECURITY DEFINER de propósito: o técnico não lê ligação oculta, mas precisa saber em que borne há uma,
-- para a tela avisar que o caminho está incompleto. Só saem ids de borne, nunca o destino.
create function public.quadro_bornes_incompletos() returns setof bigint
language sql stable security definer set search_path = ''
as $$
  select b.id
  from public.quadro_ligacoes l
  cross join lateral (values (l.borne_a), (l.borne_b)) as b (id)
  where l.situacao in ('a_conferir', 'em_conflito') and (select private.pode_ver_quadro())
  group by b.id
  order by b.id
$$;
-- o Supabase dá execute a anon por padrão no schema public: revogar só de public não basta
revoke all on function public.quadro_bornes_incompletos() from public, anon;
grant execute on function public.quadro_bornes_incompletos() to authenticated;
