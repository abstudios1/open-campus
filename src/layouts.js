// Office layouts, drawn as text. One character = one tile.
//
//   #  wall              .  floor            =  carpet (company colour)
//   D  desk              T  meeting table    S  sofa
//   K  kitchen counter   P  plant            d  inner doorway
//   1  exit door back to the plaza (walk onto it to leave)
//
// zones: rectangles (in tiles). A zone with private: true is a meeting room:
// everyone inside hears each other, nobody outside hears them.
//
// decor: the built-in decorations, as [object, x, y, colour?, text?]. Objects
// are listed in src/decor-items.js. People can rearrange them in the app with
// the Decorate button; "Reset" in that panel brings these back.

export const LAYOUTS = {
  large: {
    grid: [
      '################################',
      '#P.....................P#======#',
      '#..DD..DD..DD..DD.......#=TTTT=#',
      '#.......................d=TTTT=#',
      '#..DD..DD..DD..DD.......#=TTTT=#',
      '#.......................#======#',
      '#..DD..DD..DD..DD.......########',
      '#.......................#======#',
      '#.......................#=TTTT=#',
      '#.......................d=TTTT=#',
      '#P.....................P#======#',
      '#.......................########',
      '#..............................#',
      '#.SSS...........KKKK...........#',
      '#.=====........................#',
      '#.=====..................P.....#',
      '#.SSS..........................#',
      '#..............................#',
      '#P............................P#',
      '###############11###############'
    ],
    zones: [
      {name: 'Meeting Room A', x: 25, y: 1, w: 6, h: 5, private: true},
      {name: 'Meeting Room B', x: 25, y: 7, w: 6, h: 4, private: true},
      {name: 'Lounge', x: 1, y: 12, w: 8, h: 6}
    ],
    decor: [
      ['wallart', 4, 0, 1], ['window', 8, 0], ['clock', 12, 0], ['window', 16, 0], ['wallart', 20, 0, 3],
      ['whiteboard', 28, 0], ['tv', 28, 6],
      ['tallplant', 25, 1], ['tallplant', 25, 7],
      ['bookshelf', 7, 12], ['plant', 8, 1], ['plant', 14, 1], ['tallplant', 21, 5], ['floorlamp', 6, 13], ['sidetable', 1, 17], ['plant', 7, 17],
      ['rug', 10, 8, 0], ['beanbag', 10, 8, 1], ['beanbag', 12, 9, 3], ['coffeetable', 11, 8],
      ['coffee', 20, 13], ['cooler', 21, 13], ['roundtable', 18, 16], ['stool', 17, 16, 2], ['stool', 19, 16, 2],
      ['printer', 22, 7], ['cabinet', 23, 7], ['bin', 19, 2],
      ['pingpong', 26, 13], ['arcade', 30, 12, 4], ['roundrug', 27, 16, 5],
      ['doormat', 15, 18],
      ['roundrug', 11, 14, 5], ['armchair', 11, 14, 1], ['armchair', 12, 15, 1], ['coffeetable', 12, 14]
    ]
  },

  small: {
    grid: [
      '######################',
      '#P..........#========#',
      '#..DD..DD...#=TTTTTT=#',
      '#...........d=TTTTTT=#',
      '#..DD..DD...#========#',
      '#...........##########',
      '#....................#',
      '#.SSS.........KKKK...#',
      '#.===................#',
      '#.===...........P....#',
      '#P..................P#',
      '##########11##########'
    ],
    zones: [{name: 'Meeting Room', x: 13, y: 1, w: 8, h: 4, private: true}],
    decor: [
      ['wallart', 4, 0, 1], ['clock', 8, 0], ['window', 10, 0], ['whiteboard', 17, 0],
      ['tallplant', 12, 6], ['bookshelf', 1, 6], ['floorlamp', 5, 7],
      ['coffee', 18, 7], ['cooler', 19, 7],
      ['rug', 7, 8, 0], ['beanbag', 7, 8, 2], ['beanbag', 9, 8, 4],
      ['flowers', 20, 6, 4], ['doormat', 10, 10]
    ]
  }
}
