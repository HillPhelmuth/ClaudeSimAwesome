# Claude 5.6 Opus Games

Five games that run in the browser, and one website to play them from.

| Game | Genre | What you do |
|---|---|---|
| [Awesome Racing](./awesome-racing) | Racing | Race up to seven rivals at Laguna Seca, or drive 10 km of Highway 1 through Big Sur, in weather that changes the road. |
| [The Long Count](./awesome-boxing) | Sports | Fight one heavyweight night from the ring walks to the scorecards, and work your own corner between rounds. |
| [Awesome Snowboard](./awesome-snowboard) | Sports | Ride an open 8 x 8 km mountain: pistes, backcountry, a terrain park and village streets. |
| [Awesome Fighter](./awesome-fighter) | Fighting | Pick one of six fighters for the arcade ladder, two-player matches or a detailed training room. |
| [Hollowspire](./awesome-towers) | Tower Defense | Build and fuse towers without a timer, then fight beside them across three maps. |

The games are made for a desktop browser with a keyboard, WebGL 2 and hardware acceleration. Each game's README covers its controls and how to run it alone.

## Play them all

[awesome-56opus-games](./awesome-56opus-games) is the website. With Node.js 24:

```powershell
cd awesome-56opus-games
npm run dev
```

Then open http://127.0.0.1:4173. Its [README](./awesome-56opus-games/README.md) covers deployment to Netlify.

Awesome Fighter and Awesome Snowboard also have online play. That needs each game's own server, so the website offers local play only.
