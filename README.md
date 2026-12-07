# hauswart-app

Stundenerfassung und Abrechnung für ein Hauswart-Team: eine installierbare
PWA (Vite/React/TypeScript) auf GitHub Pages mit Supabase als Backend
(Postgres, Auth, Row Level Security). Ersetzt ein Google-Formular.

**Live:** https://defendeggu.github.io/hauswart-app/

Der verbindliche Plan (Architektur, Rollen, Datenmodell, Sicherheit,
Meilensteine) steht in [docs/PLAN.md](docs/PLAN.md). Hinweise für die
Entwicklung mit Claude Code stehen in [CLAUDE.md](CLAUDE.md).

## Stand

Aktuelle Version siehe `package.json` bzw. Fusszeile der App (SemVer).

- **M0** Projektgerüst, PWA, GitHub Actions – erledigt
- **M1** Datenmodell, RLS, Trigger, Login per Benutzername – erledigt
- **M2** Hauswart-App: Stunden/Auslagen erfassen, eigene Einträge – erledigt
- **M3** Admin-Bereich: Übersicht, Einträge, Familien, Tätigkeiten, Logins – erledigt
- **M4** 2FA (Pflicht für Admins), Perioden abschliessen/wieder öffnen, Stundensatz, Audit-Log – erledigt
- **M5** Export CSV/Excel, PDF-Abrechnung pro Familie, Sammel-PDF, Jahresbericht für die GV – erledigt
- **M6** Keep-alive, verschlüsseltes Backup, Betriebsanleitung, Anleitung für die Familien – erledigt (Import der Google-Forms-Daten entfällt)
- Zusätzlich: Dunkelmodus, Auszahlungen bestätigen, mehrere Tätigkeiten auf einmal erfassen
- M7 (optional): siehe [docs/PLAN.md](docs/PLAN.md) Abschnitt 9

## Funktionen

- **Familien (Rolle hauswart):** Login per Benutzername, Stunden und Auslagen
  erfassen (auch mehrere Tätigkeiten auf einmal), eigene Einträge nach
  Periode/Monat mit Guthaben, Bearbeiten und Löschen in offenen Perioden,
  Auszahlungen sehen, Passwort ändern, 2FA freiwillig. Als App auf
  iPhone/Android installierbar. Kurzanleitung: [docs/ANLEITUNG.md](docs/ANLEITUNG.md).
- **Admins (Verwalter, Entwickler):** Übersicht pro Periode, alle Einträge
  filtern/korrigieren/nachtragen (mit Kommentar), Familien und Tätigkeiten
  pflegen, Logins mit Initial-Passwort anlegen, Passwort und 2FA
  zurücksetzen, Logins sperren, Perioden abschliessen/wieder öffnen,
  Stundensatz ändern, Audit-Log, Export (CSV/Excel), PDF-Abrechnungen und
  Jahresbericht für die GV, Auszahlungen bestätigen. 2FA ist Pflicht.
- Darstellung hell, dunkel oder wie das Gerät (Umschalter in der Fusszeile).
- Echte Namen stehen nur in der Datenbank, nie im Repo.

## Lokal entwickeln

Voraussetzungen: Node.js 24+, [Docker](https://www.docker.com/) (für die
lokale Supabase-Instanz).

```bash
npm install
cp .env.example .env.local   # und die Werte eintragen

npm run db:start             # startet lokale Supabase-Instanz (Docker)
npm run db:reset             # Migrationen + Testdaten einspielen

npm run dev                  # Dev-Server, http://localhost:5173
```

Weitere Befehle (Tests, Build, DB-Tests) siehe [CLAUDE.md](CLAUDE.md).

## Deploy

**Frontend:** Push auf `main` baut die App und deployt sie automatisch via
GitHub Actions auf GitHub Pages. Die Supabase-Verbindung kommt aus den
Repo-Variablen `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (*Settings →
Secrets and variables → Actions → Variables*, der publishable Key) – beide
sind öffentlich, siehe [docs/PLAN.md](docs/PLAN.md) Abschnitt 3.

**Backend:** Supabase-Projekt `hauswart-app` (Region Zürich), per
`supabase link` mit dem Repo verknüpft. Migrationen und Edge Functions
werden bewusst von Hand eingespielt:

```bash
npx supabase login                       # einmalig pro Rechner
npx supabase db push --remote            # neue Migrationen
npx supabase functions deploy resolve-login-email --remote=<ref> --use-api
npx supabase functions deploy admin-logins --remote=<ref> --use-api
npx supabase config diff                 # Auth-Einstellungen prüfen, dann ggf. config push
```

**Erster Admin** (nur einmal nötig, weitere Logins dann in der App unter
*Logins*): im Supabase-Dashboard unter *Authentication → Users* einen User
mit echter E-Mail anlegen („Auto Confirm User"), dann im SQL Editor:

```sql
insert into public.profiles (id, username, name, rolle)
select id, '<benutzername>', '<Name>', 'admin'
from auth.users where email = '<e-mail>';
```

## 2FA

Für Admins ist die Zwei-Faktor-Anmeldung (TOTP, z.B. Google Authenticator)
Pflicht; ohne sie gibt die Datenbank keine Admin-Rechte (AAL2 in den
RLS-Policies). Für Familien ist sie freiwillig (unter *Konto*).

Verliert jemand sein Handy, setzt ein anderer Admin unter *Logins → 2FA
zurücksetzen* die 2FA zurück. **Notfall** (kein Admin mehr mit 2FA
erreichbar): im Supabase-Dashboard im SQL Editor

```sql
delete from auth.mfa_factors
where user_id = (select id from auth.users where email = '<e-mail des admins>');
```

Danach anmelden und die 2FA neu einrichten.

## Betrieb

### Logins

Alles im Admin-Bereich unter *Logins*:

- **Neue Familie:** unter *Familien* anlegen, dann unter *Logins* ein
  Hauswart-Login mit Benutzername anlegen. Das Initial-Passwort wird einmal
  angezeigt – persönlich weitergeben. Die Familie ändert es unter *Konto*.
- **Person einer Familie wechselt:** altes Login *sperren*, dann ein neues
  Login für dieselbe Familie anlegen. Die Einträge bleiben bei der Familie.
- **Passwort vergessen:** *Passwort zurücksetzen* erzeugt ein neues.
- **Handy mit 2FA verloren:** *2FA zurücksetzen* (siehe auch Abschnitt 2FA).
- **Weiterer Admin:** Login mit Rolle *Admin* und echter E-Mail anlegen. Beim
  ersten Login richtet er die 2FA ein.

### Perioden und Abrechnung

- Unter *Perioden*: Nach Periodenende 30 Tage Nachtragsfrist, danach „bereit
  zum Abschliessen". Abschliessen macht die Periode schreibgeschützt; wieder
  öffnen nur mit Begründung (Audit-Log).
- **Stundensatz ändern:** unter *Perioden → Satz ändern*, nur für offene
  Perioden. Die nächste Periode ist meist schon angelegt und behält ihren
  Satz – bei Bedarf dort ebenfalls ändern.
- Unter *Abrechnung*: PDF pro Familie, Sammel-PDF, Jahresbericht für die GV.
  Nach der Auszahlung pro Familie *Zahlung bestätigen*. Eine Periode mit
  Zahlungen lässt sich erst nach *Zurücknehmen* wieder öffnen.

### Keep-alive

Supabase pausiert Gratis-Projekte nach 7 Tagen ohne Aktivität. Dagegen
läuft täglich der Workflow *Keep-alive* im privaten Repo
[hauswart-app-backup](https://github.com/defendeggu/hauswart-app-backup). Er
meldet sich wie die App mit dem technischen Login
`keepalive@hauswart.internal` an, ruft die Datenbankfunktion `keepalive()`
auf (schreibt einen Zeitstempel in die Tabelle `keepalive_pings`), macht eine
normale Tabellenabfrage und meldet sich wieder ab. Hintergrund: Reine
Lese-Pings mit dem öffentlichen Key hat Supabase nicht als Aktivität gezählt
(Warnung am 05.12.2026). Täglich, weil GitHub geplante Läufe oft um Stunden
verschiebt oder einzelne auslässt.

Das Keep-alive-Login hat kein Profil und sieht dank RLS keine Daten; es
erscheint nicht unter *Logins*. Sein Passwort liegt nur als Secret
`KEEPALIVE_PASSWORD` im Backup-Repo. Neues Passwort setzen: im
Supabase-Dashboard unter *Authentication → Users* beim Benutzer
`keepalive@hauswart.internal` ein neues Passwort setzen und das Secret
nachführen (`gh secret set KEEPALIVE_PASSWORD --repo
defendeggu/hauswart-app-backup`).

Letzter Ping und Anzahl: im SQL Editor `select * from keepalive_pings;`.

Die Workflows liegen im Backup-Repo, weil GitHub geplante Workflows nach 60
Tagen ohne Commit abschaltet und das Backup dort jede Woche committet. Die
Quelle steht hier unter [ops/backup-repo/](ops/backup-repo/); Änderungen
dort machen und ins Backup-Repo kopieren.

Zusätzliche Absicherung auf einem eigenen Server per Cronjob:
[ops/keepalive.sh](ops/keepalive.sh) (Anleitung im Skript).

Falls das Projekt trotzdem pausiert ist: im Supabase-Dashboard *Restore
project* klicken; die Daten bleiben erhalten.

### Backup

Jeden Sonntag 02:30 UTC erstellt der Workflow *Backup* im Backup-Repo einen
Dump (Rollen, Schema, Daten inkl. Logins), verschlüsselt ihn mit AES-256 und
legt ihn als `backups/hauswart-JJJJ-MM-TT.tar.gz.gpg` ab (die neusten 52
bleiben). Der Job schlägt fehl, wenn der Dump unvollständig aussieht – GitHub
schickt dann eine Mail. Manuell starten: im Backup-Repo unter *Actions →
Backup → Run workflow*.

Secrets im Backup-Repo:

- `SUPABASE_DB_URL` – das Datenbank-Passwort (aus KeePassXC). Die
  Verbindung „Session pooler" baut der Workflow aus den Variablen
  `SUPABASE_PROJECT_REF` und `SUPABASE_POOLER_HOST`. Alternativ darf hier die
  ganze URL stehen:
  `postgresql://postgres.<ref>:<db-passwort>@aws-0-eu-central-2.pooler.supabase.com:5432/postgres`
- `BACKUP_PASSPHRASE` – Passphrase der Verschlüsselung. **Steht in
  KeePassXC; ohne sie sind die Backups wertlos.**

Wird das Datenbank-Passwort in Supabase geändert, `SUPABASE_DB_URL` im
Backup-Repo nachführen (`gh secret set SUPABASE_DB_URL --repo
defendeggu/hauswart-app-backup`).

### Backup zurückspielen

Am sichersten in ein **neues, leeres** Supabase-Projekt (das alte bleibt zum
Vergleich bestehen). Benötigt `psql` in Version 17 (oder Docker).

```bash
# 1. Neuestes Backup aus dem Backup-Repo holen und entschlüsseln
gpg --decrypt hauswart-JJJJ-MM-TT.tar.gz.gpg > backup.tar.gz   # Passphrase aus KeePassXC
mkdir backup && tar -xzf backup.tar.gz -C backup && cd backup

# 2. In das neue Projekt einspielen (Session-pooler-URL des NEUEN Projekts)
psql --single-transaction --variable ON_ERROR_STOP=1   --file roles.sql --file schema.sql   --command 'SET session_replication_role = replica'   --file data.sql   --dbname "postgresql://postgres.<neuer-ref>:<passwort>@aws-0-eu-central-2.pooler.supabase.com:5432/postgres"

# ohne lokales psql:
# docker run --rm -it -v "$PWD:/b" -w /b postgres:17 psql ... (gleiche Argumente)
```

`SET session_replication_role = replica` schaltet die Trigger beim Einspielen
ab – sonst würden z.B. Einträge in abgeschlossenen Perioden abgelehnt.

Danach das neue Projekt in Betrieb nehmen:

1. `npx supabase link --project-ref <neuer-ref>`, dann `npx supabase
   migration repair --status applied <alle Migrationsnummern>` (das Schema
   ist schon da), `npx supabase config push`, beide Edge Functions deployen.
2. In GitHub die Variablen `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`
   (App-Repo) und `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` /
   Secret `SUPABASE_DB_URL` (Backup-Repo) auf das neue Projekt umstellen,
   Deploy neu starten.
3. Anmelden und prüfen; Passwörter und 2FA der Benutzer bleiben gültig.

### Supabase-Keys wechseln

- **Publishable Key** (öffentlich): im Dashboard unter *Settings → API Keys*
  einen neuen erzeugen, in GitHub `VITE_SUPABASE_ANON_KEY` (App-Repo) und
  `SUPABASE_PUBLISHABLE_KEY` (Backup-Repo) ersetzen, Deploy neu starten,
  dann den alten Key löschen. Ein eigener Keep-alive-Cronjob braucht den
  neuen Key ebenfalls.
- **Secret Key / service_role:** wird nur von den Edge Functions genutzt und
  dort von Supabase automatisch gesetzt. Nach einem Wechsel beide Functions
  neu deployen.
- **Datenbank-Passwort:** siehe Abschnitt Backup (`SUPABASE_DB_URL`).

### Umzug auf eine eigene Domain

1. DNS-Eintrag (CNAME) auf `defendeggu.github.io`, Domain unter *Settings →
   Pages* eintragen, HTTPS erzwingen.
2. Im App-Repo die Variable `VITE_BASE_PATH` auf `/` setzen (Build-Variable
   im Deploy-Workflow `.github/workflows/deploy.yml` anpassen).
3. In `supabase/config.toml` `site_url` auf die neue Adresse, `npx supabase
   config push`.
4. In `supabase/functions/_shared/cors.ts` die neue Adresse in
   `ALLOWED_ORIGINS` ergänzen, beide Functions neu deployen.
5. Die Familien legen die App neu auf den Startbildschirm und melden sich
   einmal neu an.

## Lizenz

MIT, siehe [LICENSE](LICENSE).
