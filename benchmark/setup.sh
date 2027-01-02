#!/bin/bash
# Sets up every panel with the same vanilla server and starts each once, which makes its world.
cd "$(dirname "$0")" && . ./lib.sh
if docker ps -aq --filter label=$LABEL | grep -q .; then echo "A benchmark is already set up. Run cleanup.sh first."; exit 1; fi
if pgrep -x java >/dev/null; then echo "Stop the running Java programs first. The benchmark measures the only one."; exit 1; fi

volume() { docker volume create --label $LABEL "$1" >/dev/null; }
run() { docker run -d --label $LABEL --network $NETWORK "$@" >/dev/null; }

properties() { # Spawnpoint always uses the standard port inside its container.
  printf 'level-seed=benchmark\nview-distance=10\nsimulation-distance=10\npause-when-empty-seconds=-1\nmotd=bench\n'
  [[ $1 == sp_* ]] || echo "server-port=${GAME_PORT[$1]}"
}

retry() { # Panels answer before everything behind them is ready.
  for _ in $(seq 30); do "$@" && return 0; sleep 1; done
  return 1
}

write_server_files() {
  local dir; dir=$(server_dir "$1")
  # Crafty refuses an eula.txt that ends with a line break.
  properties "$1" | docker exec -i pb-helper sh -c "cat > $dir/server.properties; printf 'eula=true' > $dir/eula.txt; chown -R $2 $dir"
}

setup_spawnpoint() {
  local variant
  volume pb-sp-data
  run --name pb-spawnpoint -e DATA_DIR=/app/data -v pb-sp-data:/app/data -v /var/run/docker.sock:/var/run/docker.sock "$SPAWNPOINT_IMAGE"
  wait_for_panel sp_on
  for variant in sp_on sp_off; do
    spawnpoint POST servers "{\"name\":\"$variant\",\"type\":\"vanilla\",\"mcVersion\":\"$MC_VERSION\",\"port\":${GAME_PORT[$variant]},\"memoryMb\":2048,\"javaVersion\":\"21\"}" | jq -r .data.id | save $variant.id
    spawnpoint PATCH "servers/$(load $variant.id)" '{"pauseWhenEmpty":false}' >/dev/null
  done
}

create_crafty_server() {
  crafty POST servers "{\"name\":\"bench\",\"monitoring_type\":\"minecraft_java\",\"minecraft_java_monitoring_data\":{\"host\":\"127.0.0.1\",\"port\":${GAME_PORT[crafty]}},\"create_type\":\"minecraft_java\",\"minecraft_java_create_data\":{\"create_type\":\"download_jar\",\"download_jar_create_data\":{\"category\":\"mc_java_servers\",\"type\":\"vanilla\",\"version\":\"$MC_VERSION\",\"mem_min\":1,\"mem_max\":2,\"server_properties_port\":${GAME_PORT[crafty]},\"agree_to_eula\":true}}}" | jq -r .data.new_server_id | save crafty.id
  [[ $(load crafty.id) == *-* ]]
}

setup_crafty() {
  local password id
  volume pb-crafty-servers
  run --name pb-crafty -v pb-crafty-servers:/crafty/servers "$CRAFTY_IMAGE"
  wait_for_panel crafty
  password=$(docker exec pb-crafty cat /crafty/app/config/default-creds.txt | jq -r .password)
  crafty POST auth/login "$(jq -n --arg p "$password" '{username:"admin",password:$p}')" | jq -r .data.token | save crafty.token
  retry create_crafty_server
  id=$(load crafty.id)
  for _ in $(seq 60); do docker exec pb-crafty test -s "/crafty/servers/$id/vanilla.jar" && break; sleep 1; done
  sleep 3 # Crafty is still writing its own files.
  crafty PATCH "servers/$id" '{"execution_command":"java -Dterminal.ansi=true -Dterminal.jline=false -Xms1024M -Xmx2048M -jar vanilla.jar nogui","java_selection":"/usr/lib/jvm/java-21-openjdk-amd64/bin/java"}' >/dev/null
}

setup_mcsm() {
  local url key manifest jar
  volume pb-mcsm-daemon; volume pb-mcsm-web
  run --name pb-mcsm-daemon -v pb-mcsm-daemon:/opt/mcsmanager/daemon/data "$MCSM_DAEMON_IMAGE"
  run --name pb-mcsm-web -v pb-mcsm-web:/opt/mcsmanager/web/data "$MCSM_WEB_IMAGE"
  wait_for_panel mcsm
  url=http://$(ip pb-mcsm-web):23333/api
  echo "$(openssl rand -hex 12)Aa1" | save mcsm.password
  curl -s -o /dev/null -H "$AJAX" -H "$JSON" "$url/auth/install" -d "$(jq -n --arg p "$(load mcsm.password)" '{username:"bench",password:$p}')"
  mcsm_sign_in
  key=$(docker exec pb-mcsm-daemon cat data/Config/global.json | jq -r .key)
  curl -s -b "$STATE/mcsm.cookies" -H "$AJAX" -H "$JSON" "$url/service/remote_service?token=$(load mcsm.token)" -d "$(jq -n --arg k "$key" '{ip:"pb-mcsm-daemon",port:24444,prefix:"",remarks:"bench",apiKey:$k}')" | jq -r .data | save mcsm.daemon
  sleep 2 # The two parts are connecting.
  curl -s -b "$STATE/mcsm.cookies" -H "$AJAX" -H "$JSON" "$url/instance?daemonId=$(load mcsm.daemon)&token=$(load mcsm.token)" -d '{"nickname":"bench","startCommand":"java -Xms1024M -Xmx2048M -jar server.jar nogui","stopCommand":"stop","cwd":"","ie":"utf-8","oe":"utf-8","type":"minecraft/java","processType":"general","createDatetime":"","lastDatetime":"","tag":[],"endTime":0,"fileCode":"utf-8","updateCommand":"","crlf":1}' | jq -r .data.instanceUuid | save mcsm.id
  manifest=$(curl -s https://launchermeta.mojang.com/mc/game/version_manifest_v2.json | jq -r ".versions[]|select(.id==\"$MC_VERSION\").url")
  jar=$(curl -s "$manifest" | jq -r .downloads.server.url)
  curl -s "$jar" | docker exec -i pb-mcsm-daemon sh -c "cat > data/InstanceData/$(load mcsm.id)/server.jar"
}

PTERO_KEYS='foreach ([2 => "app", 1 => "client"] as $type => $name) {
  $id = Pterodactyl\Models\ApiKey::generateTokenIdentifier($type); $token = Illuminate\Support\Str::random(32);
  $access = $type == 2 ? ["r_servers" => 3, "r_nodes" => 3, "r_allocations" => 3, "r_users" => 3, "r_eggs" => 3] : [];
  (new Pterodactyl\Models\ApiKey)->forceFill(["user_id" => 1, "key_type" => $type, "identifier" => $id, "token" => encrypt($token), "memo" => "bench", "allowed_ips" => []] + $access)->save();
  echo "$name=$id$token\n";
}'

setup_ptero_panel() {
  local db_password keys
  db_password=$(openssl rand -hex 12)
  volume pb-ptero-db; volume pb-ptero-var
  run --name pb-ptero-redis "$REDIS_IMAGE"
  run --name pb-ptero-db -v pb-ptero-db:/var/lib/mysql -e MARIADB_RANDOM_ROOT_PASSWORD=1 -e MARIADB_DATABASE=panel -e MARIADB_USER=pterodactyl -e MARIADB_PASSWORD="$db_password" "$MARIADB_IMAGE"
  run --name pb-ptero-panel -v pb-ptero-var:/app/var -e APP_URL=http://pb-ptero-panel -e APP_ENV=production -e APP_ENVIRONMENT_ONLY=false -e APP_TIMEZONE=UTC \
    -e APP_SERVICE_AUTHOR=bench@example.com -e DB_HOST=pb-ptero-db -e DB_PORT=3306 -e DB_DATABASE=panel -e DB_USERNAME=pterodactyl -e DB_PASSWORD="$db_password" \
    -e CACHE_DRIVER=redis -e SESSION_DRIVER=redis -e QUEUE_CONNECTION=redis -e REDIS_HOST=pb-ptero-redis "$PTERO_IMAGE"
  wait_for_panel ptero
  artisan() { docker exec pb-ptero-panel php artisan "$@"; }
  retry artisan migrate --seed --force >/dev/null 2>&1
  artisan p:user:make --email=bench@example.com --username=bench --name-first=b --name-last=b --admin=1 --no-password -n >/dev/null
  artisan p:location:make --short=b --long=b -n >/dev/null
  artisan p:node:make -n --name=bench --description=b --locationId=1 --fqdn=pb-wings --public=1 --scheme=http --proxy=0 --maintenance=0 --maxMemory=8192 --overallocateMemory=0 \
    --maxDisk=20480 --overallocateDisk=0 --uploadSize=100 --daemonListeningPort=8080 --daemonSFTPPort=2022 --daemonBase="$1/volumes" >/dev/null
  keys=$(artisan tinker --execute="$PTERO_KEYS")
  sed -n 's/^app=//p' <<<"$keys" | save ptero.app_key
  sed -n 's/^client=//p' <<<"$keys" | save ptero.client_key
}

setup_wings() { # Wings hands its folders to other containers, so they need the same path inside and outside.
  volume pb-wings-config; volume pb-wings-data
  docker exec pb-ptero-panel php artisan p:node:configuration 1 | save wings.yml
  python3 -I - "$STATE/wings.yml" "$1" "$WINGS_NETWORK" <<'PY'
import sys, yaml
path, base, network = sys.argv[1:]
config = yaml.safe_load(open(path))
config.setdefault('system', {}).update(
    root_directory=base, data=f'{base}/volumes', archive_directory=f'{base}/archives', backup_directory=f'{base}/backups',
    tmp_directory=f'{base}/tmp', log_directory=f'{base}/log',
    machine_id={'enabled': True, 'directory': f'{base}/run/machine-id'}, passwd={'enabled': False, 'directory': f'{base}/run/etc'})
config['docker'] = {'network': {  # The usual address range is often taken.
    'name': network, 'network_mode': network, 'driver': 'bridge', 'interface': '172.31.77.1',
    'interfaces': {'v4': {'subnet': '172.31.77.0/24', 'gateway': '172.31.77.1'}}}}
yaml.safe_dump(config, open(path, 'w'))
PY
  docker run --rm -i -v pb-wings-config:/config -v pb-wings-data:/data "$REDIS_IMAGE" sh -c 'cat > /config/config.yml; chmod 600 /config/config.yml; mkdir -p /data/run/machine-id /data/run/etc' < "$STATE/wings.yml"
  run --name pb-wings -v /var/run/docker.sock:/var/run/docker.sock -v pb-wings-config:/etc/pterodactyl -v "pb-wings-data:$1" "$WINGS_IMAGE"
}

setup_ptero() {
  local base=/var/lib/docker/volumes/pb-wings-data/_data url allocation server
  setup_ptero_panel "$base"
  setup_wings "$base"
  sleep 4
  url=http://$(ip pb-ptero-panel)/api/application
  app() { curl -s -H "Authorization: Bearer $(load ptero.app_key)" -H 'accept: application/json' -H "$JSON" "$url/$1" "${@:2}"; }
  app nodes/1/allocations -d "{\"ip\":\"0.0.0.0\",\"ports\":[\"${GAME_PORT[ptero]}\"]}" >/dev/null
  allocation=$(app nodes/1/allocations | jq '.data[0].attributes.id')
  server=$(app servers -d "{\"name\":\"bench\",\"user\":1,\"egg\":5,\"docker_image\":\"$YOLK_IMAGE\",\"startup\":\"java -Xms1024M -Xmx2048M -jar {{SERVER_JARFILE}}\",\"environment\":{\"SERVER_JARFILE\":\"server.jar\",\"VANILLA_VERSION\":\"$MC_VERSION\"},\"limits\":{\"memory\":3584,\"swap\":0,\"disk\":5000,\"io\":500,\"cpu\":0,\"threads\":null},\"feature_limits\":{\"databases\":0,\"allocations\":0,\"backups\":0},\"allocation\":{\"default\":$allocation}}")
  jq -r .attributes.uuid <<<"$server" | save ptero.id
  for _ in $(seq 60); do [[ $(app servers/1 | jq -r .attributes.status) == null ]] && break; sleep 1; done
}

docker network create --label $LABEL $NETWORK >/dev/null
setup_spawnpoint & setup_crafty & setup_mcsm & setup_ptero & wait
docker run -d --label $LABEL --name pb-helper -v pb-sp-data:/sp -v pb-crafty-servers:/crafty -v pb-mcsm-daemon:/mcsm -v pb-wings-data:/ptero "$REDIS_IMAGE" sleep infinity >/dev/null
for variant in $VARIANTS; do
  [[ -n $(load "$variant.id") && $(load "$variant.id") != null ]] || { echo "$variant: couldn't create the server"; exit 1; }
done
write_server_files sp_on 1000:1000; write_server_files sp_off 1000:1000; write_server_files crafty 1000:0
write_server_files mcsm 0:0; write_server_files ptero 988:988

failed=0
for variant in $VARIANTS; do
  before_start "$variant"; start_server "$variant"
  if wait_until_done "$variant" 90; then echo "$variant: ready"; else echo "$variant: the server did not start"; failed=1; fi
  stop_server "$variant"; wait_until_stopped || { echo "$variant: the server did not stop"; failed=1; }
done
exit $failed
