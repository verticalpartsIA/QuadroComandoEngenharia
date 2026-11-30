-- Fotos da conferência das ligações. Bucket privado: só o administrador envia e vê.
-- Não há política de update nem de delete: a foto é prova de uma confirmação e ninguém a troca ou apaga.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('quadro-fotos', 'quadro-fotos', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "admin le foto do quadro" on storage.objects
  for select to authenticated using (bucket_id = 'quadro-fotos' and (select private.is_admin()));
create policy "admin envia foto do quadro" on storage.objects
  for insert to authenticated with check (bucket_id = 'quadro-fotos' and (select private.is_admin()));
