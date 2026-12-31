# Spawnpoint

[![Docker Hub](https://img.shields.io/docker/v/fossfrog/spawnpoint?label=Docker%20Hub&logo=docker)](https://hub.docker.com/r/fossfrog/spawnpoint)

A self-hosted Minecraft server management dashboard. Run and manage multiple Minecraft servers from a single web UI, with real-time console, file management, backups, and player tracking — all containerized with Docker.

## Screenshots

<!-- Dashboard overview showing server cards with status, RAM, CPU, and player counts -->
![Dashboard](screenshots/dashboard.png)

<!-- Server console with real-time log output and command input -->
![Console](screenshots/console.png)

<!-- File manager showing directory tree and file editor -->
![File Manager](screenshots/files.png)

<!-- Mods/Plugins tab with Modrinth browser and missing mod installer -->
![Mods](screenshots/mods.png)

<!-- New server creation form with type and version selection -->
![New Server](screenshots/new-server.png)

## Features

- Start, stop, and monitor multiple Minecraft servers
- Real-time console with command input via WebSocket
- File manager with editor, upload, download, and conflict resolution
- World backups with modpack version detection (BCC, CurseForge, Modrinth, MultiMC)
- Player list with online count
- Import servers from Prism Launcher exports
- Supports NeoForge, Fabric, Forge, and vanilla via [itzg/minecraft-server](https://github.com/itzg/docker-minecraft-server)
- Vanilla servers in Rust with [Horizon](https://github.com/horizon-rust/horizon), which use far less memory than Java
- Discord messages when a server crashes, a backup fails, a modpack install finishes or the disk fills up
- Warns on the dashboard when the disk is 85% full, and again at 95%
- Suggests server mods and plugins by purpose, such as banning, permissions and land protection, and installs what they need
- Start, stop or restart several servers at once, with a warning when players are online
- Restarts a server after a crash, and gives up after 3 crashes in a row (can be turned off per server)
- Automatic backups with quiet hours and a size limit, skipping servers where nothing changed
- Pauses empty servers so they use almost no CPU until someone joins (can be turned off per server)

## Requirements

- Docker with Compose
- Docker socket access (the dashboard manages containers on your behalf)

## Setup

Create a `docker-compose.yml`:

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
      # Optional — only needed on Docker Desktop (macOS/Windows):
      # - HOST_DATA_DIR=/your/data/path
```

Replace `/your/data/path` with an absolute path on your host where server data will be stored.

Start it:

```bash
docker compose up -d
```

Open `http://localhost:3000` in your browser.

### Building from source

```bash
git clone https://github.com/Gren-95/spawnpoint.git
cd spawnpoint
cp .env.example .env  # edit as needed
docker compose up -d --build
```

## Horizon servers

Horizon only runs Minecraft 26.4.1, on x86-64 hosts, and cannot load Forge, NeoForge or Fabric mods. It reads game files from your own copy of Minecraft, so prepare them once:

1. Create a 26.4.1 instance in Prism Launcher and start it once.
2. On the machine that runs Spawnpoint, run `node scripts/horizon-prepare.mjs` from a checkout of this repository. If Prism is not in its usual place, add the path to its folder.
3. Create a server with the type Horizon. The first start takes a little longer while its Docker image is built.

Change its settings in `server.toml`, in the Files tab.

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `DASHBOARD_PORT` | `3000` | Port the dashboard listens on |
| `HOST_DATA_DIR` | `./data` | Absolute path on the host for server data storage |
| `DASHBOARD_USER` | — | Username for dashboard access (unset = no auth) |
| `DASHBOARD_PASSWORD` | — | Password for dashboard access (unset = no auth) |
| `PUBLIC_URL` | — | Address you open Spawnpoint at. Needed for single sign-on |
| `OIDC_ISSUER` | — | Address of your OpenID Connect provider |
| `OIDC_CLIENT_ID` | — | Client ID from the provider |
| `OIDC_CLIENT_SECRET` | — | Client secret from the provider |
| `OIDC_ALLOWED_EMAILS` | — | Emails that may sign in, comma-separated |
| `OIDC_ALLOWED_GROUPS` | — | Groups that may sign in, comma-separated |
| `CORS_ORIGIN` | — | Allowed CORS origin(s), comma-separated, or `*`. Unset = same-origin only |

## Large uploads

Spawnpoint has no upload limit of its own. If large files fail, the limit is usually in a proxy in front of it. In nginx, raise `client_max_body_size`. Cloudflare's free plan stops at 100 MB. You can also copy files straight into `servers/<id>` in your data folder.

## Single sign-on

Spawnpoint can sign people in through any OpenID Connect provider, such as Authentik, Authelia, Keycloak or Google. This replaces the username and password.

1. Create a confidential client at your provider with the callback address `https://your-spawnpoint-address/api/auth/oidc/callback`.
2. Set `PUBLIC_URL`, `OIDC_ISSUER`, `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET` in `.env`.
3. Set `OIDC_ALLOWED_EMAILS`, `OIDC_ALLOWED_GROUPS` or both. A match in either is enough. Everyone who gets in can control Docker on the host, so keep the lists short.
4. Restart Spawnpoint. It stops with a message in the log if a setting is missing.

An email only counts if the provider marks it as verified. If yours does not send `email_verified`, use a group instead. Groups are read from the `groups` claim.

A sign-in lasts 7 days. Removing someone at the provider does not end a sign-in they already have, so restart Spawnpoint to sign everyone out at once. If the provider is down and you need to get in, remove the `OIDC_` lines from `.env` and restart.

## Development

**Backend** (Bun + Express + TypeScript):
```bash
cd backend
bun install
bun run dev
```

**Frontend** (Vite + React + TypeScript):
```bash
cd frontend
npm install
npm run dev
```

The frontend dev server proxies API requests to the backend at `http://localhost:3001`.

## Tech stack

**Backend**
- [Bun](https://bun.sh) — runtime and package manager
- [Express](https://expressjs.com) — HTTP server
- [Dockerode](https://github.com/apocas/dockerode) — Docker API client
- [ws](https://github.com/websockets/ws) — WebSocket server for real-time console
- [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) — embedded database for server configs and backups
- [archiver](https://github.com/archiverjs/node-archiver) — backup zip creation
- [yauzl](https://github.com/thejoshwolfe/yauzl) — zip extraction for Prism imports

**Frontend**
- [React](https://react.dev) — UI framework
- [Vite](https://vitejs.dev) — dev server and build tool
- [Tailwind CSS](https://tailwindcss.com) — styling
- [Zustand](https://zustand-demo.pmnd.rs) — client state management
- [React Router](https://reactrouter.com) — client-side routing
- [Lucide](https://lucide.dev) — icons

**Infrastructure**
- [Docker](https://www.docker.com) — containerisation
- [itzg/minecraft-server](https://github.com/itzg/docker-minecraft-server) — Minecraft server image

## How it works

Spawnpoint runs as a Docker container with access to the Docker socket. When you create or start a server, it spins up a separate `itzg/minecraft-server` container with the appropriate configuration, bind-mounting a subdirectory of `HOST_DATA_DIR` as the server's data volume.

The dashboard communicates with running servers over RCON (commands) and Docker logs (console output).