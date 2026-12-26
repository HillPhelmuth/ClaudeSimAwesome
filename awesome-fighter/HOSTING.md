# Playing online

The server does two jobs: it serves the game, and it introduces players to each other. Once two players have met, the fight goes straight between their browsers when it can, and through the server when it cannot.

## On your home network

```powershell
npm run build
```

```powershell
npm run start:lan
```

It prints an address such as `http://192.168.1.20:5221`. Open that on the other device. Windows may ask whether to allow Node through the firewall; private networks are enough.

## Between two homes

The game has to be somewhere both of you can reach. Any host that runs Node 22 or newer, or a container, and allows WebSockets will do. One small machine is plenty: the server only passes along button presses.

With Node:

```powershell
npm ci
npm run build
$env:HOST = '0.0.0.0'; npm start
```

With Docker:

```powershell
docker build -t awesome-fighter .
```

```powershell
docker run -p 8080:8080 awesome-fighter
```

Then:

1. **Use HTTPS.** Most hosts add it for you. Some browsers hide gamepads from pages without it.
2. **Let WebSockets through** on `/net`, and keep the original `Host` header. The server refuses pages that come from another address.
3. **Pick a place between the players.** Distance is delay, and rollback hides delay but cannot remove it. Under about 150 ms there and back plays well.
4. Run **one copy** of the server. Rooms live in its memory, so two copies would not see each other's players.

## Settings

All are environment variables, and all are optional.

| Name | Default | Meaning |
|---|---|---|
| `PORT` | 5221 (8080 in Docker) | Port to listen on |
| `HOST` | this computer only | `0.0.0.0` lets others in |
| `ALLOWED_ORIGINS` | none | Other site addresses allowed to connect, separated by commas |
| `STUN_URLS` | none | Helps two homes find a direct route, for example `stun:stun.example.com:3478` |
| `TURN_URLS`, `TURN_USER`, `TURN_PASS` | none | A relay for routers that refuse direct connections |

`/healthz` answers `ok` while the server is running.

**You can leave STUN and TURN empty.** With nothing set, the game contacts no other company's servers, and players in different homes will usually be connected through your server. That works, with a little more delay. Adding a STUN server gives most pairs a direct route, but that server then sees the players' addresses. The TURN name and password are sent to every player's browser, so use ones made only for this.

Players who would rather not show their address to the other side can turn on **Hide my address online** in Options.

## If something is wrong

| What you see | Likely reason |
|---|---|
| "Different version" when joining | One side has an old copy open. Reload the page on both |
| Cannot connect at all | WebSockets are blocked, or the `Host` header is being changed. The server answers 403 when that happens |
| Fights are jumpy | Wi-Fi is the usual cause. Try a cable, or raise the online input delay in Options |
