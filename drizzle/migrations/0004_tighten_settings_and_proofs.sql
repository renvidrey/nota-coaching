drop policy if exists "settings update boss" on public.settings;
create policy "settings update boss" on public.settings for update to authenticated
  using ((select public.has_role((select auth.uid()), 'boss'::public.app_role)))
  with check ((select public.has_role((select auth.uid()), 'boss'::public.app_role)) and id = 1);

drop policy if exists "preuves read" on storage.objects;
create policy "preuves read" on storage.objects for select to authenticated
  using (bucket_id = 'preuves' and (
    (select public.is_staff((select auth.uid())))
    or name in (
      select p.preuve_path from public.payments p
      where p.preuve_path is not null and (
        p.enrollment_id in (select e.id from public.enrollments e where e.student_id in (select public.my_student_ids()))
        or p.membership_id in (select m.id from public.memberships m where m.student_id in (select public.my_student_ids()))
      )
    )
  ));