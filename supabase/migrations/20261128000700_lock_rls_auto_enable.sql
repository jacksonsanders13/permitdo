-- Supabase ships public.rls_auto_enable() as the event-trigger function that turns on RLS for
-- every new public table. Event triggers don't need EXECUTE grants, so remove API access to it
-- (clears the "anon can execute SECURITY DEFINER function" advisor warning).
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
