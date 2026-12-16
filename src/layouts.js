// Office layouts, drawn as text. One character = one tile.
//
//   #  wall               W  glass (windows in outside walls, glass inside)
//   .  grey carpet        w  wood floor        ,  light tiles
//   =  carpet in the company colour
//   D  desk (DD = a pair) T  table             S  sofa
//   K  counter (kitchen)  P  plant             d  inner doorway
//   1  exit door back to the city (walk onto it to leave)
//
// zones: rectangles (in tiles). A zone with private: true is a room where
// everyone inside hears each other and nobody outside hears them. A zone with
// custom: true can be renamed, recoloured and decorated by anyone (the
// employees' own offices); see `decorating.rooms` in config.js.
//
// decor: the built-in decorations, as [object, x, y, colour?, text?]. Objects
// are listed in src/decor-items.js. People can rearrange them in the app with
// the Decorate button; "Reset" in that panel brings these back.

export const LAYOUTS = {
  // Main office: a work hall with 12 desks, four private offices for
  // employees, a CEO office, a glass meeting room, kitchen, print room and a
  // reception with a lounge.
  large: {
    grid: [
      '##WW##WW#####WW##WW####W#W#W#WWW#W##',
      '#wwwwwwwP#P=========P#,KKKKKK,,,,,,#',
      'Wwwwwwwww#===========#,,,,,,,,,,,,,W',
      'WwwDDwwww#==TTTTTTT==#,,,,,,,,,,,,,W',
      '#wwwwwwww#==TTTTTTT==#,,,,,,,,TTT,,#',
      'Wwwwwwwww#===========#,,,,,,,,,,,,,W',
      '#Pwwwwwww#===========#,,,,,,,,,,,,P#',
      '######d###WWWWWdWWWWW#######d#######',
      '#P......................P#,,,,,,,,,#',
      'W.DD..DD..DD..DD..DD..DD.#,,,,,,,,,W',
      'W........................d,,,,,,,,,W',
      'W........................#,,,,,,,,,#',
      '#.DD..DD..DD..DD..DD..DD.#####d#####',
      'W........................WP,,,SSS,P#',
      'W........................d,,,,,,,,,W',
      '#P......................PW,,,,,,,,,W',
      '#WWdWW#WWdWW#WWdWW#WWdWW##,,,,,,,,,#',
      '#wwwww#wwwww#wwwww#wwwww#,,,,,,,,,,W',
      'Wwwwww#wwwww#wwwww#wwwww#,,,,,,,,,,W',
      'WwDDww#wDDww#wDDww#wDDww#,,,,,,,,,,W',
      '#wwwww#wwwww#wwwww#wwwww#,,,,,,,,,,#',
      'Wwwwww#wwwww#wwwww#wwwww#,,,,,,,,,,W',
      '#wwwwP#wwwwP#wwwwP#wwwwP#P,,,,,,,,,#',
      '##WW#####WW###WW#####WW###WW#11W#W##'
    ],
    zones: [
      {name: 'CEO Office', x: 1, y: 1, w: 8, h: 6, private: true},
      {name: 'Meeting Room', x: 10, y: 1, w: 11, h: 6, private: true},
      {name: 'Kitchen', x: 22, y: 1, w: 13, h: 6},
      {name: 'Work Hall', x: 1, y: 8, w: 24, h: 8},
      {name: 'Print Room', x: 26, y: 8, w: 9, h: 4},
      {name: 'Reception', x: 25, y: 13, w: 10, h: 10},
      {name: 'Office 1', x: 1, y: 17, w: 5, h: 6, private: true, custom: true},
      {name: 'Office 2', x: 7, y: 17, w: 5, h: 6, private: true, custom: true},
      {name: 'Office 3', x: 13, y: 17, w: 5, h: 6, private: true, custom: true},
      {name: 'Office 4', x: 19, y: 17, w: 5, h: 6, private: true, custom: true}
    ],
    decor: [
      // CEO office
      ['bookshelf', 1, 1], ['bookshelf', 2, 1], ['wallart', 5, 0, 3], ['cabinet', 7, 1],
      ['roundrug', 3, 4, 6], ['armchair', 2, 5, 3], ['coffeetable', 4, 5], ['armchair', 6, 5, 3], ['floorlamp', 1, 3],
      // meeting room
      ['tv', 15, 0], ['whiteboard', 11, 0], ['wallart', 19, 0, 2], ['cabinet', 20, 5],
      // kitchen
      ['fridge', 33, 1], ['coffee', 32, 1], ['cooler', 22, 3], ['vending', 34, 3], ['wallart', 26, 0, 1],
      ['roundtable', 25, 4], ['stool', 24, 4, 3], ['stool', 26, 4, 3],
      // work hall
      ['clock', 3, 7], ['divider', 4, 9], ['divider', 8, 9], ['divider', 12, 9], ['divider', 16, 9], ['divider', 20, 9],
      ['divider', 4, 12], ['divider', 8, 12], ['divider', 12, 12], ['divider', 16, 12], ['divider', 20, 12],
      ['wbstand', 13, 15], ['bin', 9, 15],
      // print room
      ['printer', 27, 8], ['printer', 28, 8], ['cabinet', 31, 8], ['cabinet', 32, 8], ['bookshelf', 34, 8], ['bin', 26, 11],
      // reception and lounge
      ['reception', 27, 17], ['rug', 30, 14, 3], ['coffeetable', 31, 15], ['armchair', 29, 15, 3], ['armchair', 33, 15, 3],
      ['wallart', 27, 12, 1], ['tallplant', 34, 17],
      ['gametable', 31, 19], ['stool', 30, 19, 2], ['stool', 33, 19, 2], ['doormat', 29, 22], ['sign', 33, 21, 0, 'Welcome'],
      // employee offices
      ['bookshelf', 1, 17], ['armchair', 1, 21, 2],
      ['bookshelf', 7, 17], ['armchair', 7, 21, 5],
      ['bookshelf', 13, 17], ['armchair', 13, 21, 1],
      ['bookshelf', 19, 17], ['armchair', 19, 21, 4]
    ]
  },

  // "Grand hall": a marble lobby with a crystal fountain, banners and a red
  // carpet, and six rooms round it: chill zone, work space, library,
  // meeting room, game room and break room. Made for the Grand hall style.
  hall: {
    theme: 'hall',
    grid: [
      '##WWWWWWWWWW####WWWWWWWW####WW###WWWWW##',
      '#PwwwwwwwwwwP#,,WWWWWWWW,,#wwwwwwwwwwwP#',
      'WwwwwwwwwwwwwWP,,,,,,,,,,PWwwwwwwwwwwwwW',
      'WwwwwwwwwwwwwW,,,,,,,,,,,,WwwTTTTTTTTwwW',
      'Wwwwwwwwwwwwwd,,,,,,,,,,,,dwwTTTTTTTTwwW',
      'Wwwwwwwwwwwww#,,,,,,,,,,,,#wwwwwwwwwwwwW',
      '#Pwwwwwwwwwww#,,,,,,,,,,,,#Pwwwwwwwwwww#',
      '##############,,,,,,,,,,,,##############',
      '#............#P,,,,,,,,,,P#============#',
      'W.DD..DD..DD.W,,,,,,,,,,,,W============W',
      'W............W,,,,,,,,,,,,W============W',
      'W............d,,,,,,,,,,,,d============W',
      'W.DD..DD..DD.W,,,,,,,,,,,,W============W',
      'W............W,,,,,,,,,,,,W============W',
      '#P..........P#P,,,,,,,,,,P#===========P#',
      '##############,,SS,,,,SS,,##############',
      '#wwwwwwwwwwww#,,,,,,,,,,,,#wwwwwwwwwwww#',
      'WwwwwwwwwwwwwW,,,,,,,,,,,,WwKKKKKKwwwwwW',
      'WwwwwwwwwwwwwW,,,,,,,,,,,,WwwwwwwwwwwwwW',
      'WwwwTTTTTTwwwd,,,,,,,,,,,,dwwwwwwwwwwwwW',
      'WwwwwwwwwwwwwW,,,,,,,,,,,,WwwwwwwwwwwwwW',
      'WwwwwwwwwwwwwW,P,,,,,,,,P,WwwwwwwwwwwwwW',
      '#PwwwwwwwwwwP#,,,,,,,,,,,,#PwwwwwwwwwwP#',
      '################WW#11#WW################'
    ],
    zones: [
      {name: 'Chill Zone', x: 1, y: 1, w: 12, h: 6},
      {name: 'Work Space', x: 1, y: 8, w: 12, h: 7},
      {name: 'Library', x: 1, y: 16, w: 12, h: 7, private: true},
      {name: 'Lobby', x: 14, y: 1, w: 12, h: 22},
      {name: 'Meeting Room', x: 27, y: 1, w: 12, h: 6, private: true},
      {name: 'Game Room', x: 27, y: 8, w: 12, h: 7},
      {name: 'Break Room', x: 27, y: 16, w: 12, h: 7}
    ],
    decor: [
      // lobby
      ['crystal', 18, 3], ['emblemrug', 18, 9], ['redcarpet', 19, 19], ['statue', 17, 21], ['statue', 22, 21],
      ['banner', 14, 0], ['banner', 15, 0], ['banner', 24, 0], ['banner', 25, 0],
      ['tallplant', 16, 13], ['tallplant', 23, 13], ['statue', 16, 4], ['statue', 23, 4],
      ['floorlamp', 15, 16], ['floorlamp', 24, 16],
      // chill zone
      ['rug', 4, 3, 2], ['coffeetable', 5, 3], ['beanbag', 3, 2, 1], ['beanbag', 7, 2, 3], ['beanbag', 3, 5, 4], ['beanbag', 7, 5, 7],
      ['beanbag', 10, 3, 2], ['floorlamp', 11, 1], ['tallplant', 11, 5],
      // work space
      ['bigscreen', 5, 7], ['whiteboard', 10, 7], ['cooler', 12, 9],
      // library
      ['bookshelf', 2, 16], ['bookshelf', 3, 16], ['bookshelf', 4, 16], ['bookshelf', 5, 16],
      ['bookshelf', 8, 16], ['bookshelf', 9, 16], ['bookshelf', 10, 16], ['bookshelf', 11, 16],
      ['armchair', 2, 21, 5], ['armchair', 10, 21, 5], ['floorlamp', 11, 18], ['statue', 7, 16],
      // meeting room
      ['bigscreen', 30, 0],
      // game room
      ['arcade', 28, 8, 3], ['arcade', 29, 8, 4], ['arcade', 30, 8, 1], ['arcade', 31, 8, 2], ['pooltable', 32, 11], ['pooltable', 29, 12], ['tv', 33, 7], ['dartboard', 36, 7],
      ['beanbag', 36, 12, 4], ['beanbag', 37, 11, 3], ['roundrug', 36, 11, 7],
      // break room
      ['barshelf', 29, 16], ['barshelf', 31, 16], ['coffee', 36, 16], ['cooler', 37, 16], ['vending', 38, 17],
      ['roundtable', 31, 20], ['stool', 30, 20, 6], ['stool', 32, 20, 6], ['roundtable', 35, 20], ['stool', 34, 20, 6], ['stool', 36, 20, 6]
    ]
  },

  small: {
    grid: [
      '###W##WW#####WWW###W#W##',
      '#P=======P#wwwwwP#wwwwP#',
      'W=========#wwwwww#wwwwwW',
      'W==TTTTT==#wDDwww#wDDwwW',
      '#=========#wwwwww#wwwww#',
      '#=========#wwwwww#wwwww#',
      '#WWWWdWWWW#WWdWWW#WWdWW#',
      '#P..............,,KKKK,#',
      '#.DD..DD..DD....,,,,,,,#',
      'W...............,,,,,,,W',
      'W...............,,,,,,,W',
      'W.SSS...........,,,,,,,W',
      '#...............,,,,,,P#',
      '##WW#WWW#WWW#11W#WWW#W##'
    ],
    zones: [
      {name: 'Meeting Room', x: 1, y: 1, w: 9, h: 5, private: true},
      {name: 'Office 1', x: 11, y: 1, w: 6, h: 5, private: true, custom: true},
      {name: 'Office 2', x: 18, y: 1, w: 5, h: 5, private: true, custom: true},
      {name: 'Kitchen', x: 16, y: 7, w: 7, h: 6}
    ],
    decor: [
      ['tv', 5, 0], ['whiteboard', 2, 0], ['bookshelf', 15, 1], ['bookshelf', 21, 1], ['armchair', 11, 5, 3],
      ['divider', 4, 8], ['divider', 8, 8], ['clock', 10, 6],
      ['fridge', 22, 7], ['roundtable', 19, 10], ['stool', 18, 10, 3], ['stool', 20, 10, 3],
      ['rug', 1, 9, 3], ['coffeetable', 3, 9], ['floorlamp', 5, 11], ['doormat', 13, 12], ['printer', 10, 12],
      ['gametable', 12, 10], ['stool', 11, 10, 2], ['stool', 14, 10, 2]
    ]
  }
}
