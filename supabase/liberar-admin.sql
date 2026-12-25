-- NutriClinical: dá ao ADMINISTRADOR também as funções de profissional.
-- Supabase > SQL Editor > New query > cole TUDO > Run. Pode rodar mais de uma vez.
-- O administrador passa a ter os PRÓPRIOS pacientes; os pacientes dos outros
-- profissionais continuam invisíveis para ele.
create or replace function public.is_nutri()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('nutri', 'admin') and active);
$$;

create or replace function public.my_owner_id()
returns uuid language sql stable security definer set search_path = public as $$
  select case when role in ('nutri', 'admin') then id else nutri_id end
    from public.profiles where id = auth.uid();
$$;

create or replace function public.get_my_professional()
returns table (display_name text, full_name text, profession text, council text)
language sql stable security definer set search_path = public as $$
  select p.display_name, p.full_name, p.profession, p.council
    from public.profiles p
   where p.id = public.my_owner_id() and p.role in ('nutri', 'admin');
$$;
