# 56Opus Games

One static website for browsing and playing the eight games in this repository. It needs `awesome-boxing`, `awesome-fighter`, `awesome-racing`, `awesome-rts`, `awesome-shooter`, `awesome-sniper`, `awesome-snowboard` and `awesome-towers` beside it.

## Run it

Use Node.js 24 and npm, from this folder.

| Command | What it does |
|---|---|
| `npm run build` | Builds the site and all eight games into `dist/` |
| `npm run preview` | Serves `dist/` at http://127.0.0.1:4173 |
| `npm run dev` | Both of the above |
| `npm test` | Checks the built site in a real browser, then plays into the first scene of every game |

A game is installed with `npm ci` when its Vite is missing. After changing a game's lockfile, run `npm ci` in that game yourself. The build writes only to this folder's `dist/`, never to a game's own.

The test uses Playwright from `awesome-boxing` and an installed Chrome or Edge. Set `BROWSER_PATH` to use another Chromium browser, and `SHOTS=1` to save pictures in `.shots/`.

## Deploy to Netlify

**From the repository:** set the base directory to `awesome-56opus-games`. `netlify.toml` supplies the build command, publish directory and Node version. Netlify installs every game from its lockfile.

**By hand:** run `npm run build` and drop the `dist` folder onto [Netlify Drop](https://app.netlify.com/drop).

Serve the site from the root of a domain. The Long Count and the library use addresses that start at `/`.

## Online modes

The published site has no server of its own, so three games are labelled **Local play**:

- **Awesome Fighter:** online matches need its Node server, with WebSockets at `/net`. The Online menu still appears and says it could not reach the server. See its [hosting guide](../awesome-fighter/HOSTING.md).
- **Coldfront:** rooms for two to four players need its Node server, also at `/net`. The Online page still appears and says so when it cannot connect. Everything else is played against the computer.
- **Awesome Snowboard:** sharing the mountain needs its Node server, also at `/net`. Without it you ride with computer riders. The browser console shows failed connections to `/net` while it looks for company.

To play online, run the game from its own folder.

## How it fits together

- `site/` is the library: plain HTML, CSS and JavaScript. The catalog is at the top of `site/app.js`.
- `build.js` lists the games. All but one are built with Vite's base set to `/<id>/` and live entirely in that folder. The exception, The Long Count, asks for `/assets/...` while running, so its files stay at the site root and only its page moves to `/boxing/`. The build stops if two different files want the same address.
- `site/covers/` holds pictures taken from the games themselves. None of them ships a cover.
- Credits and font licenses are copied next to each game and linked at the foot of the library.

## Add a game

1. Search the game's source for addresses that start with `/`. If there are none, and other files are found through `import.meta.env.BASE_URL` or relative paths, it can live in its own folder. Otherwise set `atRoot`.
2. Add it to `games` in `build.js`, with any credits or licenses under `notices`.
3. Add it to `games` in `site/app.js` with the same `id`, and put a 1600 x 900 cover in `site/covers/`. Keep the subject on the right, because the featured panel covers the left.
4. Add its way into the first scene to `enter` in `test.js`.
5. Add it to the table in the [main README](../README.md).

Do not change an `id` later. Links and saved favorites depend on it.
