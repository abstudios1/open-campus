# Growing Open Campus: from a team to millions of people

This page explains, in plain words, how Open Campus is built to grow, what works
for free today, and what it would take (and roughly cost) to serve millions of
people at the same time.

## The short version

- **The world can now grow without limits.** Companies are grouped into
  districts automatically, and every place (plaza, district, office) is its own
  small "room". Full places open a parallel copy. Nothing in the code has to
  change as you add companies or people.
- **Free today:** realistic for hundreds, and probably a few thousand,
  people online at once, spread over many places. Each place copy holds up to
  30 people (you can change that).
- **Millions at the same time** is possible with this design, but no free
  service carries that much live video. At that point you add paid servers
  (see "Stage 3" below). The app is structured so that is a swap of one file
  (`src/net.js`), not a rewrite.

## How it works now

### 1. The world is a tree of places

```
Campus plaza
 ├── Main Office            (a company office)
 ├── Northwind Labs
 └── ...
```

A plaza holds up to 12 buildings. With more companies than that, the plaza's
buildings become **districts**, each with its own plaza and its own buildings:

```
Campus plaza
 ├── District 1 (Acme … Kite)        → its own plaza with 12 offices
 ├── District 2 (Lumen … Zephyr)     → its own plaza with 12 offices
 └── ...
```

| Companies | Levels | Example walk |
|---|---|---|
| up to 12 | 1 | Plaza → Office |
| up to 144 | 2 | Plaza → District 3 → Office |
| up to 1,728 | 3 | Plaza → District 3 → District 3.7 → Office |
| up to 20,736 | 4 | … |

Every map stays small, so it is fast to draw on any laptop. Maps are only built
when someone walks into them. Each district has a gate at the bottom of its
plaza that leads back up. This happens automatically from the `companies` list
in `src/config.js`; `districtSize` changes how many buildings fit on one plaza.

### 2. Every place is its own room

You only connect to people **in the same place as you**. When you walk through
a door you leave the old room and join the new one. So a person in an office
never spends bandwidth on the 500 people on the plaza.

### 3. Full places open a copy

Each place holds up to `areaCapacity` people (default 30). When the plaza is
full, the next person lands in **"Plaza · copy 2"**, then copy 3, and so on,
like parallel servers in an online game. The location label shows which copy
you are in, and the invite link includes it, so friends you invite land next to
you.

### 4. Crowds don't overload anyone's computer

- Inside a copy, each browser keeps direct connections to only about 8 others
  (`maxDirectPeers`); positions and chat hop across them (Trystero's `scale()`
  feature).
- Video and sound go **only to the closest people**, at most `maxVideoPeers`
  (default 10), however many gather around you.
- People off screen aren't drawn.

### 5. Stability

- **Reconnects by itself** when Wi-Fi drops or the laptop wakes from sleep, and
  shows a small banner while it reconnects.
- **Checks everything other browsers send** (positions, names, colours), so one
  broken or modified client can't crash or confuse everyone else.
- **Flood protection:** at most 8 chat messages or emotes per person per 5
  seconds are shown.
- **One error can't freeze the app:** the drawing loop and the proximity check
  keep running, and errors show a small notice instead of a blank screen.
- Explains when a strict company firewall blocks a direct connection (the fix is
  a TURN server, see below).

## The settings (all in `src/config.js`)

| Setting | Default | What it does |
|---|---|---|
| `areaCapacity` | 30 | People per copy of a place. Higher = bigger crowds, more load on each browser. |
| `maxVideoPeers` | 10 | Most people who get your camera/mic at once. |
| `maxDirectPeers` | 8 | Direct connections per browser in a crowded place (4–32). `0` = everyone connects to everyone (only for small teams). |
| `districtSize` | 12 | Buildings per plaza before districts are created. |
| `relayUrls` | free public relays | Your own "matchmaking" relays (see Stage 2). |
| `turnSharedSecret` | Metered's free public Open Relay | Relay server (TURN) that carries calls when people can't connect directly (mobile data, strict firewalls). Free and shared, no guarantee. |
| `turnCredentialsUrl`, `turnServers` | none | Your own relay account or server, steadier than the public one. |

## The growth path

### Stage 1: now ($0)

GitHub Pages hosts the site. Browsers find each other through free public
relays and send video directly to each other.

Good for: your team and partner companies, up to hundreds (possibly a few
thousand) online at once.

Weak spots: the free public relays are run by volunteers and can be slow or
rate-limit you; some company networks block direct connections.

### Stage 2: more reliable (about $0–$20 a month)

1. **Your own TURN server** so everyone can connect, even behind strict
   firewalls, without relying on the free public relay. Metered's free account
   includes 20 GB a month (put its address in `turnCredentialsUrl`);
   Cloudflare's TURN includes 1,000 GB a month free, then $0.05 per GB, but
   needs a small server to hand out its short-lived logins.
2. **Your own relay** for matchmaking, so you don't depend on volunteers:
   run `scripts/relay.mjs` (or any Nostr relay) on a small cloud server and list
   it in `relayUrls`.

Good for: thousands of people online at once, a dependable daily office.

### Stage 3: millions at the same time (paid, grows with use)

Peer-to-peer can't carry this on its own, mainly because big events (one
speaker, thousands listening) and phones on mobile data need a server to
forward video. What changes:

1. **A media server (SFU)** forwards video between people, such as LiveKit Cloud
   or Cloudflare Realtime. Replace the media part of `src/net.js`; the rest of
   the app stays.
2. **A small "world" service** to track who is in which copy and to put people
   into the right one instantly (today each browser finds a free copy by trying
   copy 1, 2, 3…).
3. **Accounts and moderation** (sign-in, banning, private company offices).

Rough cost: video is the big item. Only people standing close together exchange
video, so a typical person might receive about 0.3–0.5 GB an hour. At
$0.05–$0.12 per GB (public prices of Cloudflare Realtime and LiveKit, December
2026), that is roughly **$0.02–$0.06 per person per hour of active video**.
1 million people with one hour of video each per day would be roughly $20,000–
$60,000 a day. Audio-only, or video only in meeting rooms, cuts this by 5–10×.
These are order-of-magnitude numbers; check current prices before deciding.

## Testing with many simulated people

`scripts/test-areas.cjs` opens several headless browsers with fake cameras and
checks copies, moving between places, video and chat:

```sh
npm run relay                          # terminal 1: local matchmaking relay
npm run build && npx vite preview      # terminal 2: the site
npm run test:areas                     # terminal 3: 7 people, 3 per copy
USERS=12 CAP=40 npm run test:areas     # 12 people in one crowded copy
```
