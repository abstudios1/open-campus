// ---------------------------------------------------------------------------
//  Open Campus configuration
//  This is the one file you edit to add companies, offices and settings.
// ---------------------------------------------------------------------------

export default {
  // A globally unique id for YOUR deployment. Change it once, before you share
  // the link (anything unique works, e.g. 'yourdomain.com/campus').
  // Everyone using the same appId + campus name ends up in the same world.
  appId: 'open-campus-592e17137809',

  campusName: 'Open Campus',

  // Optional: a password for the whole campus. Only people who know it can
  // discover and connect to each other. Leave '' for an open campus.
  campusPassword: '',

  // How close (in tiles) two people must be to hear and see each other.
  proximityRadius: 3,

  // ---- Growth & stability -------------------------------------------------
  // Every place (the plaza, each district, each office) is its own network
  // room. When a place is full, newcomers get a parallel copy of it (copy 2,
  // copy 3, ...), so the campus as a whole has no upper limit.
  areaCapacity: 30, // people in one copy of a place
  maxVideoPeers: 10, // at most this many nearby people get your camera/mic at once
  maxDirectPeers: 8, // direct connections per browser inside a crowded copy (4..32)

  // Plazas hold up to this many buildings (max 12). With more companies than
  // that, buildings are grouped into districts, each with its own plaza.
  districtSize: 12,
  // 'hall': the shared area is an indoor grand hall with shop-front entrances;
  // 'city': streets and towers
  // (?plaza=city or ?plaza=hall in the address overrides it)
  plazaStyle: (typeof location !== 'undefined' && new URLSearchParams(location.search).get('plaza')) || 'hall',

  // Optional: your own Nostr relays for finding peers (more reliable than the
  // free public ones once you have many users). Example: ['wss://relay.example.com']
  // Set from the health monitor's real send-and-receive test (2026-12-16):
  // 3 of Trystero's picks for this appId (relay.dwadziesciajeden.pl and
  // relay.nostr.com failed) plus 3 large, well-run relays that passed. Keep most of this list the same
  // when you change it, so people on old and new versions still meet.
  // 2026-12-17: about one of the six failed at any given time (a different one
  // each day), and nostr.liberty.fans kept failing, so it was swapped for two
  // steady relays that also hold the shared records (nos.lol, nostr.mom).
  // 2026-12-28: five servers added (each passed every sampled health check of
  // the past days). The first seven include all five that also keep the saved records
  // (src/relays.js), and those refuse an office whose people share one internet
  // address once it opens too many connections. The new five only do this job,
  // so people still find each other when the busy ones refuse them.
  relayUrls: [
    'wss://nos.lol', 'wss://nostr.mom', 'wss://nostr.data.haus',
    'wss://relay.fundstr.me', 'wss://relay.primal.net', 'wss://relay.nostr.net', 'wss://relay.snort.social',
    'wss://relay.angor.io', 'wss://nostr.hifish.org', 'wss://relay.mostro.network', 'wss://nostrelay.circum.space', 'wss://nostr-01.yakihonne.com'
  ],

  // ---- Relay servers (TURN) -----------------------------------------------
  // When two people can't connect directly (phones on mobile data, strict
  // office Wi-Fi) a relay server passes the call between them. It only carries
  // the encrypted call and can't listen in. None is set up yet: every free one
  // needs an account. Three ways to add one (see src/turn.js); the site health
  // monitor then checks it every 30 minutes.
  //
  // 1. A fixed list with a login.
  // Example: [{urls: 'turn:your.turn.server:3478', username: 'u', credential: 'p'}]
  turnServers: [],

  // 2. An address that hands out fresh logins (a JSON list of iceServers),
  // e.g. your own free Metered account:
  // 'https://YOUR-APP.metered.live/api/v1/turn/credentials?apiKey=YOUR_KEY'
  // Any provider that answers with such a list works.
  turnCredentialsUrl: '',

  // 3. For a relay you host yourself with coturn (use-auth-secret): logins are
  // made in the browser from the shared secret, so no extra server is needed.
  // Anyone who reads this file can then use your relay, like a public one.
  // Example: {urls: ['turn:turn.example.com:3478', 'turns:turn.example.com:5349'], secret: '...', hours: 24}
  // (Metered's free public Open Relay used this scheme at
  // staticauth.openrelay.metered.ca with the secret openrelayprojectsecret, but
  // that server no longer answered when tested on 2026-12-16.)
  turnSharedSecret: null,

  // Free public servers ("Nostr relays") that keep the shared team attendance
  // record. Leave [] to use the built-in list, or put your own relay first.
  attendanceRelays: [],

  // Who can decorate (the brush button in the toolbar): 'everyone', 'members'
  // (people who picked that company in the lobby) or 'nobody'.
  // Decorations are shared live and saved on the relays below (or, if empty,
  // the attendance relays / the built-in list).
  decorating: {offices: 'members', plaza: 'everyone', rooms: 'everyone'},
  // ↑ rooms: the private offices inside a company office (Office 1, 2, …):
  //   who may rename them, recolour their walls and floor and decorate them.
  decorRelays: [],

  // Who can upload a company logo from inside the app (the picture button in
  // the toolbar): 'members' (people who picked that company in the lobby),
  // 'everyone', or 'nobody' (then only the `logo:` lines below are used).
  // Uploaded logos are saved on the same free relays as the attendance record.
  logoUpload: 'members',

  // Wandering zombies, just for fun: every few minutes `count` zombies climb
  // out of the ground, shamble around for `staySeconds`, then sink back.
  // They never block anyone and stay out of private rooms.
  // Set zombies: false to turn them off.
  // Off for now; to bring them back: zombies: {count: 5, everyMinutes: 4, staySeconds: 90},
  zombies: false,

  // Style bots (style-bots.js): two helpers in the main hall that now and
  // then ask people how they would change the office look (with an optional
  // reference picture) and keep every idea in one shared list ("Style ideas"
  // in the More menu). Nothing changes by itself. false = off.
  styleBots: {firstAskMinutes: 3, askAgainDays: 7, notNowDays: 3},

  // Night time: every `everyMinutes` the whole campus slowly goes dark for
  // `lastsMinutes`; rooms, desk screens, lamps, the fountain and the city's
  // windows glow through it. `darkness` is 0 (none) to 1 (pitch black).
  // Add ?night=now to the address to see it (even when off), ?night=on for the normal schedule, ?night=off to hide it.
  // Set night: false to turn it off.
  night: false,

  // Background sound, turned on and off with the Music / Radio button at the
  // top left. 'radio' plays the live station below in TuneIn's own player
  // (people press its play button); 'music' plays the built-in anime tune.
  // ?bg=music or ?bg=radio in the address overrides it for one visit.
  background: 'radio',
  radio: {
    name: 'Bloomberg Radio',
    note: 'Live business news',
    // TuneIn's embed player for the station (tunein.com, station page, Share → Embed)
    embed: 'https://tunein.com/embed/player/s165740/',
  },

  // -------------------------------------------------------------------------
  // Companies. Each one gets a building on the shared plaza and its own office
  // inside. Add a line here to add a company.
  //
  //   id      short unique id, letters/numbers only
  //   name    shown on the building and in the app
  //   color   brand colour (roof, carpets)
  //   layout  'large' or 'small' (see src/layouts.js), or give your own
  //           `layout: {grid: [...], zones: [...]}` to draw a custom office
  //   logo    optional: picture shown on a sign above the building. Put the
  //           image in public/logos/ and write 'logos/<file name>', or paste
  //           a web link ('https://...'). Without one, the sign shows the
  //           company's initials.
  // -------------------------------------------------------------------------
  // Only this office for now: everyone lands in it, there is no outside area
  // and the other companies are not loaded. Set to '' to bring the outside
  // back (?only=none in the address does that too; the tests use it).
  onlyOffice: ((q) => (q === 'none' ? '' : q || 'hq'))((typeof location !== 'undefined' && new URLSearchParams(location.search).get('only'))),

  companies: [
    // ?hq=large in the address shows the earlier office layout (used by the tests)
    {id: 'hq', name: 'AB Studios', color: '#4f6bff', layout: (typeof location !== 'undefined' && new URLSearchParams(location.search).get('hq')) || 'hall'},
    {id: 'northwind', name: 'Northwind Labs', color: '#f08a3c', layout: 'small', logo: 'logos/northwind.svg'},
    {id: 'cowork', name: 'Coworking Hub', color: '#22a874', layout: 'small'}
  ]
}
