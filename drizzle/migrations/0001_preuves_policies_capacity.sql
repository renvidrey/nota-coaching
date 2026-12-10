
create policy "preuves insert staff" on storage.objects for insert to authenticated
  with check (bucket_id = 'preuves' and (select public.is_finance_staff((select auth.uid()))));
create policy "preuves read" on storage.objects for select to authenticated
  using (bucket_id = 'preuves' and (
    (select public.is_staff((select auth.uid())))
    or name in (select preuve_path from public.payments where preuve_path is not null)
  ));

create or replace function public.enrollment_capacity()
returns trigger language plpgsql security definer set search_path = public as $$
declare r int;
begin
  select restantes into r from public.promo_stats where promo_id = new.promo_id;
  if r is not null and r <= 0 then raise exception 'Cette promo est complète.'; end if;
  return new;
end $$;
create trigger enrollment_capacity before insert on public.enrollments
for each row execute function public.enrollment_capacity();
