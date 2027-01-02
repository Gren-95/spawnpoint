# Spawnpoint

[![Docker Hub](https://img.shields.io/docker/v/fossfrog/spawnpoint?label=Docker%20Hub&logo=docker)](https://hub.docker.com/r/fossfrog/spawnpoint)

**Modded Minecraft servers without the hassle.**

Spawnpoint is a web dashboard for running Minecraft servers at home. Each server gets its own Docker container.

![The dashboard](https://raw.githubusercontent.com/Gren-95/spawnpoint/main/screenshots/dashboard.png)

## What it does

**Servers.** Run Vanilla, Paper, Spigot, Purpur, Fabric, Forge, NeoForge, Quilt, BungeeCord and Velocity servers, using the [itzg/minecraft-server](https://github.com/itzg/docker-minecraft-server) image. [Horizon](#horizon), a server written in Rust, also works, and so do [Bedrock](#bedrock) servers for phones and consoles.

**Mods.** Install mods, plugins and whole modpacks from Modrinth and CurseForge. CurseForge needs a free API key, which you add in Settings. If you already play a pack in Prism Launcher, export it and upload the zip.

![Browsing mods](https://raw.githubusercontent.com/Gren-95/spawnpoint/main/screenshots/mods.png)

**Console and files.** Follow the live console, run commands and edit files in the browser.

![The console](https://raw.githubusercontent.com/Gren-95/spawnpoint/main/screenshots/console.png)

![The file manager](https://raw.githubusercontent.com/Gren-95/spawnpoint/main/screenshots/files.png)

**Upkeep.** Spawnpoint can make backups at night, start and stop servers on a schedule, and restart a server that crashed. Empty servers are paused after 5 minutes to save CPU. Connect a Discord channel to hear about crashes and failed backups.

Each server has a Status tab with its CPU, memory and players over the last hour.

![The status tab](https://raw.githubusercontent.com/Gren-95/spawnpoint/main/screenshots/status.png)

**Light.** Spawnpoint itself uses about 50 MB of memory. The [benchmark](https://github.com/Gren-95/spawnpoint/blob/main/benchmark/BENCHMARK.md) compares it with Crafty, MCSManager and Pterodactyl.

## Install

Use the Docker image. You need Docker with Compose. Create a `docker-compose.yml`:

```yaml
services:
  spawnpoint:
    image: fossfrog/spawnpoint:latest
    container_name: spawnpoint
    restart: unless-stopped
    ports:
      - "3000:3000"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
      - /your/data/path:/app/data
    environment:
      - DASHBOARD_USER=admin
      - DASHBOARD_PASSWORD=yourpassword
      # On Docker Desktop:
      # - HOST_DATA_DIR=/your/data/path
```

Change `/your/data/path` to a folder on your computer and pick a password. Then run `docker compose up -d` and open http://localhost:3000.

To update, run `docker compose pull` and then `docker compose up -d`.

## Settings

These go under `environment` in your `docker-compose.yml`. Run `docker compose up -d` after changing them. To use another port, change the first number under `ports`.

| Variable | Description |
|---|---|
| `DASHBOARD_USER`, `DASHBOARD_PASSWORD` | Sign-in. Without them, anyone can use the dashboard |
| `HOST_DATA_DIR` | Full path to the data folder on the host. Usually found by itself |
| `CORS_ORIGIN` | Other sites that may use the API, comma-separated |
| `PUBLIC_URL` | Address you open Spawnpoint at, for single sign-on |
| `OIDC_ISSUER` | Address of your OpenID Connect provider |
| `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | Client from the provider |
| `OIDC_ALLOWED_EMAILS`, `OIDC_ALLOWED_GROUPS` | Who may sign in, comma-separated |

### Single sign-on

You can sign in with Authentik, Authelia, Keycloak, Google or any other OpenID Connect provider. This turns off the username and password.

1. Create a confidential client at the provider. The callback address is `https://your-spawnpoint-address/api/auth/oidc/callback`.
2. Fill in `PUBLIC_URL`, `OIDC_ISSUER`, `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET`.
3. List who may sign in with `OIDC_ALLOWED_EMAILS`, `OIDC_ALLOWED_GROUPS` or both. Being on one list is enough. Only add people you trust, because Spawnpoint controls Docker on your machine.
4. Run `docker compose up -d`. If Spawnpoint stops right away, the log says which setting is missing.

Emails only work if the provider sends `email_verified`. If it doesn't, use groups, which are read from the `groups` claim.

People stay signed in for 7 days, even after you remove them at the provider. Restarting Spawnpoint signs everyone out. If the provider is down and you are locked out, remove the `OIDC_` lines and run `docker compose up -d`.

## AI assistants

Spawnpoint has an MCP server, so an assistant like Claude can check on your servers, start and stop them, make backups and run console commands. It has no tools to delete servers, edit files or restore backups, but console commands have full operator rights.

Turn it on in Settings. You get a key and a command that adds it to Claude Code. Any other assistant works too if it lets you set an `Authorization` header. Use https if you reach Spawnpoint over the internet.

## Horizon

Horizon uses far less memory than a normal server. It only runs Minecraft 26.4.1 on x86-64 and can't load mods.

It needs game files from your own copy of Minecraft, so run this once:

```sh
docker exec -it spawnpoint bun src/scripts/setupHorizon.ts
```

It gives you a link and a code to sign in with the Microsoft account that owns Minecraft. Horizon's launcher then downloads the game from Mojang, and your sign-in is deleted when it's done.

After that, create a server with the type Horizon. Its settings are in `server.toml` in the Files tab.

If you'd rather not sign in, start Minecraft 26.4.1 once in Prism Launcher, clone this repository and run `node scripts/horizon-prepare.mjs`.

## Bedrock

Create a server with the type Bedrock. Players on your network can join with your computer's IP address and the port of the server.

For play over the internet, fill in your public IP address under Bedrock in Settings, and forward the port in your router for both TCP and UDP. A Bedrock server gives all players the same address, so with a public one, players at home need a router that supports NAT loopback.

On Docker Desktop, fill in your computer's own IP address, because Spawnpoint can't find it there.

If players at home get the error Terracotta (InitialConnection-149) and the computer running Spawnpoint uses Tailscale, turn Tailscale off and try again. If that helps, another device is probably sharing your home network over Tailscale, which sends the server's replies the wrong way. Turn Tailscale back on and run `sudo tailscale set --accept-routes=false` on the Spawnpoint computer. It then can't use any networks shared over Tailscale, but devices running Tailscale themselves still work.

Java players can't join a Bedrock server. Add-ons go in through the Files tab.

### Bedrock players on a Java server

Turn on Bedrock players in the server's Settings tab, and restart it if it is running. The Status tab then shows the address and port to enter. Your friends don't need Java Edition, and their names start with a dot.

This works on Paper, Purpur and Spigot from 1.20.5, and on Fabric and NeoForge when they run the newest Minecraft version [Geyser](https://geysermc.org) supports. It installs Geyser and Floodgate, keeps them up to date at each start, and turns off signed chat. The notes above about the internet, Docker Desktop and Tailscale count here too.

Keep `key.pem` in the Floodgate folder secret. With it, someone could join as another player.

## Development

You only need this to change Spawnpoint itself. The backend is Bun and Express with an SQLite database, and the frontend is React with Vite.

To build and run it in Docker:

```sh
git clone https://github.com/Gren-95/spawnpoint.git
cd spawnpoint
cp .env.example .env
docker compose up -d --build
```

Settings go in `.env` here, including `DASHBOARD_PORT` if you want another port.

To work on the code with live reload, install [Bun](https://bun.sh) and Node, then run:

```sh
npm run dev
```

This starts the backend on port 3000 and the frontend on http://localhost:5173. Stop the Docker version first, because it uses port 3000 too. `npm test` runs the tests.
