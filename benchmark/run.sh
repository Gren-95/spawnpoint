#!/bin/bash
# Measures one panel at a time, in a different order each round. Takes about 75 seconds per panel and round.
cd "$(dirname "$0")" && . ./lib.sh
ROUNDS=${1:-3}
SETTLE_SECONDS=15
WINDOW_SECONDS=20
RESULTS=$STATE/results.csv

cgroup() { echo "/sys/fs/cgroup/system.slice/docker-$(docker inspect "$1" --format '{{.Id}}').scope"; }
container_bytes() { for c in $1; do awk '/^(anon|shmem|kernel) /{s+=$2} END{printf "%d\n",s}' "$(cgroup "$c")/memory.stat"; done | awk '{s+=$1} END{printf "%d",s}'; }
container_cpu() { for c in $1; do awk '/^usage_usec/{print $2}' "$(cgroup "$c")/cpu.stat"; done | awk '{s+=$1} END{printf "%d",s}'; }
java_bytes() { [ -z "$1" ] && echo 0 || awk '/^Rss(Anon|Shmem)/{s+=$2} END{printf "%d",s*1024}' "/proc/$1/status"; }
java_cpu() { [ -z "$1" ] && echo 0 || awk '{printf "%d",($14+$15)*10000}' "/proc/$1/stat"; }

measure() { # containers, Java process: prints panel MiB and panel CPU in percent of one core, without Minecraft
  local cpu java time
  cpu=$(container_cpu "$1"); java=$(java_cpu "$2"); time=$(date +%s%6N)
  sleep $WINDOW_SECONDS
  cpu=$(($(container_cpu "$1") - cpu)); java=$(($(java_cpu "$2") - java)); time=$(($(date +%s%6N) - time))
  awk -v m="$(container_bytes "$1")" -v j="$(java_bytes "$2")" -v c=$cpu -v jc=$java -v t=$time 'BEGIN{printf "%.1f,%.2f",(m-j)/1048576,(c-jc)*100/t}'
}

tick_ms() {
  { send_command "$1" 'tick query'; sleep 1; in_helper "cat $(server_dir "$1")/logs/latest.log"; } 2>/dev/null | grep -oE 'time per tick: [0-9.]+' | tail -1 | grep -oE '[0-9.]+'
}

run_round() { # round, variant
  local variant=$2 idle running started start_ms
  # shellcheck disable=SC2086
  docker start ${PANEL[$variant]} >/dev/null
  wait_for_panel "$variant" || { echo "$variant, round $1: the panel did not start"; return; }
  docker start ${PANEL[$variant]} >/dev/null # Wings gives up when it is faster than its panel.
  sleep $SETTLE_SECONDS
  idle=$(measure "${PANEL[$variant]}")

  before_start "$variant"
  started=$(date +%s%3N); start_server "$variant"
  if wait_until_done "$variant" 90; then
    start_ms=$(($(date +%s%3N) - started))
    sleep $SETTLE_SECONDS
    running=$(measure "${PANEL[$variant]} $(server_container "$variant")" "$(pgrep -x java | head -1)")
    echo "$variant,$1,$idle,$running,$start_ms,$(tick_ms "$variant")" >> "$RESULTS"
    echo "$variant, round $1: done"
  else
    echo "$variant, round $1: the server did not start"
  fi
  stop_server "$variant"; wait_until_stopped || echo "$variant, round $1: the server did not stop"
  sleep 2
  docker stop -t 5 ${PANEL[$variant]} >/dev/null
}

echo "variant,round,idle_mib,idle_cpu,running_mib,running_cpu,start_ms,tick_ms" > "$RESULTS"
# shellcheck disable=SC2046
docker stop -t 5 $(docker ps -q --filter label=$LABEL --filter name=pb- | grep -v "$(docker ps -q --filter name=pb-helper)") >/dev/null
read -ra order <<<"$VARIANTS"
for round in $(seq "$ROUNDS"); do
  for variant in "${order[@]}"; do run_round "$round" "$variant"; done
  order=("${order[@]:1}" "${order[0]}")
done
echo; cat "$RESULTS"; echo; echo "Averages"
awk -F, 'NR>1{n[$1]++; for(i=3;i<=8;i++) s[$1,i]+=$i} END{for(v in n) printf "%s (%d rounds): idle %.1f MiB %.2f%%, running %.1f MiB %.2f%%, start %.2f s, tick %.1f ms\n",v,n[v],s[v,3]/n[v],s[v,4]/n[v],s[v,5]/n[v],s[v,6]/n[v],s[v,7]/n[v]/1000,s[v,8]/n[v]}' "$RESULTS"
