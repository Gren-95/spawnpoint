# Benchmark

Spawnpoint next to three other free panels, each running the same vanilla Minecraft server. Measured on 2 January 2027 by the Spawnpoint project.

In short: Spawnpoint used the least memory and is the smallest download, but it takes the longest to start a server.

## Results

Averages of three rounds. Lower is better everywhere, and the best value in each row is bold.

| | Spawnpoint | Crafty 4 | MCSManager | Pterodactyl |
|---|---|---|---|---|
| Panel memory, no server running | **48 MiB** | 58 MiB | 118 MiB | 219 MiB |
| Panel memory, one server running | **55 MiB** | 64 MiB | 119 MiB | 228 MiB |
| Panel CPU, no server running | 0.11% | **0.10%** | 0.16% | 1.36% |
| Panel CPU, one server running | **0.25%** | 0.27% | 0.34% | 1.52% |
| From pressing start until players can join | 9.8 s | **6.4 s** | 7.9 s | 6.9 s |
| Panel download | **148 MB** | 673 MB | 476 MB | 278 MB |

CPU is the share of one processor core. Panel memory and CPU leave out Minecraft itself.

## What this means

- **Memory:** Spawnpoint and Crafty are close. MCSManager uses about twice as much as Spawnpoint, and Pterodactyl about four times as much.
- **CPU:** Spawnpoint and Crafty are too close to call. Every panel uses very little.
- **Starting a server:** Spawnpoint is 2 to 3 seconds slower. Before Minecraft launches, it checks for a newer server image (about 0.7 s), and the setup script in that image runs (about 2.6 s). A later version has faster starts on by default, which took about 2 seconds off in a separate test (9.8 s to 7.7 s). The table shows the time before that change.
- **Lag:** the panel makes no difference here. An empty server needed 0.1 to 0.2 ms per tick under all four, out of the 50 ms it has.
- **Downloads:** Spawnpoint and Pterodactyl also download an image with Java when you create a server. Crafty and MCSManager already include Java.

## What was not tested

- Players, mods, or more than one server
- A dashboard open in the browser, backups and file transfers
- Other computers. Expect different numbers on yours, especially for the start time.

The panels also do different jobs. Pterodactyl, for example, is made for hosting many users across many machines, which a test with one small server doesn't show.

## How it was measured

- **Computer:** a laptop with an Intel Core i5-1345U and 16 GB of memory, on Linux with Docker 29.10.2. It was in normal use. An empty Bedrock server ran alongside until partway through the third round, and not during MCSManager's repeated rounds.
- **Panels:** Spawnpoint at commit `f35a05e`, Crafty 4.11.2, MCSManager 10.22.3 (web panel and daemon), and Pterodactyl Panel 2.0.0 with Wings 1.13.6, MariaDB 11 and Redis.
- **Server:** vanilla 1.21.11 on Java 21, with 1 GB of memory at the start and 2 GB at most. All used the same seed, a view distance of 10 and pausing when empty turned off. Each panel's server was created, started and stopped through that panel. Spawnpoint adds its own Java options, as it does for every server.
- **Order:** one panel ran at a time, and the order changed each round. MCSManager's rounds were repeated separately afterwards, because the test script had lost its sign-in.
- **Memory and CPU:** read from the containers' cgroups over 20 seconds, after 15 seconds to settle. Memory leaves out the file cache, so it is lower than what `docker stats` shows. Minecraft's own Java process was subtracted.
- **Start time:** from the request to the panel until the server logged `Done`, with the world already made.

### Each round

| | Round | Spawnpoint | Crafty 4 | MCSManager | Pterodactyl |
|---|---|---|---|---|---|
| Start time | 1 | 9.76 s | 6.50 s | 7.90 s | 7.09 s |
| | 2 | 9.94 s | 6.21 s | 8.04 s | 6.86 s |
| | 3 | 9.71 s | 6.37 s | 7.73 s | 6.84 s |
| Memory, one server running | 1 | 55.6 MiB | 63.2 MiB | 119.3 MiB | 228.4 MiB |
| | 2 | 55.4 MiB | 63.9 MiB | 119.3 MiB | 228.3 MiB |
| | 3 | 55.4 MiB | 65.9 MiB | 118.9 MiB | 227.9 MiB |
| CPU, one server running | 1 | 0.25% | 0.29% | 0.31% | 2.57% |
| | 2 | 0.29% | 0.23% | 0.35% | 1.06% |
| | 3 | 0.21% | 0.28% | 0.35% | 0.92% |

Pterodactyl's CPU use varied the most, probably because it runs scheduled tasks in the background.
