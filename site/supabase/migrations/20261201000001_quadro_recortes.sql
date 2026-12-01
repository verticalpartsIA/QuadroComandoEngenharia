-- Recortes do desenho do fabricante: uma imagem com vários componentes e um ponto por borne.
create table public.quadro_recortes (
  id bigint generated always as identity primary key,
  nivel smallint not null check (nivel between 1 and 15),
  titulo text not null check (btrim(titulo) <> ''),
  folha text not null check (btrim(folha) <> ''),
  -- só a pasta dos recortes, e um recorte por arquivo: a política de leitura do armazenamento vale pelo nome, e
  -- apontar para a foto de uma peça a abriria junto com o recorte
  arquivo text not null unique check (arquivo like 'recortes/%'),
  largura int not null check (largura > 0),
  altura int not null check (altura > 0),
  publicado boolean not null default false
);

create table public.quadro_recorte_componentes (
  -- chave simples para a leitura paginada
  id bigint generated always as identity unique,
  recorte_id bigint not null references public.quadro_recortes (id) on delete cascade,
  componente_id bigint not null references public.quadro_componentes (id),
  primary key (recorte_id, componente_id)
);
create index quadro_recorte_componentes_componente_idx on public.quadro_recorte_componentes (componente_id);

-- x e y são frações da largura e da altura da imagem.
create table public.quadro_recorte_pontos (
  id bigint generated always as identity unique,
  recorte_id bigint not null references public.quadro_recortes (id) on delete cascade,
  borne_id bigint not null references public.quadro_bornes (id),
  x numeric not null check (x between 0 and 1),
  y numeric not null check (y between 0 and 1),
  primary key (recorte_id, borne_id)
);
create index quadro_recorte_pontos_borne_idx on public.quadro_recorte_pontos (borne_id);

alter table public.quadro_recortes enable row level security;
alter table public.quadro_recorte_componentes enable row level security;
alter table public.quadro_recorte_pontos enable row level security;
revoke all on public.quadro_recortes, public.quadro_recorte_componentes, public.quadro_recorte_pontos
  from anon, authenticated;
grant select on public.quadro_recortes, public.quadro_recorte_componentes, public.quadro_recorte_pontos
  to authenticated;
grant insert (nivel, titulo, folha, arquivo, largura, altura) on public.quadro_recortes to authenticated;
grant update (titulo, folha, arquivo, largura, altura, publicado) on public.quadro_recortes to authenticated;
grant insert, delete on public.quadro_recorte_componentes to authenticated;
grant insert, update on public.quadro_recorte_pontos to authenticated;

create policy "ler recorte publicado ou admin le todos" on public.quadro_recortes
  for select to authenticated
  using ((select private.is_admin()) or (publicado and (select private.pode_ver_quadro())));
create policy "admin cria recorte" on public.quadro_recortes
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin altera recorte" on public.quadro_recortes
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- a subconsulta passa pelo RLS dos recortes: só enxerga linha de recorte que a pessoa enxerga
create policy "ler componente de recorte visivel" on public.quadro_recorte_componentes
  for select to authenticated using (exists (select 1 from public.quadro_recortes r where r.id = recorte_id));
create policy "admin inclui componente no recorte" on public.quadro_recorte_componentes
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin retira componente do recorte" on public.quadro_recorte_componentes
  for delete to authenticated using ((select private.is_admin()));

create policy "ler ponto de recorte visivel" on public.quadro_recorte_pontos
  for select to authenticated using (exists (select 1 from public.quadro_recortes r where r.id = recorte_id));
create policy "admin cria ponto de recorte" on public.quadro_recorte_pontos
  for insert to authenticated with check ((select private.is_admin()));
create policy "admin altera ponto de recorte" on public.quadro_recorte_pontos
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- Imagem trocada: os pontos eram da antiga. Só vai ao ar com ponto em todos os bornes dos componentes escolhidos.
create function private.quadro_recorte_antes() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.publicado := false;
  elsif (new.arquivo, new.largura, new.altura) is distinct from (old.arquivo, old.largura, old.altura) then
    new.publicado := false;
    delete from public.quadro_recorte_pontos where recorte_id = old.id;
  elsif new.publicado and not old.publicado then
    -- nenhum borne (sem componente, ou componentes sem borne) também é falta de ponto
    if not exists (
      select 1 from public.quadro_recorte_componentes c
      join public.quadro_bornes b on b.componente_id = c.componente_id
      where c.recorte_id = old.id
    ) or exists (
      select 1 from public.quadro_recorte_componentes c
      join public.quadro_bornes b on b.componente_id = c.componente_id
      where c.recorte_id = old.id
        and not exists (
          select 1 from public.quadro_recorte_pontos p where p.recorte_id = old.id and p.borne_id = b.id
        )
    ) then
      raise exception 'para publicar o recorte, falta ponto em borne dos componentes escolhidos'
        using errcode = '23514';
    end if;
  end if;
  return new;
end
$$;
revoke all on function private.quadro_recorte_antes() from public;
create trigger quadro_recortes_antes
  before insert or update on public.quadro_recortes
  for each row execute function private.quadro_recorte_antes();

-- Os gatilhos abaixo tiram o recorte do ar SEM filtrar por "publicado", e antes de conferir qualquer coisa:
-- o update tranca a linha do recorte mesmo quando ele já está fora do ar. Assim uma publicação simultânea
-- espera esta mudança (e a enxerga), em vez de pôr no ar um recorte com borne sem ponto.
create function private.quadro_recorte_ponto_depois() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.quadro_recortes set publicado = false where id = new.recorte_id;
  -- ponto levado para outro recorte: o de origem também mudou
  if tg_op = 'UPDATE' and old.recorte_id <> new.recorte_id then
    update public.quadro_recortes set publicado = false where id = old.recorte_id;
  end if;
  if not exists (
    select 1 from public.quadro_recorte_componentes c
    join public.quadro_bornes b on b.componente_id = c.componente_id
    where c.recorte_id = new.recorte_id and b.id = new.borne_id
  ) then
    raise exception 'o borne não é de um componente deste recorte' using errcode = '23514';
  end if;
  return null;
end
$$;
revoke all on function private.quadro_recorte_ponto_depois() from public;
create trigger quadro_recorte_pontos_depois
  after insert or update on public.quadro_recorte_pontos
  for each row execute function private.quadro_recorte_ponto_depois();

-- Ponto apagado direto (editor SQL, chave de serviço: o site não tem esse grant) deixa um borne sem ponto.
-- Profundidade maior que 1 é a troca de imagem ou a retirada de componente, que já tiram o recorte do ar; e na
-- troca de imagem, alterar o recorte daqui seria recusado ("tuple to be updated was already modified"). A cascata
-- de um recorte apagado chega com profundidade 1, e o update não acha mais a linha.
create function private.quadro_recorte_ponto_apagado() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if pg_trigger_depth() = 1 then
    update public.quadro_recortes set publicado = false where id = old.recorte_id;
  end if;
  return null;
end
$$;
revoke all on function private.quadro_recorte_ponto_apagado() from public;
create trigger quadro_recorte_pontos_apagados
  after delete on public.quadro_recorte_pontos
  for each row execute function private.quadro_recorte_ponto_apagado();

create function private.quadro_recorte_componente_depois() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.quadro_recortes set publicado = false where id = new.recorte_id;
  else
    update public.quadro_recortes set publicado = false where id = old.recorte_id;
    delete from public.quadro_recorte_pontos p using public.quadro_bornes b
    where p.recorte_id = old.recorte_id and p.borne_id = b.id and b.componente_id = old.componente_id;
  end if;
  return null;
end
$$;
revoke all on function private.quadro_recorte_componente_depois() from public;
create trigger quadro_recorte_componentes_depois
  after insert or delete on public.quadro_recorte_componentes
  for each row execute function private.quadro_recorte_componente_depois();

-- Borne novo num componente: o recorte que o mostra passa a ter pino sem ponto.
create function private.quadro_recorte_borne_novo() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.quadro_recortes r set publicado = false
  where exists (
    select 1 from public.quadro_recorte_componentes c
    where c.recorte_id = r.id and c.componente_id = new.componente_id
  );
  return null;
end
$$;
revoke all on function private.quadro_recorte_borne_novo() from public;
create trigger quadro_bornes_tiram_recorte_do_ar
  after insert on public.quadro_bornes
  for each row execute function private.quadro_recorte_borne_novo();

-- Borne levado a outro componente (só o dono do banco consegue): o pino publicado levaria a outra peça, e o
-- componente de destino ficaria com borne sem ponto. O ponto só fica no recorte que também mostra o componente novo.
-- O delete daqui chega ao gatilho dos pontos apagados com profundidade 2, que não tira do ar: o update é daqui, e antes.
create function private.quadro_recorte_borne_movido() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.quadro_recortes r set publicado = false
  where exists (
    select 1 from public.quadro_recorte_componentes c
    where c.recorte_id = r.id and c.componente_id in (old.componente_id, new.componente_id)
  );
  delete from public.quadro_recorte_pontos p
  where p.borne_id = new.id and not exists (
    select 1 from public.quadro_recorte_componentes c
    where c.recorte_id = p.recorte_id and c.componente_id = new.componente_id
  );
  return null;
end
$$;
revoke all on function private.quadro_recorte_borne_movido() from public;
create trigger quadro_bornes_movidos_tiram_recorte_do_ar
  after update of componente_id on public.quadro_bornes
  for each row when (old.componente_id is distinct from new.componente_id)
  execute function private.quadro_recorte_borne_movido();

-- Linha da lista de componentes não se altera: retirar e incluir já tiram do ar e limpam os pontos.
create function private.quadro_recorte_componente_alterado() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  raise exception 'não se troca o componente nem o recorte desta linha: retire e inclua de novo'
    using errcode = '23514';
end
$$;
revoke all on function private.quadro_recorte_componente_alterado() from public;
create trigger quadro_recorte_componentes_alterados
  before update of componente_id, recorte_id on public.quadro_recorte_componentes
  for each row when ((old.componente_id, old.recorte_id) is distinct from (new.componente_id, new.recorte_id))
  execute function private.quadro_recorte_componente_alterado();

-- As imagens ficam no bucket das fotos de peça, que já é privado e já deixa o administrador enviar e ver.
-- Esta política só acrescenta a leitura do arquivo de um recorte publicado.
create policy "ler imagem de recorte publicado" on storage.objects
  for select to authenticated using (
    bucket_id = 'quadro-pecas'
    and exists (select 1 from public.quadro_recortes r where r.arquivo = storage.objects.name and r.publicado
                and (select private.pode_ver_quadro()))
  );
