-- Keep-alive: Supabase pausiert Gratis-Projekte nach 7 Tagen ohne
-- Datenbank-Aktivität. Die Keep-alive-Jobs (GitHub Action im Backup-Repo,
-- optional Cronjob auf eigenem Server) rufen diese Funktion mit dem
-- öffentlichen Key auf. Sie liest keine Daten, sie liefert nur die Zeit.
create function public.keepalive() returns timestamptz
language sql stable as $$
  select now();
$$;

revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
