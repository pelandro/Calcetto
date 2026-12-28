#!/usr/bin/env bash
# Scarica in copia/ la copia di sicurezza chiesta: una data, il numero di un'esecuzione, oppure niente per l'ultima.
set -euo pipefail
export CHIESTA=${1//[[:space:]]/}
azioni="repos/$GITHUB_REPOSITORY/actions"
if [[ $CHIESTA =~ ^[0-9]{6,}$ ]]; then
  # qui vale anche la copia fatta subito prima di un ripristino, per tornare indietro
  file=$(gh api "$azioni/runs/$CHIESTA/artifacts" | jq -r '[.artifacts[] | select((.expired | not) and (.name | startswith("copia-")))] | first | .id // empty')
elif [[ -z $CHIESTA || $CHIESTA =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
  # solo quelle fatte da main in questo repository: chi propone una modifica dalla sua copia del codice puo' usare lo stesso nome
  file=$(gh api "$azioni/artifacts?name=copia-database&per_page=100" | jq -r '
    [.artifacts[] | select(.expired | not) | select(.workflow_run | .head_branch == "main" and .head_repository_id == .repository_id)
      | select(.created_at | startswith(env.CHIESTA))] | sort_by(.created_at) | last | .id // empty')
else
  echo "::error::Scrivi la data come 2026-12-28, oppure il numero dell'esecuzione"; exit 1
fi
[ -n "$file" ] || { echo "::error::Nessuna copia disponibile${CHIESTA:+ per $CHIESTA}: durano 60 giorni"; exit 1; }
mkdir -p copia
gh api "$azioni/artifacts/$file/zip" > copia/copia.zip
unzip -q -o copia/copia.zip -d copia
ls copia/*.sql.gpg
