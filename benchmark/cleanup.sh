#!/bin/bash
# Removes everything setup.sh made, and nothing else. The downloaded images stay.
cd "$(dirname "$0")" && . ./lib.sh
for variant in sp_on sp_off ptero; do
  [ -n "$(load $variant.id)" ] && docker rm -fv "$(server_container $variant)" >/dev/null 2>&1
done
docker ps -aq --filter label=$LABEL | xargs -r docker rm -fv >/dev/null
docker volume ls -q --filter label=$LABEL | xargs -r docker volume rm >/dev/null
docker network ls -q --filter label=$LABEL | xargs -r docker network rm >/dev/null
docker network rm $WINGS_NETWORK >/dev/null 2>&1
find "$STATE" -type f ! -name results.csv -delete
echo "Removed. The results are still in $STATE/results.csv"
