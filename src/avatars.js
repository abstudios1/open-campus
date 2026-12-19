// ---------------------------------------------------------------------------
//  The characters people can choose from.
//
//  This file is only data, so new characters (or new art for old ones) can be
//  added without touching the picker, saving, or sharing code:
//
//    id      stable name sent to other people; never rename an existing one
//    name    shown in the picker
//    look    how the character is drawn (see the fields below)
//
//  `look` fields (shared with the pixel-art drawing in the redesign; any
//  field left out is filled from the person's name and chosen skin tone by
//  resolveLook below):
//    skin, hair  colours
//    style    short | long | bun | curly | bob | spiky | bald
//    outfit   suit | blazer | thobe | abaya | cape | gi | fedora | chef | coat |
//             spacesuit | wizard | robot | casual | sporty
//    shirt    main clothes colour (left out = the person's own colour)
//    pants    trousers colour
//    collar   true = white shirt collar shows
//  Extra details (drawing code may use or ignore them):
//    accent   second clothes colour (belt, trim, cape, emblem)
//    tie, hat, hatColor, hatColor2, beard, moustache, glasses ('shades'),
//    weapon   sword | katana | staff | spear | greatsword | none (held in the hand)
//    fly (true = floats), extra ('stethoscope' | 'antenna' | 'pearls' | 'pinstripe' | 'star')
// ---------------------------------------------------------------------------

export const SKIN_TONES = ['#f6d3b8', '#ecc19c', '#d9a07b', '#b9825e', '#8a5a3c', '#5e3b26']

export const AVATARS = [
  {id: 'casual', name: 'Casual', look: {weapon: 'sword', outfit: 'casual', pants: '#3d4a6b'}},
  {id: 'business-m', name: 'Businessman',
    look: {weapon: 'katana', outfit: 'suit', hair: '#2b2118', style: 'short', shirt: '#263555', pants: '#1f2b45', collar: true, tie: '#c8323c'}},
  {id: 'business-f', name: 'Businesswoman',
    look: {weapon: 'spear', outfit: 'blazer', hair: '#4a3020', style: 'bob', shirt: '#3b3f4a', pants: '#2e3139', collar: true, extra: 'pearls'}},
  {id: 'saudi-m', name: 'Saudi man',
    look: {weapon: 'sword', outfit: 'thobe', hair: '#1c1c1c', style: 'short', shirt: '#fbfbf7', pants: '#fbfbf7',
      hat: 'ghutra', hatColor: '#ffffff', hatColor2: '#d0242f', beard: '#1c1c1c'}},
  {id: 'saudi-f', name: 'Saudi woman',
    look: {weapon: 'staff', outfit: 'abaya', hair: '#1d1d24', style: 'long', shirt: '#17171c', pants: '#17171c', accent: '#c9a54a',
      hat: 'hijab', hatColor: '#1d1d24'}},
  {id: 'hero', name: 'Flying hero',
    look: {weapon: 'greatsword', outfit: 'cape', hair: '#2b2118', style: 'spiky', shirt: '#2f6fe0', pants: '#2f6fe0', accent: '#d8343a', fly: true, extra: 'star'}},
  {id: 'master', name: 'Kung fu master',
    look: {weapon: 'staff', outfit: 'gi', hair: '#f4f4f4', style: 'bald', shirt: '#f0e4c8', pants: '#3a2f28', accent: '#c8412c', beard: '#f4f4f4'}},
  {id: 'gangster', name: 'Gangster',
    look: {weapon: 'katana', outfit: 'fedora', hair: '#1c1c1c', style: 'short', shirt: '#2a2a30', pants: '#22222a', collar: true, tie: '#8e1b26',
      hat: 'fedora', hatColor: '#1e1e22', hatColor2: '#8e1b26', glasses: 'shades', moustache: '#1c1c1c', extra: 'pinstripe'}},
  {id: 'chef', name: 'Chef',
    look: {weapon: 'sword', outfit: 'chef', hair: '#6b3b20', style: 'short', shirt: '#ffffff', pants: '#2e2e36', hat: 'chef', moustache: '#6b3b20'}},
  {id: 'doctor', name: 'Doctor',
    look: {weapon: 'staff', outfit: 'coat', hair: '#2b2118', style: 'long', shirt: '#ffffff', pants: '#5fb6c9', accent: '#5fb6c9', extra: 'stethoscope'}},
  {id: 'astronaut', name: 'Astronaut',
    look: {weapon: 'spear', outfit: 'spacesuit', hair: '#4a3020', style: 'short', shirt: '#eef1f6', pants: '#dfe3ea', accent: '#f08a3c', hat: 'helmet'}},
  {id: 'wizard', name: 'Wizard',
    look: {weapon: 'staff', outfit: 'wizard', hair: '#d9d9e0', style: 'bald', shirt: '#5a3fa8', pants: '#3d2a78', accent: '#f2c94c',
      hat: 'wizard', hatColor: '#5a3fa8', hatColor2: '#f2c94c', beard: '#d9d9e0'}},
  {id: 'robot', name: 'Robot',
    look: {weapon: 'greatsword', outfit: 'robot', skin: '#b8c4d6', hair: '#9fb0c8', style: 'bald', shirt: '#9fb0c8', pants: '#7d8ca6', accent: '#46d0e8', extra: 'antenna'}},
  // Original anime-style characters (big eyes, bright hair). Not based on
  // any existing show's characters.
  {id: 'anime-captain', name: 'Sky captain',
    look: {weapon: 'greatsword', anime: true, outfit: 'coat', hair: '#2fc4c4', style: 'wild', eyes: '#f0a020', shirt: '#ff7a2f', pants: '#2a3348', accent: '#ffd23f'}},
  {id: 'anime-blade', name: 'Blade dancer',
    look: {weapon: 'katana', anime: true, outfit: 'gi', hair: '#8a5cf0', style: 'long', eyes: '#b04cff', shirt: '#fbf7f0', pants: '#c8323c', accent: '#c8323c', blush: true}},
  {id: 'anime-scholar', name: 'Rune scholar',
    look: {weapon: 'staff', anime: true, outfit: 'coat', hair: '#ff7fb0', style: 'bob', eyes: '#3fa0ff', shirt: '#3157c8', pants: '#24306b', accent: '#ffd23f', blush: true}},
  {id: 'anime-runner', name: 'Storm runner',
    look: {weapon: 'spear', anime: true, outfit: 'sporty', hair: '#ffb72f', style: 'twin', eyes: '#2fbf6a', shirt: '#ff4d6d', pants: '#20243a', blush: true}},
  {id: 'anime-scout', name: 'Shadow scout',
    look: {weapon: 'katana', anime: true, outfit: 'cape', hair: '#2a3a7a', style: 'swept', eyes: '#e8453c', shirt: '#26262e', pants: '#1c1c24', accent: '#6b3fd0'}},
  {id: 'anime-tamer', name: 'Beast tamer',
    look: {weapon: 'spear', anime: true, outfit: 'casual', hair: '#8a4a2a', style: 'wild', eyes: '#d98a2a', shirt: '#e8a020', pants: '#4a3b2f', hat: 'headband', hatColor: '#2fb5a8'}},
  {id: 'sporty', name: 'Sporty',
    look: {weapon: 'sword', outfit: 'sporty', hair: '#2b2118', style: 'curly', shirt: '#22c07a', pants: '#1f2b45', hat: 'headband', hatColor: '#ffffff'}},
]

export const DEFAULT_AVATAR = 'casual'

const byId = new Map(AVATARS.map(a => [a.id, a]))
// The avatar for an id; unknown or missing ids get the default, so people on
// an older or newer version of the app still see something sensible.
export function avatarById(id) {
  return byId.get(id) || byId.get(DEFAULT_AVATAR)
}
export const isAvatarId = id => typeof id === 'string' && byId.has(id)
export const isSkin = n => Number.isInteger(n) && n >= 0 && n < SKIN_TONES.length

// A complete look for one person: their avatar's look, with anything it
// leaves out taken from `base` (the look picked from their name), their chosen
// skin tone (person.skin, an index into SKIN_TONES) and their colour.
const cache = new Map()
export function resolveLook(person, base = {}) {
  if (person.look) return person.look // the style bots bring their own (style-bots.js)
  const key = `${person.avatar}|${person.skin}|${person.color}|${base.skin}|${base.hair}|${base.style}`
  let l = cache.get(key)
  if (!l) {
    const look = avatarById(person.avatar).look
    l = {...base, shirt: person.color, ...look}
    if (!look.skin && isSkin(person.skin)) l.skin = SKIN_TONES[person.skin]
    if (cache.size > 500) cache.clear()
    cache.set(key, l)
  }
  return l
}
