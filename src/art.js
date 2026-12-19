// Painted art pieces (pictures in public/art/<set>/), used as decorations.
// Each piece is a small webp with a transparent background. A map that uses
// them is painted again when the pictures have loaded.
import {ITEMS} from './decor-items.js'

const BASE = (import.meta.env?.BASE_URL || '/') + 'art/'
const T = 32
const imgs = new Map()
const waiting = new Set()

function load(file) {
  let e = imgs.get(file)
  if (e) return e
  e = {img: typeof Image !== 'undefined' ? new Image() : null, done: false}
  imgs.set(file, e)
  if (!e.img) return e
  e.img.onload = e.img.onerror = () => {
    e.done = true
    if ([...imgs.values()].every(x => x.done)) { const cbs = [...waiting]; waiting.clear(); for (const cb of cbs) cb() }
  }
  e.img.src = BASE + file
  return e
}
export function artImage(file) {
  const e = load(file)
  return e.done && e.img?.naturalWidth ? e.img : null
}
// true when every picture asked for so far has loaded; else calls cb later
export function artReady(cb) {
  if ([...imgs.values()].every(e => e.done)) return true
  if (cb) waiting.add(cb)
  return false
}

// [key, file, name, footprint w, h, layer, options]
//   fit 'floor': stretched over the footprint (rugs)
//   otherwise drawn at its own size (half the picture's pixels), centred
//   on the footprint and standing on its bottom edge; sink moves it down
const PIECES = [
  ['pfountain', 'hall/fountain.webp', 'Crystal fountain', 6, 4, 'obj', {sink: 18}],
  ['psofa3', 'hall/sofa3.webp', 'Leather sofa (3)', 3, 1, 'obj', {sink: 6}],
  ['psofa2', 'hall/sofa2.webp', 'Leather sofa (2)', 2, 1, 'obj', {sink: 6}],
  ['parmchair', 'hall/armchair.webp', 'Leather armchair', 1, 1, 'obj', {sink: 6, seat: true}],
  ['pcoffeetable', 'hall/coffeetable.webp', 'Round coffee table', 2, 1, 'obj', {sink: 4}],
  ['plantern', 'hall/lantern.webp', 'Lantern', 1, 1, 'obj', {sink: 2}],
  ['prugred', 'hall/rugred.webp', 'Red rug', 5, 3, 'floor', {fit: 'floor'}],
  ['pruground', 'hall/ruground.webp', 'Round rug', 4, 3, 'floor', {fit: 'floor'}],
  ['prunner', 'hall/runner.webp', 'Red carpet', 2, 4, 'floor', {fit: 'floor'}],
  ['pcaseblue', 'hall/case_blue.webp', 'Display case (orb)', 1, 1, 'obj', {sink: 4}],
  ['pcasegreen', 'hall/case_green.webp', 'Display case (necklace)', 1, 1, 'obj', {sink: 4}],
  ['pcasepurple', 'hall/case_purple.webp', 'Display case (gem)', 1, 1, 'obj', {sink: 4}],
  ['ptree', 'hall/tree.webp', 'Slim tree', 1, 1, 'obj', {sink: 3}],
  ['ptree2', 'hall/tree2.webp', 'Round tree', 1, 1, 'obj', {sink: 3}],
  ['pplant', 'hall/plant.webp', 'Plant', 1, 1, 'obj', {sink: 3}],
  ['ppillar', 'hall/pillar.webp', 'Light pillar', 1, 1, 'obj', {sink: 3}],
  ['pstatue', 'hall/statue.webp', 'Statue', 1, 1, 'obj', {sink: 4}],
  ['pstatue2', 'hall/statue2.webp', 'Statue (book)', 1, 1, 'obj', {sink: 4}],
  ['pbannerred', 'hall/banner_red.webp', 'Red banner', 1, 1, 'wall', {sink: 2}],
  ['pbannernavy', 'hall/banner_navy.webp', 'Navy banner', 1, 1, 'wall', {sink: 2}],
  ['pstairs', 'hall/stairs.webp', 'Stone stairs', 3, 3, 'floor', {fit: 'floor'}],
  ['pstairsr', 'hall/stairs.webp', 'Stone stairs (other way)', 3, 3, 'floor', {fit: 'floor', flip: true}],
  ['predcarpet', 'hall/rugred.webp', 'Red carpet', 2, 4, 'floor', {fit: 'floor'}],
  ['pdoors', 'hall/doors.webp', 'Glass doors', 2, 1, 'wall', {sink: 2}],
  ['psconce', 'hall/sconce.webp', 'Wall lamp', 1, 1, 'wall', {sink: -14}],
  // original anime-style pieces (our own characters)
  ['panimehero', 'hall/anime_statue1.webp', 'Hero statue', 1, 1, 'obj', {sink: 4}],
  ['panimemage', 'hall/anime_statue2.webp', 'Mage statue', 1, 1, 'obj', {sink: 4}],
  ['pstandee', 'hall/anime_standee.webp', 'Anime standee', 1, 1, 'obj', {sink: 3}],
  ['panimecase', 'hall/anime_case.webp', 'Figure case', 1, 1, 'obj', {sink: 4}],
  ['pcrystallamp', 'hall/crystal_lamp.webp', 'Crystal lamp', 1, 1, 'obj', {sink: 3}],
  ['pposter', 'hall/anime_poster.webp', 'Anime poster', 1, 1, 'wall', {sink: -6}],
  // private offices: a throne behind a big desk covered in anime drawings
  ['pthrone', 'hall/throne_red.webp', 'Throne (red)', 1, 1, 'obj', {sink: 4}],
  ['pthrone2', 'hall/throne_navy.webp', 'Throne (navy)', 1, 1, 'obj', {sink: 4}],
  ['panimedesk', 'hall/desk_anime.webp', 'Big desk with anime drawings', 3, 1, 'obj', {sink: 6}],
  ['panimedesk2', 'hall/desk_anime2.webp', 'Big drawing desk', 3, 1, 'obj', {sink: 6}],
  ['peasel', 'hall/easel.webp', 'Anime drawing on an easel', 1, 1, 'obj', {sink: 3}],
  ['pcandelabra', 'hall/candelabra.webp', 'Gold candelabra', 1, 1, 'obj', {sink: 3}],
  // haunted room: ghosts float (you can walk through them)
  ['pghost', 'hall/ghost1.webp', 'Ghost', 1, 1, 'obj', {sink: -20, float: true}],
  ['pghost2', 'hall/ghost2.webp', 'Blue ghost', 1, 1, 'obj', {sink: -16, float: true}],
  ['pblackcandles', 'hall/candles_dark.webp', 'Dark candelabra', 1, 1, 'obj', {sink: 3}],
  ['pgothicshelf', 'hall/gothic_shelf.webp', 'Gothic bookshelf', 2, 1, 'obj', {sink: 4}],
  ['pghostarcade', 'hall/ghost_arcade.webp', 'Ghost arcade', 1, 1, 'obj', {sink: 4}],
  ['pseancetable', 'hall/seance_table.webp', 'Candle table', 2, 1, 'obj', {sink: 4}],
  // private offices: a light, modern study
  ['pstudydesk', 'hall/study_desk.webp', 'Oak desk with screens', 3, 1, 'obj', {sink: 6}],
  ['pstudychair', 'hall/study_chair.webp', 'Mesh office chair', 1, 1, 'obj', {sink: 2, float: true}],
  ['pstudyshelf', 'hall/study_shelf.webp', 'Oak bookshelf', 1, 1, 'obj', {sink: 3}],
  ['pmonstera', 'hall/plant_monstera.webp', 'Monstera plant', 1, 1, 'obj', {sink: 3}],
  ['psmallplant', 'hall/plant_small.webp', 'Small plant', 1, 1, 'obj', {sink: 3}],
  ['parclamp', 'hall/arc_lamp.webp', 'Arc floor lamp', 1, 1, 'obj', {sink: 3}],
  ['psideboard', 'hall/sideboard_oak.webp', 'Oak sideboard', 2, 1, 'obj', {sink: 4}],
  // Office 2 trial (style-bot idea): furniture drawn from the same straight
  // top-down angle as the camera, all from one sheet so they match each other
  ['po2desk', 'hall/o2_desk.webp', 'Oak desk, two screens (straight)', 3, 1, 'obj', {sink: 6}],
  ['po2chair', 'hall/o2_chair.webp', 'Mesh chair (straight)', 1, 1, 'obj', {sink: 2, float: true}],
  ['po2shelf', 'hall/o2_shelf.webp', 'Oak bookshelf (straight)', 2, 1, 'obj', {sink: 3}],
  ['po2armchair', 'hall/o2_armchair.webp', 'Cream armchair (straight)', 1, 1, 'obj', {sink: 4}],
  ['po2sidetable', 'hall/o2_sidetable.webp', 'Side table with lamp (straight)', 1, 1, 'obj', {sink: 3}],
  ['po2plant', 'hall/o2_plant.webp', 'Monstera (straight)', 1, 1, 'obj', {sink: 3}],
  // Anime Gallery
  ['pgallerybench', 'hall/gallery_bench.webp', 'Gallery bench', 2, 1, 'obj', {sink: 4}],
  ['pspotlight', 'hall/spotlight.webp', 'Spotlight', 1, 1, 'obj', {sink: 3}],
  ['pstickerramen', 'hall/sticker_ramen.webp', 'Ramen sticker standee', 2, 1, 'obj', {sink: 4}]
]

export function drawPiece(ctx, file, x, y, w, h, o = {}) {
  const img = artImage(file)
  if (!img) return false
  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  if (o.fit === 'floor') {
    if (o.flip) { ctx.translate(x + w * T, y); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, w * T, h * T) }
    else ctx.drawImage(img, x, y, w * T, h * T)
  } else {
    const dw = img.naturalWidth / 2
    const dh = img.naturalHeight / 2
    const px = Math.round(x + (w * T - dw) / 2)
    const py = Math.round(y + h * T - dh + (o.sink || 0))
    if (o.flip) { ctx.translate(px + dw, py); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, dw, dh) }
    else ctx.drawImage(img, px, py, dw, dh)
  }
  ctx.restore()
  return true
}

export function registerArtItems() {
  for (const [k, file, name, w, h, layer, o] of PIECES) {
    if (ITEMS[k]) continue
    ITEMS[k] = {id: k, name, cat: 'decor', w, h, layer, art: file, solid: layer === 'obj' && !o.float, draw(ctx, x, y) {
      if (!drawPiece(ctx, file, x, y, w, h, o)) load(file)
    }}
  }
}
// surfaces (walls, floors, windows) painted by styles
export const SURFACES = {floor: 'hall/floor_marble.webp', wall: 'hall/wall_marble.webp', window: 'hall/window_city.webp', anime: [0, 1, 2, 3, 4, 5].map(i => `hall/anime_${i}.webp`), sunny: 'hall/window_sunny.webp', stickers: ['hero', 'magical', 'sword', 'cat', 'ramen'].map(n => `hall/sticker_${n}.webp`), shop: ['hall/shop_0.webp', 'hall/shop_1.webp', 'hall/shop_2.webp', 'hall/shop_3.webp'],
  furniture: {desk: 'hall/desk_pc.webp', chair: 'hall/office_chair.webp', table: 'hall/meeting_table.webp', bookshelf: 'hall/bookshelf.webp', armchair: 'hall/armchair_cream.webp', lamp: 'hall/side_lamp.webp', pool: 'hall/pool_purple.webp', coffeebar: 'hall/coffee_bar.webp', beanbag: 'hall/beanbag_purple.webp', cafetable: 'hall/cafe_table.webp', oaktable: 'hall/meet_table_oak.webp', meshFront: 'hall/mesh_chair_front.webp', meshBack: 'hall/mesh_chair_back.webp', fridge: 'hall/fridge.webp', stool: 'hall/bar_stool.webp'}}
export const ART_FILES = [...PIECES.map(p => p[1]), ...Object.values(SURFACES).flatMap(v => typeof v === 'string' ? [v] : Array.isArray(v) ? v : Object.values(v))]
export function loadAll() { for (const f of ART_FILES) load(f) }
