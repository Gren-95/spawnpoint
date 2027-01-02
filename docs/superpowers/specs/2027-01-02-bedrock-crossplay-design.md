# Bedrock players on Java servers (#115)

Status: approved on 2 January 2027. Covers part A. Part B gets its own design after A is merged.

## Why
Friends on phones and consoles should be able to play in the same world as friends on Java, without knowing what Geyser is.

## Approaches
- **A. Plugins in the server.** Small, and Bedrock players need no Java account. Only works where Geyser and Floodgate run.
- **B. A separate ViaProxy and Geyser container.** Works in front of vanilla and older servers, but used about 800 MB in a test, and players must own Java Edition on a server that checks accounts.
- **Decided by the owner:** both, A first.

## Where A works
- Paper, Purpur and Spigot from 1.20.5. ViaVersion is added when the server is older than the Minecraft version Geyser expects
- Fabric and NeoForge, only on the version the newest Geyser expects
- Elsewhere the switch is disabled and says why

## Turning it on
1. Download everything first. Geyser and ViaVersion come from Modrinth, as does Floodgate for Fabric and NeoForge. Floodgate for Paper comes from GeyserMC, checked against its SHA-256
2. Pick the first port from 19132 that is free for both TCP and UDP, and add both to the extra ports
3. Write Geyser's settings: port, `auth-type: floodgate` and `advertise-addresses`. A short file is enough, Geyser adds the rest
4. Set `enforce-secure-profile=false`. The switch says that this turns off signed chat
5. Ask for a restart if the server is running

## While it is on
- The address is found as for Bedrock servers, and written again at each start. The Bedrock address in Settings wins
- Each start installs a newer Geyser and Floodgate if there is one, because phones update by themselves. If that fails, the server starts with what it has
- If Geyser logs that signaling will not start, show that Bedrock players can't join, and why
- The server's page shows the address and port to enter

## Turning it off
Remove Geyser and Floodgate, close both ports and turn signed chat on again. ViaVersion stays, since the owner may use it. Worlds and player data are not touched.

## Limits
- No database change: the installed files and extra ports say whether it is on
- `key.pem` lets someone skip the account check. Never show, log or send it
- Floodgate puts a dot before Bedrock names. Op, kick, ban and allowlist must work with it

## Done when
- Tests cover versions, ports, settings, turning off and failed downloads
- A phone has joined a Paper server on 26.4.1 and an older one
- README no longer says that the two can't play together
