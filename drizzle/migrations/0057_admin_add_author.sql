-- Adds one more author to a paper, including a published one (an administrator's correction; the server writes the audit entry).
create or replace function public.admin_add_author(_paper_id uuid, _full_name text, _email text)
returns uuid language plpgsql security definer set search_path = public as $$
declare _id uuid; _pos int;
begin
  if _full_name is null or length(trim(_full_name)) < 2 then raise exception 'Name is too short'; end if;
  perform set_config('paperly.via_correction', '1', true);
  select coalesce(max(position), 0) + 1 into _pos from public.paper_authors where paper_id = _paper_id;
  insert into public.paper_authors (paper_id, position, full_name, email)
    values (_paper_id, _pos, trim(_full_name), nullif(trim(coalesce(_email, '')), '')) returning id into _id;
  perform set_config('paperly.via_correction', '0', true);
  return _id;
end $$;
revoke all on function public.admin_add_author(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_add_author(uuid, text, text) to service_role;
