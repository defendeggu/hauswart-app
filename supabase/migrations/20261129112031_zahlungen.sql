-- Auszahlungen: der Verwalter bestätigt pro Familie und Periode, dass das
-- Guthaben ausbezahlt wurde. Nur für abgeschlossene Perioden, weil der
-- Betrag erst dann feststeht. Der Betrag wird als Wert festgehalten
-- (Rappen), damit spätere Änderungen nichts rückwirkend verfälschen.
create table public.zahlungen (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references public.periods (id),
  family_id uuid not null references public.families (id),
  betrag_rappen integer not null check (betrag_rappen >= 0),
  bezahlt_am date not null,
  bestaetigt_von uuid references public.profiles (id) default auth.uid(),
  bemerkung text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint zahlungen_eine_pro_familie_und_periode unique (period_id, family_id)
);

create trigger zahlungen_set_updated_at
  before update on public.zahlungen
  for each row execute function public.set_updated_at();

create trigger zahlungen_audit
  after insert or update or delete on public.zahlungen
  for each row execute function public.write_audit_log();

create function public.zahlungen_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.periods where id = new.period_id and status = 'abgeschlossen'
  ) then
    raise exception 'Eine Zahlung kann erst bestätigt werden, wenn die Periode abgeschlossen ist';
  end if;
  if new.bezahlt_am > (now() at time zone 'Europe/Zurich')::date then
    raise exception 'Das Zahlungsdatum darf nicht in der Zukunft liegen';
  end if;
  new.bestaetigt_von := auth.uid();
  return new;
end;
$$;

create trigger zahlungen_guard
  before insert or update on public.zahlungen
  for each row execute function public.zahlungen_guard();

-- Eine Periode mit bestätigten Zahlungen darf nicht wieder geöffnet werden,
-- sonst könnten sich die Beträge nachträglich ändern.
create function public.periods_block_reopen_with_payments() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'abgeschlossen' and new.status = 'offen'
     and exists (select 1 from public.zahlungen where period_id = old.id) then
    raise exception 'Für diese Periode sind schon Zahlungen bestätigt. Zuerst die Zahlungen zurücknehmen.';
  end if;
  return new;
end;
$$;

create trigger periods_block_reopen_with_payments
  before update on public.periods
  for each row execute function public.periods_block_reopen_with_payments();

alter table public.zahlungen enable row level security;

create policy zahlungen_select on public.zahlungen
  for select
  using (public.is_admin() or family_id = public.my_family_id());

create policy zahlungen_insert on public.zahlungen
  for insert
  with check (public.is_admin());

create policy zahlungen_update on public.zahlungen
  for update
  using (public.is_admin())
  with check (public.is_admin());

create policy zahlungen_delete on public.zahlungen
  for delete
  using (public.is_admin());
