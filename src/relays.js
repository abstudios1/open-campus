// The free public Nostr relays the app uses, in one place.
//
// SAVE_RELAYS keep things that must last: the shared attendance record,
// decorations and uploaded logos. Change them here (or per campus in
// config.js: attendanceRelays / decorRelays) and every feature follows.
//
// Finding each other (who is in which room) uses config.relayUrls when it is
// set, otherwise Trystero's built-in list. scripts/health-check.mjs tests
// both lists for real (send a message, get it back) every 30 minutes.
// relay.damus.io was dropped on 2026-12-16: it failed the real save test.
// nostr.azzamo.net and relay.nostr.com were added on 2026-12-29: nos.lol and
// nostr.mom kept dropping out for hours, so two of five were sometimes down.
// Old ones are kept so records saved earlier still load.
export const SAVE_RELAYS = ['wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.net', 'wss://nostr.mom', 'wss://relay.snort.social', 'wss://nostr.azzamo.net', 'wss://relay.nostr.com']
