#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ "$PGDATABASE" == *":6543/"* || "$PGDATABASE" == *"sslmode=disable"* ]]; then
  echo "::error::Use a TLS session connection for SUPABASE_BACKUP_URL."
  exit 1
fi
major=$(psql --dbname="$PGDATABASE" -XAtq -v ON_ERROR_STOP=1 -c 'SHOW server_version_num')
[[ "$major" =~ ^[0-9]+$ ]]
image="postgres:$((major / 10000))"
docker pull "$image" >/dev/null
STAMP=$(date -u +"%Y%m%d-%H%M%S")
echo "BACKUP_NAME=supabase-backup-${STAMP}.dump.gpg" >> "$GITHUB_ENV"
archive="supabase-backup-${STAMP}.dump.gpg"
docker run --rm --network host -e PGDATABASE -e PGSSLMODE -e PGCONNECT_TIMEOUT "$image" \
  sh -c 'exec pg_dump --dbname="$PGDATABASE" --format=custom --no-owner --no-privileges' |
  gpg --batch --pinentry-mode loopback --passphrase-fd 3 3<<<"$BACKUP_ENCRYPTION_KEY" \
    --symmetric --cipher-algo AES256 --output "$archive"
gpg --batch --pinentry-mode loopback --passphrase-fd 3 3<<<"$BACKUP_ENCRYPTION_KEY" \
  --decrypt "$archive" |
  docker run --rm -i --network none "$image" pg_restore --file=/dev/null
