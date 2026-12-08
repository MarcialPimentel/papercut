#!/usr/bin/env bash
# One-time setup: turns on Papercut's private Players page (play stats and the feedback inbox).
# Run it on the server as the deploy user (docs/players.md, "Turn on the Players page"):
#
#   ssh -i ~/.ssh/hormigas-deploy deploy@<hub address> "cd /opt/hub && bash -s" < deploy/hub/add-players-key.sh
#
# It makes a random key, keeps it in /opt/hub/.env (PAPERCUT_PLAYERS_KEY), adds PLAYERS_KEY to the papercut
# service, checks the file and restarts only Papercut. Safe to run twice: an existing key is kept.
# It prints the key at the end: save it in your password manager. Afterwards, copy the docker-compose.yml
# change into the hub repo (MarcialPimentel/hub).
set -euo pipefail
cd "${HUB_DIR:-/opt/hub}"   # HUB_DIR is only for rehearsing on a copy

stamp=$(date -u +%Y%m%d-%H%M%S)
compose_backup="docker-compose.yml.before-papercut-players-$stamp"
cp docker-compose.yml "$compose_backup"
restore() { cat "$compose_backup" > docker-compose.yml; echo "Put docker-compose.yml back as it was (copy: $compose_backup)."; }

echo "==> 1/3 Key"
if grep -q '^PAPERCUT_PLAYERS_KEY=' .env 2>/dev/null; then
  echo "Already made (PAPERCUT_PLAYERS_KEY is in .env)."
else
  key=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
  [ ${#key} -ge 32 ] || { echo "ERROR: could not make a key."; exit 1; }
  cp .env ".env.before-papercut-players-$stamp" 2>/dev/null || true
  printf '\nPAPERCUT_PLAYERS_KEY=%s\n' "$key" >> .env
  chmod 600 .env
  echo "Made a new key; it's in .env."
fi

echo "==> 2/3 docker-compose.yml"
if awk '/^  papercut:/{p=1;next} /^  [a-z]/{p=0} p && /PLAYERS_KEY/{f=1} END{exit !f}' docker-compose.yml; then
  echo "The papercut service already has PLAYERS_KEY."
else
  grep -q '^  papercut:' docker-compose.yml || { echo "ERROR: no papercut service. Run add-to-hub.sh first."; exit 1; }
  tmp=$(mktemp)
  awk '
    /^  papercut:/ { p=1 }
    /^  [a-z]/ && !/^  papercut:/ { p=0 }
    { print }
    p && /^    environment:/ && !done {
      print "      # Private Players page (repo: papercut, deploy/hub/add-players-key.sh): play stats and feedback."
      print "      PLAYERS_KEY: ${PAPERCUT_PLAYERS_KEY}"
      done=1
    }
  ' docker-compose.yml > "$tmp"
  cat "$tmp" > docker-compose.yml
  rm -f "$tmp"
  awk '/^  papercut:/{p=1;next} /^  [a-z]/{p=0} p && /PLAYERS_KEY/{f=1} END{exit !f}' docker-compose.yml \
    || { echo "ERROR: the papercut service has no environment: block to add PLAYERS_KEY to."; restore; exit 1; }
  echo "Added PLAYERS_KEY to the papercut service."
fi
if ! docker compose config -q; then
  echo "ERROR: docker-compose.yml doesn't check out."
  restore
  exit 1
fi

echo "==> 3/3 Restarting Papercut (the other games keep running)"
docker compose up -d papercut
for i in $(seq 1 24); do
  code=$(docker compose exec -T papercut node -e "fetch('http://localhost:8790/players').then(r=>console.log(r.status)).catch(()=>{})" 2>/dev/null || true)
  if [ "$code" = "200" ]; then
    echo "Done. The Players page is on: https://papercut.marz.gg/players"
    echo "Your key (save it in your password manager, then clear this window):"
    sed -n 's/^PAPERCUT_PLAYERS_KEY=//p' .env
    exit 0
  fi
  sleep 5
done
echo "Papercut restarted, but /players doesn't answer yet (it said: ${code:-nothing})."
echo "If the build before the play stats build is live, that's expected: the next deploy picks the key up."
