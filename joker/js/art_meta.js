(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});
  const A = PJ.ART;
  if (!A) return;

  // 1. 6 New 16x16 Joker Sprites (Oops! All 6s + 5 Legendaries)
  const PHASE3_JOKER_ART = {
    oops_all_6s: {
      bg: '#0c3b23', bg2: '#14532d', pattern: 'dots',
      palette: { o: '#051c10', 1: '#4ade80', 2: '#16a34a', 3: '#f8fafc', 4: '#052e16', 5: '#ffd166' },
      sprite: [
        '..oooooooooooo..',
        '.o111111111111o.',
        'o12222222222221o',
        'o12332222223321o',
        'o12332222223321o',
        'o12222255222221o',
        'o12332555523321o',
        'o12332255223321o',
        'o12222222222221o',
        'o12332222223321o',
        'o12332222223321o',
        'o12222244222221o',
        'o14444444444441o',
        '.o444444444444o.',
        '..oooooooooooo..',
        '................'
      ]
    },
    triboulet: {
      bg: '#2b1047', bg2: '#3f1769', pattern: 'starfield',
      palette: { o: '#0f051c', 1: '#ffd166', 2: '#a855f7', 3: '#e11d48', 4: '#fde8d0', 5: '#38bdf8' },
      sprite: [
        '..oo..oooo..oo..',
        '.o11oo1111oo11o.',
        '.o131115511131o.',
        '..o1111111111o..',
        '..o2222222222o..',
        '..o4444444444o..',
        '..o44o4444o44o..',
        '..o4444334444o..',
        '...o44344344o...',
        '..oo11111111oo..',
        '.o222133331222o.',
        '.o232111111232o.',
        '.o222233332222o.',
        '..oo22222222oo..',
        '....oooooooo....',
        '................'
      ]
    },
    yorick: {
      bg: '#1c192b', bg2: '#2e2645', pattern: 'stripe',
      palette: { o: '#090812', 1: '#f8fafc', 2: '#cbd5e1', 3: '#ffd166', 4: '#a855f7', 5: '#ef4444' },
      sprite: [
        '....oo3333oo....',
        '...o33533533o...',
        '...o33333333o...',
        '..oo11111111oo..',
        '.o111111111111o.',
        '.o11oo1111oo11o.',
        '.o114o11114o11o.',
        '.o11111oo11111o.',
        '..o1111111111o..',
        '...o21o22o12o...',
        '...o21122112o...',
        '..oo44433444oo..',
        '.o444433334444o.',
        '..oo44444444oo..',
        '....oooooooo....',
        '................'
      ]
    },
    canio: {
      bg: '#26142e', bg2: '#3b1e47', pattern: 'check',
      palette: { o: '#0c0510', 1: '#faf5eb', 2: '#94a3b8', 3: '#ef4444', 4: '#c084fc', 5: '#ffd166' },
      sprite: [
        '....oooooooo....',
        '..oo44444444oo..',
        '.o445544445544o.',
        '.o441111111144o.',
        'o41111111111114o',
        'o4113o1111o3114o',
        'o41133111133114o',
        'o41111122111114o',
        'o41112222221114o',
        '.o112233332211o.',
        '.o111133331111o.',
        '..oo22255222oo..',
        '..o4425555244o..',
        '...oo444444oo...',
        '.....oooooo.....',
        '................'
      ]
    },
    chicot: {
      bg: '#1c1f3b', bg2: '#292f59', pattern: 'stripe',
      palette: { o: '#080917', 1: '#e63946', 2: '#38bdf8', 3: '#ffd166', 4: '#faf5eb', 5: '#475569' },
      sprite: [
        '.oo..........oo.',
        'o33o..oooo..o33o',
        'o11oo112222oo22o',
        '.o111112222222o.',
        '..o1113333222o..',
        '..o4444444444o..',
        '..o44o4444o44o..',
        '..o4444554444o..',
        '...o44555544o...',
        '..oo33333333oo..',
        '.o111344443222o.',
        '.o111343343222o.',
        '..o1134444322o..',
        '...oo113322oo...',
        '.....oooooo.....',
        '................'
      ]
    },
    perkeo: {
      bg: '#0f2e2b', bg2: '#164540', pattern: 'starfield',
      palette: { o: '#051412', 1: '#2dd4bf', 2: '#a855f7', 3: '#ffd166', 4: '#fde8d0', 5: '#f43f5e' },
      sprite: [
        '.....oooooo.....',
        '...oo223322oo...',
        '..o2233223322o..',
        '..o2222222222o..',
        '...o44444444o...',
        '...o4o4444o4o...',
        '...o44455444o...',
        '....o444444o....',
        '..oo11333311oo..',
        '.o111132231111o.',
        '.o113132231311o.',
        '.o113311113311o.',
        '..o1111111111o..',
        '...oo333333oo...',
        '.....oooooo.....',
        '................'
      ]
    },
    gros_michel: {
      bg: '#2b2208', bg2: '#42340d', pattern: 'dots',
      palette: { o: '#141004', 1: '#fde047', 2: '#ca8a04', 3: '#713f12', 4: '#22c55e', 5: '#fef9c3' },
      sprite: [
        '.........ooo....',
        '........o44o....',
        '.......o441o....',
        '......o1111o....',
        '.....o113111o...',
        '....o1111211o...',
        '...o11311111o...',
        '..o11111121o....',
        '..o1121111o.....',
        '..o111111o......',
        '...o1112o.......',
        '....o11o........',
        '.....oo.........',
        '................',
        '..5..........5..',
        '................'
      ]
    },
    midas_mask: {
      bg: '#2c1f05', bg2: '#473208', pattern: 'diamond',
      palette: { o: '#140e02', 1: '#ffd166', 2: '#d97706', 3: '#ef4444', 4: '#0f172a', 5: '#fef08a' },
      sprite: [
        '................',
        '..oooooooooooo..',
        '.o111113311111o.',
        'o11221133112211o',
        'o12111111111121o',
        'o111ooo11ooo111o',
        'o11o444oo444o11o',
        'o11o454oo454o11o',
        'o111ooo11ooo111o',
        '.o111112211111o.',
        '..o1112222111o..',
        '...oo111111oo...',
        '.....oo11oo.....',
        '.......oo.......',
        '................',
        '................'
      ]
    },
    stuntman: {
      bg: '#132145', bg2: '#1e356e', pattern: 'stripe',
      palette: { o: '#091024', 1: '#f8fafc', 2: '#ef4444', 3: '#2563eb', 4: '#ffd166', 5: '#1e293b' },
      sprite: [
        '....oooooooo....',
        '..oo11122111oo..',
        '.o111124421111o.',
        'o11112444421111o',
        'o11111244211111o',
        'o11333333333311o',
        'o1o5555555555o1o',
        'o1o5445555555o1o',
        'o1o5555555555o1o',
        'o1o2222222222o1o',
        '.o1111oooo1111o.',
        '..o11o4444o11o..',
        '...oo444444oo...',
        '....oooooooo....',
        '................',
        '................'
      ]
    },
    fortune_teller: {
      bg: '#1f0d38', bg2: '#321559', pattern: 'starfield',
      palette: { o: '#0b0417', 1: '#c084fc', 2: '#7e22ce', 3: '#f5d0fe', 4: '#ffffff', 5: '#ffd166' },
      sprite: [
        '....oooooooo....',
        '...o11111111o...',
        '..o1133311111o..',
        '.o113443112211o.',
        '.o113331122211o.',
        '.o111111222211o.',
        '.o122112221121o.',
        '..o2222222222o..',
        '...o22222222o...',
        '....oooooooo....',
        '...o55555555o...',
        '..o5554444555o..',
        '.o555555555555o.',
        '..oooooooooooo..',
        '................',
        '................'
      ]
    },
    flash_card: {
      bg: '#2c1824', bg2: '#422436', pattern: 'check',
      palette: { o: '#0e080c', 1: '#faf5eb', 2: '#e63946', 3: '#f59e0b', 4: '#38bdf8', 5: '#cbd5e1' },
      sprite: [
        '.oooooooooooooo.',
        'o11111111111111o',
        'o14444444444441o',
        'o11111111113311o',
        'o11122211133111o',
        'o11221221333311o',
        'o11221221113311o',
        'o11222221133111o',
        'o11221221331111o',
        'o11221221111111o',
        'o11111111111111o',
        'o15555555555551o',
        'o11111111111111o',
        'o15555555511111o',
        'o11111111111111o',
        '.oooooooooooooo.'
      ]
    },
    space_joker: {
      bg: '#0a1633', bg2: '#132859', pattern: 'starfield',
      palette: { o: '#040914', 1: '#f8fafc', 2: '#38bdf8', 3: '#ffd166', 4: '#94a3b8', 5: '#1e3a8a' },
      sprite: [
        '...oooooooooo...',
        '..o5555555555o..',
        '.o554455555555o.',
        'o55442222225555o',
        'o55521111112555o',
        'o55521o11o12555o',
        'o55521133112555o',
        'o55521311312555o',
        'o55522111122555o',
        '.o555522225555o.',
        '..o4444444444o..',
        '.o111443344111o.',
        '.o111144441111o.',
        '..oooooooooooo..',
        '..3..........3..',
        '................'
      ]
    }
  };
  Object.assign(A.JOKER_ART, PHASE3_JOKER_ART);

  // 1b. 1 New 14x14 Tarot Sprite: The Fool
  if (A.TAROT_ART) {
    A.TAROT_ART.fool = {
      palette: { o: '#140b24', 1: '#e63946', 2: '#38bdf8', 3: '#fde8d0', 4: '#ffd166' },
      sprite: [
        '..oo..oo..oo..',
        '.o11oo22oo11o.',
        '.o1111221111o.',
        '..oo112211oo..',
        '...o333333o...',
        '...o3o33o3o...',
        '...o334433o...',
        '....o3333o....',
        '..oo114422oo..',
        '.o1114444222o.',
        '.o1111442222o.',
        '..oooooooooo..',
        '....4....4....',
        '..............'
      ]
    };
  }

  // 2. 1 New 14x14 Spectral Sprite: Soul
  A.SPECTRAL_ART.soul = {
    palette: { o: '#090414', 1: '#e879f9', 2: '#a855f7', 3: '#ffffff', 4: '#38bdf8', 5: '#ffd166' },
    sprite: [
      '......oo......',
      '.....o55o.....',
      '....o1331o....',
      '...o133331o...',
      '..o13344331o..',
      '.o2134334312o.',
      'o221343343122o',
      'o221334433122o',
      '.o2213333122o.',
      '..o22111122o..',
      '...o222222o...',
      '....o2552o....',
      '.....o55o.....',
      '......oo......'
    ]
  };

  // 3. 10 New 14x14 Tier-2 Voucher Sprites
  const TIER2_VOUCHER_ART = {
    nacho_tong: {
      palette: { o: '#1c1205', 1: '#ffd166', 2: '#f97316', 3: '#fef08a', 4: '#38bdf8' },
      sprite: [
        '.....oooo.....',
        '....o3333o....',
        '...o311113o...',
        '..o11444411o..',
        '.o1141111411o.',
        '.o1141331411o.',
        'o122223322221o',
        'o122233332221o',
        '.o2222222222o.',
        '..o22o..o22o..',
        '..o11o..o11o..',
        '.o311o..o113o.',
        '.oooo....oooo.',
        '..............'
      ]
    },
    recyclomancy: {
      palette: { o: '#120b1f', 1: '#4ade80', 2: '#a855f7', 3: '#ffd166', 4: '#f8fafc' },
      sprite: [
        '....oooooo....',
        '..oo111111oo..',
        '.o1141111411o.',
        '.o11oo..oo11o.',
        'o22o..oo..o22o',
        'o23o.o33o.o32o',
        'o22o.o33o.o22o',
        'o22o..oo..o22o',
        '.o11oo..oo11o.',
        '.o1141111411o.',
        '..oo113311oo..',
        '....oo33oo....',
        '......oo......',
        '..............'
      ]
    },
    palette: {
      palette: { o: '#170f08', 1: '#d97706', 2: '#ef4444', 3: '#38bdf8', 4: '#4ade80', 5: '#ffd166' },
      sprite: [
        '...oooooooo...',
        '..o11111111o..',
        '.o1122113311o.',
        'o111221133111o',
        'o144111111551o',
        'o14411oo11551o',
        'o1111o..o1111o',
        'o1155o..o1111o',
        '.o1551oo1111o.',
        '..o11111111o..',
        '...ooo1111o...',
        '......oooo....',
        '..............',
        '..............'
      ]
    },
    omen_globe: {
      palette: { o: '#0a0717', 1: '#c084fc', 2: '#38bdf8', 3: '#ffd166', 4: '#ffffff' },
      sprite: [
        '....oooooo....',
        '..oo111111oo..',
        '.o1144112211o.',
        'o114411222211o',
        'o111122442211o',
        'o122224442211o',
        'o122222222111o',
        '.o1122111111o.',
        '..oo111111oo..',
        '....oo33oo....',
        '..ooo3333ooo..',
        '.o3333333333o.',
        '..oooooooooo..',
        '..............'
      ]
    },
    overstock_plus: {
      palette: { o: '#0d1524', 1: '#ffd166', 2: '#38bdf8', 3: '#22c55e', 4: '#f8fafc' },
      sprite: [
        '.oooooooooooo.',
        'o111111111111o',
        'o122o122o1221o',
        'o124o124o1241o',
        'o111111111111o',
        'o133o133o1331o',
        'o134o134o1341o',
        'o111111111111o',
        'o111114411111o',
        'o111144441111o',
        'o111114411111o',
        'o111111111111o',
        '.oooooooooooo.',
        '..............'
      ]
    },
    liquidation: {
      palette: { o: '#1f0808', 1: '#ef4444', 2: '#ffd166', 3: '#ffffff', 4: '#fb923c' },
      sprite: [
        '..oooooooooo..',
        '.o1111111111o.',
        'o122222222221o',
        'o123322222321o',
        'o123222223321o',
        'o123322233221o',
        'o122222332221o',
        'o122223323321o',
        'o122233223321o',
        'o122332222221o',
        'o144444444441o',
        '.o1111111111o.',
        '..oooooooooo..',
        '..............'
      ]
    },
    reroll_glut: {
      palette: { o: '#091a16', 1: '#2dd4bf', 2: '#ffd166', 3: '#f8fafc', 4: '#0f766e' },
      sprite: [
        '....oooooo....',
        '..oo111111oo..',
        '.o1133111122o.',
        'o11311oooo222o',
        'o111oo4444o22o',
        'o11o4422444o1o',
        'o11o4233244o1o',
        'o11o4422444o1o',
        'o22o4444oo111o',
        'o222oooo11311o',
        '.o2211113311o.',
        '..oo111111oo..',
        '....oooooo....',
        '..............'
      ]
    },
    money_tree: {
      palette: { o: '#0e170a', 1: '#22c55e', 2: '#ffd166', 3: '#92400e', 4: '#86efac' },
      sprite: [
        '....oooooo....',
        '..oo114411oo..',
        '.o1122112211o.',
        'o141221122141o',
        'o111112211111o',
        'o122112211221o',
        '.o1111111111o.',
        '..ooo1331ooo..',
        '.....o33o.....',
        '.....o33o.....',
        '....o3333o....',
        '..oo223322oo..',
        '.oooooooooooo.',
        '..............'
      ]
    },
    glow_up: {
      palette: { o: '#140821', 1: '#f472b6', 2: '#38bdf8', 3: '#ffd166', 4: '#ffffff' },
      sprite: [
        '......oo......',
        '.....o33o.....',
        '....o3443o....',
        '..oo234431oo..',
        '.o2223443111o.',
        'o244444444441o',
        'o244444444441o',
        '.o2223443111o.',
        '..oo234431oo..',
        '....o3443o....',
        '....o3333o....',
        '.....o33o.....',
        '......oo......',
        '..............'
      ]
    },
    observatory: {
      palette: { o: '#080e1f', 1: '#38bdf8', 2: '#ffd166', 3: '#cbd5e1', 4: '#a855f7' },
      sprite: [
        '....oooooo....',
        '..oo444444oo..',
        '.o4424444114o.',
        'o444444111244o',
        'o444411114444o',
        'o333333333333o',
        'o311113311113o',
        'o311113311113o',
        'o333332233333o',
        'o333322223333o',
        'o333322223333o',
        '.oooooooooooo.',
        '..............',
        '..............'
      ]
    }
  };
  Object.assign(A.VOUCHER_ART, TIER2_VOUCHER_ART);

  // 4. 6 New 14x14 Boss Emblems (3 regular + 3 Finisher Bosses)
  const EXTRA_BOSS_ART = {
    hook: {
      ring: '#f97316', ringDark: '#9a3412',
      themeTint: ['#2b140c', '#522515', '#170a06'],
      palette: { o: '#140804', 1: '#cbd5e1', 2: '#f97316', 3: '#ffffff' },
      sprite: [
        '......oo......',
        '.....o11o.....',
        '.....o13o.....',
        '.....o11o.....',
        '.....o11o.....',
        '.....o11o.....',
        '..oo.o11o.....',
        '.o22oo11o.....',
        '.o211111o.....',
        '..o1111o......',
        '...oooo.......',
        '..............',
        '..............',
        '..............'
      ]
    },
    arm: {
      ring: '#3b82f6', ringDark: '#1e3a8a',
      themeTint: ['#0c1933', '#162d59', '#060c1a'],
      palette: { o: '#060c1a', 1: '#93c5fd', 2: '#3b82f6', 3: '#ffd166' },
      sprite: [
        '....oooo......',
        '...o1111o.....',
        '..o113311o....',
        '..o111111o....',
        '..o221122o....',
        '...oo11oo.....',
        '....o11o..oo..',
        '....o11oo111o.',
        '....o1111111o.',
        '.....o22222o..',
        '......ooooo...',
        '..............',
        '..............',
        '..............'
      ]
    },
    tooth: {
      ring: '#eab308', ringDark: '#854d0e',
      themeTint: ['#261f0a', '#4a3c12', '#141005'],
      palette: { o: '#171104', 1: '#faf5eb', 2: '#ffd166', 3: '#cbd5e1' },
      sprite: [
        '..oooo..oooo..',
        '.o1111oo1111o.',
        'o111111111111o',
        'o113311113311o',
        'o113112211311o',
        'o111122221111o',
        '.o1111221111o.',
        '.o111o..o111o.',
        '..o11o..o11o..',
        '..o31o..o13o..',
        '...oo....oo...',
        '..............',
        '..............',
        '..............'
      ]
    },
    crimson_heart: {
      ring: '#e11d48', ringDark: '#881337',
      themeTint: ['#330916', '#61102a', '#1c040b'],
      palette: { o: '#1a030a', 1: '#fb7185', 2: '#e11d48', 3: '#ffd166', 4: '#ffffff' },
      sprite: [
        '..oooo..oooo..',
        '.o2222oo2222o.',
        'o214222222222o',
        'o211223322222o',
        'o222233332222o',
        'o222223322222o',
        '.o2222222222o.',
        '..o22222222o..',
        '...o222222o...',
        '....o2222o....',
        '.....o22o.....',
        '......oo......',
        '..............',
        '..............'
      ]
    },
    violet_vessel: {
      ring: '#a855f7', ringDark: '#581c87',
      themeTint: ['#1f0b33', '#3b1561', '#10051c'],
      palette: { o: '#0e041a', 1: '#d8b4fe', 2: '#9333ea', 3: '#ffd166', 4: '#f0abfc' },
      sprite: [
        '..oooooooooo..',
        '..o33333333o..',
        '...o222222o...',
        '..o21444412o..',
        '.o2144444412o.',
        '.o2222332222o.',
        '.o2223333222o.',
        '..o22233222o..',
        '...o222222o...',
        '....o2222o....',
        '...o333333o...',
        '..oooooooooo..',
        '..............',
        '..............'
      ]
    },
    amber_acorn: {
      ring: '#f59e0b', ringDark: '#92400e',
      themeTint: ['#291808', '#4f2f0f', '#140c04'],
      palette: { o: '#170c03', 1: '#fbbf24', 2: '#d97706', 3: '#78350f', 4: '#fef3c7' },
      sprite: [
        '......oo......',
        '.....o33o.....',
        '..ooo3333ooo..',
        '.o3323333233o.',
        '.o3233223323o.',
        '..oooooooooo..',
        '..o14111111o..',
        '..o14111121o..',
        '..o11111221o..',
        '...o111222o...',
        '....o1222o....',
        '.....o22o.....',
        '......oo......',
        '..............'
      ]
    },
    the_eye: {
      ring: '#38bdf8', ringDark: '#1e3a8a',
      themeTint: ['#0a1733', '#152e5c', '#050c1c'],
      palette: { o: '#081020', 1: '#38bdf8', 2: '#f8fafc', 3: '#ef4444', 4: '#ffd166' },
      sprite: [
        '..............',
        '....oooooo....',
        '..oo111111oo..',
        '.o1122222211o.',
        'o122233332221o',
        'o12233oo33221o',
        'o12234oo33221o',
        'o12233oo33221o',
        'o122233332221o',
        '.o1122222211o.',
        '..oo111111oo..',
        '....oooooo....',
        '..............',
        '..............'
      ]
    },
    the_mouth: {
      ring: '#fb7185', ringDark: '#9f1239',
      themeTint: ['#2b0b17', '#52152b', '#14050b'],
      palette: { o: '#16040a', 1: '#f43f5e', 2: '#4c0519', 3: '#faf5eb' },
      sprite: [
        '..............',
        '...oooooooo...',
        '.oo11111111oo.',
        'o111222222111o',
        'o112323232321o',
        'o122323232322o',
        'o122222222222o',
        'o122323232322o',
        'o112323232321o',
        'o111222222111o',
        '.oo11111111oo.',
        '...oooooooo...',
        '..............',
        '..............'
      ]
    },
    the_plant: {
      ring: '#22c55e', ringDark: '#14532d',
      themeTint: ['#082414', '#114526', '#04120a'],
      palette: { o: '#05140a', 1: '#22c55e', 2: '#15803d', 3: '#bef264', 4: '#ef4444' },
      sprite: [
        '....oo..oo....',
        '..oo11oo11oo..',
        '.o1122112211o.',
        'o123221122321o',
        'o122322223221o',
        '.o1222442221o.',
        '..o12444421o..',
        '...oo1221oo...',
        '....o1221o....',
        '..oo112211oo..',
        '.o1221221221o.',
        '..ooo1221ooo..',
        '.....oooo.....',
        '..............'
      ]
    }
  };
  Object.assign(A.BLIND_EMBLEMS, EXTRA_BOSS_ART);

  // 5. 8 Starting Deck 14x14 Pixel Emblems
  const DECK_ART = {
    red: {
      palette: { o: '#2b0808', 1: '#ef4444', 2: '#fca5a5', 3: '#ffd166' },
      sprite: [
        '..oooooooooo..',
        '.o1111111111o.',
        'o122111111221o',
        'o121133331121o',
        'o111331133111o',
        'o111311113111o',
        'o111331133111o',
        'o111133331111o',
        'o111113311111o',
        'o121111111121o',
        'o122111111221o',
        '.o1111111111o.',
        '..oooooooooo..',
        '..............'
      ]
    },
    blue: {
      palette: { o: '#081733', 1: '#3b82f6', 2: '#93c5fd', 3: '#ffd166' },
      sprite: [
        '..oooooooooo..',
        '.o1111111111o.',
        'o121113311121o',
        'o111133331111o',
        'o111332233111o',
        'o113322223311o',
        'o111332233111o',
        'o111133331111o',
        'o111113311111o',
        'o112211112211o',
        'o121111111121o',
        '.o1111111111o.',
        '..oooooooooo..',
        '..............'
      ]
    },
    yellow: {
      palette: { o: '#261704', 1: '#f59e0b', 2: '#fde047', 3: '#ffffff' },
      sprite: [
        '..oooooooooo..',
        '.o1111111111o.',
        'o111122221111o',
        'o111233322111o',
        'o112232222211o',
        'o112233322211o',
        'o112222322211o',
        'o112233322211o',
        'o111222222111o',
        'o111122221111o',
        'o121111111121o',
        '.o1111111111o.',
        '..oooooooooo..',
        '..............'
      ]
    },
    black: {
      palette: { o: '#05070d', 1: '#334155', 2: '#cbd5e1', 3: '#ffd166' },
      sprite: [
        '..oooooooooo..',
        '.o1111111111o.',
        'o111131131111o',
        'o111333333111o',
        'o111132231111o',
        'o113322223311o',
        'o113323323311o',
        'o111122221111o',
        'o111333333111o',
        'o111131131111o',
        'o121111111121o',
        '.o1111111111o.',
        '..oooooooooo..',
        '..............'
      ]
    },
    checkered: {
      palette: { o: '#14070a', 1: '#e63946', 2: '#1e293b', 3: '#f8fafc' },
      sprite: [
        '..oooooooooo..',
        '.o1111122222o.',
        'o113111223222o',
        'o133311233322o',
        'o113111223222o',
        'o111111222222o',
        'o222222111111o',
        'o223222113111o',
        'o233322133311o',
        'o223222113111o',
        'o222222111111o',
        '.o2222211111o.',
        '..oooooooooo..',
        '..............'
      ]
    },
    ghost: {
      palette: { o: '#061921', 1: '#0891b2', 2: '#67e8f9', 3: '#ffffff' },
      sprite: [
        '..oooooooooo..',
        '.o1111111111o.',
        'o111222222111o',
        'o112333333211o',
        'o1123o33o3211o',
        'o112333333211o',
        'o112333333211o',
        'o112333333211o',
        'o112323323211o',
        'o112121121211o',
        'o111111111111o',
        '.o1111111111o.',
        '..oooooooooo..',
        '..............'
      ]
    },
    abandoned: {
      palette: { o: '#1c0b05', 1: '#9a3412', 2: '#fdba74', 3: '#334155' },
      sprite: [
        '..oooooooooo..',
        '.o1111111111o.',
        'o121111111121o',
        'o112111111211o',
        'o111213312111o',
        'o111123321111o',
        'o111132231111o',
        'o111123321111o',
        'o111213312111o',
        'o112111111211o',
        'o121111111121o',
        '.o1111111111o.',
        '..oooooooooo..',
        '..............'
      ]
    },
    plasma: {
      palette: { o: '#1a0629', 1: '#a855f7', 2: '#f0abfc', 3: '#38bdf8', 4: '#ffffff' },
      sprite: [
        '..oooooooooo..',
        '.o1111111111o.',
        'o112211113311o',
        'o122114411331o',
        'o121144441131o',
        'o111442344111o',
        'o111443244111o',
        'o131144441121o',
        'o133114411221o',
        'o113311112211o',
        'o111111111111o',
        '.o1111111111o.',
        '..oooooooooo..',
        '..............'
      ]
    }
  };

  function drawDeckCard(ctx, deckId, x, y, w, h, opts) {
    const def = PJ.DATA.DECK_MAP && PJ.DATA.DECK_MAP[deckId];
    const art = DECK_ART[deckId] || DECK_ART.red;
    const o = opts || {};
    const fontStack = o.fontStack || '"Microsoft YaHei","PingFang SC",sans-serif';
    const ix = Math.round(x);
    const iy = Math.round(y);
    const baseCol = def ? def.color : '#334155';
    const accCol = def ? def.accent : '#ffd166';

    ctx.fillStyle = 'rgba(4, 7, 14, 0.55)';
    ctx.fillRect(ix + 2, iy + 4, w, h);

    A.drawCardPattern(ctx, 'check', ix + 2, iy + 2, w - 4, h - 4, baseCol, '#0f172a');
    A.drawSprite(ctx, 'deck_' + deckId, art.sprite, art.palette, ix + Math.round((w - 28) / 2), iy + 10, 2);

    ctx.fillStyle = 'rgba(7, 10, 18, 0.84)';
    ctx.fillRect(ix + 2, iy + h - 22, w - 4, 20);
    ctx.font = 'bold 11px ' + fontStack;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(def ? def.short : deckId, ix + w / 2, iy + h - 12);

    const bCol = o.selected ? '#ffd166' : o.hovered ? '#7dd3fc' : accCol;
    ctx.fillStyle = bCol;
    ctx.fillRect(ix + 2, iy, w - 4, 2);
    ctx.fillRect(ix + 2, iy + h - 2, w - 4, 2);
    ctx.fillRect(ix, iy + 2, 2, h - 4);
    ctx.fillRect(ix + w - 2, iy + 2, 2, h - 4);

    // Optional Stake victory medal pip on top-right
    if (o.winStakeTier !== undefined && o.winStakeTier >= 0 && PJ.DATA.STAKES && PJ.DATA.STAKES[o.winStakeTier]) {
      const st = PJ.DATA.STAKES[o.winStakeTier];
      drawStakeChip(ctx, st.id, ix + w - 10, iy + 10, 7);
    }
  }

  function drawStakeChip(ctx, stakeId, cx, cy, r, opts) {
    const st = PJ.DATA.STAKE_MAP && PJ.DATA.STAKE_MAP[stakeId];
    const col = st ? st.color : '#e2e8f0';
    const bdr = st ? st.border : '#ffffff';
    const o = opts || {};
    const rad = r || 10;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad + 1, 0, Math.PI * 2);
    ctx.fillStyle = '#090c12';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, rad - 3), 0, Math.PI * 2);
    ctx.strokeStyle = o.selected ? '#ffd166' : bdr;
    ctx.lineWidth = o.selected ? 2 : 1.5;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fillRect(Math.round(cx - 1), Math.round(cy - rad + 1), 2, 2);
    ctx.fillRect(Math.round(cx - 1), Math.round(cy + rad - 3), 2, 2);
    ctx.fillRect(Math.round(cx - rad + 1), Math.round(cy - 1), 2, 2);
    ctx.fillRect(Math.round(cx + rad - 3), Math.round(cy - 1), 2, 2);
    ctx.restore();
  }

  function drawJokerStickers(ctx, stickers, perishRounds, x, y, w, h, fontStack) {
    if (!stickers || stickers.length === 0) return;
    const f = fontStack || '"Microsoft YaHei","PingFang SC",sans-serif';
    let sy = y + h - 35;
    for (let i = 0; i < stickers.length; i++) {
      const sid = stickers[i];
      const st = PJ.DATA.STICKERS && PJ.DATA.STICKERS[sid];
      if (!st) continue;
      const sx = x + w - 16;
      ctx.save();
      ctx.fillStyle = '#090c12';
      ctx.fillRect(sx - 1, sy - 1, 13, 13);
      ctx.fillStyle = st.color;
      ctx.fillRect(sx, sy, 11, 11);
      ctx.font = 'bold 8px ' + f;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = sid === 'rental' ? '#1c1205' : '#ffffff';
      const glyph = sid === 'eternal' ? '∞' : sid === 'rental' ? '$' : String(Math.max(0, perishRounds || 0));
      ctx.fillText(glyph, sx + 5.5, sy + 6);
      ctx.restore();
      sy -= 14;
    }
  }

  Object.assign(A, {
    DECK_ART,
    drawDeckCard,
    drawStakeChip,
    drawJokerStickers
  });
})();
