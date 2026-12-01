(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  // 7x7 crisp suit bitmaps (corner marks & 2-10 pips)
  const SUIT_SMALL = {
    H: [
      '.XX.XX.',
      'XXXXXXX',
      'XXXXXXX',
      'XXXXXXX',
      '.XXXXX.',
      '..XXX..',
      '...X...'
    ],
    D: [
      '...X...',
      '..XXX..',
      '.XXXXX.',
      'XXXXXXX',
      '.XXXXX.',
      '..XXX..',
      '...X...'
    ],
    S: [
      '...X...',
      '..XXX..',
      '.XXXXX.',
      'XXXXXXX',
      'XX.X.XX',
      '...X...',
      '..XXX..'
    ],
    C: [
      '..XXX..',
      '..XXX..',
      'XX.X.XX',
      'XXXXXXX',
      'XX.X.XX',
      '...X...',
      '..XXX..'
    ]
  };

  // 13x13 ornate Ace centerpiece suits (X = primary, h = highlight, d = shadow)
  const SUIT_LARGE = {
    H: [
      '..XXX...XXX..',
      '.XhhXX.XXXXX.',
      'XhXXXXdXXXXXX',
      'XhXXXXXXXXXXd',
      'XXXXXXXXXXXXd',
      'XXXXXXXXXXXXd',
      '.XXXXXXXXXXd.',
      '..XXXXXXXXd..',
      '...XXXXXXd...',
      '....XXXXd....',
      '.....XXd.....',
      '......d......',
      '.............'
    ],
    D: [
      '......X......',
      '.....XhX.....',
      '....XhXXX....',
      '...XhXXXXX...',
      '..XhXXXXXXX..',
      '.XhXXXXXXXXd.',
      'XhXXXXXXXXXXd',
      '.XXXXXXXXXXd.',
      '..XXXXXXXXd..',
      '...XXXXXXd...',
      '....XXXXd....',
      '.....XXd.....',
      '......d......'
    ],
    S: [
      '......X......',
      '.....XhX.....',
      '....XhXXX....',
      '...XhXXXXX...',
      '..XhXXXXXXX..',
      '.XhXXXXXXXXd.',
      'XhXXXXXXXXXXd',
      'XXXXXXXXXXXXd',
      'XXXX.XXX.XXd.',
      '.XX..XXX..d..',
      '.....XXX.....',
      '....XXXXd....',
      '...XXXXXXd...'
    ],
    C: [
      '....XXXXX....',
      '...XhXXXXd...',
      '...XhXXXXd...',
      '....XXXXd....',
      '.XXX.XXX.XXX.',
      'XhXXdXXXdXXXd',
      'XhXXXXXXXXXXd',
      'XXXXXXXXXXXXd',
      '.XXX.XXX.XXd.',
      '.....XXX.....',
      '.....XXX.....',
      '....XXXXd....',
      '...XXXXXXd...'
    ]
  };

  // 16x20 royal portraits for J, Q, K
  // o=outline, g=gold, h=gold highlight, s=skin, e=eyes/hair dark, p=primary suit, q=accent/trim, w=white
  const ROYAL_PORTRAITS = {
    J: [
      '.....oooooo.....',
      '...ooppppppoo...',
      '..opppqppqpppo..',
      '.opppggggggpppo.',
      '.oooggggggggooo.',
      '...osssssssso...',
      '..osssessesso...',
      '..osssssssssso..',
      '...osssesssso...',
      '....osssssso....',
      '..ooowwwwwwooo..',
      '.opppowggwopppo.',
      'opppqowggwoqpppo',
      'oppqqoowwooqqppo',
      'opppqqppppqqpppo',
      'opppppqggqpppppo',
      '.oppppqggqppppo.',
      '.oppppppppppppo.',
      '..oooooooooooo..',
      '................'
    ],
    Q: [
      '..oo...oo...oo..',
      '.oggo.oggo.oggo.',
      '.oghgooggooggho.',
      '..ogggpggpgggo..',
      '..ooggggggggoo..',
      '..oeossssssoeo..',
      '.oeeossesssoeeo.',
      '.oeeossssssoeeo.',
      '.oeeossqqssoeeo.',
      '..oeoossssooeo..',
      '..oowwwwwwwwoo..',
      '.oppowgppgwoppo.',
      'opppowgppgwopppo',
      'oppqpowggwopqqpo',
      'oppqqoppppoqqppo',
      'opppqqppppqqpppo',
      '.opppqggggqpppo.',
      '.oppppppppppppo.',
      '..oooooooooooo..',
      '................'
    ],
    K: [
      '.oo..oo..oo..oo.',
      'oggooggooggooggo',
      'oghggghggghgggho',
      '.ogggpggggpgggo.',
      '.ooggggggggggoo.',
      '..osssssssssso..',
      '..ossesssessso..',
      '..osssssssssso..',
      '..oeeossssoeeo..',
      '..oeeeoeeoeeeo..',
      '..ooeewwwwweoo..',
      '.oppwoeggeowppo.',
      'opppwoeggeowpppo',
      'oppqqwwggwwqqppo',
      'oppqqppppppqqppo',
      'opppqqpggpqqpppo',
      '.opppqpggpqpppo.',
      '.oppppppppppppo.',
      '..oooooooooooo..',
      '................'
    ]
  };

  // Classic 2-10 pip layout positions in normalized coordinates (0..1 within inner card box)
  const PIP_LAYOUTS = {
    2:  [[0.5, 0.18], [0.5, 0.82]],
    3:  [[0.5, 0.16], [0.5, 0.50], [0.5, 0.84]],
    4:  [[0.26, 0.18], [0.74, 0.18], [0.26, 0.82], [0.74, 0.82]],
    5:  [[0.26, 0.18], [0.74, 0.18], [0.50, 0.50], [0.26, 0.82], [0.74, 0.82]],
    6:  [[0.26, 0.18], [0.74, 0.18], [0.26, 0.50], [0.74, 0.50], [0.26, 0.82], [0.74, 0.82]],
    7:  [[0.26, 0.16], [0.74, 0.16], [0.50, 0.34], [0.26, 0.52], [0.74, 0.52], [0.26, 0.84], [0.74, 0.84]],
    8:  [[0.26, 0.16], [0.74, 0.16], [0.50, 0.33], [0.26, 0.50], [0.74, 0.50], [0.50, 0.67], [0.26, 0.84], [0.74, 0.84]],
    9:  [[0.26, 0.14], [0.74, 0.14], [0.26, 0.38], [0.74, 0.38], [0.50, 0.50], [0.26, 0.62], [0.74, 0.62], [0.26, 0.86], [0.74, 0.86]],
    10: [[0.26, 0.14], [0.74, 0.14], [0.50, 0.26], [0.26, 0.38], [0.74, 0.38], [0.26, 0.62], [0.74, 0.62], [0.50, 0.74], [0.26, 0.86], [0.74, 0.86]]
  };

  // All 26 Jokers: unique 16x16 pixel art + semantic theme & palette
  // Common char keys: o=outline (#111622), w=white/ivory, 1=primary, 2=secondary, 3=accent/gold, 4=face/mid, 5=dark/detail
  const JOKER_ART = {
    joker: {
      bg: '#1c2541', bg2: '#243154', pattern: 'diamond',
      palette: { o: '#101522', 1: '#e63946', 2: '#3a86ff', 3: '#ffd166', 4: '#faf5eb', 5: '#1d2d44' },
      sprite: [
        '.oo..........oo.',
        'o33o..oooo..o33o',
        '.oo.oo1122oo.oo.',
        '...o11112222o...',
        '..o1111122222o..',
        '...ooo4444ooo...',
        '..o4444444444o..',
        '..o4454444544o..',
        '..o4444114444o..',
        '..o4414444144o..',
        '...o44111144o...',
        '..oo33444433oo..',
        '.o113333333322o.',
        '.o111133332222o.',
        '..oooo3333oooo..',
        '......oooo......'
      ]
    },
    greedy: {
      bg: '#4a2109', bg2: '#642d0d', pattern: 'diamond',
      palette: { o: '#1a0c04', 1: '#f97316', 2: '#ffd166', 3: '#fff3b0', 4: '#fde8cd', 5: '#9a3412' },
      sprite: [
        '......oooo......',
        '.....o2332o.....',
        '....o123321o....',
        '...o11222211o...',
        '..oo11111111oo..',
        '..o4444444444o..',
        '.o44o1o44o1o44o.',
        '.o4o121o4o1214o.',
        '.o44o1o44o1o44o.',
        '..o4444444444o..',
        '..o4452222544o..',
        '...o44555544o...',
        '..o22o4444o22o..',
        '.o112223322211o.',
        '..oo11222211oo..',
        '....oooooooo....'
      ]
    },
    lusty: {
      bg: '#4a1026', bg2: '#661735', pattern: 'stripe',
      palette: { o: '#1d0710', 1: '#e63946', 2: '#ff758f', 3: '#ffd166', 4: '#fff0f3', 5: '#800f2f' },
      sprite: [
        '..ooo......ooo..',
        '.o121o....o121o.',
        'o12211o..o11221o',
        'o111111oo111111o',
        '.o111111111111o.',
        '..oo44444444oo..',
        '.o441144441144o.',
        '.o412114411214o.',
        '.o441144441144o.',
        '..o4224444224o..',
        '...o44411444o...',
        '..o22o4444o22o..',
        '.o112223322211o.',
        '..o1112222111o..',
        '...ooo1111ooo...',
        '......oooo......'
      ]
    },
    wrathful: {
      bg: '#161b2e', bg2: '#232a45', pattern: 'diag',
      palette: { o: '#080b12', 1: '#3b4a6b', 2: '#ef233c', 3: '#ffb703', 4: '#dce3f0', 5: '#111827' },
      sprite: [
        '.oo..........oo.',
        'o11o..oooo..o11o',
        'o111oo1111oo111o',
        '.o111111111111o.',
        '..oo11111111oo..',
        '..o4424444244o..',
        '..o4442442444o..',
        '..o4432442344o..',
        '..o4444444444o..',
        '..o4455555544o..',
        '..o4454554544o..',
        '...o44555544o...',
        '..o11o4444o11o..',
        '.o115522225511o.',
        '..ooo111111ooo..',
        '.....oooooo.....'
      ]
    },
    gluttonous: {
      bg: '#0c3b2e', bg2: '#135240', pattern: 'dots',
      palette: { o: '#061f18', 1: '#10b981', 2: '#6ee7b7', 3: '#fb7185', 4: '#ecfdf5', 5: '#065f46' },
      sprite: [
        '.....oooooo.....',
        '....o122221o....',
        '..ooo111111ooo..',
        '.o121111111121o.',
        '.o111111111111o.',
        '..oo44444444oo..',
        '.o444544445444o.',
        '.o444444444444o.',
        '.o445555555544o.',
        '.o454455554454o.',
        '.o455533335554o.',
        '..o4553333554o..',
        '...oo553355oo...',
        '..o111o33o111o..',
        '..o1122oo2211o..',
        '...oooooooooo...'
      ]
    },
    jolly: {
      bg: '#16425b', bg2: '#1d5676', pattern: 'dots',
      palette: { o: '#0b202d', 1: '#ffd166', 2: '#06d6a0', 3: '#ff6b6b', 4: '#fff9eb', 5: '#1d3557' },
      sprite: [
        '.oo..........oo.',
        'o33o..oooo..o33o',
        '.oo.oo1122oo.oo.',
        '...o11112222o...',
        '..o1111122222o..',
        '..o4444444444o..',
        '.o445544445544o.',
        '.o454454454454o.',
        '.o433444444334o.',
        '.o445444444544o.',
        '..o4453333544o..',
        '...o44533544o...',
        '..o222o44o111o..',
        '.o221113311122o.',
        '..oooo1111oooo..',
        '......oooo......'
      ]
    },
    zany: {
      bg: '#311b4f', bg2: '#44266e', pattern: 'diag',
      palette: { o: '#150a24', 1: '#a855f7', 2: '#a3e635', 3: '#f43f5e', 4: '#faf5ff', 5: '#1e1b4b' },
      sprite: [
        '...oo......oo...',
        '..o22o....o33o..',
        '..o12o.ooo11oo..',
        '.o1111o111122o..',
        '..oo11111122oo..',
        '..o4455544444o..',
        '.o445444545544o.',
        '.o445454544444o.',
        '.o445555544344o.',
        '..o4444444444o..',
        '..o4354545434o..',
        '...o45555554o...',
        '..o2211441122o..',
        '.o112223322211o.',
        '..ooo112211ooo..',
        '.....oooooo.....'
      ]
    },
    mad: {
      bg: '#4c111d', bg2: '#6b1829', pattern: 'stripe',
      palette: { o: '#1b0509', 1: '#ef233c', 2: '#fbbf24', 3: '#ffffff', 4: '#ffe4e6', 5: '#2b0a12' },
      sprite: [
        'o2o....oo....o2o',
        '.oo..oo11oo..oo.',
        '..ooo111111ooo..',
        '..o1111221111o..',
        '..o4444444444o..',
        '.o445544445544o.',
        '.o444524425444o.',
        '.o444444444444o.',
        '.o454444444454o.',
        '.o453535353554o.',
        '..o4535353554o..',
        '...oo555555oo...',
        '..o1122442211o..',
        '.o111122221111o.',
        '..oooo1111oooo..',
        '......oooo......'
      ]
    },
    crazy: {
      bg: '#0c2d57', bg2: '#12407a', pattern: 'diag',
      palette: { o: '#061529', 1: '#38bdf8', 2: '#facc15', 3: '#ffffff', 4: '#f0f9ff', 5: '#1e3a8a' },
      sprite: [
        '.oo..........oo.',
        'o22o........o22o',
        '.o22o..oo..o22o.',
        '..o21oo11oo12o..',
        '..o1111111111o..',
        '..o4455445544o..',
        '.o445235532544o.',
        '.o445554455544o.',
        '.o444441144444o.',
        '..o4424444244o..',
        '..o4452222544o..',
        '...o44555544o...',
        '..o1122442211o..',
        '.o111223322111o.',
        '..ooo112211ooo..',
        '.....oooooo.....'
      ]
    },
    droll: {
      bg: '#2b1e3e', bg2: '#3c2a57', pattern: 'check',
      palette: { o: '#120c1a', 1: '#7c3aed', 2: '#fbbf24', 3: '#93c5fd', 4: '#f8fafc', 5: '#1e293b' },
      sprite: [
        '....oooooooo....',
        '...o11111111o...',
        '...o11111111o...',
        '...o22222222o...',
        '.oooooooooooooo.',
        '..o4444444444o..',
        '..o4454442224o..',
        '..o4444423332o..',
        '..o4444423532o..',
        '..o4444442224o..',
        '..o4445555244o..',
        '...o44444424o...',
        '..o111o44o211o..',
        '.o112221122211o.',
        '..oooo1111oooo..',
        '......oooo......'
      ]
    },
    sly: {
      bg: '#133c44', bg2: '#1b535e', pattern: 'check',
      palette: { o: '#081b1f', 1: '#14b8a6', 2: '#f97316', 3: '#fef08a', 4: '#f0fdfa', 5: '#134e4a' },
      sprite: [
        '.oo..........oo.',
        'o22o........o22o',
        'o232o..oo..o232o',
        '.o222oo11oo222o.',
        '..o1111111111o..',
        '..o4444444444o..',
        '.o445554455544o.',
        '.o444354443544o.',
        '.o444444444444o.',
        '..o4444554444o..',
        '..o4445555544o..',
        '...oo444444oo...',
        '..o1122442211o..',
        '.o111122221111o.',
        '..oooo1111oooo..',
        '......oooo......'
      ]
    },
    half: {
      bg: '#2c3647', bg2: '#38465c', pattern: 'stripe', shape: 'half',
      palette: { o: '#0f141c', 1: '#ef4444', 2: '#3b82f6', 3: '#ffd166', 4: '#faf5eb', 5: '#1e293b' },
      sprite: [
        '.oo..........oo.',
        'o33o..oooo..o33o',
        '.oo.oo1122oo.oo.',
        '...o11112222o...',
        '..o1111122222o..',
        '..o4444444444o..',
        '.o445444444544o.',
        '.o445444444544o.',
        '.o444441144444o.',
        '.o441444444144o.',
        '..o4411111144o..',
        '..o4444444444o..',
        '..o4oo44oo44oo..',
        '...o..oo..oo....',
        '................',
        '................'
      ]
    },
    banner: {
      bg: '#14294a', bg2: '#1c3a69', pattern: 'stripe',
      palette: { o: '#091324', 1: '#2563eb', 2: '#ffd166', 3: '#93c5fd', 4: '#f8fafc', 5: '#b45309' },
      sprite: [
        '..oo............',
        '.o22o...........',
        '..oo.oooooooooo.',
        '..o5o1111111111o',
        '..o5o1331122111o',
        '..o5o1311244211o',
        '..o5o111124421o.',
        '..o5o11111221o..',
        '..o5o112222111o.',
        '..o5o1111111111o',
        '..o5ooooooooooo.',
        '..o5o...........',
        '..o5o...........',
        '..o5o...........',
        '.o252o..........',
        '.ooooo..........'
      ]
    },
    summit: {
      bg: '#1e1b3a', bg2: '#2d2859', pattern: 'starfield',
      palette: { o: '#0d0b1a', 1: '#475569', 2: '#e2e8f0', 3: '#fb7185', 4: '#fde047', 5: '#334155' },
      sprite: [
        '..........ooo...',
        '.........o343o..',
        '....oo...o444o..',
        '...o22o...ooo...',
        '..o2222o........',
        '.o222222o..oo...',
        '.o2212222oo22o..',
        'o1111121122222o.',
        'o15111111121221o',
        'o15511111111111o',
        'o55511511111511o',
        'o55115551115551o',
        'o55555555155555o',
        'oooooooooooooooo',
        '................',
        '................'
      ]
    },
    scary: {
      bg: '#1c1026', bg2: '#2c183d', pattern: 'check',
      palette: { o: '#08040c', 1: '#e2e8f0', 2: '#a855f7', 3: '#f43f5e', 4: '#f8fafc', 5: '#1e1b4b' },
      sprite: [
        '....oooooooo....',
        '..oo44444444oo..',
        '.o444444444411o.',
        '.o444444444411o.',
        'o44555444455541o',
        'o44535444453541o',
        'o44555444455541o',
        'o44444455444441o',
        '.o444445544441o.',
        '.o445444444541o.',
        '..o4555555551o..',
        '..o4545454541o..',
        '...o45555551o...',
        '....o111111o....',
        '.....oooooo.....',
        '................'
      ]
    },
    even: {
      bg: '#103b31', bg2: '#175446', pattern: 'check',
      palette: { o: '#071c17', 1: '#10b981', 2: '#6ee7b7', 3: '#ffd166', 4: '#f8fafc', 5: '#065f46' },
      sprite: [
        '..oooooooooooo..',
        '.o111111111111o.',
        'o12222222222221o',
        'o12444222422421o',
        'o12224222422421o',
        'o12444222444421o',
        'o12422222222421o',
        'o12444222222421o',
        'o12222222222221o',
        'o11551133115511o',
        'o11111333311111o',
        '.o115555555511o.',
        '..o1115555111o..',
        '...oo111111oo...',
        '.....oooooo.....',
        '................'
      ]
    },
    odd: {
      bg: '#47151f', bg2: '#631d2b', pattern: 'stripe',
      palette: { o: '#1c070b', 1: '#ef4444', 2: '#fca5a5', 3: '#ffd166', 4: '#fff5f5', 5: '#7f1d1d' },
      sprite: [
        '..oooooooooooo..',
        '.o111111111111o.',
        'o12222222222221o',
        'o12242222444221o',
        'o12442222224221o',
        'o12242222444221o',
        'o12242222224221o',
        'o12444222444221o',
        'o12222222222221o',
        'o11331155113311o',
        'o11111333311111o',
        '.o115555555511o.',
        '..o1115555111o..',
        '...oo111111oo...',
        '.....oooooo.....',
        '................'
      ]
    },
    scholar: {
      bg: '#1b263b', bg2: '#273857', pattern: 'check',
      palette: { o: '#0b101a', 1: '#334155', 2: '#ffd166', 3: '#ef4444', 4: '#faf5eb', 5: '#1e293b' },
      sprite: [
        '......oooo......',
        '....oo1111oo....',
        '..oo11122111oo..',
        '.o111112211111o.',
        '..oo111111112o..',
        '....oo1111oo2o..',
        '...oo444444o2o..',
        '..o444333444o2o.',
        '..o443343344oo..',
        '..o443333344o...',
        '..o443444344o...',
        '..o443444344o...',
        '..o444444444o...',
        '...oo222222oo...',
        '.....oooooo.....',
        '................'
      ]
    },
    fib: {
      bg: '#2b1d3d', bg2: '#3d2a57', pattern: 'starfield',
      palette: { o: '#120b1c', 1: '#d97706', 2: '#fbbf24', 3: '#fef3c7', 4: '#7c3aed', 5: '#92400e' },
      sprite: [
        '....oooooooo....',
        '..oo22222222oo..',
        '.o233322222211o.',
        '.o23222oooo221o.',
        'o2322oo1112oo11o',
        'o222o1123211o11o',
        'o222o123o321o11o',
        'o222o12o4o21o15o',
        'o222o12oo221o15o',
        'o2122o11111o155o',
        '.o2122ooooo155o.',
        '.o111222211555o.',
        '..oo11111555oo..',
        '....oooooooo....',
        '................',
        '................'
      ]
    },
    abstract: {
      bg: '#242423', bg2: '#333533', pattern: 'check',
      palette: { o: '#0d0d0d', 1: '#ef233c', 2: '#3a86ff', 3: '#ffd166', 4: '#faf5eb', 5: '#10b981' },
      sprite: [
        '..oooooooooooo..',
        '.o11111o222222o.',
        '.o11111o222222o.',
        '.o11o11o223322o.',
        '.o11111o223o22o.',
        '.o11111o223322o.',
        '.ooooooo444444o.',
        '.o33333o44o444o.',
        '.o33o33o444444o.',
        '.o33333oooooooo.',
        '.o33333o555555o.',
        '.o33333o551155o.',
        '.o33333o555555o.',
        '..oooooooooooo..',
        '................',
        '................'
      ]
    },
    bull: {
      bg: '#421614', bg2: '#5c1f1c', pattern: 'diag',
      palette: { o: '#170706', 1: '#991b1b', 2: '#f5f5f4', 3: '#ffd166', 4: '#dc2626', 5: '#450a0a' },
      sprite: [
        'oo............oo',
        'o2o..........o2o',
        'o22o..oooo..o22o',
        '.o22oo1111oo22o.',
        '..ooo144441ooo..',
        '..o1144444411o..',
        '..o1434114341o..',
        '..o1444114441o..',
        '...o14444441o...',
        '...o15544551o...',
        '...o15o44o51o...',
        '....oo3333oo....',
        '.....o3oo3o.....',
        '.....o3333o.....',
        '......oooo......',
        '................'
      ]
    },
    blue: {
      bg: '#0f2952', bg2: '#163b75', pattern: 'diamond',
      palette: { o: '#061226', 1: '#2563eb', 2: '#60a5fa', 3: '#dbeafe', 4: '#93c5fd', 5: '#1e3a8a' },
      sprite: [
        '..oooooooooooo..',
        '.o333333333333o.',
        '.o311111111113o.',
        '.o312121212113o.',
        '.o311214412113o.',
        '.o312143341213o.',
        '.o311435534113o.',
        '.o311435534113o.',
        '.o312143341213o.',
        '.o311214412113o.',
        '.o312121212113o.',
        '.o311111111113o.',
        '.o333333333333o.',
        '..oooooooooooo..',
        '................',
        '................'
      ]
    },
    photo: {
      bg: '#2b2d42', bg2: '#3a3d59', pattern: 'dots',
      palette: { o: '#0d0f17', 1: '#f8fafc', 2: '#38bdf8', 3: '#ffd166', 4: '#fde68a', 5: '#1e293b' },
      sprite: [
        '.oooooooooooooo.',
        'o11111111111111o',
        'o1oooooooooooo1o',
        'o1o2223333222o1o',
        'o1o2234444322o1o',
        'o1o2245445422o1o',
        'o1o2244444422o1o',
        'o1o2224554222o1o',
        'o1o2555445552o1o',
        'o1o5555555555o1o',
        'o1oooooooooooo1o',
        'o11111111111111o',
        'o11111111111111o',
        'o11111111111111o',
        '.oooooooooooooo.',
        '................'
      ]
    },
    duo: {
      bg: '#1c1836', bg2: '#2a2452', pattern: 'diag',
      palette: { o: '#0a0817', 1: '#ef4444', 2: '#3b82f6', 3: '#ffd166', 4: '#fff1f2', 5: '#dbeafe' },
      sprite: [
        '.oooooo.........',
        'o144441o........',
        'o44o4o44oooo....',
        'o444444o2552o...',
        'o414414o55o55o..',
        'o441144o555o5o..',
        '.o4444o555555o..',
        '..oooo.o52552o..',
        '.......o55225o..',
        '........o555o...',
        '...oo....ooo....',
        '..o33o..oo......',
        '...oo..o33o.....',
        '........oo......',
        '................',
        '................'
      ]
    },
    tribe: {
      bg: '#382214', bg2: '#4f301c', pattern: 'stripe',
      palette: { o: '#140c07', 1: '#e63946', 2: '#f97316', 3: '#10b981', 4: '#d4a373', 5: '#ffd166' },
      sprite: [
        '.oo..oo..oo..oo.',
        'o11oo22oo33oo55o',
        '.o11o22oo33o55o.',
        '..oooooooooooo..',
        '..o4455445544o..',
        '.o44o5o44o5o44o.',
        '.o444441144444o.',
        '.o424441144424o.',
        '.o444444444444o.',
        '..o4335555334o..',
        '..o445o55o544o..',
        '...o44555544o...',
        '....o444444o....',
        '.....oooooo.....',
        '................',
        '................'
      ]
    },
    cavendish: {
      bg: '#163d28', bg2: '#1f5438', pattern: 'dots',
      palette: { o: '#091f13', 1: '#facc15', 2: '#fef08a', 3: '#ffffff', 4: '#ca8a04', 5: '#713f12' },
      sprite: [
        '..........ooo...',
        '..3......o555o..',
        '.333......o5o...',
        '..3......o114o..',
        '........o2114o..',
        '.......o22114o..',
        '......o221114o..',
        '.....o221114o...',
        '....o221114o....',
        '...o211114o.....',
        '..o111144o......',
        '.o511444o....3..',
        '.o5544oo....333.',
        '..oooo.......3..',
        '................',
        '................'
      ]
    }
  };

  // All 9 Planets (keyed by handId): unique 16x16 celestial sprites
  const PLANET_ART = {
    HIGH: {
      name: '冥王星', bg: '#15192e', accent: '#cbd5e1',
      palette: { o: '#090b17', 1: '#94a3b8', 2: '#cbd5e1', 3: '#f1f5f9', 4: '#64748b' },
      sprite: [
        '................',
        '.....oooooo.....',
        '...oo222222oo...',
        '..o2233222211o..',
        '.o223333221111o.',
        '.o223333221141o.',
        '.o222332211144o.',
        '.o122222111444o.',
        '.o112221114444o.',
        '.o111111144444o.',
        '..o1111144444o..',
        '...oo444444oo...',
        '.....oooooo.....',
        '................',
        '................',
        '................'
      ]
    },
    PAIR: {
      name: '水星', bg: '#1e1b29', accent: '#d6d3d1',
      palette: { o: '#0d0b12', 1: '#a8a29e', 2: '#d6d3d1', 3: '#78716c', 4: '#57534e' },
      sprite: [
        '................',
        '.....oooooo.....',
        '...oo222211oo...',
        '..o2232221111o..',
        '.o223322113111o.',
        '.o222221133141o.',
        '.o122111111444o.',
        '.o111311114444o.',
        '.o113311444344o.',
        '.o111114444444o.',
        '..o1144444444o..',
        '...oo444444oo...',
        '.....oooooo.....',
        '................',
        '................',
        '................'
      ]
    },
    TWO_PAIR: {
      name: '天王星', bg: '#0c2233', accent: '#67e8f9',
      palette: { o: '#06111a', 1: '#22d3ee', 2: '#a5f3fc', 3: '#cffafe', 4: '#0891b2' },
      sprite: [
        '.......oo.......',
        '......o33o......',
        '.....o3oo2oo....',
        '...oo3o22211oo..',
        '..o223o2211111o.',
        '.o2223o1111411o.',
        '.o2213o1114444o.',
        '.o1113o1144444o.',
        '.o1113o1444444o.',
        '..o113o444444o..',
        '...oo3o4444oo...',
        '.....o3oooo.....',
        '......o33o......',
        '.......oo.......',
        '................',
        '................'
      ]
    },
    THREE: {
      name: '金星', bg: '#2b1b0e', accent: '#fcd34d',
      palette: { o: '#140c05', 1: '#f59e0b', 2: '#fcd34d', 3: '#fef3c7', 4: '#b45309' },
      sprite: [
        '................',
        '.....oooooo.....',
        '...oo333222oo...',
        '..o3322222111o..',
        '.o322111222111o.',
        '.o221122211144o.',
        '.o222221114444o.',
        '.o111222114411o.',
        '.o114411144444o.',
        '.o144444444444o.',
        '..o4444114444o..',
        '...oo444444oo...',
        '.....oooooo.....',
        '................',
        '................',
        '................'
      ]
    },
    STRAIGHT: {
      name: '土星', bg: '#241b14', accent: '#fde68a',
      palette: { o: '#100c08', 1: '#d97706', 2: '#fcd34d', 3: '#fef3c7', 4: '#92400e' },
      sprite: [
        '................',
        '................',
        '.....oooooo.....',
        '....o332211o....',
        '...o32221114o.oo',
        '..o221111444oo3o',
        '.oo11144444o332o',
        'o32o144444o321o.',
        'o332oooooo321o..',
        '.oo33322221oo...',
        '...oo4444oo.....',
        '.....oooo.......',
        '................',
        '................',
        '................',
        '................'
      ]
    },
    FLUSH: {
      name: '木星', bg: '#2b1414', accent: '#fb923c',
      palette: { o: '#120808', 1: '#ea580c', 2: '#fed7aa', 3: '#dc2626', 4: '#9a3412' },
      sprite: [
        '................',
        '.....oooooo.....',
        '...oo222222oo...',
        '..o1111111111o..',
        '.o222222222211o.',
        '.o111444111144o.',
        '.o222222222211o.',
        '.o111333111444o.',
        '.o113333114444o.',
        '.o222222221144o.',
        '..o4444444444o..',
        '...oo444444oo...',
        '.....oooooo.....',
        '................',
        '................',
        '................'
      ]
    },
    FULL_HOUSE: {
      name: '地球', bg: '#0c1f3a', accent: '#4ade80',
      palette: { o: '#050e1c', 1: '#2563eb', 2: '#22c55e', 3: '#f8fafc', 4: '#1d4ed8' },
      sprite: [
        '................',
        '.....oooooo.....',
        '...oo333311oo...',
        '..o1122211111o..',
        '.o122222112211o.',
        '.o122211122221o.',
        '.o112111122214o.',
        '.o111112221144o.',
        '.o111122211444o.',
        '.o441112114444o.',
        '..o4441114444o..',
        '...oo333444oo...',
        '.....oooooo.....',
        '................',
        '................',
        '................'
      ]
    },
    FOUR: {
      name: '火星', bg: '#301014', accent: '#f87171',
      palette: { o: '#140608', 1: '#dc2626', 2: '#f87171', 3: '#fee2e2', 4: '#7f1d1d' },
      sprite: [
        '................',
        '.....oooooo.....',
        '...oo332222oo...',
        '..o2222221111o..',
        '.o224221111111o.',
        '.o224411114111o.',
        '.o111111144144o.',
        '.o111411111444o.',
        '.o114411144444o.',
        '.o111114444444o.',
        '..o4444444444o..',
        '...oo444444oo...',
        '.....oooooo.....',
        '................',
        '................',
        '................'
      ]
    },
    STRAIGHT_FLUSH: {
      name: '海王星', bg: '#0b163b', accent: '#60a5fa',
      palette: { o: '#04081a', 1: '#2563eb', 2: '#60a5fa', 3: '#bfdbfe', 4: '#1e3a8a' },
      sprite: [
        '................',
        '.....oooooo.....',
        '...oo332222oo...',
        '..o3222222111o..',
        '.o222332111111o.',
        '.o221111111441o.',
        '.o111144111444o.',
        '.o111444414444o.',
        '.o111144144444o.',
        '.o411111444444o.',
        '..o4444444444o..',
        '...oo444444oo...',
        '.....oooooo.....',
        '................',
        '................',
        '................'
      ]
    }
  };

  // 14x14 Blind & Boss emblems (10 bosses + small/big blind)
  const BLIND_EMBLEMS = {
    small: {
      ring: '#38bdf8', ringDark: '#1d4ed8', themeTint: null,
      palette: { o: '#0a1426', 1: '#38bdf8', 2: '#e0f2fe', 3: '#ffd166' },
      sprite: [
        '....oooooo....',
        '..oo111111oo..',
        '.o1122222211o.',
        '.o1211331121o.',
        'o121132231121o',
        'o121322223121o',
        'o121323323121o',
        'o121323323121o',
        'o121322223121o',
        'o121132231121o',
        '.o1211331121o.',
        '.o1122222211o.',
        '..oo111111oo..',
        '....oooooo....'
      ]
    },
    big: {
      ring: '#f59e0b', ringDark: '#b45309', themeTint: null,
      palette: { o: '#1c1005', 1: '#f59e0b', 2: '#fef3c7', 3: '#ef4444' },
      sprite: [
        '....oooooo....',
        '..oo112211oo..',
        '.o1221111221o.',
        '.o2113333112o.',
        'o113322223311o',
        'o213221122312o',
        'o213212212312o',
        'o213212212312o',
        'o213221122312o',
        'o113322223311o',
        '.o2113333112o.',
        '.o1221111221o.',
        '..oo112211oo..',
        '....oooooo....'
      ]
    },
    heart_wall: {
      ring: '#e63946', ringDark: '#7f1d1d', themeTint: ['#300c16', '#591529', '#19060c'],
      palette: { o: '#17050a', 1: '#e63946', 2: '#ffb3c1', 3: '#94a3b8' },
      sprite: [
        '..............',
        '..ooo....ooo..',
        '.o121o..o111o.',
        'o12111oo11111o',
        'o111113o11111o',
        'o111133111111o',
        '.o1111331111o.',
        '..o11113111o..',
        '...o113311o...',
        '....o1311o....',
        '.....o11o.....',
        '......oo......',
        '..............',
        '..............'
      ]
    },
    club_lock: {
      ring: '#10b981', ringDark: '#064e3b', themeTint: ['#0a261f', '#134739', '#051410'],
      palette: { o: '#04140f', 1: '#10b981', 2: '#a7f3d0', 3: '#ffd166' },
      sprite: [
        '....oooooo....',
        '...o222222o...',
        '...o2oooo2o...',
        '...o2o..o2o...',
        '..oooooooooo..',
        '.o1111111111o.',
        '.o1111331111o.',
        '.o1113333111o.',
        '.o1111331111o.',
        '.o1111331111o.',
        '.o1113333111o.',
        '.o1111111111o.',
        '..oooooooooo..',
        '..............'
      ]
    },
    spade_lock: {
      ring: '#64748b', ringDark: '#1e293b', themeTint: ['#121829', '#212d4a', '#090c16'],
      palette: { o: '#06080f', 1: '#475569', 2: '#cbd5e1', 3: '#f8fafc' },
      sprite: [
        '....oooooo....',
        '...o222222o...',
        '...o2oooo2o...',
        '...o2o..o2o...',
        '..oooooooooo..',
        '.o1111331111o.',
        '.o1113333111o.',
        '.o1133333311o.',
        '.o1133333311o.',
        '.o1111331111o.',
        '.o1113333111o.',
        '.o1111111111o.',
        '..oooooooooo..',
        '..............'
      ]
    },
    diamond_win: {
      ring: '#f97316', ringDark: '#9a3412', themeTint: ['#2e1608', '#522810', '#170a04'],
      palette: { o: '#1a0a03', 1: '#f97316', 2: '#fed7aa', 3: '#7c2d12' },
      sprite: [
        '......oo......',
        '.....o21o.....',
        '....o2131o....',
        '...o211311o...',
        '..o21113111o..',
        '.o2111131111o.',
        'o133333333331o',
        '.o1111131111o.',
        '..o11113111o..',
        '...o111311o...',
        '....o1131o....',
        '.....o11o.....',
        '......oo......',
        '..............'
      ]
    },
    needle: {
      ring: '#f43f5e', ringDark: '#881337', themeTint: ['#2b0d1b', '#4d1831', '#14060d'],
      palette: { o: '#14060c', 1: '#e2e8f0', 2: '#f43f5e', 3: '#94a3b8' },
      sprite: [
        '.........oooo.',
        '........o1111o',
        '.......o1o111o',
        '......o1111oo.',
        '.....o113oo2o.',
        '....o113o..o2o',
        '...o113o...o2o',
        '..o113o...o2o.',
        '.o113o...o2o..',
        'o113o....o2o..',
        'o13o......oo..',
        'ooo...........',
        '..............',
        '..............'
      ]
    },
    water: {
      ring: '#06b6d4', ringDark: '#155e75', themeTint: ['#082433', '#0e415c', '#04121a'],
      palette: { o: '#04141c', 1: '#06b6d4', 2: '#cffafe', 3: '#0284c7' },
      sprite: [
        '......oo......',
        '.....o11o.....',
        '....o2111o....',
        '...o221111o...',
        '..o22111111o..',
        '.o2111111131o.',
        '.o1111111331o.',
        '.o1111113331o.',
        '.o1111133331o.',
        '..o11133333o..',
        '...o333333o...',
        '....oooooo....',
        '..............',
        '..............'
      ]
    },
    wall: {
      ring: '#8b5cf6', ringDark: '#4c1d95', themeTint: ['#1e1436', '#35225e', '#0e091a'],
      palette: { o: '#0d081a', 1: '#7c3aed', 2: '#c4b5fd', 3: '#4c1d95' },
      sprite: [
        '..............',
        '.ooo.oooo.ooo.',
        '.o2o.o22o.o2o.',
        '.o1ooo11ooo1o.',
        '.o1111111111o.',
        '.o333o11o333o.',
        '.o1111111111o.',
        '.o1o333333o1o.',
        '.o1111111111o.',
        '.o333o11o333o.',
        '.o1111111111o.',
        '.oooooooooooo.',
        '..............',
        '..............'
      ]
    },
    psychic: {
      ring: '#c084fc', ringDark: '#6b21a8', themeTint: ['#25113b', '#411e66', '#12081f'],
      palette: { o: '#10061c', 1: '#a855f7', 2: '#f8fafc', 3: '#ffd166' },
      sprite: [
        '......oo......',
        '.....o33o.....',
        '...oooooooo...',
        '..o11222211o..',
        '.o1222332221o.',
        'o12223oo32221o',
        'o12223oo32221o',
        '.o1222332221o.',
        '..o11222211o..',
        '...oooooooo...',
        '.....o33o.....',
        '......oo......',
        '..............',
        '..............'
      ]
    },
    flint: {
      ring: '#f97316', ringDark: '#7c2d12', themeTint: ['#291812', '#4a2b1f', '#140c09'],
      palette: { o: '#120a07', 1: '#64748b', 2: '#cbd5e1', 3: '#fb923c' },
      sprite: [
        '.........o3o..',
        '........o333o.',
        '.....ooo.o3o..',
        '....o221oo....',
        '...o221111o...',
        '..o21111111o..',
        '.o2111111111o.',
        '.o1111111111o.',
        '..o11111111o..',
        '...o111111o...',
        '....oooooo....',
        '..o3o....o3o..',
        '...o......o...',
        '..............'
      ]
    },
    manacle: {
      ring: '#94a3b8', ringDark: '#334155', themeTint: ['#1b1f29', '#2e3545', '#0e1017'],
      palette: { o: '#090b10', 1: '#64748b', 2: '#e2e8f0', 3: '#334155' },
      sprite: [
        '..............',
        '..oooo..oooo..',
        '.o2221oo1222o.',
        'o21oo1111oo12o',
        'o2o..o11o..o2o',
        'o2o..oooo..o2o',
        'o1o..o33o..o1o',
        'o11oo1331oo11o',
        '.o1111oo1111o.',
        '..oooo..oooo..',
        '......oo......',
        '.....o21o.....',
        '......oo......',
        '..............'
      ]
    }
  };

  // Offscreen sprite cache for zero-overhead pixel-crisp blitting
  const spriteCache = new Map();

  function hashPalette(palette) {
    if (typeof palette === 'string') return palette;
    const keys = Object.keys(palette).sort();
    let s = '';
    for (let i = 0; i < keys.length; i++) s += keys[i] + ':' + palette[keys[i]] + ';';
    return s;
  }

  function bakeSprite(cacheKey, bitmap, palette) {
    const fullKey = cacheKey + '|' + hashPalette(palette);
    if (spriteCache.has(fullKey)) return spriteCache.get(fullKey);
    if (typeof document === 'undefined') return null;

    const rows = bitmap.length;
    const cols = rows > 0 ? bitmap[0].length : 0;
    const c = document.createElement('canvas');
    c.width = cols;
    c.height = rows;
    const g = c.getContext('2d');
    for (let r = 0; r < rows; r++) {
      const row = bitmap[r];
      for (let col = 0; col < row.length; col++) {
        const ch = row[col];
        if (ch === '.' || ch === ' ') continue;
        const color = typeof palette === 'string' ? palette : palette[ch];
        if (!color) continue;
        g.fillStyle = color;
        g.fillRect(col, r, 1, 1);
      }
    }
    spriteCache.set(fullKey, c);
    return c;
  }

  function drawSprite(ctx, cacheKey, bitmap, palette, x, y, pixelScale) {
    const scale = pixelScale || 2;
    const ix = Math.round(x);
    const iy = Math.round(y);
    const baked = bakeSprite(cacheKey, bitmap, palette);
    if (baked) {
      const prev = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(baked, ix, iy, baked.width * scale, baked.height * scale);
      ctx.imageSmoothingEnabled = prev;
      return;
    }
    // Fallback for non-DOM contexts
    for (let r = 0; r < bitmap.length; r++) {
      const row = bitmap[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '.' || ch === ' ') continue;
        ctx.fillStyle = typeof palette === 'string' ? palette : palette[ch];
        ctx.fillRect(ix + c * scale, iy + r * scale, scale, scale);
      }
    }
  }

  function drawCardPattern(ctx, pattern, x, y, w, h, c1, c2) {
    ctx.fillStyle = c1;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = c2;
    if (pattern === 'stripe') {
      for (let px = x + 2; px < x + w; px += 8) {
        ctx.fillRect(px, y, 4, h);
      }
    } else if (pattern === 'dots') {
      for (let py = y + 4; py < y + h - 2; py += 8) {
        const off = ((py - y) / 8) % 2 === 0 ? 0 : 4;
        for (let px = x + 4 + off; px < x + w - 2; px += 8) {
          ctx.fillRect(px, py, 2, 2);
        }
      }
    } else if (pattern === 'check') {
      for (let py = y; py < y + h; py += 8) {
        for (let px = x; px < x + w; px += 8) {
          if ((((px - x) + (py - y)) / 8) % 2 === 0) {
            ctx.fillRect(px, py, Math.min(8, x + w - px), Math.min(8, y + h - py));
          }
        }
      }
    } else if (pattern === 'diag') {
      for (let py = y; py < y + h; py += 4) {
        for (let px = x; px < x + w; px += 4) {
          if ((((px - x) + (py - y)) / 4) % 3 === 0) {
            ctx.fillRect(px, py, Math.min(4, x + w - px), Math.min(4, y + h - py));
          }
        }
      }
    } else if (pattern === 'diamond') {
      for (let py = y + 4; py < y + h - 4; py += 12) {
        for (let px = x + 4; px < x + w - 4; px += 12) {
          ctx.fillRect(px + 2, py, 2, 6);
          ctx.fillRect(px, py + 2, 6, 2);
        }
      }
    } else if (pattern === 'starfield') {
      for (let py = y + 4; py < y + h - 4; py += 10) {
        for (let px = x + 4; px < x + w - 4; px += 14) {
          const j = ((px * 13 + py * 7) % 5);
          ctx.fillRect(px + j, py + (j % 3), 2, 2);
        }
      }
    }
  }

  function suitColors(highContrast) {
    const P = PJ.PALETTE;
    return highContrast !== false ? P.suitsFour : P.suitsClassic;
  }

  function suitShades(suit, highContrast) {
    const base = suitColors(highContrast)[suit];
    if (suit === 'H') return { X: base, h: '#ff8fa3', d: '#9b1c2c' };
    if (suit === 'D') return highContrast !== false
      ? { X: base, h: '#fdba74', d: '#b45309' }
      : { X: base, h: '#fca5a5', d: '#991b1b' };
    if (suit === 'C') return highContrast !== false
      ? { X: base, h: '#6ee7b7', d: '#065f46' }
      : { X: base, h: '#64748b', d: '#0f172a' };
    return { X: base, h: '#64748b', d: '#0f172a' };
  }

  const DECK_BACK_STYLES = {
    red:       { pattern: 'check',     bg1: '#8c1d28', bg2: '#b82534', frame: '#ffd166', center: '#fca5a5', core: '#ffffff' },
    blue:      { pattern: 'diamond',   bg1: '#1d3557', bg2: '#2563eb', frame: '#93c5fd', center: '#ffd166', core: '#faf5eb' },
    yellow:    { pattern: 'stripe',    bg1: '#92400e', bg2: '#d97706', frame: '#fef08a', center: '#fde047', core: '#fffbeb' },
    black:     { pattern: 'diag',      bg1: '#111827', bg2: '#273244', frame: '#cbd5e1', center: '#f59e0b', core: '#fef08a' },
    checkered: { pattern: 'check',     bg1: '#1e1b2e', bg2: '#991b1b', frame: '#f8fafc', center: '#e63946', core: '#faf5eb' },
    ghost:     { pattern: 'starfield', bg1: '#0b2b3b', bg2: '#155e75', frame: '#67e8f9', center: '#a5f3fc', core: '#ffffff' },
    abandoned: { pattern: 'dots',      bg1: '#431407', bg2: '#7c2d12', frame: '#fdba74', center: '#f97316', core: '#ffedd5' },
    plasma:    { pattern: 'starfield', bg1: '#3b0764', bg2: '#7e22ce', frame: '#f0abfc', center: '#38bdf8', core: '#ffffff' }
  };

  function drawCardBack(ctx, x, y, w, h, deckId) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const st = (deckId && DECK_BACK_STYLES[deckId]) || DECK_BACK_STYLES.blue;
    // Drop shadow
    ctx.fillStyle = 'rgba(5, 8, 16, 0.52)';
    ctx.fillRect(ix + 3, iy + 5, w, h);

    // Outer white cream border with 2px pixel cut corners
    ctx.fillStyle = '#faf5eb';
    ctx.fillRect(ix + 2, iy, w - 4, h);
    ctx.fillRect(ix, iy + 2, w, h - 4);
    ctx.fillRect(ix + 1, iy + 1, w - 2, h - 2);

    // Outer dark outline
    ctx.fillStyle = '#0e1320';
    ctx.fillRect(ix + 2, iy, w - 4, 2);
    ctx.fillRect(ix + 2, iy + h - 2, w - 4, 2);
    ctx.fillRect(ix, iy + 2, 2, h - 4);
    ctx.fillRect(ix + w - 2, iy + 2, 2, h - 4);

    // Inner themed deck pattern
    drawCardPattern(ctx, st.pattern, ix + 6, iy + 6, w - 12, h - 12, st.bg1, st.bg2);

    // Inner accent frame
    ctx.fillStyle = st.frame;
    ctx.fillRect(ix + 6, iy + 6, w - 12, 2);
    ctx.fillRect(ix + 6, iy + h - 8, w - 12, 2);
    ctx.fillRect(ix + 6, iy + 6, 2, h - 12);
    ctx.fillRect(ix + w - 8, iy + 6, 2, h - 12);

    // Center geometric emblem
    const cx = ix + Math.round(w / 2);
    const cy = iy + Math.round(h / 2);
    const r = Math.min(8, Math.floor(Math.min(w, h) * 0.17));
    ctx.fillStyle = '#090c12';
    ctx.fillRect(cx - r - 1, cy - r - 1, r * 2 + 2, r * 2 + 2);
    ctx.fillStyle = st.center;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    const r2 = Math.max(2, Math.floor(r * 0.5));
    ctx.fillStyle = st.frame;
    ctx.fillRect(cx - r2, cy - r2, r2 * 2, r2 * 2);
    ctx.fillStyle = st.core;
    ctx.fillRect(cx - 1, cy - 1, 2, 2);
  }

  function drawPlayingCard(ctx, card, x, y, w, h, opts) {
    const o = opts || {};
    const P = PJ.PALETTE;
    const highContrast = o.highContrast !== false;
    const col = suitColors(highContrast)[card.suit];
    const shades = suitShades(card.suit, highContrast);
    const lbl = PJ.DATA.rankLabel(card.rank);
    const fontStack = o.fontStack || '"Microsoft YaHei","PingFang SC",sans-serif';

    const ix = Math.round(x);
    const iy = Math.round(y);

    // Soft grounded shadow (elevated when selected/hovered)
    const lift = o.selected ? 5 : o.hovered ? 4 : 3;
    ctx.fillStyle = P.paperShadow;
    ctx.fillRect(ix + 3, iy + lift + 2, w - 2, h - 2);

    // Luminous golden outer halo behind scoring cards (works even when card has a Wax Seal!)
    if (o.scoringHint && !o.debuffed) {
      ctx.fillStyle = 'rgba(255, 209, 102, 0.36)';
      ctx.fillRect(ix - 4, iy - 4, w + 8, h + 8);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.72)';
      ctx.fillRect(ix - 2, iy - 2, w + 4, 2);
      ctx.fillRect(ix - 2, iy + h, w + 4, 2);
      ctx.fillRect(ix - 2, iy, 2, h);
      ctx.fillRect(ix + w, iy, 2, h);
    }

    const enh = card.enhancement || null;
    const isStone = enh === 'stone';

    // 2px pixel cut-corner card body with enhancement material
    let bodyCol = o.debuffed ? '#a9b0ba' : o.selected ? P.paperSelected : P.paper;
    let edgeCol = o.debuffed ? '#7a828f' : o.selected ? '#f1dfa1' : P.paperEdge;
    if (!o.debuffed) {
      if (enh === 'glass') { bodyCol = '#d8f3ff'; edgeCol = '#7dd3fc'; }
      else if (enh === 'steel') { bodyCol = '#cbd5e1'; edgeCol = '#64748b'; }
      else if (enh === 'stone') { bodyCol = '#64748b'; edgeCol = '#334155'; }
      else if (enh === 'gold') { bodyCol = '#fde047'; edgeCol = '#ca8a04'; }
      else if (enh === 'lucky') { bodyCol = '#ecfdf5'; edgeCol = '#86efac'; }
      else if (enh === 'mult') { bodyCol = '#ffe4e6'; edgeCol = '#fda4af'; }
      else if (enh === 'bonus') { bodyCol = '#e0f2fe'; edgeCol = '#7dd3fc'; }
    }

    ctx.fillStyle = bodyCol;
    ctx.fillRect(ix + 2, iy, w - 4, h);
    ctx.fillRect(ix, iy + 2, w, h - 4);
    ctx.fillRect(ix + 1, iy + 1, w - 2, h - 2);

    // Enhancement surface texture accents
    if (enh === 'steel') {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(ix + 5, iy + 5, 3, 3);
      ctx.fillRect(ix + w - 8, iy + 5, 3, 3);
      ctx.fillRect(ix + 5, iy + h - 9, 3, 3);
      ctx.fillRect(ix + w - 8, iy + h - 9, 3, 3);
    } else if (enh === 'glass') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.moveTo(ix + 14, iy + 2);
      ctx.lineTo(ix + 26, iy + 2);
      ctx.lineTo(ix + 6, iy + 48);
      ctx.lineTo(ix + 2, iy + 48);
      ctx.closePath();
      ctx.fill();
    } else if (enh === 'wild') {
      ctx.fillStyle = '#e63946'; ctx.fillRect(ix + 2, iy + 2, 10, 3);
      ctx.fillStyle = '#f97316'; ctx.fillRect(ix + w - 12, iy + 2, 10, 3);
      ctx.fillStyle = '#10b981'; ctx.fillRect(ix + 2, iy + h - 7, 10, 3);
      ctx.fillStyle = '#3b82f6'; ctx.fillRect(ix + w - 12, iy + h - 7, 10, 3);
    } else if (enh === 'lucky') {
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(ix + w - 14, iy + 10, 4, 4);
      ctx.fillRect(ix + 10, iy + h - 18, 4, 4);
    } else if (enh === 'gold') {
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(ix + 6, iy + 4, w - 12, 3);
    }

    // Paper 3D bottom thickness lip
    ctx.fillStyle = edgeCol;
    ctx.fillRect(ix + 2, iy + h - 5, w - 4, 3);

    // Crisp 2px pixel outline
    const enhBorder = enh === 'glass' ? '#38bdf8' : enh === 'gold' ? '#b45309' : enh === 'wild' ? '#a855f7' : enh === 'mult' ? '#e11d48' : enh === 'bonus' ? '#2563eb' : null;
    const borderCol = o.selected ? '#ffd166' : o.hovered ? '#38bdf8' : o.scoringHint ? '#f59e0b' : enhBorder || '#141a29';
    ctx.fillStyle = borderCol;
    ctx.fillRect(ix + 2, iy, w - 4, 2);
    ctx.fillRect(ix + 2, iy + h - 2, w - 4, 2);
    ctx.fillRect(ix, iy + 2, 2, h - 4);
    ctx.fillRect(ix + w - 2, iy + 2, 2, h - 4);
    ctx.fillRect(ix + 1, iy + 1, 2, 2);
    ctx.fillRect(ix + w - 3, iy + 1, 2, 2);
    ctx.fillRect(ix + 1, iy + h - 3, 2, 2);
    ctx.fillRect(ix + w - 3, iy + h - 3, 2, 2);

    if (isStone) {
      // Stone card: rugged slab + cracks + bold +50
      ctx.fillStyle = '#475569';
      ctx.fillRect(ix + 10, iy + 16, 18, 2);
      ctx.fillRect(ix + 26, iy + 18, 2, 12);
      ctx.fillRect(ix + 38, iy + 62, 16, 2);
      ctx.fillRect(ix + 14, iy + 70, 14, 2);
      ctx.font = 'bold 18px ' + fontStack;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0f172a';
      ctx.fillText('+50', ix + w / 2 + 1, iy + h / 2 + 1);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('+50', ix + w / 2, iy + h / 2);
      ctx.font = 'bold 10px ' + fontStack;
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText('石头', ix + w / 2, iy + h - 16);
    } else {
      // Top-left rank & mini suit
      ctx.font = 'bold 14px ' + fontStack;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = col;
      ctx.fillText(lbl, ix + (lbl === '10' ? 4 : 6), iy + 4);
      drawSprite(ctx, 'suit_s_' + card.suit, SUIT_SMALL[card.suit], col, ix + 6, iy + 20, 1);

      // Bottom-right rank
      ctx.font = 'bold 12px ' + fontStack;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = col;
      ctx.fillText(lbl, ix + w - 5, iy + h - 5);

      // Center artwork by rank category
      if (card.rank === 14) {
        drawSprite(ctx, 'suit_ace_' + card.suit + '_' + (highContrast ? '4' : '2'), SUIT_LARGE[card.suit], shades, ix + Math.round((w - 26) / 2), iy + Math.round((h - 26) / 2) + 2, 2);
      } else if (card.rank >= 11 && card.rank <= 13) {
        const fx = ix + 14;
        const fy = iy + 22;
        const fw = w - 28;
        const fh = h - 40;
        ctx.fillStyle = o.debuffed ? '#949ca8' : '#efe7d6';
        ctx.fillRect(fx, fy, fw, fh);
        ctx.fillStyle = '#cbbda3';
        ctx.fillRect(fx, fy, fw, 1);
        ctx.fillRect(fx, fy + fh - 1, fw, 1);
        ctx.fillRect(fx, fy, 1, fh);
        ctx.fillRect(fx + fw - 1, fy, 1, fh);

        const royalKey = card.rank === 11 ? 'J' : card.rank === 12 ? 'Q' : 'K';
        const royalPal = {
          o: '#151a28',
          g: '#f59e0b',
          h: '#fef08a',
          s: '#fbd3a8',
          e: '#1e293b',
          p: col,
          q: shades.h,
          w: '#ffffff'
        };
        drawSprite(
          ctx,
          'royal_' + royalKey + '_' + card.suit + '_' + (highContrast ? '4' : '2'),
          ROYAL_PORTRAITS[royalKey],
          royalPal,
          ix + Math.round((w - 32) / 2),
          iy + Math.round((h - 40) / 2) + 2,
          2
        );
      } else {
        const pips = PIP_LAYOUTS[card.rank] || [];
        const px0 = ix + 15;
        const py0 = iy + 18;
        const pw = w - 30;
        const ph = h - 38;
        for (let i = 0; i < pips.length; i++) {
          const px = Math.round(px0 + pips[i][0] * pw - 3.5);
          const py = Math.round(py0 + pips[i][1] * ph - 3.5);
          drawSprite(ctx, 'suit_s_' + card.suit, SUIT_SMALL[card.suit], col, px, py, 1);
        }
      }
    }

    // Edition sheen overlay (foil / holo / poly)
    if (card.edition && PJ.ART.drawEditionOverlay) {
      PJ.ART.drawEditionOverlay(ctx, card.edition, ix, iy, w, h, o.time || 0, o.reducedMotion);
    }

    // Wax Seal stamp on top-right; scoring indicator stays visible even when Wax Seal is present!
    if (card.seal && PJ.ART.drawWaxSeal) {
      PJ.ART.drawWaxSeal(ctx, card.seal, ix + w - 15, iy + 4);
    }
    if (o.scoringHint && !o.debuffed) {
      const pipX = card.seal ? ix + Math.round(w / 2) - 3 : ix + w - 12;
      const pipY = iy + 5;
      ctx.fillStyle = '#090c12';
      ctx.fillRect(pipX - 1, pipY - 1, 8, 8);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(pipX, pipY, 6, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pipX + 2, pipY + 2, 2, 2);
    }

    // Enhancement / Hiker micro-tag at bottom-left
    if (enh && !isStone) {
      const eDef = PJ.DATA.ENHANCEMENTS && PJ.DATA.ENHANCEMENTS[enh];
      if (eDef) {
        ctx.fillStyle = 'rgba(12, 18, 30, 0.82)';
        ctx.fillRect(ix + 4, iy + h - 18, 26, 12);
        ctx.font = 'bold 9px ' + fontStack;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = eDef.color;
        ctx.fillText(eDef.short, ix + 17, iy + h - 12);
      }
    } else if (card.extraChips > 0) {
      ctx.fillStyle = 'rgba(29, 91, 191, 0.9)';
      ctx.fillRect(ix + 4, iy + h - 18, 28, 12);
      ctx.font = 'bold 9px ' + fontStack;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('+' + card.extraChips, ix + 18, iy + h - 12);
    }

    // Debuffed overlay (chain crosshatch + crisp crimson X without hiding rank completely)
    if (o.debuffed) {
      ctx.fillStyle = 'rgba(30, 36, 48, 0.45)';
      ctx.fillRect(ix + 2, iy + 2, w - 4, h - 4);
      ctx.fillStyle = '#e63946';
      const steps = 18;
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        const lx = Math.round(ix + 14 + t * (w - 30));
        const rx = Math.round(ix + w - 16 - t * (w - 30));
        const yy = Math.round(iy + 24 + t * (h - 48));
        ctx.fillRect(lx, yy, 3, 3);
        ctx.fillRect(rx, yy, 3, 3);
      }
    }

    // Hit flash white overlay
    if (o.flash && o.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.8, o.flash);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ix + 2, iy + 2, w - 4, h - 4);
      ctx.restore();
    }
  }

  function drawJokerCard(ctx, jokerId, x, y, w, h, opts) {
    const D = PJ.DATA;
    const def = D.JOKER_MAP[jokerId];
    const rar = D.RARITY_INFO[def.rarity];
    const art = JOKER_ART[jokerId] || JOKER_ART.joker;
    const o = opts || {};
    const fontStack = o.fontStack || '"Microsoft YaHei","PingFang SC",sans-serif';
    const time = o.time || 0;
    const ix = Math.round(x);
    const iy = Math.round(y);
    const isHalf = art.shape === 'half';
    const drawH = isHalf ? Math.round(h * 0.68) : h;

    // Shadow
    ctx.fillStyle = 'rgba(6, 10, 18, 0.56)';
    ctx.fillRect(ix + 3, iy + 5, w, drawH);

    // Amber Acorn Boss face-down joker card back (hides identity while preserving drag/order gameplay)
    if (o.faceDown) {
      drawCardPattern(ctx, 'diamond', ix + 2, iy + 2, w - 4, h - 4, '#2d1a0b', '#4a2b10');
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(ix + 6, iy + 6, w - 12, 2);
      ctx.fillRect(ix + 6, iy + h - 8, w - 12, 2);
      ctx.fillRect(ix + 6, iy + 6, 2, h - 12);
      ctx.fillRect(ix + w - 8, iy + 6, 2, h - 12);
      ctx.fillStyle = 'rgba(12, 8, 4, 0.72)';
      ctx.fillRect(ix + Math.round(w / 2) - 14, iy + Math.round(h / 2) - 16, 28, 32);
      ctx.font = 'bold 24px ' + fontStack;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd166';
      ctx.fillText('?', ix + w / 2, iy + h / 2 + 1);
      const bCol = o.selected ? '#ffd166' : o.hovered ? '#7dd3fc' : '#d97706';
      ctx.fillStyle = bCol;
      ctx.fillRect(ix + 2, iy, w - 4, 2);
      ctx.fillRect(ix + 2, iy + h - 2, w - 4, 2);
      ctx.fillRect(ix, iy + 2, 2, h - 4);
      ctx.fillRect(ix + w - 2, iy + 2, 2, h - 4);
      if (o.flash && o.flash > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.85, o.flash) + ')';
        ctx.fillRect(ix, iy, w, h);
      }
      return;
    }

    // Outer card clip for half-joker jagged torn bottom or standard cut-corner
    ctx.save();
    ctx.beginPath();
    if (isHalf) {
      ctx.moveTo(ix + 2, iy);
      ctx.lineTo(ix + w - 2, iy);
      ctx.lineTo(ix + w, iy + 2);
      ctx.lineTo(ix + w, iy + drawH - 6);
      // Jagged torn paper teeth
      const teeth = 7;
      for (let t = teeth; t >= 0; t--) {
        const tx = ix + Math.round((t / teeth) * w);
        const ty = iy + drawH - (t % 2 === 0 ? 6 : 0);
        ctx.lineTo(tx, ty);
      }
      ctx.lineTo(ix, iy + 2);
      ctx.closePath();
    } else {
      ctx.rect(ix, iy, w, drawH);
    }
    ctx.clip();

    // Textured thematic background (Negative edition shifts to obsidian-violet)
    const bg1 = o.edition === 'negative' ? '#12081f' : art.bg;
    const bg2 = o.edition === 'negative' ? '#23103b' : art.bg2;
    drawCardPattern(ctx, art.pattern, ix + 2, iy + 2, w - 4, drawH - 4, bg1, bg2);

    // Subtle dark vignette at bottom for crisp nameplate legibility
    ctx.fillStyle = 'rgba(8, 12, 22, 0.62)';
    ctx.fillRect(ix + 2, iy + drawH - 24, w - 4, 22);

    // Edition overlay (foil / holo / poly / negative)
    if (o.edition && PJ.ART.drawEditionOverlay) {
      PJ.ART.drawEditionOverlay(ctx, o.edition, ix, iy, w, drawH, time, o.reducedMotion);
    }

    // Uncommon sheen / Rare holo rainbow foil sweep (disabled under reduced motion)
    if (!o.reducedMotion && !o.edition && (def.rarity === 'uncommon' || def.rarity === 'rare')) {
      const cycle = ((time * (def.rarity === 'rare' ? 0.55 : 0.35) + (ix * 0.013)) % 2.4);
      if (cycle < 1.1) {
        const sx = ix - 24 + cycle * (w + 48);
        ctx.save();
        if (def.rarity === 'rare') {
          const bands = ['rgba(255, 107, 107, 0.24)', 'rgba(255, 209, 102, 0.28)', 'rgba(72, 219, 251, 0.24)', 'rgba(192, 132, 252, 0.22)'];
          for (let b = 0; b < bands.length; b++) {
            ctx.fillStyle = bands[b];
            ctx.beginPath();
            ctx.moveTo(sx + b * 5, iy);
            ctx.lineTo(sx + b * 5 + 6, iy);
            ctx.lineTo(sx + b * 5 - 16, iy + drawH);
            ctx.lineTo(sx + b * 5 - 22, iy + drawH);
            ctx.closePath();
            ctx.fill();
          }
        } else {
          ctx.fillStyle = 'rgba(167, 243, 208, 0.22)';
          ctx.beginPath();
          ctx.moveTo(sx, iy);
          ctx.lineTo(sx + 12, iy);
          ctx.lineTo(sx - 10, iy + drawH);
          ctx.lineTo(sx - 22, iy + drawH);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Center 16x16 pixel sprite at 3x scale (48x48) or 2x for half-joker
    const spScale = isHalf ? 2 : 3;
    const spSize = 16 * spScale;
    const spX = ix + Math.round((w - spSize) / 2);
    const spY = isHalf ? iy + 6 : iy + 14;
    drawSprite(ctx, 'joker_' + jokerId, art.sprite, art.palette, spX, spY, spScale);

    // Nameplate text
    ctx.font = 'bold 12px ' + fontStack;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const nameY = isHalf ? iy + drawH - 22 : iy + drawH - 20;
    ctx.fillStyle = '#090d16';
    ctx.fillText(def.short, ix + w / 2 + 1, nameY + 1);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(def.short, ix + w / 2, nameY);

    // Live scaling or Blueprint copy badge (e.g. "×1.4" / "→ 照片" / "未复制")
    if (o.liveBadge) {
      ctx.fillStyle = o.liveBadgeBg || 'rgba(9, 13, 24, 0.86)';
      ctx.fillRect(ix + 4, iy + 4, w - 18, 13);
      ctx.font = 'bold 9px ' + fontStack;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = o.liveBadgeColor || '#ffd166';
      ctx.fillText(o.liveBadge, ix + 7, iy + 11);
    }

    // Edition badge: sits cleanly above nameplate when liveBadge occupies top-left (zero sprite forehead clutter!)
    if (o.edition && PJ.DATA.EDITIONS && PJ.DATA.EDITIONS[o.edition]) {
      const ed = PJ.DATA.EDITIONS[o.edition];
      const ey = o.liveBadge ? iy + drawH - 36 : iy + 4;
      ctx.fillStyle = 'rgba(9, 13, 24, 0.9)';
      ctx.fillRect(ix + 4, ey, 26, 12);
      ctx.font = 'bold 9px ' + fontStack;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ed.color;
      ctx.fillText(ed.name, ix + 17, ey + 6);
    }

    // Flash overlay on trigger
    if (o.flash && o.flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.85, o.flash) + ')';
      ctx.fillRect(ix, iy, w, drawH);
    }

    // Debuffed overlay (Perishable expired or Crimson Heart disabled)
    if (o.debuffed) {
      ctx.fillStyle = 'rgba(12, 16, 26, 0.56)';
      ctx.fillRect(ix, iy, w, drawH);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ix + 10, iy + 14);
      ctx.lineTo(ix + w - 10, iy + drawH - 14);
      ctx.moveTo(ix + w - 10, iy + 14);
      ctx.lineTo(ix + 10, iy + drawH - 14);
      ctx.stroke();
    }

    ctx.restore();

    // Stake Stickers (Eternal / Perishable / Rental)
    if (o.stickers && o.stickers.length > 0 && PJ.ART && typeof PJ.ART.drawJokerStickers === 'function') {
      PJ.ART.drawJokerStickers(ctx, o.stickers, o.perishRounds, ix, iy, w, drawH, fontStack);
    }

    // Outer rarity / selection pixel bevel border
    const borderCol = o.selected ? '#ffd166' : o.copyTargetHighlight ? '#38bdf8' : o.hovered ? '#7dd3fc' : rar.color;
    if (o.copyTargetHighlight) {
      const pulseA = o.reducedMotion ? 0.7 : 0.55 + 0.35 * Math.sin(time * 7);
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, ' + pulseA.toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.strokeRect(ix - 2, iy - 2, w + 4, drawH + 4);
      ctx.restore();
    } else if (def.rarity === 'legendary' && !o.debuffed) {
      const pulseA = o.reducedMotion ? 0.75 : 0.55 + 0.35 * Math.sin(time * 5.5);
      ctx.save();
      ctx.strokeStyle = 'rgba(232, 121, 249, ' + pulseA.toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.strokeRect(ix - 2, iy - 2, w + 4, drawH + 4);
      ctx.restore();
    }
    ctx.fillStyle = borderCol;
    ctx.fillRect(ix + 2, iy, w - 4, 2);
    ctx.fillRect(ix, iy + 2, 2, drawH - (isHalf ? 8 : 4));
    ctx.fillRect(ix + w - 2, iy + 2, 2, drawH - (isHalf ? 8 : 4));
    if (!isHalf) {
      ctx.fillRect(ix + 2, iy + drawH - 2, w - 4, 2);
    } else {
      // Torn paper white highlight rim
      ctx.fillStyle = '#e2e8f0';
      const teeth = 7;
      for (let t = 0; t < teeth; t++) {
        const tx = ix + Math.round((t / teeth) * w);
        const ty = iy + drawH - (t % 2 === 0 ? 6 : 2);
        ctx.fillRect(tx, ty, Math.ceil(w / teeth), 2);
      }
    }

    // Inner dark hairline for extra contrast
    ctx.fillStyle = 'rgba(9, 12, 18, 0.75)';
    ctx.fillRect(ix + 2, iy + 2, w - 4, 1);

    // Top-right rarity gem pip
    ctx.fillStyle = '#090c12';
    ctx.fillRect(ix + w - 12, iy + 5, 7, 7);
    ctx.fillStyle = rar.color;
    ctx.fillRect(ix + w - 11, iy + 6, 5, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ix + w - 10, iy + 7, 2, 2);

    // Rare animated corner star glint
    if (!o.reducedMotion && def.rarity === 'rare') {
      const pulse = Math.sin(time * 5 + ix) > 0.35;
      if (pulse) {
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(ix + 8, iy + 8, 2, 6);
        ctx.fillRect(ix + 6, iy + 10, 6, 2);
      }
    }
  }

  function drawPlanetCard(ctx, handId, x, y, w, h, opts) {
    const art = PLANET_ART[handId] || PLANET_ART.PAIR;
    const o = opts || {};
    const time = o.time || 0;
    const fontStack = o.fontStack || '"Microsoft YaHei","PingFang SC",sans-serif';
    const ix = Math.round(x);
    const iy = Math.round(y);

    // Drop shadow
    ctx.fillStyle = 'rgba(6, 10, 18, 0.54)';
    ctx.fillRect(ix + 3, iy + 5, w, h);

    // Deep cosmic backdrop
    drawCardPattern(ctx, 'starfield', ix + 2, iy + 2, w - 4, h - 4, art.bg, '#2b3c64');

    // Twinkling pixel stars (proportional to card size so they stay strictly inside frame)
    const stars = [[0.18, 0.16], [0.80, 0.20], [0.22, 0.62], [0.80, 0.56], [0.56, 0.14]];
    for (let i = 0; i < stars.length; i++) {
      const blink = o.reducedMotion ? true : Math.sin(time * 3.5 + i * 1.7) > -0.2;
      if (blink) {
        const sx = ix + Math.min(w - 6, Math.max(4, Math.round(w * stars[i][0])));
        const sy = iy + Math.min(h - 28, Math.max(4, Math.round(h * stars[i][1])));
        ctx.fillStyle = i % 2 === 0 ? '#ffd166' : '#bae6fd';
        ctx.fillRect(sx, sy, 2, 2);
      }
    }

    // Center 16x16 planet sprite (2x inside compact consumable slot, 3x on larger cards)
    const pScale = w < 60 ? 2 : 3;
    const pSize = 16 * pScale;
    const bob = o.reducedMotion ? 0 : Math.round(Math.sin(time * 2.5) * 1.5);
    const pY = iy + Math.max(6, Math.round((h - 24 - pSize) / 2)) + bob;
    drawSprite(ctx, 'planet_' + handId, art.sprite, art.palette, ix + Math.round((w - pSize) / 2), pY, pScale);

    // Bottom label bar
    ctx.fillStyle = 'rgba(6, 12, 26, 0.72)';
    ctx.fillRect(ix + 2, iy + h - 24, w - 4, 22);
    ctx.font = 'bold 12px ' + fontStack;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = art.accent;
    ctx.fillText(art.name, ix + w / 2, iy + h - 20);

    // Outer celestial cyan-gold frame
    const borderCol = o.hovered ? '#ffd166' : '#38bdf8';
    ctx.fillStyle = borderCol;
    ctx.fillRect(ix + 2, iy, w - 4, 2);
    ctx.fillRect(ix + 2, iy + h - 2, w - 4, 2);
    ctx.fillRect(ix, iy + 2, 2, h - 4);
    ctx.fillRect(ix + w - 2, iy + 2, 2, h - 4);
  }

  function drawBlindToken(ctx, key, x, y, pixelScale) {
    const def = BLIND_EMBLEMS[key] || BLIND_EMBLEMS.small;
    const s = pixelScale || 2;
    const size = 14 * s;
    const ix = Math.round(x);
    const iy = Math.round(y);
    const pad = s;

    // Circular-ish pixel chip backing
    ctx.fillStyle = '#090c12';
    ctx.fillRect(ix + pad, iy - pad, size - pad * 2, size + pad * 2);
    ctx.fillRect(ix - pad, iy + pad, size + pad * 2, size - pad * 2);
    ctx.fillStyle = def.ringDark;
    ctx.fillRect(ix, iy, size, size);
    ctx.fillStyle = def.ring;
    ctx.fillRect(ix + pad, iy, size - pad * 2, pad);
    ctx.fillRect(ix + pad, iy + size - pad, size - pad * 2, pad);
    ctx.fillRect(ix, iy + pad, pad, size - pad * 2);
    ctx.fillRect(ix + size - pad, iy + pad, pad, size - pad * 2);

    drawSprite(ctx, 'blind_' + key, def.sprite, def.palette, ix, iy, s);
  }

  PJ.ART = {
    SUIT_SMALL,
    SUIT_LARGE,
    ROYAL_PORTRAITS,
    PIP_LAYOUTS,
    JOKER_ART,
    PLANET_ART,
    BLIND_EMBLEMS,
    bakeSprite,
    drawSprite,
    drawCardPattern,
    suitColors,
    drawCardBack,
    drawPlayingCard,
    drawJokerCard,
    drawPlanetCard,
    drawBlindToken
  };
})();
