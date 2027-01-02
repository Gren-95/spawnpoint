#!/bin/bash
# Shared by the other scripts. Sign-ins and results are kept in STATE, outside the project.
STATE=${BENCHMARK_STATE:-/tmp/spawnpoint-benchmark}
SPAWNPOINT_IMAGE=${SPAWNPOINT_IMAGE:-spawnpoint-spawnpoint} # What `docker compose build` makes.
CRAFTY_IMAGE=registry.gitlab.com/crafty-controller/crafty-4:latest
MCSM_WEB_IMAGE=githubyumao/mcsmanager-web:latest
MCSM_DAEMON_IMAGE=githubyumao/mcsmanager-daemon:latest
PTERO_IMAGE=ghcr.io/pterodactyl/panel:latest
WINGS_IMAGE=ghcr.io/pterodactyl/wings:latest
YOLK_IMAGE=ghcr.io/pterodactyl/yolks:java_21
MARIADB_IMAGE=mariadb:11
REDIS_IMAGE=redis:alpine

MC_VERSION=1.21.11
LABEL=panelbench=1
NETWORK=panelbench
WINGS_NETWORK=pb_ptero_nw
JSON='content-type: application/json'
AJAX='x-requested-with: XMLHttpRequest'

VARIANTS="sp_on sp_off crafty mcsm ptero"
declare -A GAME_PORT=([sp_on]=25590 [sp_off]=25593 [crafty]=25590 [mcsm]=25590 [ptero]=25594)
declare -A PANEL=(
  [sp_on]="pb-spawnpoint" [sp_off]="pb-spawnpoint" [crafty]="pb-crafty" [mcsm]="pb-mcsm-daemon pb-mcsm-web"
  [ptero]="pb-ptero-redis pb-ptero-db pb-ptero-panel pb-wings"
)

mkdir -p "$STATE" && chmod 700 "$STATE"
save() { (umask 077; cat > "$STATE/$1"); }
load() { cat "$STATE/$1" 2>/dev/null; }
ip() { docker inspect "$1" --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'; }
in_helper() { docker exec pb-helper sh -c "$1"; }

# Where the helper container sees each server's files.
server_dir() {
  case $1 in
    sp_on|sp_off) echo "/sp/servers/$(load "$1.id")" ;;
    crafty) echo "/crafty/$(load crafty.id)" ;;
    mcsm) echo "/mcsm/InstanceData/$(load mcsm.id)" ;;
    ptero) echo "/ptero/volumes/$(load ptero.id)" ;;
  esac
}

# The container Minecraft runs in, when that isn't the panel's own.
server_container() {
  case $1 in
    sp_on|sp_off) echo "mc-server-$(load "$1.id")" ;;
    ptero) load ptero.id ;;
  esac
}

spawnpoint() { curl -s -X "$1" -H "$JSON" "http://$(ip pb-spawnpoint):3000/api/$2" -d "${3:-{\}}"; }
crafty() { curl -sk -X "$1" -H "Authorization: Bearer $(load crafty.token)" "https://$(ip pb-crafty):8443/api/v2/$2" ${3:+-d "$3"}; }
mcsm_get() { curl -s -b "$STATE/mcsm.cookies" -H "$AJAX" "http://$(ip pb-mcsm-web):23333/api/protected_instance/$1?uuid=$(load mcsm.id)&daemonId=$(load mcsm.daemon)&token=$(load mcsm.token)$2"; }
ptero_client() { curl -s -H "Authorization: Bearer $(load ptero.client_key)" -H 'accept: application/json' -H "$JSON" "http://$(ip pb-ptero-panel)/api/client/servers/$(load ptero.id | cut -d- -f1)/$1" -d "$2"; }

# Restarting MCSManager ends its sign-ins.
mcsm_sign_in() {
  local url; url=http://$(ip pb-mcsm-web):23333/api
  curl -s -o /dev/null -c "$STATE/mcsm.cookies" -H "$AJAX" -H "$JSON" "$url/auth/login" -d "$(jq -n --arg p "$(load mcsm.password)" '{username:"bench",password:$p}')"
  curl -s -b "$STATE/mcsm.cookies" -H "$AJAX" "$url/auth/token" | jq -r .data | save mcsm.token
}

# Everything a start needs beforehand, so it isn't timed.
before_start() {
  case $1 in
    sp_on) spawnpoint PUT settings/faster_start '{"value":true}' >/dev/null ;;
    sp_off) spawnpoint PUT settings/faster_start '{"value":false}' >/dev/null ;;
    mcsm) mcsm_sign_in ;;
  esac
  in_helper "rm -f $(server_dir "$1")/logs/latest.log"
}

start_server() {
  case $1 in
    sp_on|sp_off) spawnpoint POST "servers/$(load "$1.id")/start" ;;
    crafty) crafty POST "servers/$(load crafty.id)/action/start_server" ;;
    mcsm) mcsm_get open ;;
    ptero) ptero_client power '{"signal":"start"}' ;;
  esac >/dev/null
}

stop_server() {
  case $1 in
    sp_on|sp_off) spawnpoint POST "servers/$(load "$1.id")/stop" ;;
    crafty) crafty POST "servers/$(load crafty.id)/action/stop_server" ;;
    mcsm) mcsm_get stop ;;
    ptero) ptero_client power '{"signal":"stop"}' ;;
  esac >/dev/null
}

send_command() {
  case $1 in
    sp_on|sp_off) docker exec "$(server_container "$1")" rcon-cli "$2" ;;
    crafty) crafty POST "servers/$(load crafty.id)/stdin" "$2" ;;
    mcsm) mcsm_get command "&command=${2// /%20}" ;;
    ptero) ptero_client command "{\"command\":\"$2\"}" ;;
  esac
}

is_done() { in_helper "grep -q 'Done (' $(server_dir "$1")/logs/latest.log 2>/dev/null"; }

wait_until_done() { # variant, seconds
  local end=$((SECONDS + $2))
  until is_done "$1"; do [ $SECONDS -lt $end ] || return 1; done
}

wait_until_stopped() { # Only one server runs at a time.
  for _ in $(seq 600); do pgrep -x java >/dev/null || return 0; sleep 0.1; done
  return 1
}

wait_for_panel() {
  local url
  case $1 in
    sp_on|sp_off) url=http://$(ip pb-spawnpoint):3000/ ;;
    crafty) url=https://$(ip pb-crafty):8443/login ;;
    mcsm) url=http://$(ip pb-mcsm-web):23333/ ;;
    ptero) url=http://$(ip pb-ptero-panel)/auth/login ;;
  esac
  for _ in $(seq 600); do [[ $(curl -skL -o /dev/null -m 2 -w '%{http_code}' "$url") == 200 ]] && return 0; sleep 0.1; done
  return 1
}
