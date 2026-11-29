-- Documents keep the name they were uploaded with (people recognize "Coastline NOA.pdf", not a hash)
-- and their size. Both are display-only; the sha256 path stays the identity.
alter table public.documents
  add column file_name text check (file_name is null or length(file_name) between 1 and 255),
  add column byte_size bigint check (byte_size is null or byte_size > 0);
grant insert (file_name, byte_size) on public.documents to authenticated;
