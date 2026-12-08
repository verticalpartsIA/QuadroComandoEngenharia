begin;

create schema vp_bancada;
revoke all on schema vp_bancada from public, anon, authenticated;
grant usage on schema vp_bancada to authenticated;

create table vp_bancada.members (
  id uuid primary key references auth.users(id),
  name text not null check (length(trim(name)) between 1 and 120),
  role text not null check (role in ('engenharia','operador')),
  active boolean not null default true
);

create table vp_bancada.procedures (
  id uuid primary key default gen_random_uuid(),
  model text not null check (length(model) between 1 and 60),
  step integer not null check (step between 1 and 5),
  revision integer not null check (revision > 0),
  title text not null check (length(title) between 1 and 160),
  instructions text not null check (length(instructions) between 1 and 12000),
  checklist text[] not null check (cardinality(checklist) between 1 and 30),
  needs_photo boolean not null default false,
  reference_image text,
  published_by text not null,
  published_by_id uuid not null references vp_bancada.members(id),
  published_at timestamptz not null default now(),
  unique (model, step, revision)
);

create table vp_bancada.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (length(code) between 1 and 60),
  model text not null,
  serial text unique check (length(serial) between 1 and 100),
  step integer not null default 1 check (step between 1 and 6),
  created_at timestamptz not null default now(),
  released_at timestamptz,
  released_by text,
  released_by_id uuid references vp_bancada.members(id)
);

create table vp_bancada.executions (
  order_id uuid not null references vp_bancada.orders(id),
  step integer not null,
  procedure_id uuid not null references vp_bancada.procedures(id),
  started_at timestamptz not null default now(),
  started_by text not null,
  started_by_id uuid not null references vp_bancada.members(id),
  completed_at timestamptz,
  completed_by text,
  completed_by_id uuid references vp_bancada.members(id),
  checked text[],
  photo text,
  primary key (order_id, step)
);

create table vp_bancada.issues (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references vp_bancada.orders(id),
  step integer not null check (step between 1 and 6),
  description text not null check (length(description) between 1 and 2000),
  raised_at timestamptz not null default now(),
  raised_by text not null,
  raised_by_id uuid not null references vp_bancada.members(id),
  photo text,
  resolution text check (length(resolution) between 1 and 2000),
  resolved_at timestamptz,
  resolved_by text,
  resolved_by_id uuid references vp_bancada.members(id)
);
create index on vp_bancada.issues (order_id, resolved_at);
create index on vp_bancada.executions (procedure_id);

revoke all on all tables in schema vp_bancada from public, anon, authenticated;
alter table vp_bancada.members enable row level security;
alter table vp_bancada.procedures enable row level security;
alter table vp_bancada.orders enable row level security;
alter table vp_bancada.executions enable row level security;
alter table vp_bancada.issues enable row level security;

create function vp_bancada.validate_image(image text) returns void
language plpgsql set search_path = '' as $$
begin
  if image is not null and (length(image) > 1400000
    or image !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$') then
    raise exception 'Use uma imagem JPG, PNG ou WebP de até 1 MB.';
  end if;
end;
$$;

create function vp_bancada.request(action text, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor vp_bancada.members;
  selected_order vp_bancada.orders;
  selected_procedure vp_bancada.procedures;
  selected_execution vp_bancada.executions;
  result jsonb;
  image text;
  model_code text;
  selected_step integer;
  lines text[];
  expected_step integer;
begin
  select * into actor from vp_bancada.members where id = auth.uid() and active;
  if not found then raise exception 'Seu acesso à Bancada Digital precisa ser liberado.' using errcode = '42501'; end if;

  if action = 'board' then
    return jsonb_build_object(
      'member', jsonb_build_object('name', actor.name, 'role', actor.role),
      'orders', (select coalesce(jsonb_agg(to_jsonb(o) || jsonb_build_object('started',
        exists(select 1 from vp_bancada.executions e where e.order_id = o.id and e.step = o.step),
        'open_issues', (select count(*) from vp_bancada.issues i where i.order_id = o.id and i.resolved_at is null))
        order by o.created_at desc), '[]'::jsonb) from vp_bancada.orders o),
      'procedures', (select coalesce(jsonb_agg((to_jsonb(p) - 'reference_image') || jsonb_build_object('has_image', p.reference_image is not null)
        order by p.model, p.step, p.revision desc), '[]'::jsonb) from vp_bancada.procedures p),
      'issues', (select coalesce(jsonb_agg((to_jsonb(i) - 'photo') || jsonb_build_object('has_photo', i.photo is not null)
        order by i.raised_at desc), '[]'::jsonb) from vp_bancada.issues i)
    );
  end if;

  if action = 'procedure_image' then
    return coalesce((select to_jsonb(reference_image) from vp_bancada.procedures
      where id = (payload->>'id')::uuid), 'null'::jsonb);
  end if;

  if action = 'publish' then
    if actor.role <> 'engenharia' then raise exception 'A Engenharia publica os procedimentos.' using errcode = '42501'; end if;
    model_code := upper(trim(payload->>'model'));
    selected_step := (payload->>'step')::integer;
    image := payload->>'image';
    if image is null and payload->>'reference_from' is not null then
      select reference_image into image from vp_bancada.procedures
      where id = (payload->>'reference_from')::uuid and model = model_code and step = selected_step;
    end if;
    perform vp_bancada.validate_image(image);
    select array_agg(trim(label) order by position) into lines
      from jsonb_array_elements_text(payload->'checklist') with ordinality as items(label, position);
    if lines is null or exists (select 1 from unnest(lines) as x where length(x) not between 1 and 240)
      or cardinality(lines) <> (select count(distinct x) from unnest(lines) as x) then
      raise exception 'Informe itens de checklist distintos, com até 240 caracteres cada.';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(model_code || ':' || selected_step::text, 0));
    if coalesce((select max(revision) from vp_bancada.procedures where model = model_code and step = selected_step), 0)
      is distinct from (payload->>'previous_revision')::integer then
      raise exception 'Já existe outra revisão publicada. Atualize a lista e revise o seu conteúdo.';
    end if;
    insert into vp_bancada.procedures
      (model, step, revision, title, instructions, checklist, needs_photo, reference_image, published_by, published_by_id)
    values (model_code, selected_step, (payload->>'previous_revision')::integer + 1,
      trim(payload->>'title'), trim(payload->>'instructions'), lines,
      coalesce((payload->>'needs_photo')::boolean, false), image, actor.name, actor.id)
    returning to_jsonb(procedures) - 'reference_image' into result;
    return result;
  end if;

  if action = 'create_order' then
    if actor.role <> 'engenharia' then raise exception 'A Engenharia cadastra as ordens.' using errcode = '42501'; end if;
    model_code := upper(trim(payload->>'model'));
    if not exists (select 1 from vp_bancada.procedures where model = model_code and step = 1) then
      raise exception 'Publique o procedimento de furação para este modelo antes de criar a ordem.';
    end if;
    insert into vp_bancada.orders (code, model, serial)
      values (upper(trim(payload->>'code')), model_code, nullif(upper(trim(payload->>'serial')), ''))
      returning to_jsonb(orders) into result;
    return result;
  end if;

  if action not in ('detail','execution_image','issue_image','begin','complete','raise','resolve','release','set_serial')
    or action is null then raise exception 'Operação inválida.'; end if;
  if action in ('detail','execution_image','issue_image') then
    select * into selected_order from vp_bancada.orders where id = (payload->>'order_id')::uuid;
  else
    select * into selected_order from vp_bancada.orders where id = (payload->>'order_id')::uuid for update;
  end if;
  if not found then raise exception 'Ordem de produção não encontrada.'; end if;

  if action = 'detail' then
    return jsonb_build_object(
      'order', to_jsonb(selected_order),
      'executions', (select coalesce(jsonb_agg((to_jsonb(e) - 'photo')
        || jsonb_build_object('has_photo', e.photo is not null) order by e.step), '[]'::jsonb)
        from vp_bancada.executions e where e.order_id = selected_order.id),
      'issues', (select coalesce(jsonb_agg((to_jsonb(i) - 'photo')
        || jsonb_build_object('has_photo', i.photo is not null) order by i.raised_at desc), '[]'::jsonb)
        from vp_bancada.issues i where i.order_id = selected_order.id)
    );
  end if;

  if action = 'execution_image' then
    return coalesce((select to_jsonb(photo) from vp_bancada.executions
      where order_id = selected_order.id and step = (payload->>'step')::integer), 'null'::jsonb);
  end if;

  if action = 'issue_image' then
    return coalesce((select to_jsonb(photo) from vp_bancada.issues
      where order_id = selected_order.id and id = (payload->>'id')::uuid), 'null'::jsonb);
  end if;

  if action in ('resolve','release','set_serial') and actor.role <> 'engenharia' then
    raise exception 'Esta ação exige acesso da Engenharia.' using errcode = '42501';
  end if;
  if selected_order.released_at is not null then raise exception 'Ordem já liberada.'; end if;

  if action in ('begin','complete','raise') then
    expected_step := (payload->>'step')::integer;
    if expected_step is distinct from selected_order.step then
      raise exception 'A etapa mudou. Atualize a ordem antes de continuar.';
    end if;
  end if;

  case action
    when 'begin' then
      select * into selected_procedure from vp_bancada.procedures
      where model = selected_order.model and step = selected_order.step order by revision desc limit 1;
      if not found then raise exception 'A Engenharia precisa publicar o procedimento desta etapa.'; end if;
      if (payload->>'procedure_id')::uuid is distinct from selected_procedure.id
        and not exists (select 1 from vp_bancada.executions
          where order_id = selected_order.id and step = selected_order.step) then
        raise exception 'O procedimento foi atualizado. Confira a nova revisão antes de iniciar.';
      end if;
      insert into vp_bancada.executions (order_id, step, procedure_id, started_by, started_by_id)
        values (selected_order.id, selected_order.step, selected_procedure.id, actor.name, actor.id)
        on conflict (order_id, step) do nothing;
    when 'complete' then
      select * into selected_execution from vp_bancada.executions
        where order_id = selected_order.id and step = selected_order.step;
      if not found then raise exception 'Inicie a etapa antes de concluir.'; end if;
      select * into selected_procedure from vp_bancada.procedures where id = selected_execution.procedure_id;
      select array_agg(label order by label) into lines from jsonb_array_elements_text(payload->'checked') as items(label);
      if lines is distinct from (select array_agg(label order by label) from unnest(selected_procedure.checklist) as items(label)) then
        raise exception 'Confira todos os itens da revisão usada nesta etapa.';
      end if;
      image := payload->>'image';
      perform vp_bancada.validate_image(image);
      if selected_procedure.needs_photo and image is null then raise exception 'Anexe a foto obrigatória.'; end if;
      update vp_bancada.executions set completed_at = now(), completed_by = actor.name, completed_by_id = actor.id,
        checked = selected_procedure.checklist, photo = image
        where order_id = selected_order.id and step = selected_order.step;
      update vp_bancada.orders set step = step + 1 where id = selected_order.id;
    when 'raise' then
      image := payload->>'image';
      perform vp_bancada.validate_image(image);
      insert into vp_bancada.issues (id, order_id, step, description, raised_by, raised_by_id, photo)
        values ((payload->>'id')::uuid, selected_order.id, selected_order.step,
          trim(payload->>'description'), actor.name, actor.id, image)
        on conflict (id) do nothing;
    when 'resolve' then
      update vp_bancada.issues set resolution = trim(payload->>'resolution'),
        resolved_at = now(), resolved_by = actor.name, resolved_by_id = actor.id
        where order_id = selected_order.id and id = (payload->>'id')::uuid and resolved_at is null;
      if not found then raise exception 'O desvio já foi tratado ou não pertence a esta ordem.'; end if;
    when 'set_serial' then
      update vp_bancada.orders set serial = nullif(upper(trim(payload->>'serial')), '') where id = selected_order.id;
    when 'release' then
      if selected_order.step <> 6 then raise exception 'Conclua todas as etapas antes de liberar.'; end if;
      if exists (select 1 from vp_bancada.issues where order_id = selected_order.id and resolved_at is null) then
        raise exception 'Trate os desvios em aberto antes de liberar.';
      end if;
      update vp_bancada.orders set released_at = now(), released_by = actor.name, released_by_id = actor.id where id = selected_order.id;
  end case;
  return jsonb_build_object('id', selected_order.id);
exception when unique_violation then
  raise exception 'Já existe um registro com este código ou número de série.';
end;
$$;

create function public.vp_bancada_request(action text, payload jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path = '' as $$
  select vp_bancada.request(action, payload);
$$;

revoke all on all functions in schema vp_bancada from public, anon, authenticated;
revoke all on function public.vp_bancada_request(text, jsonb) from public, anon, authenticated;
grant execute on function vp_bancada.request(text, jsonb) to authenticated;
grant execute on function public.vp_bancada_request(text, jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
