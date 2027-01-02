# Bedrock crossplay implementation plan

**Goal:** One switch that lets Bedrock players join a Java server (#115, part A).
**Spec:** `docs/superpowers/specs/2027-01-02-bedrock-crossplay-design.md`
**Architecture:** One service owns the plugins and their settings. Being on is read from files and extra ports, so the database stays the same.

## Constraints
- No new dependencies and no database change
- Nothing is written until every download has arrived and been checked
- A failed update never stops a server from starting
- `key.pem` is never read, logged or sent

## Tasks
- [x] **1. Settings file.** `backend/src/utils/geyserSettings.ts`: read and change port, address and sign-in type, keeping the rest
- [x] **2. Service.** `backend/src/services/crossplay.ts`: `getSupport`, `chooseBedrockPort`, `installCrossplay`, `readCrossplay`, `prepareCrossplay`, `removeCrossplay`. Tests in `backend/tests/crossplay.test.ts`
- [x] **3. Start and console.** Prepare before the ownership fix in `DockerManager.ts`, find the address with the server's own image, and read Geyser's "will not start" line
- [x] **4. Routes.** `GET`, `POST` and `DELETE /servers/:id/crossplay`, refused while the server is busy
- [x] **5. Pages.** Switch in the server's Settings, address and problems on its Status page, README
- [x] **6. Real servers.** Paper 26.4.1, Paper 1.21.11 and Fabric 26.4.1 start and answer. A phone joined Paper 1.21.4. Not tried: a phone on 26.4.1, and Purpur, Spigot and NeoForge

## Most likely to go wrong
- Saving the Settings form with an old port list closes the port: refresh the form after switching
- Geyser only has betas, so "stable first" sorting must not pick an old build
- An add-on such as `GeyserExtras.jar` must survive updates and turning off
- The owner removes the port by hand: show the switch as off, and let it be turned on again
- Modrinth is down: turning off still works
