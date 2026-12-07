# hauswart-app-backup

Privates Repo mit den verschlüsselten Backups der Datenbank von
[hauswart-app](https://github.com/defendeggu/hauswart-app) und den
zeitgesteuerten Jobs:

- **Backup** (`.github/workflows/backup.yml`): jeden Sonntag 02:30 UTC ein
  Dump (Rollen, Schema, Daten inkl. Logins), mit AES-256 verschlüsselt, als
  `backups/hauswart-JJJJ-MM-TT.tar.gz.gpg`. Die neusten 52 bleiben.
- **Keep-alive** (`.github/workflows/keepalive.yml`): täglich ein kleiner
  Schreibzugriff, damit Supabase das Gratis-Projekt nicht pausiert.

Die Jobs liegen hier statt im App-Repo, weil GitHub geplante Workflows nach
60 Tagen ohne Commit abschaltet – das Backup committet hier jede Woche.

Quelle der Dateien: `hauswart-app/ops/backup-repo/`. Änderungen dort machen
und hierher kopieren.

Wie man ein Backup zurückspielt, steht im README von hauswart-app unter
„Backup zurückspielen". Die Passphrase steht in KeePassXC.
