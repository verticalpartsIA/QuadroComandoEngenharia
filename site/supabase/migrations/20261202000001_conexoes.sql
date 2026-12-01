-- Conexões por obra: um modelo da lista de ligações e uma cópia por obra, com marcação, observação e histórico.
-- O ✓ significa montado naquela obra; não é aprovação de engenharia. Só acrescenta objetos.
create table public.conexoes_modelos (
  id bigint generated always as identity primary key,
  nome text not null unique check (btrim(nome) <> ''),
  titulo text not null default '',
  subtitulo text not null default '',
  rodape text not null default '',
  vigente boolean not null default false,
  criado_em timestamptz not null default now()
);
create unique index conexoes_modelos_vigente_idx on public.conexoes_modelos (vigente) where vigente;

create table public.conexoes_blocos (
  id bigint generated always as identity primary key,
  modelo_id bigint not null references public.conexoes_modelos (id),
  numero smallint not null,
  titulo text not null default '',
  regra text not null default '',
  gate text not null default '',
  unique (modelo_id, numero)
);

create table public.conexoes_linhas (
  id bigint generated always as identity primary key,
  modelo_id bigint not null references public.conexoes_modelos (id),
  bloco smallint not null,
  ordem int not null,
  tag text not null check (tag <> '' and tag = btrim(tag)),
  rede text not null,
  orig text not null,
  borne_orig text not null,
  term_orig text not null,
  dest text not null,
  borne_dest text not null,
  term_dest text not null,
  cor text not null,
  mm2 numeric not null check (mm2 > 0),
  corte text not null,
  obs_manual text not null default '',
  perigo boolean not null default false,
  alerta boolean not null default false,
  unique (modelo_id, tag),
  -- linha de bloco inexistente não apareceria na tela
  foreign key (modelo_id, bloco) references public.conexoes_blocos (modelo_id, numero)
);

create table public.conexoes_obras (
  id bigint generated always as identity primary key,
  modelo_id bigint not null references public.conexoes_modelos (id),
  nome text not null check (btrim(nome, E' \t\r\n') <> ''),
  descricao text not null default '',
  encerrada boolean not null default false,
  -- quem encerrou e quem reabriu por último: preenchidos só pelo gatilho. Reabrir mantém o registro de quem
  -- encerrou; encerrar de novo apaga o de quem reabriu.
  encerrada_em timestamptz,
  encerrada_por_nome text not null default '',
  reaberta_em timestamptz,
  reaberta_por_nome text not null default '',
  criada_em timestamptz not null default now(),
  -- sem chave para auth.users: o registro continua valendo se a conta for apagada
  criada_por uuid,
  criada_por_nome text not null default ''
);
create unique index conexoes_obras_nome_idx on public.conexoes_obras (lower(btrim(nome, E' \t\r\n')));
create index conexoes_obras_modelo_idx on public.conexoes_obras (modelo_id);

create table public.conexoes_obra_linhas (
  id bigint generated always as identity primary key,
  obra_id bigint not null references public.conexoes_obras (id),
  bloco smallint not null,
  ordem int not null,
  tag text not null check (tag <> '' and tag = btrim(tag)),
  rede text not null,
  orig text not null,
  borne_orig text not null,
  term_orig text not null,
  dest text not null,
  borne_dest text not null,
  term_dest text not null,
  cor text not null,
  mm2 numeric not null check (mm2 > 0),
  corte text not null,
  obs_manual text not null default '',
  perigo boolean not null default false,
  alerta boolean not null default false,
  montado boolean not null default false,
  obs text not null default '',
  alterada boolean not null default false,
  -- o primeiro valor de cada campo de ligação já alterado
  antes jsonb,
  retirada boolean not null default false,
  versao int not null default 1,
  unique (obra_id, tag)
);

-- Sem chave para auth.users: apagar uma conta não pode mexer no histórico.
create table public.conexoes_historico (
  id bigint generated always as identity primary key,
  obra_id bigint not null references public.conexoes_obras (id),
  linha_id bigint not null references public.conexoes_obra_linhas (id),
  quando timestamptz not null default now(),
  quem uuid,
  quem_nome text not null default '',
  -- banco: o dono do banco, fora do site e fora de conexoes_aplicar
  origem text not null check (origem in ('tela', 'ia_chat', 'banco')),
  antes jsonb not null,
  depois jsonb not null,
  motivo text not null default ''
);
create index conexoes_historico_linha_idx on public.conexoes_historico (linha_id, id);
create index conexoes_historico_obra_idx on public.conexoes_historico (obra_id);

alter table public.conexoes_modelos enable row level security;
alter table public.conexoes_blocos enable row level security;
alter table public.conexoes_linhas enable row level security;
alter table public.conexoes_obras enable row level security;
alter table public.conexoes_obra_linhas enable row level security;
alter table public.conexoes_historico enable row level security;
revoke all on public.conexoes_modelos, public.conexoes_blocos, public.conexoes_linhas, public.conexoes_obras,
  public.conexoes_obra_linhas, public.conexoes_historico from anon, authenticated;
grant select on public.conexoes_modelos, public.conexoes_blocos, public.conexoes_linhas, public.conexoes_obras,
  public.conexoes_obra_linhas, public.conexoes_historico to authenticated;
-- pelo site: criar e encerrar obra, marcar e observar. Dado de ligação não se altera por aqui.
grant insert (nome, descricao) on public.conexoes_obras to authenticated;
grant update (encerrada) on public.conexoes_obras to authenticated;
grant update (montado, obs) on public.conexoes_obra_linhas to authenticated;

create policy "quem pode ver le modelo de conexoes" on public.conexoes_modelos
  for select to authenticated using ((select private.pode_ver_quadro()));
create policy "quem pode ver le bloco de conexoes" on public.conexoes_blocos
  for select to authenticated using ((select private.pode_ver_quadro()));
create policy "quem pode ver le linha do modelo de conexoes" on public.conexoes_linhas
  for select to authenticated using ((select private.pode_ver_quadro()));
create policy "quem pode ver le obra" on public.conexoes_obras
  for select to authenticated using ((select private.pode_ver_quadro()));
create policy "quem pode ver cria obra" on public.conexoes_obras
  for insert to authenticated with check ((select private.pode_ver_quadro()));
create policy "quem pode ver encerra obra" on public.conexoes_obras
  for update to authenticated
  using ((select private.pode_ver_quadro())) with check ((select private.pode_ver_quadro()));
create policy "quem pode ver le linha de obra" on public.conexoes_obra_linhas
  for select to authenticated using ((select private.pode_ver_quadro()));
create policy "quem pode ver marca e observa" on public.conexoes_obra_linhas
  for update to authenticated
  using ((select private.pode_ver_quadro())) with check ((select private.pode_ver_quadro()));
create policy "admin le historico de conexoes" on public.conexoes_historico
  for select to authenticated using ((select private.is_admin()));

create function private.conexoes_obra_antes() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    select id into new.modelo_id from public.conexoes_modelos where vigente;
    if new.modelo_id is null then
      raise exception 'não há modelo de conexões carregado' using errcode = '23514';
    end if;
    new.criada_em := now();
    new.criada_por := auth.uid();
    new.criada_por_nome := coalesce((select full_name from public.profiles where id = auth.uid()), '');
  elsif new.encerrada is distinct from old.encerrada then
    if new.encerrada then
      new.encerrada_em := now();
      new.encerrada_por_nome := coalesce((select full_name from public.profiles where id = auth.uid()), '');
      new.reaberta_em := null;
      new.reaberta_por_nome := '';
    else
      -- pelo site, só o administrador; o dono do banco (sem pessoa logada) também pode, pelo SQL
      if auth.uid() is not null and not private.is_admin() then
        raise exception 'só o administrador reabre uma obra' using errcode = '42501';
      end if;
      new.reaberta_em := now();
      new.reaberta_por_nome := coalesce((select full_name from public.profiles where id = auth.uid()), '');
    end if;
  end if;
  return new;
end
$$;
revoke all on function private.conexoes_obra_antes() from public;
create trigger conexoes_obras_antes
  before insert or update on public.conexoes_obras
  for each row execute function private.conexoes_obra_antes();

-- A obra nasce com a própria cópia das linhas: o site não tem como incluir linha.
create function private.conexoes_obra_copiar() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- a marca vale só durante a cópia: o gatilho do histórico não a registra como mudança
  perform set_config('conexoes.copiando', 'sim', true);
  insert into public.conexoes_obra_linhas (obra_id, bloco, ordem, tag, rede, orig, borne_orig, term_orig,
    dest, borne_dest, term_dest, cor, mm2, corte, obs_manual, perigo, alerta)
  select new.id, bloco, ordem, tag, rede, orig, borne_orig, term_orig,
    dest, borne_dest, term_dest, cor, mm2, corte, obs_manual, perigo, alerta
  from public.conexoes_linhas where modelo_id = new.modelo_id
  order by bloco, ordem, id;
  perform set_config('conexoes.copiando', '', true);
  return null;
end
$$;
revoke all on function private.conexoes_obra_copiar() from public;
create trigger conexoes_obras_copiar
  after insert on public.conexoes_obras
  for each row execute function private.conexoes_obra_copiar();

create function private.conexoes_linha_antes() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_encerrada boolean;
begin
  -- a trava segura um encerramento simultâneo: ou a marcação entra antes dele, ou é recusada
  select encerrada into v_encerrada from public.conexoes_obras where id = old.obra_id for share;
  if v_encerrada then
    raise exception 'obra encerrada' using errcode = '23514';
  end if;
  if new.retirada and new.montado then
    raise exception 'linha retirada não pode ser marcada como montada' using errcode = '23514';
  end if;
  -- a versão é sempre do banco: sobe só quando algo muda
  new.versao := old.versao;
  if to_jsonb(new) is distinct from to_jsonb(old) then
    new.versao := old.versao + 1;
  end if;
  return new;
end
$$;
revoke all on function private.conexoes_linha_antes() from public;
create trigger conexoes_obra_linhas_antes
  before update on public.conexoes_obra_linhas
  for each row execute function private.conexoes_linha_antes();

-- Só os campos que mudaram; versao e antes são controle e se deduzem daqui.
-- "ia_chat" exige a marca de conexoes_aplicar E não haver pessoa logada; "banco" é o dono do banco fora disso;
-- com pessoa logada é sempre "tela". Assim o site não imita nenhuma das outras duas.
create function private.conexoes_linha_registrar() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_ia boolean := auth.uid() is null and coalesce(current_setting('conexoes.aplicando', true), '') = 'sim';
  v_antes jsonb := '{}';
  v_depois jsonb;
begin
  if tg_op = 'INSERT' then
    -- a cópia feita ao criar a obra não é mudança (a marca é posta e tirada pelo gatilho da obra; o site não tem
    -- como inserir linha); linha incluída por mudança aprovada, ou direto pelo dono do banco, é
    if coalesce(current_setting('conexoes.copiando', true), '') = 'sim' then
      return null;
    end if;
    v_depois := to_jsonb(new) - array['id', 'obra_id', 'ordem', 'obs_manual', 'perigo', 'alerta',
      'montado', 'obs', 'alterada', 'antes', 'retirada', 'versao'];
  else
    select coalesce(jsonb_object_agg(d.key, to_jsonb(old) -> d.key), '{}'), coalesce(jsonb_object_agg(d.key, d.value), '{}')
    into v_antes, v_depois
    from jsonb_each(to_jsonb(new) - array['versao', 'antes']) d
    where d.value is distinct from to_jsonb(old) -> d.key;
    if v_depois = '{}'::jsonb then
      return null;
    end if;
  end if;
  insert into public.conexoes_historico (obra_id, linha_id, quem, quem_nome, origem, antes, depois, motivo)
  values (
    new.obra_id, new.id, auth.uid(),
    case when v_ia then current_setting('conexoes.aprovado_por', true)
      else coalesce((select full_name from public.profiles where id = auth.uid()), '') end,
    case when v_ia then 'ia_chat' when auth.uid() is null then 'banco' else 'tela' end,
    v_antes, v_depois,
    case when v_ia then coalesce(current_setting('conexoes.motivo', true), '') else '' end
  );
  return null;
end
$$;
revoke all on function private.conexoes_linha_registrar() from public;
create trigger conexoes_obra_linhas_registrar
  after insert or update on public.conexoes_obra_linhas
  for each row execute function private.conexoes_linha_registrar();

-- Vale também para o dono do banco. Por comando, para recusar mesmo quando nenhuma linha casa.
create function private.conexoes_historico_fixo() returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception 'o histórico não se altera nem se apaga' using errcode = '42501';
end
$$;
revoke all on function private.conexoes_historico_fixo() from public;
create trigger conexoes_historico_fixo
  before update or delete or truncate on public.conexoes_historico
  for each statement execute function private.conexoes_historico_fixo();

-- Mudança aprovada no chat. Sem grant: só o dono do banco executa. Qualquer erro desfaz a chamada inteira.
-- mudancas: [{ tag, tipo: 'alterar' | 'incluir' | 'retirar', antes: {campo: valor}, depois: {campo: valor}, motivo }]
create function private.conexoes_aplicar(obra bigint, mudancas jsonb, aprovado_por text) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  c_campos constant text[] := array['rede', 'orig', 'borne_orig', 'term_orig', 'dest', 'borne_dest', 'term_dest',
    'cor', 'mm2', 'corte'];
  v_obra public.conexoes_obras;
  v_mudanca jsonb;
  v_tag text;
  v_tipo text;
  v_antes jsonb;
  v_depois jsonb;
  v_aceitos text[];
  v_chave text;
  v_valor jsonb;
  v_linha public.conexoes_obra_linhas;
  v_nova public.conexoes_obra_linhas;
  v_primeiros jsonb;
  v_id bigint;
  v_ids bigint[] := '{}';
begin
  if coalesce(btrim(aprovado_por), '') = '' then
    raise exception 'informe quem aprovou';
  end if;
  if jsonb_typeof(mudancas) is distinct from 'array' or mudancas = '[]'::jsonb then
    raise exception 'mudancas precisa ser uma lista com ao menos uma mudança';
  end if;
  -- a mesma trava das marcações da tela: não as bloqueia, mas segura um encerramento simultâneo
  -- chamadas simultâneas na mesma obra esperam uma pela outra (ordem das linhas incluídas, tags novas)
  perform pg_advisory_xact_lock(conexoes_aplicar.obra);
  select * into v_obra from public.conexoes_obras o where o.id = conexoes_aplicar.obra for share;
  if not found then
    raise exception 'obra não encontrada';
  end if;
  if v_obra.encerrada then
    raise exception 'obra encerrada';
  end if;

  perform set_config('conexoes.aplicando', 'sim', true);
  perform set_config('conexoes.aprovado_por', aprovado_por, true);

  for v_mudanca in select m.value from jsonb_array_elements(mudancas) with ordinality m order by m.ordinality loop
    if jsonb_typeof(v_mudanca) <> 'object' then
      raise exception 'cada mudança precisa ser um objeto';
    end if;
    select k into v_chave from jsonb_object_keys(v_mudanca) k
    where k <> all (array['tag', 'tipo', 'antes', 'depois', 'motivo']) limit 1;
    if found then
      raise exception 'chave não aceita na mudança: %', v_chave;
    end if;
    v_tag := v_mudanca ->> 'tag';
    if jsonb_typeof(v_mudanca -> 'tag') is distinct from 'string' or v_tag = '' or v_tag <> btrim(v_tag) then
      raise exception 'mudança sem tag válida: não pode ser vazia nem ter espaço nas pontas';
    end if;
    v_tipo := v_mudanca ->> 'tipo';
    if v_tipo is null or v_tipo not in ('alterar', 'incluir', 'retirar') then
      raise exception 'a linha %: tipo de mudança inválido', v_tag;
    end if;
    v_antes := coalesce(v_mudanca -> 'antes', '{}');
    v_depois := coalesce(v_mudanca -> 'depois', '{}');
    if jsonb_typeof(v_antes) <> 'object' or jsonb_typeof(v_depois) <> 'object' then
      raise exception 'a linha %: antes e depois precisam ser objetos', v_tag;
    end if;
    perform set_config('conexoes.motivo', coalesce(v_mudanca ->> 'motivo', ''), true);

    if v_tipo = 'retirar' and v_depois <> '{}'::jsonb then
      raise exception 'a linha %: retirar não aceita campos em depois', v_tag;
    end if;
    v_aceitos := case when v_tipo = 'incluir' then c_campos || 'bloco'::text else c_campos end;
    for v_chave, v_valor in select d.key, d.value from jsonb_each(v_depois) d loop
      if v_chave <> all (v_aceitos) then
        raise exception 'campo não aceito: %', v_chave;
      end if;
      if jsonb_typeof(v_valor) <> (case when v_chave in ('mm2', 'bloco') then 'number' else 'string' end) then
        raise exception 'a linha %: valor inválido no campo %', v_tag, v_chave;
      end if;
      if jsonb_typeof(v_valor) = 'string' and btrim(v_valor #>> '{}', E' \t\r\n\u00a0') = '' then
        raise exception 'a linha %: o campo % não pode ficar vazio', v_tag, v_chave;
      end if;
      if v_chave = 'mm2' then
        if v_valor::text::numeric <= 0 then
          raise exception 'a linha %: valor inválido no campo %', v_tag, v_chave;
        end if;
      elsif v_chave = 'bloco' then
        if v_valor::text !~ '^[0-9]{1,4}$' then
          raise exception 'a linha %: valor inválido no campo %', v_tag, v_chave;
        end if;
      end if;
    end loop;

    if v_tipo = 'incluir' then
      if v_antes <> '{}'::jsonb then
        raise exception 'a linha %: incluir não aceita valor anterior', v_tag;
      end if;
      select c into v_chave from unnest(v_aceitos) with ordinality u (c, n) where not v_depois ? c order by n limit 1;
      if found then
        raise exception 'a linha %: incluir exige o campo %', v_tag, v_chave;
      end if;
      -- linha retirada continua na obra: a tag dela também não se reaproveita
      if exists (select 1 from public.conexoes_obra_linhas l where l.obra_id = v_obra.id and l.tag = v_tag) then
        raise exception 'a linha % já existe nesta obra', v_tag;
      end if;
      v_nova := jsonb_populate_record(null::public.conexoes_obra_linhas, v_depois);
      if not exists (
        select 1 from public.conexoes_blocos b where b.modelo_id = v_obra.modelo_id and b.numero = v_nova.bloco
      ) then
        raise exception 'o bloco % não existe no modelo desta obra', v_nova.bloco;
      end if;
      insert into public.conexoes_obra_linhas (obra_id, bloco, ordem, tag, rede, orig, borne_orig, term_orig,
        dest, borne_dest, term_dest, cor, mm2, corte, alterada)
      values (v_obra.id, v_nova.bloco,
        (select coalesce(max(l.ordem), 0) + 1 from public.conexoes_obra_linhas l
          where l.obra_id = v_obra.id and l.bloco = v_nova.bloco),
        v_tag, v_nova.rede, v_nova.orig, v_nova.borne_orig, v_nova.term_orig,
        v_nova.dest, v_nova.borne_dest, v_nova.term_dest, v_nova.cor, v_nova.mm2, v_nova.corte, true)
      returning id into v_id;
    else
      select * into v_linha from public.conexoes_obra_linhas l
      where l.obra_id = v_obra.id and l.tag = v_tag for update;
      if not found then
        raise exception 'a linha % não existe nesta obra', v_tag;
      end if;
      if v_linha.retirada then
        raise exception 'a linha % foi retirada', v_tag;
      end if;
      -- retirar só vale para a linha exatamente como a pessoa a viu
      if v_tipo = 'retirar' then
        select c into v_chave from unnest(c_campos) with ordinality u (c, n) where not v_antes ? c order by n limit 1;
        if found then
          raise exception 'a linha %: retirar exige o valor anterior do campo %', v_tag, v_chave;
        end if;
      end if;
      -- todo valor anterior informado tem de ser o atual, e todo campo a alterar precisa do seu
      if exists (select 1 from jsonb_each(v_antes) a where a.value is distinct from to_jsonb(v_linha) -> a.key)
        or exists (select 1 from jsonb_object_keys(v_depois) k where not v_antes ? k)
      then
        raise exception 'a linha % mudou desde a leitura', v_tag;
      end if;
      v_id := v_linha.id;

      if v_tipo = 'retirar' then
        update public.conexoes_obra_linhas set retirada = true, montado = false where id = v_id;
      else
        select jsonb_object_agg(d.key, to_jsonb(v_linha) -> d.key) into v_primeiros
        from jsonb_each(v_depois) d
        where d.value is distinct from to_jsonb(v_linha) -> d.key;
        if v_primeiros is null then
          raise exception 'a linha %: nada a alterar', v_tag;
        end if;
        v_nova := jsonb_populate_record(v_linha, v_depois);
        update public.conexoes_obra_linhas set
          rede = v_nova.rede, orig = v_nova.orig, borne_orig = v_nova.borne_orig, term_orig = v_nova.term_orig,
          dest = v_nova.dest, borne_dest = v_nova.borne_dest, term_dest = v_nova.term_dest, cor = v_nova.cor,
          mm2 = v_nova.mm2, corte = v_nova.corte, montado = false, alterada = true,
          -- o da direita vence: o que já estava guardado é o primeiro valor
          antes = v_primeiros || coalesce(v_linha.antes, '{}')
        where id = v_id;
      end if;
    end if;
    v_ids := v_ids || v_id;
  end loop;

  -- o que vier depois na mesma transação não é desta aprovação
  perform set_config('conexoes.aplicando', '', true);
  perform set_config('conexoes.aprovado_por', '', true);
  perform set_config('conexoes.motivo', '', true);
  return (select count(distinct i) from unnest(v_ids) i);
end
$$;
-- Os papéis do site são citados além de public: nenhum privilégio padrão pode deixá-los executar.
revoke all on function private.conexoes_aplicar(bigint, jsonb, text) from public, anon, authenticated;
