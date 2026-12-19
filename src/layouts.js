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
      '###WWWWWWWW########WWWWWWWW###################',
      '###WWWWWWWW########WWWWWWWW###################',
      '###WWWWWWWW########WWWWWWWW###################',
      '#wwwwwwwwwwww#,,,,,,,,,,,,,,,,,,#wwwwwwwwwwww#',
      'Wwwwwwwwwwwwwd,,,,,,,,,,,,,,,,,,dwwTTTTTTTTwwW',
      'Wwwwwwwwwwwwwd,,,,,,,,,,,,,,,,,,dwwTTTTTTTTwwW',
      '#wwwwwwwwwwww#,,,,,,,,,,,,,,,,,,#wwwwwwwwwwww#',
      '##############,,,,,,,,,,,,,,,,,,##############',
      '##############,,,,,,,,,,,,,,,,,,##############',
      '#...DD..DD...#,,,,,,,,,,,,,,,,,,#,,,,,,,,,,,,#',
      'W............d,,,,,,,,,,,,,,,,,,d,,,,,,,,,,,,W',
      'W.DD..DD..DD.d,,,,,,,,,,,,,,,,,,d,,,,,,,,,,,,W',
      '#............#,,,,,,,,,,,,,,,,,,#,,,,,,,,,,,,#',
      '##############,,,,,,,,,,,,,,,,,,##############',
      '#####################dddd#####################',
      '#wwwwwwwwwwww########dddd########wwwwwwwwwwww#',
      'Wwwwwwwwwwwwwd,,,,,,,,,,,,,,,,,,dwwwwwwwwwwwwW',
      'WwwwTTTTTTwwwd,,,,,,,,,,,,,,,,,,dwwwwwwwwwwwwW',
      'Wwwwwwwwwwwww#,,,,,,,,,,,,,,,,,,#wwwwwwwwwwwwW',
      '#wwwwwwwwwwww#,,,,,,,,,,,,,,,,,,#wwwwwwwwwwww#',
      '##############,,,,,,,,,,,,,,,,,,##############',
      '#,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,#',
      '####ddd########ddd####11###ddd########ddd#####',
      '####ddd########ddd####11###ddd########ddd#####',
      '#wwwwwwwwww#wwwwwwwwww##wwwwwwwwww#wwwwwwwwww#',
      '#wwwwwwwwww#wwwwwwwwww##wwwwwwwwww#wwwwwwwwww#',
      '#wwwwwwwwww#wwwwwwwwww##wwwwwwwwww#wwwwwwwwww#',
      '#wwwwwwwwww#wwwwwwwwww##wwwwwwwwww#wwwwwwwwww#',
      '##############################################'
    ],
    zones: [
      {name: 'Chill Zone', x: 1, y: 3, w: 12, h: 4},
      {name: 'Work Space', x: 1, y: 9, w: 12, h: 4},
      {name: 'Library', x: 1, y: 15, w: 12, h: 5, private: true},
      {name: 'Lobby', x: 14, y: 3, w: 18, h: 11},
      {name: 'Entrance', x: 14, y: 16, w: 18, h: 4},
      {name: 'Meeting Room', x: 33, y: 3, w: 12, h: 4, private: true},
      {name: 'Anime Gallery', x: 33, y: 9, w: 12, h: 4},
      {name: 'Break Room', x: 33, y: 15, w: 12, h: 5},
      {name: 'Office 1', x: 1, y: 24, w: 10, h: 4, private: true, custom: true, tag: 'door'},
      {name: 'Office 2', x: 12, y: 24, w: 10, h: 4, private: true, custom: true, tag: 'door'},
      {name: 'Office 3', x: 24, y: 24, w: 10, h: 4, private: true, custom: true, tag: 'door'},
      {name: 'Office 4', x: 35, y: 24, w: 10, h: 4, private: true, custom: true, tag: 'door'}
    ],
    // pictures on the tall walls, drawn by the hall style
    art: [
      // Office 1-4: a big sunny window beside the door
      ['sunwin', 7, 22, 4], ['sunwin', 18, 22, 4], ['sunwin', 30, 22, 4], ['sunwin', 41, 22, 4],
      ['anime', 16, 2, 0], ['anime', 17, 2, 1], ['anime', 28, 2, 2], ['anime', 29, 2, 3], ['anime', 17, 15, 4], ['anime', 28, 15, 5],
      ['citywin', 3, 7, 7], ['anime', 1, 7, 1], ['anime', 12, 7, 2],
      ['shelves', 1, 13, 4], ['anime', 6, 13, 4], ['shelves', 8, 13, 4], ['anime', 12, 13, 3],
      ['sunwin', 33, 0, 3], ['screen', 37, 0, 4], ['sunwin', 42, 0, 3],
      ['sticker', 33, 7, 'hero'], ['sticker', 36, 7, 'magical'], ['sticker', 39, 7, 'sword'], ['sticker', 42, 7, 'cat'],
      ['anime', 42, 13, 1], ['anime', 44, 13, 2]
    ],
    decor: [
      // lobby: painted art pieces (src/art.js, public/art/hall/)
      ['pfountain', 20, 3], ['pstairs', 14, 3], ['pstairsr', 29, 3],
      ['psconce', 18, 2], ['psconce', 27, 2],
      ['pcaseblue', 14, 6], ['pcasepurple', 31, 6],
      ['prugred', 14, 8], ['psofa2', 15, 8], ['parmchair', 14, 9], ['parmchair', 18, 9], ['pcoffeetable', 15, 9],
      ['prugred', 27, 8], ['psofa2', 28, 8], ['parmchair', 27, 9], ['parmchair', 31, 9], ['pcoffeetable', 28, 9],
      ['ppillar', 14, 12], ['ppillar', 31, 12],
      // entrance
      ['psconce', 20, 15], ['psconce', 25, 15],
      ['panimehero', 19, 16], ['panimemage', 26, 16], ['predcarpet', 22, 16], ['panimecase', 14, 16], ['pcaseblue', 31, 16],
      ['pruground', 15, 17], ['pcoffeetable', 16, 18], ['pruground', 27, 17], ['pcoffeetable', 28, 18], 
      // chill zone: bean bags on a green rug in front of the big window
      ['rugp', 4, 4], ['roundtable', 6, 5], ['beanbag', 4, 5, 2], ['beanbag', 6, 4, 4], ['beanbag', 8, 5, 3],
      ['mediadesk', 5, 3], ['pstandee', 1, 4], ['pcrystallamp', 10, 4], ['tallshelf', 11, 3], ['armchair', 1, 6, 5], ['floorlamp', 2, 6], ['armchair', 11, 6, 5],
      // work space
      
      // library
      ['tallshelf', 1, 15], ['tallshelf', 2, 15], ['tallshelf', 3, 15], ['tallshelf', 9, 15], ['tallshelf', 10, 15],
      ['panimemage', 11, 15], ['roundtable', 11, 18], ['stool', 12, 18, 6], ['floorlamp', 1, 18], ['armchair', 1, 17, 5], 
      // meeting room: oak table between two sunny windows and the screen,
      // plants in the far corners, a sideboard by the far wall
      ['pmonstera', 44, 3], ['psideboard', 43, 6], ['pmonstera', 33, 6],
      // Anime Gallery: huge original stickers on the back wall, benches to
      // sit and look, a big standee in the middle, spotlights in the corners
      ['pgallerybench', 34, 11], ['pgallerybench', 41, 11], ['pstickerramen', 37, 11], ['pspotlight', 33, 12], ['pspotlight', 44, 12],
      // Office 1-4, planned as a study: work zone under the window (desk, chair,
      // plant), storage wall by the door (bookshelves), reading corner (lamp,
      // armchair, side table), and a clear walk from the door
      ['pstudyshelf', 1, 24], ['pstudyshelf', 2, 24], ['pstudydesk', 7, 24], ['pstudychair', 8, 25], ['pmonstera', 10, 24], ['parclamp', 1, 26], ['armchair', 2, 26, 5], ['floorlamp', 3, 26], ['psmallplant', 10, 27],
      // Office 2: trial of furniture drawn from the camera's own angle (idea from the style bots)
      ['po2shelf', 12, 24], ['po2desk', 18, 24], ['po2chair', 19, 25], ['po2plant', 21, 24], ['po2sidetable', 12, 26], ['po2armchair', 13, 26], ['po2plant', 21, 27],
      ['pstudyshelf', 24, 24], ['pstudyshelf', 25, 24], ['pstudydesk', 30, 24], ['pstudychair', 31, 25], ['pmonstera', 33, 24], ['parclamp', 24, 26], ['armchair', 25, 26, 5], ['floorlamp', 26, 26], ['psmallplant', 33, 27],
      ['pstudyshelf', 35, 24], ['pstudyshelf', 36, 24], ['pstudydesk', 41, 24], ['pstudychair', 42, 25], ['pmonstera', 44, 24], ['parclamp', 35, 26], ['armchair', 36, 26, 5], ['floorlamp', 37, 26], ['psmallplant', 44, 27],

      // break room
      ['pcrystallamp', 44, 18], ['psofa2', 33, 19],
      ['coffeebar', 33, 15], ['displaycase', 35, 15], ['displaycase', 37, 15], ['displaycase', 39, 15], ['cooler', 44, 16],
      ['rugb8', 34, 17], ['roundtable', 36, 18], ['stool', 35, 18, 6], ['stool', 37, 18, 6], ['roundtable', 39, 18], ['stool', 38, 18, 6], ['stool', 40, 18, 6],
      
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
