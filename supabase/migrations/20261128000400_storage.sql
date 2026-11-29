-- Private bucket for job documents. Path: <company_id>/<job_id>/<sha256>.<ext>
-- Members can read and upload under their own company's folder. Nobody can overwrite
-- or delete through the API: uploaded documents are evidence.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-files', 'job-files', false, 26214400,
        array['application/pdf','image/jpeg','image/png','image/heic'])
on conflict (id) do nothing;

create function app.path_company(p_name text) returns uuid
language plpgsql immutable set search_path = '' as
$$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when invalid_text_representation then
  return null;
end $$;
grant execute on function app.path_company(text) to authenticated;

create policy job_files_member_read on storage.objects for select to authenticated
  using (bucket_id = 'job-files' and app.is_member(app.path_company(name)));

create policy job_files_member_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'job-files' and app.is_member(app.path_company(name)));
