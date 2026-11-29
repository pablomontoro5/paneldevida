-- Todo lo que guarda el panel: una fila por usuario y clave
-- (las mismas claves que en localStorage: viajes, habitos-lista, objetivos:2026...).
create table public.datos (
  -- De quién es la fila. Si no se indica, se usa el usuario que hace la petición.
  -- Si se borra la cuenta, se borran también sus datos (on delete cascade).
  usuario_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  clave text not null,
  valor jsonb not null,
  -- Para saber qué cambio es más reciente al sincronizar.
  actualizado timestamptz not null default now(),
  -- Un usuario no puede tener dos filas con la misma clave.
  primary key (usuario_id, clave)
);

-- Sin esto, cualquiera con la clave pública podría leer la tabla entera.
alter table public.datos enable row level security;

-- Solo los usuarios con sesión iniciada pueden usar la tabla, y nadie más.
grant select, insert, update, delete on public.datos to authenticated;

-- Una regla por operación: cada usuario solo toca sus propias filas.
create policy "Cada usuario ve sus datos" on public.datos
  for select to authenticated
  using ((select auth.uid()) = usuario_id);

create policy "Cada usuario añade sus datos" on public.datos
  for insert to authenticated
  with check ((select auth.uid()) = usuario_id);

create policy "Cada usuario cambia sus datos" on public.datos
  for update to authenticated
  using ((select auth.uid()) = usuario_id)
  with check ((select auth.uid()) = usuario_id);

create policy "Cada usuario borra sus datos" on public.datos
  for delete to authenticated
  using ((select auth.uid()) = usuario_id);
