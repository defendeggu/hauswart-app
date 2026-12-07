-- Keep-alive mit echter Schreibaktivität: Supabase hat trotz der Pings auf
-- die reine Lese-Funktion vor dem Pausieren gewarnt. Jeder Aufruf schreibt
-- jetzt einen Zeitstempel in eine Tabelle mit genau einer Zeile.
create table public.keepalive_pings (
  id boolean primary key default true check (id),
  pinged_at timestamptz not null default now(),
  anzahl bigint not null default 0
);

insert into public.keepalive_pings (id) values (true);

-- Kein Zugriff für Clients; nur über die Funktion unten (security definer).
alter table public.keepalive_pings enable row level security;

create or replace function public.keepalive() returns timestamptz
language plpgsql volatile security definer set search_path = public as $$
declare
  v_jetzt timestamptz;
begin
  update public.keepalive_pings
  set pinged_at = now(), anzahl = anzahl + 1
  where id
  returning pinged_at into v_jetzt;
  return v_jetzt;
end;
$$;

revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
