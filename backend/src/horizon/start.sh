#!/bin/sh
set -e

if [ ! -f server.toml ]; then
  horizon-server init --yes
  # Spawnpoint makes the backups and is the dashboard.
  horizon-server config set backups.every=0 panel.bind=
fi

horizon-server config set "properties.pause-when-empty-seconds=$PAUSE_WHEN_EMPTY_SECONDS"
exec horizon-server run
