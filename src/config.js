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

  // Optional TURN servers, for people behind strict company firewalls where a
  // direct peer-to-peer connection fails. Free tiers exist (see README).
  // Example: [{urls: 'turn:your.turn.server:3478', username: 'u', credential: 'p'}]
  turnServers: [],

  // Free public servers ("Nostr relays") that keep the shared team attendance
  // record. Leave [] to use the built-in list, or put your own relay first.
  attendanceRelays: [],

  // -------------------------------------------------------------------------
  // Companies. Each one gets a building on the shared plaza and its own office
  // inside. Add a line here to add a company.
  //
  //   id      short unique id, letters/numbers only
  //   name    shown on the building and in the app
  //   color   brand colour (roof, carpets)
  //   layout  'large' or 'small' (see src/layouts.js), or give your own
  //           `layout: {grid: [...], zones: [...]}` to draw a custom office
  // -------------------------------------------------------------------------
  companies: [
    {id: 'hq', name: 'Main Office', color: '#4f6bff', layout: 'large'},
    {id: 'northwind', name: 'Northwind Labs', color: '#f08a3c', layout: 'small'},
    {id: 'cowork', name: 'Coworking Hub', color: '#22a874', layout: 'small'}
  ]
}
