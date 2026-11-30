-- Foto das peças com um ponto por borne, e o rótulo gravado na peça.
alter table public.quadro_bornes add column rotulo text not null default '' check (rotulo = btrim(rotulo));
-- como a marcação, o rótulo não muda depois: mudaria o sentido de ligações confirmadas
grant insert (rotulo) on public.quadro_bornes to authenticated;

create table public.quadro_pecas (
  id bigint generated always as identity primary key,
  componente_id bigint not null unique references public.quadro_componentes (id),
  arquivo text not null check (arquivo <> ''),
  largura int not null check (largura > 0),
  altura int not null check (altura > 0),
  publicada boolean not null default false
);

-- x e y são frações da largura e da altura da foto.
create table public.quadro_pontos (
  -- chave simples para a leitura paginada
  id bigint generated always as identity unique,
  peca_id bigint not null references public.quadro_pecas (id) on delete cascade,
  borne_id bigint not null references public.quadro_bornes (id),
  x numeric not null check (x between 0 and 1),
  y numeric not null check (y between 0 and 1),
  primary key (peca_id, borne_id)
);
create index quadro_pontos_borne_idx on public.quadro_pontos (borne_id);

alter table public.quadro_pecas enable row level security;
alter table public.quadro_pontos enable row level security;
revoke all on public.quadro_pecas, public.quadro_pontos from anon, authenticated;
grant select on public.quadro_pecas, public.quadro_pontos to authenticated;
grant insert (componente_id, arquivo, largura, altura) on public.quadro_pecas to authenticated;
grant update (arquivo, largura, altura, publicada) on public.quadro_pecas to authenticated;
grant insert, update on public.quadro_pontos to authenticated;

create policy "ler peca publicada ou admin le todas" on public.quadro_pecas
  for select to authenticated
  using ((select private.is_admin()) or (publicada and (select private.pode_ver_quadro())));
create policy "admin cria peca" on public.quadro_pecas
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin altera peca" on public.quadro_pecas
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- a subconsulta passa pelo RLS das peças: só enxerga ponto de peça que a pessoa enxerga
create policy "ler ponto de peca visivel" on public.quadro_pontos
  for select to authenticated using (exists (select 1 from public.quadro_pecas p where p.id = peca_id));
create policy "admin cria ponto" on public.quadro_pontos
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin altera ponto" on public.quadro_pontos
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- Foto trocada: os pontos eram da foto antiga. Ponto mexido: precisa ser conferido de novo antes de ir ao ar.
create function private.quadro_peca_antes() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.publicada := false;
  elsif (new.arquivo, new.largura, new.altura) is distinct from (old.arquivo, old.largura, old.altura) then
    new.publicada := false;
    delete from public.quadro_pontos where peca_id = old.id;
  end if;
  return new;
end
$$;
revoke all on function private.quadro_peca_antes() from public;
create trigger quadro_pecas_antes
  before insert or update on public.quadro_pecas
  for each row execute function private.quadro_peca_antes();

create function private.quadro_ponto_depois() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.quadro_pecas p join public.quadro_bornes b on b.componente_id = p.componente_id
    where p.id = new.peca_id and b.id = new.borne_id
  ) then
    raise exception 'o borne não é do componente desta foto' using errcode = '23514';
  end if;
  update public.quadro_pecas set publicada = false where id = new.peca_id and publicada;
  return null;
end
$$;
revoke all on function private.quadro_ponto_depois() from public;
create trigger quadro_pontos_depois
  after insert or update on public.quadro_pontos
  for each row execute function private.quadro_ponto_depois();

-- Armazenamento próprio, separado das fotos de conferência (que continuam só do administrador).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('quadro-pecas', 'quadro-pecas', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "ler foto de peca publicada ou admin" on storage.objects
  for select to authenticated using (
    bucket_id = 'quadro-pecas' and (
      (select private.is_admin())
      or exists (select 1 from public.quadro_pecas p where p.arquivo = storage.objects.name and p.publicada
                 and (select private.pode_ver_quadro()))
    )
  );
create policy "admin envia foto de peca" on storage.objects
  for insert to authenticated with check (bucket_id = 'quadro-pecas' and (select private.is_admin()));
