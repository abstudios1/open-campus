# Open Campus: a free virtual office

Walk around a 2D campus with your team. Get close to someone and their video and
voice fade in; walk away and they fade out. Each company has its own office
building, and everyone shares a plaza in the middle, so people from different
companies can bump into each other and talk.

**Cost: $0.** There is no server to pay for. Browsers connect to each other
directly (peer-to-peer WebRTC, via the open-source [Trystero](https://github.com/dmotz/trystero)
library). The site itself is a handful of static files you can host for free.

## Features

- Shared **plaza** with a building for every company, a fountain square, café terrace
  and a private **Meeting Pavilion** for cross-company conversations
- One **office per company** (walk through the door to go in or out), with desks,
  lounge, kitchen and **private meeting rooms**
- **Proximity video & audio**: volume fades with distance; only people near you
  receive your camera/mic
- **Private zones**: everyone inside a meeting room hears each other, nobody outside does
- **Screen sharing** (click a shared screen to enlarge it)
- **Text chat** to everyone, to your current office, or only to people nearby, plus
  private **direct messages**, replies, emoji reactions, @mentions, editing and
  deleting, unread counters, sound and desktop alerts, typing indicator, links and
  image previews, **bold** / *italic* / `code`, and sending images or files (up to
  10 MB) straight to people. Newcomers see recent public messages.
- **Emotes** (wave, thumbs up, raise hand…), **away** mode, people list with
  "walk to" a colleague, click-to-walk, keyboard movement
- **Decorations**: the plaza and offices come decorated (plants, rugs, art, lamps,
  coffee corner, ping-pong, picnic tables…), and the **brush button** opens a
  Decorate panel: place, move, recolour and remove about 45 hand-drawn objects, put
  pictures and whiteboards on walls, change an office's floor or the plaza's season
  (spring, summer, autumn, winter snow), and add **notice boards** (people read them
  when they walk up), **signs** and **link kiosks** (press X next to one to open a
  document or meeting link). Changes are shared live, kept after a reload and saved
  on free public relays. Decorations are painted once into the map picture, so they
  don't slow the app down.
- **Shared whiteboard** for meetings: toolbar button, the B key, or walk up to a whiteboard on
  the map and press X. Pen, highlighter, line, arrow, rectangle, circle, text, sticky notes,
  8 colours, 3 sizes, eraser, undo/redo, clear and "Save image" (PNG). Everyone in the same room
  sees each line and each other's pointer live. Inside a room the board belongs to that room
  (a private room's board only goes to the people inside); elsewhere it belongs to the place.
  Kept peer to peer in each person's browser for 30 days, no server. Test: `npm run test:whiteboard`.
- **Dominoes for 2 to 4 players** ("Americano": score when the open ends add up to a multiple of 5,
  spinner, first to 151): walk up to the games table (office lounge) and press X, or More → Play dominoes.
  Invite up to 3 people in the same place or let them Join a free seat; others can watch.
  The host's browser deals and checks moves, peer to peer, no server. Test: `npm run test:dominoes`.
- Invite link (brings friends to the same place), multiple separate campuses (`?campus=name`), optional campus password
- **Built to grow**: companies are grouped into districts automatically, every place is its own
  small room, and full places open a parallel copy. Reconnects by itself after network drops.
  See **[SCALING.md](SCALING.md)** for how it works and the path to millions of users.

## Run it on your computer

Requires [Node.js](https://nodejs.org) 20+.

```sh
npm install
npm run dev
```

Open the printed address (usually http://localhost:5173). To try it with two
people, open a second browser window (or another device) on the same link.

## Put it online for free

Build the site first: `npm run build`. That makes a `dist/` folder with the
finished site. Any of these hosts it free (they all give HTTPS, which browsers
need for camera access):

1. **Netlify Drop** (fastest, no Git): go to https://app.netlify.com/drop and drag
   the `dist` folder onto the page. You get a link immediately.
2. **GitHub Pages** (this is how the live site is hosted): push this folder to a public
   GitHub repository. The included workflow (`.github/workflows/deploy.yml`) builds the
   site and publishes it to the `gh-pages` branch on every push to `main`, served at
   `https://<your-user>.github.io/<repo>/`. If Pages isn't on yet, set
   *Settings → Pages → Source: Deploy from a branch → gh-pages*.
3. **Cloudflare Pages** or **Vercel**: connect the repository, build command
   `npm run build`, output folder `dist`.

Then share the link. Everyone who opens it lands in the same campus.

## Make it yours (where to change what)

| You want to… | Edit |
|---|---|
| Add / remove / rename a company, change its colour | `src/config.js` → `companies` (one line each) |
| Put a company's logo above its building | in the app: the picture button in the toolbar → **Upload logo** (people from that company; set who may with `logoUpload` in `src/config.js`). Or drop the image in `public/logos/` and add `logo: 'logos/<file>'` to that company in `src/config.js` (see `public/logos/README.md`) |
| Rename the campus, set a password, change hearing distance | `src/config.js` |
| Redesign an office (desks, rooms, size) | `src/layouts.js` (offices are drawn as text, one character per tile) |
| Give one company a fully custom office | in `src/config.js` set `layout: {grid: [...], zones: [...]}` for that company |
| Add a meeting room / private area | add a zone with `private: true` in the layout's `zones` |
| Change the plaza (fountain, pavilion, café) | `buildPlaza()` in `src/world.js` |
| Change how things look (floor, desks, trees, avatars) | `src/render.js` |
| Add or redraw a decoration object, change placement rules | `src/decor-items.js` (`ITEMS`) |
| Change an office's built-in decorations | `decor` list of that layout in `src/layouts.js` |
| Who may decorate (everyone / company members / nobody) | `decorating` in `src/config.js` |
| Dominoes rules (target score, hand size) | `src/dominoes-game.js`; table and tile colours: LOOK in `src/dominoes.js` |
| Whiteboard tools, colours, limits | top of `src/whiteboard.js`; its look: variables at the top of `src/whiteboard.css` |
| Change colours, buttons, side panel | `src/style.css`, `index.html` |
| Change behaviour (movement speed, video rules) | `src/main.js` (`STEP_MS`, `computeNear()`, etc.) |
| Change chat (limits, emoji, reactions) | `src/chat.js` (top of file), look in `src/chat.css` |
| Change how peers connect (relays, TURN) | `src/net.js`, `src/turn.js`; `relayUrls`, `turnServers`, `turnCredentialsUrl`, `turnSharedSecret` in `src/config.js` |
| Change how many people fit in a place, video limits, buildings per plaza | `areaCapacity`, `maxVideoPeers`, `districtSize` in `src/config.js` (see [SCALING.md](SCALING.md)) |

**Important:** before you share your link, keep `appId` in `src/config.js` unique to
you (it already has a random one). Anyone using the same `appId` and campus name
joins the same world.

### Office layout characters

```
#  wall        .  floor          =  carpet (company colour)
D  desk        T  meeting table  S  sofa
K  counter     P  plant          d  inner doorway
1  exit door back to the plaza
```

Every row of a layout must be the same width; the app tells you which row is off.

## Health monitor (automatic alerts)

`.github/workflows/health.yml` runs `scripts/health-check.mjs` every 30 minutes, free on GitHub. It checks that the live site loads, that the latest publish succeeded, and that enough of the free public servers the app really uses (for finding people, and for the attendance record, decorations and logos) pass a real send-and-receive test. It also lists spare servers that work, in case one needs replacing (`relayUrls` in `src/config.js`). If something is wrong it opens an issue called **Site health alert** assigned to the repository owner, so GitHub sends you an email; when things recover it adds an "all clear" note and closes the issue. Run it by hand from the **Actions** tab, or locally with `node scripts/health-check.mjs`.

Optional WhatsApp alerts: get a free key from CallMeBot (https://www.callmebot.com), then add two repository secrets, `WHATSAPP_PHONE` (with country code) and `WHATSAPP_APIKEY`.

## Automated tests

`npm run build && npm test` builds the site, starts local test relays and runs every test in `scripts/test-*.cjs` (needs Playwright: `npx playwright install chromium`). For the relay-only call test also `npm i --no-save node-turn` (skipped without it). `TESTS=decor,sit npm test` runs only some. GitHub runs them on every pull request (`.github/workflows/tests.yml`), so features built side by side are checked together before they go live. A new feature should add its own `scripts/test-<name>.cjs`; it is picked up automatically.

## Good to know (limits of the free, serverless design)

- **Group size.** Each person connects directly to the others, so it is best for
  small to medium teams (roughly up to 20–30 online at once). Video only flows
  between people standing near each other, which keeps it light.
- **Strict networks.** Phones on mobile data and some office networks block
  direct connections, so people there may not hear each other. The fix is a
  relay server (TURN): it passes the call along when a direct connection fails,
  and since the call is encrypted it cannot listen in. None is set up out of
  the box, because every free one needs an account (Metered: 20 GB a month
  free; Cloudflare: 1,000 GB a month free). Put yours in `src/config.js`:
  `turnCredentialsUrl` (an account's logins address), `turnServers` (a fixed
  login) or `turnSharedSecret` (your own coturn server). The site health
  monitor then checks it every 30 minutes and every pull request runs a live
  check (`node scripts/check-turn-live.cjs`). Add `?ice=relay` to the page
  address to send every call through the relay (a way to test it) or
  `?turn=off` to switch it off. To try one login by hand:
  `node scripts/turn-probe.mjs turn:host:port USERNAME PASSWORD`.
  The app says so on screen when it happens: if the campus list shows someone
  in your office but your two devices never connected, or you are connected
  and no sound arrives, a message explains it and what to try, and the People
  list shows "No connection" next to their name.
- **"We can't hear each other" on a working connection.** The app says which
  of the usual reasons it is. A microphone the browser cannot use (blocked for
  the site, blocked by the computer or phone, missing, held by another app, or
  a link opened inside another app) shows a red "Fix mic" button with the steps
  for that device, and the person next to you is told why they hear nothing.
  A green frame goes round the picture of whoever is talking, your own
  included: no frame round yours when you speak means your microphone, a frame
  round theirs and nothing to hear means your speaker. A microphone that is on
  but totally silent for 20 seconds (muted on the headset, turned down in the
  sound settings) gets a message. And until a device has had its first talk, a
  line at the top says "To talk to NAME, walk next to them" with a button that
  walks there. All of it is in `src/main.js` and `src/mic-help.js`; the test is
  `scripts/test-mic.cjs`.
- **Music and calls.** The study music stops by itself while your microphone
  is on near someone and comes back a few seconds after. A phone or laptop
  speaker would otherwise feed it into the call: phones' echo cancelling does
  not cover it, and the other person then hears your music as loud as a voice.
  Muted, your music keeps playing (quieter while someone is near).
- **Nothing is stored on a server.** No accounts, no database. Recent public
  messages are kept in each browser (and passed to newcomers by someone online);
  private messages and files go only to the person they are for and are gone
  when the tab closes. Doors are open to everyone on the campus, so use the campus
  password for privacy, not office doors.
- **Signaling.** Peers find each other through free public Nostr relays (only a
  short encrypted handshake goes through them; audio/video/chat is end-to-end
  encrypted, browser to browser). To use your own relay instead, run
  `npm run relay` somewhere and open the site with `?relay=wss://your-relay`.

## Ideas for next features

Persistent chat and accounts (e.g. free Supabase tier), a visual map editor,
custom avatars, door locks per company, whiteboards, calendar integration,
mobile touch controls, and recording.

## License

MIT for this code. Trystero is MIT licensed.
