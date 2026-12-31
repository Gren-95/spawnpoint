# Spawnpoint

[![Docker Hub](https://img.shields.io/docker/v/fossfrog/spawnpoint?label=Docker%20Hub&logo=docker)](https://hub.docker.com/r/fossfrog/spawnpoint)

**Modded Minecraft servers without the hassle.**

Spawnpoint is a web dashboard for running Minecraft servers at home. Each server gets its own Docker container.

![The dashboard](https://raw.githubusercontent.com/Gren-95/spawnpoint/main/screenshots/dashboard.png)

It runs Vanilla, Paper, Spigot, Purpur, Fabric, Forge, NeoForge, Quilt, BungeeCord and Velocity, using the [itzg/minecraft-server](https://github.com/itzg/docker-minecraft-server) image. [Horizon](https://github.com/horizon-rust/horizon), a server written in Rust, also works.

You can install mods, plugins and whole modpacks from Modrinth and CurseForge. CurseForge needs a free API key. If you already play a pack in Prism Launcher, export it and upload the zip.

![Browsing mods](https://raw.githubusercontent.com/Gren-95/spawnpoint/main/screenshots/mods.png)

The console is live, and files can be edited in the browser.

![The console](https://raw.githubusercontent.com/Gren-95/spawnpoint/main/screenshots/console.png)

![The file manager](https://raw.githubusercontent.com/Gren-95/spawnpoint/main/screenshots/files.png)

Spawnpoint can also make backups at night, start and stop servers on a schedule, and restart a server that crashed. Empty servers are paused after 5 minutes to save CPU. Connect a Discord channel if you want to hear about crashes and failed backups.

## Setup

You need Docker with Compose. Create a `docker-compose.yml`:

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
      - DATA_DIR=/app/data
      - PORT=3000
      - DASHBOARD_USER=admin
      - DASHBOARD_PASSWORD=yourpassword
      # Only on Docker Desktop (macOS, Windows):
      # - HOST_DATA_DIR=/your/data/path
```

Change `/your/data/path` to a folder on your computer and pick a password. Then run `docker compose up -d` and open http://localhost:3000.

### Building from source

```bash
git clone https://github.com/Gren-95/spawnpoint.git
cd spawnpoint
cp .env.example .env
docker compose up -d --build
```

## Horizon

Horizon is limited to Minecraft 26.4.1 on x86-64 and can't load mods. It also needs game files from your own copy of Minecraft. Run this once:

```sh
docker exec -it spawnpoint bun src/scripts/setupHorizon.ts
```

It gives you a link and a code to sign in with the Microsoft account that owns Minecraft. Horizon's launcher then downloads the game from Mojang, and your sign-in is deleted when it's done.

After that, create a server with the type Horizon.

If you'd rather not sign in, start Minecraft 26.4.1 once in Prism Launcher, clone this repository and run `node scripts/horizon-prepare.mjs`.

To change its settings, edit `server.toml` in the Files tab.

## Settings

Put these under `environment` in your compose file, or in `.env` if you build from source.

| Variable | Default | Description |
|---|---|---|
| `DASHBOARD_PORT` | `3000` | Port of the dashboard. Only in `.env`, otherwise change `ports` |
| `HOST_DATA_DIR` | `./data` | Full path to the data folder on the host |
| `DASHBOARD_USER`, `DASHBOARD_PASSWORD` | | Sign-in. Without them, anyone can use the dashboard |
| `PUBLIC_URL` | | Address you open Spawnpoint at, for single sign-on |
| `OIDC_ISSUER` | | Address of your OpenID Connect provider |
| `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | | Client from the provider |
| `OIDC_ALLOWED_EMAILS`, `OIDC_ALLOWED_GROUPS` | | Who may sign in, comma-separated |
| `CORS_ORIGIN` | | Other sites that may use the API, comma-separated |

## Large uploads

Spawnpoint doesn't limit upload size, but a proxy in front of it might. In nginx the setting is `client_max_body_size`. Cloudflare's free plan stops at 100 MB. For very big files it is easier to copy them into `servers/<id>` in the data folder.

## Single sign-on

You can sign in with Authentik, Authelia, Keycloak, Google or any other OpenID Connect provider. This turns off the username and password.

1. Create a confidential client at the provider. The callback address is `https://your-spawnpoint-address/api/auth/oidc/callback`.
2. Fill in `PUBLIC_URL`, `OIDC_ISSUER`, `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET`.
3. List who may sign in with `OIDC_ALLOWED_EMAILS`, `OIDC_ALLOWED_GROUPS` or both. Being on one list is enough. Only add people you trust, because Spawnpoint controls Docker on your machine.
4. Restart Spawnpoint. If it stops right away, the log says which setting is missing.

Emails only work if the provider sends `email_verified`. If it doesn't, use groups, which are read from the `groups` claim.

People stay signed in for 7 days, even after you remove them at the provider. Restarting Spawnpoint signs everyone out. If the provider is down and you are locked out, remove the `OIDC_` lines and restart.

## Development

```bash
cd backend && bun install && bun run dev
cd frontend && npm install && npm run dev
```

Run each line in its own terminal. The backend is Bun and Express with an SQLite database, and the frontend is React with Vite.
