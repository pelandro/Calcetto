#!/usr/bin/env bash
# Entra nell'app con il database di prova (npm run db:start && npm run demo) e la usa davvero:
# le cinque schede, una convocazione, il selettore della data e un voto dato trascinando il dito.
set -euo pipefail
source "$(dirname "$0")/android-comune.sh"
sql() { docker exec -i supabase_db_Calcetto psql -U postgres -d postgres -Atc "$1"; }
partita() { sql "select id from public.matches where status = '$1' order by starts_at desc limit 1"; }
prossima=$(partita scheduled)
in_voto=$(partita voting)
installa "$1"

esito=0
usa .maestro/uso.yaml -e PARTITA="$prossima" -e VOTO="$in_voto" || esito=$?

if [ $esito = 0 ]; then
  # la risposta alla convocazione deve essere arrivata al database
  risposta=$(sql "select p.response from public.match_participants p join public.league_members m on m.id = p.member_id join auth.users u on u.id = m.user_id where p.match_id = '$prossima' and u.email = 'demo@test.local'")
  if [ "$risposta" != going ]; then echo "::error::La risposta alla convocazione non e' arrivata (trovato: $risposta)"; esito=1; fi
fi

adb exec-out screencap -p > schermate/9-fine.png || true
registro
exit "$esito"
