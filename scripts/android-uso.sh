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
  risposta=$(sql "select r.response from public.rsvps r join public.league_members m on m.id = r.member_id join auth.users u on u.id = m.user_id where r.match_id = '$prossima' and u.email = 'demo@test.local'")
  if [ "$risposta" != going ]; then echo "::error::La risposta alla convocazione non e' arrivata (trovato: $risposta)"; esito=1; fi

  # il voto si da' trascinando il dito sulla barra: si cerca la prima barra sullo schermo e la si percorre
  adb shell uiautomator dump /sdcard/schermo.xml > /dev/null
  adb exec-out cat /sdcard/schermo.xml > maestro/prima-del-voto.xml
  read -r x1 x2 y < <(python3 - maestro/prima-del-voto.xml <<'PY'
import re, sys
for node in re.findall(r'<node [^>]*>', open(sys.argv[1], errors='ignore').read()):
    b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if 'SeekBar' in node and b:
        x1, y1, x2, y2 = map(int, b.groups())
        if y2 - y1 > 60:
            # la barra sta sotto il nome, poco oltre la meta' del riquadro
            print(x1 + (x2 - x1) * 30 // 100, x1 + (x2 - x1) * 92 // 100, y1 + (y2 - y1) * 62 // 100)
            break
PY
  ) || true
  if [ -z "${y:-}" ]; then
    echo "::error::Nella schermata dei voti non c'e' nessuna barra"; esito=1
  else
    adb shell input swipe "$x1" "$y" "$x2" "$y" 700
    sleep 2
    adb exec-out screencap -p > schermate/8-voto-trascinato.png
    adb shell uiautomator dump /sdcard/schermo.xml > /dev/null
    adb exec-out cat /sdcard/schermo.xml > maestro/dopo-il-voto.xml
    if ! grep -qE "Dominante|Perfetto" maestro/dopo-il-voto.xml; then echo "::error::Trascinando il dito il voto non e' cambiato"; esito=1; fi
  fi
fi

adb exec-out screencap -p > schermate/9-fine.png || true
registro
exit "$esito"
