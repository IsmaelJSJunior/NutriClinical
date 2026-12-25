-- =====================================================================
-- NutriClinical — Estrutura do banco de dados no Supabase (v3, multi-profissional)
--
-- Como usar: Supabase > SQL Editor > New query > cole TUDO > Run.
-- Pode rodar de novo sem problema (o script é "idempotente").
--
-- Ideia central: cada PROFISSIONAL (nutricionista, médico, educador físico...)
-- tem a própria conta e só enxerga os PRÓPRIOS pacientes. As contas de
-- profissional são criadas pelo ADMINISTRADOR (dono da plataforma) no painel
-- de administração — não existe cadastro aberto. Cada linha de dado
-- carrega a coluna "nutri_id" = dono daquele dado. As regras de segurança (RLS)
-- garantem isso dentro do próprio banco, não só na tela.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PERFIS
--    role = 'admin'   -> dono da plataforma: cria e gerencia os profissionais e também
--                        atende os PRÓPRIOS pacientes (não vê os dos outros)
--    role = 'nutri'   -> profissional de saúde (qualquer profissão)
--    role = 'patient' -> paciente, sempre ligado a UM profissional (nutri_id)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null,
  patient_code text unique,
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists nutri_id uuid references public.profiles (id) on delete cascade;
alter table public.profiles add column if not exists full_name text not null default '';
alter table public.profiles add column if not exists display_name text not null default '';
alter table public.profiles add column if not exists profession text not null default '';
alter table public.profiles add column if not exists council text not null default '';
alter table public.profiles add column if not exists phone text not null default '';
alter table public.profiles add column if not exists active boolean not null default true;
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin', 'nutri', 'patient'));
create index if not exists profiles_nutri_id_idx on public.profiles (nutri_id);

alter table public.profiles drop constraint if exists patient_needs_code;
alter table public.profiles drop constraint if exists patient_needs_owner;
alter table public.profiles add constraint patient_needs_owner
  check (role <> 'patient' or (patient_code is not null and nutri_id is not null)) not valid;

-- Funções auxiliares usadas pelas regras de segurança (RLS).
-- "security definer" = rodam com permissão do dono, para poder ler profiles.
create or replace function public.is_nutri()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('nutri', 'admin') and active);
$$;

create or replace function public.my_patient_code()
returns text language sql stable security definer set search_path = public as $$
  -- Se o profissional do paciente for desativado, o paciente também perde o acesso aos dados.
  select pa.patient_code
    from public.profiles pa
    join public.profiles pro on pro.id = pa.nutri_id and pro.active
   where pa.id = auth.uid() and pa.role = 'patient' and pa.active;
$$;

-- Dono dos dados de quem está logado: o próprio profissional, ou o profissional do paciente.
create or replace function public.my_owner_id()
returns uuid language sql stable security definer set search_path = public as $$
  select case when role in ('nutri', 'admin') then id else nutri_id end
    from public.profiles where id = auth.uid();
$$;

-- ---------------------------------------------------------------------
-- 2. SEM CADASTRO ABERTO
--    Contas de profissional e de paciente são criadas só pelo servidor
--    (painel do administrador e tela do profissional). Removemos qualquer
--    gatilho antigo que criava profissional automaticamente.
-- ---------------------------------------------------------------------
drop trigger if exists on_auth_user_created_professional on auth.users;
drop function if exists public.handle_new_professional();

-- Dados públicos do profissional que o paciente logado pode ver (nome, profissão, registro)
create or replace function public.get_my_professional()
returns table (display_name text, full_name text, profession text, council text)
language sql stable security definer set search_path = public as $$
  select p.display_name, p.full_name, p.profession, p.council
    from public.profiles p
   where p.id = public.my_owner_id() and p.role in ('nutri', 'admin');
$$;
revoke all on function public.get_my_professional() from public, anon;
grant execute on function public.get_my_professional() to authenticated;

-- ---------------------------------------------------------------------
-- 3. TABELAS DE DADOS (todas com nutri_id = profissional dono)
-- ---------------------------------------------------------------------
-- Resumo de cada paciente (o código é único na plataforma inteira, porque é usado no login)
create table if not exists public.patients (
  code text primary key,
  nome text not null default '',
  telefone text default '',
  email text default '',
  last_report_id text,
  last_date timestamptz,
  updated_at timestamptz not null default now()
);

-- Prontuários / fichas clínicas (o conteúdo completo fica em "data")
create table if not exists public.reports (
  id text primary key,
  patient_code text not null,
  date timestamptz not null default now(),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Chat profissional <-> paciente
create table if not exists public.messages (
  id text primary key,
  patient_code text not null,
  sender text not null check (sender in ('nutri', 'patient', 'system')),
  text text not null default '',
  image_path text,
  timestamp timestamptz not null default now(),
  read boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Agenda do profissional
create table if not exists public.appointments (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Receitas salvas (cada usuário vê só as próprias)
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome_key text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  unique (owner, nome_key)
);

-- Configurações de cada profissional (calculadora, pacientes fixados...)
create table if not exists public.settings (
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Registro diário de água
create table if not exists public.water_intake (
  id text primary key,
  patient_code text not null,
  date date not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Uso diário da IA (pacientes e profissionais). Só o servidor mexe aqui.
create table if not exists public.ai_usage (
  patient_code text not null, -- código do paciente ou "pro:<id do profissional>"
  day date not null,
  count integer not null default 0,
  primary key (patient_code, day)
);

-- Coluna de dono em todas as tabelas
do $$
declare t text;
begin
  foreach t in array array['patients','reports','messages','appointments','settings','water_intake'] loop
    execute format(
      'alter table public.%I add column if not exists nutri_id uuid default public.my_owner_id() references auth.users (id) on delete cascade',
      t
    );
    execute format('alter table public.%I alter column nutri_id set default public.my_owner_id()', t);
    execute format('create index if not exists %I on public.%I (nutri_id)', t || '_nutri_id_idx', t);
  end loop;
end $$;

create index if not exists reports_patient_code_idx on public.reports (patient_code);
create index if not exists messages_patient_code_idx on public.messages (patient_code);
create index if not exists water_intake_patient_code_idx on public.water_intake (patient_code);

-- settings: uma linha por (profissional, tipo de configuração)
do $$
begin
  if exists (
    select 1 from information_schema.table_constraints
     where table_schema = 'public' and table_name = 'settings'
       and constraint_name = 'settings_pkey'
       and constraint_type = 'PRIMARY KEY'
  ) and not exists (
    select 1 from information_schema.key_column_usage
     where table_schema = 'public' and table_name = 'settings'
       and constraint_name = 'settings_pkey' and column_name = 'nutri_id'
  ) then
    delete from public.settings where nutri_id is null; -- dados antigos sem dono
    alter table public.settings drop constraint settings_pkey;
  end if;
  if not exists (
    select 1 from information_schema.table_constraints
     where table_schema = 'public' and table_name = 'settings' and constraint_name = 'settings_pkey'
  ) then
    alter table public.settings alter column nutri_id set not null;
    alter table public.settings add constraint settings_pkey primary key (nutri_id, id);
  end if;
end $$;

-- O código do paciente pertence a um profissional? (usado nas regras abaixo)
create or replace function public.owns_patient(p_code text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.patients where code = upper(p_code) and nutri_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------
-- 4. REGRAS DE SEGURANÇA (Row Level Security)
--    Sem uma regra que permita, NINGUÉM acessa. Visitantes não veem nada.
-- ---------------------------------------------------------------------
alter table public.profiles     enable row level security;
alter table public.reports      enable row level security;
alter table public.patients     enable row level security;
alter table public.messages     enable row level security;
alter table public.appointments enable row level security;
alter table public.recipes      enable row level security;
alter table public.settings     enable row level security;
alter table public.water_intake enable row level security;
alter table public.ai_usage     enable row level security; -- sem regras = só o servidor

-- Permissões básicas das tabelas. Projetos novos do Supabase podem não dar isso sozinhos;
-- quem decide QUAIS linhas cada pessoa acessa continua sendo as regras abaixo.
grant usage on schema public to authenticated, service_role;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.reports, public.patients, public.messages, public.appointments,
  public.recipes, public.settings, public.water_intake to authenticated;
grant all on public.profiles, public.reports, public.patients, public.messages, public.appointments,
  public.recipes, public.settings, public.water_intake, public.ai_usage to service_role;

-- profiles: cada um lê o próprio perfil; o profissional lê os perfis dos SEUS pacientes.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or nutri_id = auth.uid());

-- O profissional pode editar só os próprios dados de exibição (não o papel nem o dono).
revoke update on public.profiles from authenticated, anon;
grant update (full_name, display_name, profession, council, phone) on public.profiles to authenticated;
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid() and role in ('nutri', 'admin')) with check (id = auth.uid() and role in ('nutri', 'admin'));

-- patients: profissional mexe só nos seus; paciente lê o próprio resumo.
drop policy if exists patients_nutri on public.patients;
create policy patients_nutri on public.patients for all to authenticated
  using (public.is_nutri() and nutri_id = auth.uid())
  with check (public.is_nutri() and nutri_id = auth.uid());
drop policy if exists patients_self_select on public.patients;
create policy patients_self_select on public.patients for select to authenticated
  using (code = public.my_patient_code() and nutri_id = public.my_owner_id());

-- reports: profissional faz tudo nos prontuários dos seus pacientes; paciente só LÊ os próprios.
drop policy if exists reports_nutri on public.reports;
create policy reports_nutri on public.reports for all to authenticated
  using (public.is_nutri() and nutri_id = auth.uid())
  with check (public.is_nutri() and nutri_id = auth.uid() and public.owns_patient(patient_code));
drop policy if exists reports_patient_select on public.reports;
create policy reports_patient_select on public.reports for select to authenticated
  using (patient_code = public.my_patient_code() and nutri_id = public.my_owner_id());

-- messages: profissional faz tudo nas conversas dos seus pacientes; paciente lê as próprias e só envia como "patient".
drop policy if exists messages_nutri on public.messages;
create policy messages_nutri on public.messages for all to authenticated
  using (public.is_nutri() and nutri_id = auth.uid())
  with check (public.is_nutri() and nutri_id = auth.uid() and public.owns_patient(patient_code));
drop policy if exists messages_patient_select on public.messages;
create policy messages_patient_select on public.messages for select to authenticated
  using (patient_code = public.my_patient_code() and nutri_id = public.my_owner_id());
drop policy if exists messages_patient_insert on public.messages;
create policy messages_patient_insert on public.messages for insert to authenticated
  with check (
    patient_code = public.my_patient_code()
    and nutri_id = public.my_owner_id()
    and sender = 'patient'
  );

-- appointments e settings: só o próprio profissional.
drop policy if exists appointments_nutri on public.appointments;
create policy appointments_nutri on public.appointments for all to authenticated
  using (public.is_nutri() and nutri_id = auth.uid())
  with check (public.is_nutri() and nutri_id = auth.uid());
drop policy if exists settings_nutri on public.settings;
create policy settings_nutri on public.settings for all to authenticated
  using (public.is_nutri() and nutri_id = auth.uid())
  with check (public.is_nutri() and nutri_id = auth.uid());

-- recipes: cada usuário só mexe nas próprias.
drop policy if exists recipes_owner on public.recipes;
create policy recipes_owner on public.recipes for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());

-- water_intake: profissional mexe nos registros dos seus pacientes; paciente lê e grava só o próprio.
drop policy if exists water_nutri on public.water_intake;
create policy water_nutri on public.water_intake for all to authenticated
  using (public.is_nutri() and nutri_id = auth.uid())
  with check (public.is_nutri() and nutri_id = auth.uid() and public.owns_patient(patient_code));
drop policy if exists water_patient on public.water_intake;
create policy water_patient on public.water_intake for all to authenticated
  using (patient_code = public.my_patient_code() and nutri_id = public.my_owner_id())
  with check (patient_code = public.my_patient_code() and nutri_id = public.my_owner_id());

-- ---------------------------------------------------------------------
-- 5. FUNÇÃO PARA O PACIENTE ALTERAR SÓ AS FOTOS DE EVOLUÇÃO
--    (ele não pode mexer no resto do prontuário)
-- ---------------------------------------------------------------------
create or replace function public.patient_set_photos(p_report_id text, p_photos jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_code text := public.my_patient_code();
  v_owner uuid := public.my_owner_id();
begin
  if v_code is null then
    raise exception 'Apenas pacientes podem usar esta função';
  end if;
  if jsonb_typeof(p_photos) <> 'array' or jsonb_array_length(p_photos) > 60 then
    raise exception 'Lista de fotos inválida';
  end if;
  update public.reports
     set data = jsonb_set(data, '{formData,fotos}', p_photos, true),
         updated_at = now()
   where id = p_report_id and patient_code = v_code and nutri_id = v_owner;
  if not found then
    raise exception 'Prontuário não encontrado';
  end if;
end;
$$;
revoke all on function public.patient_set_photos(text, jsonb) from public, anon;
grant execute on function public.patient_set_photos(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 6. ARQUIVOS (fotos de evolução e imagens do chat) — pasta privada
--    Caminho de cada arquivo: <CODIGO_DO_PACIENTE>/<arquivo>.jpg
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('patient-files', 'patient-files', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = 3145728,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Profissional: só as pastas dos SEUS pacientes
drop policy if exists patient_files_nutri on storage.objects;
create policy patient_files_nutri on storage.objects for all to authenticated
  using (bucket_id = 'patient-files' and public.is_nutri() and public.owns_patient((storage.foldername(name))[1]))
  with check (bucket_id = 'patient-files' and public.is_nutri() and public.owns_patient((storage.foldername(name))[1]));

drop policy if exists patient_files_patient_select on storage.objects;
create policy patient_files_patient_select on storage.objects for select to authenticated
  using (bucket_id = 'patient-files' and (storage.foldername(name))[1] = public.my_patient_code());

drop policy if exists patient_files_patient_insert on storage.objects;
create policy patient_files_patient_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'patient-files' and (storage.foldername(name))[1] = public.my_patient_code());

-- ---------------------------------------------------------------------
-- 7. TEMPO REAL (atualiza a tela sozinha quando algo muda)
--    O Supabase aplica as mesmas regras acima: ninguém recebe aviso de dado alheio.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['reports','patients','messages','appointments','recipes','settings','water_intake'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
