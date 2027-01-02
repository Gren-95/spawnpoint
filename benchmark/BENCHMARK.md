# Benchmark

Spawnpoint next to three other free panels, each running the same vanilla Minecraft server. Measured on 2 January 2027 by the Spawnpoint project.

In short: Spawnpoint used the least memory and is the smallest download. Starting a server takes about as long as on the others with faster starts on, and about 2 seconds longer with them off.

## Results

Averages of three rounds. Lower is better everywhere, and the best value in each row is bold. Faster starts is a switch in Spawnpoint's settings, on by default.

| | Spawnpoint, faster starts on | Spawnpoint, faster starts off | Crafty 4 | MCSManager | Pterodactyl |
|---|---|---|---|---|---|
| From pressing start until players can join | 7.1 s | 9.0 s | **6.4 s** | 7.6 s | 6.8 s |
| Panel memory, no server running | **48 MiB** | **48 MiB** | 59 MiB | 118 MiB | 220 MiB |
| Panel memory, one server running | **55 MiB** | 56 MiB | 65 MiB | 119 MiB | 229 MiB |
| Panel CPU, no server running | 0.10% | **0.09%** | 0.12% | 0.14% | 1.33% |
| Panel CPU, one server running | **0.25%** | 0.27% | 0.26% | 0.29% | 1.41% |
| Panel download | **148 MB** | **148 MB** | 673 MB | 476 MB | 278 MB |

CPU is the share of one processor core. Panel memory and CPU leave out Minecraft itself.

## What this means

- **Starting a server:** Crafty is the fastest. Spawnpoint's server image runs a setup script before Minecraft. With faster starts on, that script takes less time and Spawnpoint doesn't wait for a check for a newer image.
- **A new server's first start** takes longer everywhere, as the world is made. It was not measured here. Faster starts doesn't help there.
- **Memory:** Spawnpoint and Crafty are close. MCSManager uses about twice as much as Spawnpoint, and Pterodactyl about four times as much.
- **CPU:** too close to call, except that Pterodactyl uses more. Every panel uses very little.
- **Lag:** the panel makes no difference here. An empty server needed 0.1 to 0.2 ms per tick under all of them, out of the 50 ms it has.
- **Downloads:** Spawnpoint and Pterodactyl also download an image with Java when you create a server. Crafty and MCSManager already include Java.

## What was not tested

- Players, mods, or more than one server
- A dashboard open in the browser, backups and file transfers
- Other computers. Expect different numbers on yours, especially for the start time.

The panels also do different jobs. Pterodactyl, for example, is made for hosting many users across many machines, which a test with one small server doesn't show.

## How it was measured

- **Computer:** a laptop with an Intel Core i5-1345U and 16 GB of memory, on Linux with Docker 29.10.2. It was in normal, light use, with no other Minecraft server running.
- **Panels:** Spawnpoint at commit `4a2be17`, Crafty 4.11.2, MCSManager 10.22.3 (web panel and daemon), and Pterodactyl Panel 2.0.0 with Wings 1.13.6, MariaDB 11 and Redis.
- **Server:** vanilla 1.21.11 on Java 21, with 1 GB of memory at the start and 2 GB at most. All used the same seed, a view distance of 10 and pausing when empty turned off. Each panel's server was created, started and stopped through that panel. Spawnpoint adds its own Java options, as it does for every server.
- **Order:** one panel ran at a time, and the order changed each round.
- **Memory and CPU:** read from the containers' cgroups over 20 seconds, after 15 seconds to settle. Memory leaves out the file cache, so it is lower than what `docker stats` shows. Minecraft's own Java process was subtracted.
- **Start time:** from the request to the panel until the server logged `Done`. Every server had been started once before.

### Each round

| | Round | Spawnpoint, on | Spawnpoint, off | Crafty 4 | MCSManager | Pterodactyl |
|---|---|---|---|---|---|---|
| Start time | 1 | 6.97 s | 8.82 s | 6.84 s | 7.56 s | 6.53 s |
| | 2 | 6.99 s | 8.94 s | 6.37 s | 7.41 s | 6.87 s |
| | 3 | 7.43 s | 9.18 s | 6.07 s | 7.77 s | 7.08 s |
| Memory, one server running | 1 | 55.4 MiB | 55.9 MiB | 65.4 MiB | 119.6 MiB | 228.8 MiB |
| | 2 | 55.5 MiB | 55.1 MiB | 63.9 MiB | 118.9 MiB | 228.4 MiB |
| | 3 | 55.4 MiB | 55.8 MiB | 65.3 MiB | 119.0 MiB | 229.4 MiB |
| CPU, one server running | 1 | 0.24% | 0.22% | 0.23% | 0.24% | 2.44% |
| | 2 | 0.27% | 0.28% | 0.26% | 0.35% | 0.89% |
| | 3 | 0.25% | 0.30% | 0.30% | 0.29% | 0.90% |

Pterodactyl's CPU use varied the most, probably because it runs scheduled tasks in the background.

## Run it yourself

You need Linux with systemd and cgroup v2, Docker, `jq`, `openssl`, and Python with PyYAML. Have about 6 GB of free disk space and 4 GB of free memory. Stop other Java programs first.

```sh
docker compose build      # Makes the Spawnpoint image to test
benchmark/setup.sh        # Downloads the panels and gives each the same server
benchmark/run.sh          # Three rounds, about 20 minutes. Leave the computer alone
benchmark/cleanup.sh      # Removes the test containers and worlds, but not the downloaded images
```

`setup.sh` accepts the [Minecraft EULA](https://www.minecraft.net/eula) for the test servers. It gives Spawnpoint and Wings access to Docker, and two of the servers open a port on your network while they run. Your own servers are not touched.
