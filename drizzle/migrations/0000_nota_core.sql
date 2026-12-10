
create type public.app_role as enum ('boss','secretaire','moderateur','eleve');
create type public.tarif_type as enum ('normal','promo');
create type public.membership_origin as enum ('programme','livre');
create type public.payment_kind as enum ('enrollment','membership');
create type public.payment_status as enum ('valide','annule');
create type public.payment_mode as enum ('mobile_money','especes','virement');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nom_complet text not null default '',
  email text,
  telephone text,
  created_at timestamptz not null default now()
);
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create or replace function public.is_finance_staff(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role in ('boss','secretaire'))
$$;
create or replace function public.is_staff(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role in ('boss','secretaire','moderateur'))
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
revoke execute on function public.is_finance_staff(uuid) from public, anon;
revoke execute on function public.is_staff(uuid) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
grant execute on function public.is_finance_staff(uuid) to authenticated, service_role;
grant execute on function public.is_staff(uuid) to authenticated, service_role;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nom_complet, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'nom_complet', ''), new.email)
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

create table public.settings (
  id int primary key default 1 check (id = 1),
  prix_renouvellement integer not null default 25000 check (prix_renouvellement >= 0),
  duree_grace_jours integer not null default 7 check (duree_grace_jours >= 0)
);
insert into public.settings (id) values (1);

create table public.promos (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  date_debut date not null,
  capacite integer not null check (capacite > 0),
  prix_normal integer not null check (prix_normal >= 0),
  prix_promo integer check (prix_promo >= 0),
  nom_promo text,
  created_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique,
  nom_complet text not null,
  email text,
  telephone text,
  created_at timestamptz not null default now()
);
create index students_email_idx on public.students (lower(email));
create index students_tel_idx on public.students (telephone);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  promo_id uuid not null references public.promos(id) on delete restrict,
  prix_convenu integer not null default 0 check (prix_convenu >= 0),
  type_tarif public.tarif_type not null default 'normal',
  nom_promo_appliquee text,
  date_limite_paiement date not null,
  created_at timestamptz not null default now(),
  unique (student_id, promo_id)
);
create index enrollments_promo_idx on public.enrollments (promo_id);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  origine public.membership_origin not null default 'programme',
  date_debut date not null,
  date_fin date not null default (current_date + interval '1 year'),
  created_at timestamptz not null default now()
);
create index memberships_student_idx on public.memberships (student_id);

create table public.receipt_counters (year int primary key, last_value int not null default 0);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  kind public.payment_kind not null,
  enrollment_id uuid references public.enrollments(id) on delete restrict,
  membership_id uuid references public.memberships(id) on delete restrict,
  montant integer not null check (montant > 0),
  date_paiement date not null default current_date,
  mode public.payment_mode not null,
  reference_transaction text,
  preuve_path text,
  numero_recu text unique,
  statut public.payment_status not null default 'valide',
  motif_annulation text,
  verifie boolean not null default false,
  verifie_par uuid,
  verifie_le timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  check ((kind = 'enrollment' and enrollment_id is not null and membership_id is null)
      or (kind = 'membership' and membership_id is not null and enrollment_id is null))
);
create index payments_enrollment_idx on public.payments (enrollment_id);
create index payments_membership_idx on public.payments (membership_id);
create unique index payments_ref_unique_valid on public.payments (lower(reference_transaction))
  where statut = 'valide' and reference_transaction is not null and reference_transaction <> '';

create table public.audit_log (
  id bigint generated always as identity primary key,
  qui uuid,
  action text not null,
  table_name text not null,
  record_id text,
  details jsonb,
  date timestamptz not null default now()
);

-- Enrollment price frozen
create or replace function public.enrollment_set_price()
returns trigger language plpgsql set search_path = public as $$
declare p public.promos;
begin
  if tg_op = 'INSERT' then
    select * into p from public.promos where id = new.promo_id;
    if new.type_tarif = 'promo' then
      if p.prix_promo is null then raise exception 'Cette promo n''a pas de tarif promotionnel.'; end if;
      new.prix_convenu := p.prix_promo;
      new.nom_promo_appliquee := p.nom_promo;
    else
      new.prix_convenu := p.prix_normal;
      new.nom_promo_appliquee := null;
    end if;
  else
    if new.prix_convenu <> old.prix_convenu or new.type_tarif <> old.type_tarif or new.promo_id <> old.promo_id or new.student_id <> old.student_id then
      raise exception 'Le prix convenu est figé à l''inscription.';
    end if;
  end if;
  return new;
end $$;
create trigger enrollment_price before insert or update on public.enrollments
for each row execute function public.enrollment_set_price();

create or replace function public.membership_set_end()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.date_fin := (new.date_debut + interval '1 year')::date;
  elsif new.date_debut <> old.date_debut then
    new.date_fin := old.date_fin + (new.date_debut - old.date_debut);
  end if;
  return new;
end $$;
create trigger membership_end before insert or update on public.memberships
for each row execute function public.membership_set_end();

-- Payments rules
create or replace function public.payment_before()
returns trigger language plpgsql security definer set search_path = public as $$
declare y int; n int;
begin
  if tg_op = 'INSERT' then
    if new.reference_transaction is not null and new.reference_transaction <> '' and exists (
      select 1 from public.payments where statut = 'valide' and lower(reference_transaction) = lower(new.reference_transaction)) then
      raise exception 'REFERENCE_DEJA_UTILISEE: la référence % a déjà été utilisée pour un autre paiement.', new.reference_transaction;
    end if;
    new.statut := 'valide'; new.verifie := false; new.verifie_par := null; new.verifie_le := null;
    new.motif_annulation := null; new.created_by := auth.uid(); new.created_at := now();
    y := extract(year from now())::int;
    insert into public.receipt_counters (year, last_value) values (y, 1)
      on conflict (year) do update set last_value = public.receipt_counters.last_value + 1
      returning last_value into n;
    new.numero_recu := 'NC-' || y || '-' || lpad(n::text, 4, '0');
    return new;
  end if;
  -- UPDATE
  if row(new.kind, new.enrollment_id, new.membership_id, new.montant, new.date_paiement, new.mode,
         new.reference_transaction, new.preuve_path, new.numero_recu, new.created_by, new.created_at)
     is distinct from row(old.kind, old.enrollment_id, old.membership_id, old.montant, old.date_paiement, old.mode,
         old.reference_transaction, old.preuve_path, old.numero_recu, old.created_by, old.created_at) then
    raise exception 'Un paiement enregistré ne peut pas être modifié. Annulez-le avec un motif.';
  end if;
  if new.statut <> old.statut then
    if old.statut = 'annule' then raise exception 'Un paiement annulé ne peut pas être rétabli.'; end if;
    if coalesce(trim(new.motif_annulation), '') = '' then raise exception 'Le motif d''annulation est obligatoire.'; end if;
  elsif new.motif_annulation is distinct from old.motif_annulation then
    raise exception 'Le motif ne peut pas être modifié.';
  end if;
  if new.verifie <> old.verifie then
    if not public.has_role(auth.uid(), 'boss') then raise exception 'Seul le boss peut vérifier un paiement.'; end if;
    new.verifie_par := case when new.verifie then auth.uid() else null end;
    new.verifie_le := case when new.verifie then now() else null end;
  else
    new.verifie_par := old.verifie_par; new.verifie_le := old.verifie_le;
  end if;
  return new;
end $$;
create trigger payment_before before insert or update on public.payments
for each row execute function public.payment_before();

create or replace function public.payment_no_delete()
returns trigger language plpgsql as $$
begin raise exception 'Aucun paiement ne peut être supprimé. Annulez-le avec un motif.'; end $$;
create trigger payment_no_delete before delete on public.payments
for each row execute function public.payment_no_delete();

create or replace function public.payment_membership_effect()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind <> 'membership' then return new; end if;
  if tg_op = 'INSERT' and new.statut = 'valide' then
    update public.memberships set date_fin = (date_fin + interval '1 year')::date where id = new.membership_id;
  elsif tg_op = 'UPDATE' and old.statut = 'valide' and new.statut = 'annule' then
    update public.memberships set date_fin = (date_fin - interval '1 year')::date where id = new.membership_id;
  end if;
  return new;
end $$;
create trigger payment_membership_effect after insert or update on public.payments
for each row execute function public.payment_membership_effect();

-- Audit
create or replace function public.write_audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare act text; rid text;
begin
  if tg_op = 'DELETE' then rid := old.id::text; act := 'suppression';
  else rid := new.id::text; act := case when tg_op = 'INSERT' then 'création' else 'modification' end; end if;
  if tg_table_name = 'payments' and tg_op = 'UPDATE' then
    if new.statut = 'annule' and old.statut = 'valide' then act := 'annulation';
    elsif new.verifie <> old.verifie then act := case when new.verifie then 'vérification' else 'dé-vérification' end; end if;
  end if;
  insert into public.audit_log (qui, action, table_name, record_id, details)
  values (auth.uid(), act, tg_table_name, rid, case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end);
  return coalesce(new, old);
end $$;
create trigger audit_promos after insert or update or delete on public.promos for each row execute function public.write_audit();
create trigger audit_students after insert or update or delete on public.students for each row execute function public.write_audit();
create trigger audit_enrollments after insert or update or delete on public.enrollments for each row execute function public.write_audit();
create trigger audit_memberships after insert or update or delete on public.memberships for each row execute function public.write_audit();
create trigger audit_payments after insert or update on public.payments for each row execute function public.write_audit();
create trigger audit_settings after update on public.settings for each row execute function public.write_audit();
create trigger audit_roles after insert or update or delete on public.user_roles for each row execute function public.write_audit();

-- Helper: student ids of current user
create or replace function public.my_student_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select id from public.students where user_id = auth.uid()
$$;
revoke execute on function public.my_student_ids() from public, anon;
grant execute on function public.my_student_ids() to authenticated, service_role;

-- Grants
grant select, insert, update on public.profiles, public.promos, public.students, public.enrollments, public.memberships, public.payments, public.settings to authenticated;
grant select on public.user_roles, public.audit_log to authenticated;
grant all on all tables in schema public to service_role;
revoke delete on public.payments from authenticated;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.settings enable row level security;
alter table public.promos enable row level security;
alter table public.students enable row level security;
alter table public.enrollments enable row level security;
alter table public.memberships enable row level security;
alter table public.payments enable row level security;
alter table public.audit_log enable row level security;
alter table public.receipt_counters enable row level security;

create policy "profiles read" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "profiles update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "roles read" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'boss')));

create policy "settings read" on public.settings for select to authenticated using (true);
create policy "settings update boss" on public.settings for update to authenticated
  using ((select public.has_role((select auth.uid()), 'boss'))) with check (true);

create policy "promos read" on public.promos for select to authenticated using (true);
create policy "promos insert" on public.promos for insert to authenticated with check ((select public.is_finance_staff((select auth.uid()))));
create policy "promos update" on public.promos for update to authenticated using ((select public.is_finance_staff((select auth.uid()))));

create policy "students read" on public.students for select to authenticated
  using ((select public.is_staff((select auth.uid()))) or user_id = (select auth.uid()));
create policy "students insert" on public.students for insert to authenticated with check ((select public.is_finance_staff((select auth.uid()))));
create policy "students update" on public.students for update to authenticated using ((select public.is_finance_staff((select auth.uid()))));

create policy "enrollments read" on public.enrollments for select to authenticated
  using ((select public.is_staff((select auth.uid()))) or student_id in (select public.my_student_ids()));
create policy "enrollments insert" on public.enrollments for insert to authenticated with check ((select public.is_finance_staff((select auth.uid()))));
create policy "enrollments update" on public.enrollments for update to authenticated using ((select public.is_finance_staff((select auth.uid()))));

create policy "memberships read" on public.memberships for select to authenticated
  using ((select public.is_staff((select auth.uid()))) or student_id in (select public.my_student_ids()));
create policy "memberships insert" on public.memberships for insert to authenticated with check ((select public.is_finance_staff((select auth.uid()))));
create policy "memberships update" on public.memberships for update to authenticated using ((select public.is_finance_staff((select auth.uid()))));

create policy "payments read" on public.payments for select to authenticated
  using ((select public.is_staff((select auth.uid())))
    or enrollment_id in (select id from public.enrollments where student_id in (select public.my_student_ids()))
    or membership_id in (select id from public.memberships where student_id in (select public.my_student_ids())));
create policy "payments insert" on public.payments for insert to authenticated with check ((select public.is_finance_staff((select auth.uid()))));
create policy "payments update" on public.payments for update to authenticated using ((select public.is_finance_staff((select auth.uid()))));

create policy "audit read boss" on public.audit_log for select to authenticated using ((select public.has_role((select auth.uid()), 'boss')));

-- Views
create view public.enrollment_balances with (security_invoker = true) as
select e.id as enrollment_id, e.student_id, e.promo_id, e.prix_convenu, e.type_tarif, e.nom_promo_appliquee,
  e.date_limite_paiement, e.created_at,
  coalesce((select sum(p.montant) from public.payments p where p.enrollment_id = e.id and p.statut = 'valide'), 0)::int as total_paye,
  greatest(e.prix_convenu - coalesce((select sum(p.montant) from public.payments p where p.enrollment_id = e.id and p.statut = 'valide'), 0), 0)::int as reste,
  case
    when e.prix_convenu - coalesce((select sum(p.montant) from public.payments p where p.enrollment_id = e.id and p.statut = 'valide'), 0) <= 0 then 'soldee'
    when e.date_limite_paiement < current_date then 'expiree'
    else 'reservee' end as statut
from public.enrollments e;

create view public.promo_stats with (security_invoker = true) as
select pr.id as promo_id, pr.nom, pr.date_debut, pr.capacite, pr.prix_normal, pr.prix_promo, pr.nom_promo,
  count(b.*) filter (where b.statut = 'soldee')::int as soldees,
  count(b.*) filter (where b.statut = 'reservee')::int as reservees,
  (pr.capacite - count(b.*) filter (where b.statut in ('soldee','reservee')))::int as restantes,
  coalesce(sum(b.total_paye), 0)::int as encaisse,
  coalesce(sum(b.reste) filter (where b.statut <> 'expiree'), 0)::int as reste_a_encaisser
from public.promos pr left join public.enrollment_balances b on b.promo_id = pr.id
group by pr.id;

grant select on public.enrollment_balances, public.promo_stats to authenticated;
