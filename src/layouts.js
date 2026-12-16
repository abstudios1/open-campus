// Office layouts, drawn as text. One character = one tile.
//
//   #  wall              .  floor            =  carpet (company colour)
//   D  desk              T  meeting table    S  sofa
//   K  kitchen counter   P  plant            d  inner doorway
//   1  exit door back to the plaza (walk onto it to leave)
//
// zones: rectangles (in tiles). A zone with private: true is a meeting room:
// everyone inside hears each other, nobody outside hears them.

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
    zones: [{name: 'Meeting Room', x: 13, y: 1, w: 8, h: 4, private: true}]
  }
}
