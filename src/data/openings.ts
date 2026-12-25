import { Chess } from 'chess.js';
import type { BookMoveCandidate, OpeningPreset } from '../types/chess';
import type { AppLanguage } from '../utils/i18n';
import { MOVE_NOTES_EN, OPENING_TEXT_EN } from './openingsEn';

/** Normalize FEN to transposition key: piece placement + turn + castling + en passant */
export function normalizeFenKey(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  return parts.slice(0, 4).join(' ');
}

interface IndexedMove {
  uci: string;
  san: string;
  from: string;
  to: string;
  eco: string;
  openingName: string;
  weight: number;
  whiteWin: number;
  draw: number;
  blackWin: number;
  note: string;
  noteEn: string;
}

interface PositionBookRecord {
  eco: string;
  openingName: string;
  planWhite?: string;
  planWhiteEn?: string;
  planBlack?: string;
  planBlackEn?: string;
  moves: Map<string, IndexedMove>;
}

/** Curated Indonesian move hints for famous opening moves */
const MOVE_NOTES: Record<string, string> = {
  e4: 'Menguasai pusat d5/f5 dan membuka jalur menteri serta gajah.',
  d4: 'Menguasai pusat e5/c5 dan mendapat dukungan langsung dari menteri.',
  c4: 'Pembukaan Inggris: menekan d5 dari sayap dengan fleksibilitas tinggi.',
  Nf3: 'Pengembangan fleksibel Reti yang mengontrol petak e5 dan d4.',
  g3: 'Menyiapkan fianchetto gajah ke g2 untuk menekan diagonal panjang.',
  f4: 'Menyerang petak pusat e5 dengan gaya agresif sayap raja.',
  e5: 'Balasan klasik merebut ruang pusat dan menantang d4.',
  c5: 'Pertahanan Sisilia: asimetris, langsung mengontrol d4 untuk permainan tajam.',
  e6: 'Menyiapkan dorongan ...d5 yang solid dalam Pertahanan Prancis atau QGD.',
  c6: 'Pondasi kokoh Caro-Kann atau Slav untuk menopang dorongan ...d5.',
  d5: 'Langsung menantang pusat dan membuka jalur perwira.',
  Nf6: 'Mengembangkan kuda sambil menekan petak pusat e4 dan mencegah e4 bebas.',
  g6: 'Menyiapkan fianchetto gajah ...Bg7 untuk menyerang pusat dari jauh.',
  d6: 'Solid dan fleksibel, mendukung ...e5 atau transposisi ke Hindia Raja.',
  Nc6: 'Mengembangkan kuda ke petak alami sambil mengawal e5/d4.',
  Bb5: 'Ruy Lopez: menekan kuda c6 yang menjadi pengawal tidak langsung pion e5.',
  Bc4: 'Pembukaan Italia: langsung membidik titik lemah f7.',
  Be2: 'Langkah solid menjaga raja tetap aman dan menyiapkan rokade cepat.',
  Bg5: 'Menjepit kuda f6 ke menteri untuk meningkatkan tekanan di pusat.',
  Bf4: 'Sistem London: menempatkan gajah di luar rantai pion secara harmonis.',
  Bg2: 'Fianchetto raja menekan diagonal panjang h1-a8.',
  a6: 'Menanyakan maksud gajah b5 dan menyiapkan ekspansi ...b5 di sayap menteri.',
  Ba4: 'Menjaga tekanan diagonal sambil mempertahankan opsi mundur ke b3.',
  Bb3: 'Posisi aman gajah Italia/Spanyol yang mengarah lurus ke f7.',
  O_O: 'Mengamankan raja segera dan mengaktifkan benteng menuju pusat.',
  'O-O': 'Mengamankan raja segera dan mengaktifkan benteng menuju pusat.',
  Re1: 'Memperkuat pion e4 dan memanfaatkan lajur-e yang berpotensi terbuka.',
  c3: 'Menyiapkan dorongan pusat d4 dengan dukungan pion.',
  Nd7: 'Pengembangan fleksibel yang menghindari pertukaran atau mendukung ...e5/...c5.',
  Bd6: 'Mengontrol e5 dan menyiapkan rokade pendek.',
  Be7: 'Solid, melepaskan pin dari gajah lawan dan siap rokade.',
  Nxd4: 'Membuka posisi tengah di mana Putih unggul ruang dan perkembangan.',
  cxd4: 'Menukar pion sayap demi pion pusat demi mayoritas sentral Hitam.',
  exd5: 'Membuka lajur-e dan melepaskan ketegangan pusat.',
  cxd5: 'Mempertahankan tekanan kuat di pusat dan sayap menteri.',
  dxc5: 'Mengambil pion c5 untuk sementara guna mendapatkan dinamika cepat.',
  Bxf6: 'Merusak struktur pion atau merebut penguasaan petak terang/gelap.',
  Nxe4: 'Memukul pion pusat namun tetap mewaspadai taktik di lajur-e.',
  f5: 'Menantang pusat secara aktif atau memulai serangan sayap raja.',
  b5: 'Memperluas ruang di sayap menteri dan mengusir perwira Putih.',
  b4: 'Menyerang kuda c3 dan menciptakan ruang di sayap menteri.',
  h3: 'Mencegah pin ...Bg4 terhadap kuda f3 sekaligus memberi ruang raja.',
  a4: 'Menahan ekspansi ...b5 lawan di sayap menteri.',
  a3: 'Mencegah ...Bb4 dan menyiapkan dorongan b4.',
  g4: 'Grob Gambit: merebut ruang sayap raja secara radikal dan membuka diagonal h1-a8 bagi gajah g2.',
  Bxg4: 'Menerima pion g4 sambil mengembangkan gajah terang.',
  Qb3: 'Menekan petak lemah b7 dan titik pusat d5 secara bersamaan di sepanjang diagonal.',
  Qxb7: 'Merebut pion b7 sambil menekan benteng a8 dan melemahkan sayap menteri Hitam.',
  Nbd7: 'Mengembangkan kuda sayap menteri untuk mempertahankan sayap dan mendukung pusat.',
  Nxf7: 'Pengorbanan kuda ke f7 untuk menghancurkan perisai raja Hitam.',
  Kxf7: 'Raja terpaksa memukul ke f7 dan kehilangan perlindungan serta hak rokade.',
  'Bxf7+': 'Pengorbanan gajah dengan skak untuk menyeret raja Hitam ke pusat.',
  'Qd5+': 'Skak ganda posisi yang memburu raja Hitam di pusat dan mengancam perwira tak terjaga.',
  Qh5: 'Membidik petak lemah f7 dan e5 sejak dini untuk ancaman Scholar’s Mate.',
  'Qxf7#': 'Skakmat langsung di petak f7 yang tidak terjaga.',
  'Nd5#': 'Skakmat di pusat setelah pengorbanan menteri.',
  Nd4: 'Umpan 4.Nxe5?? untuk melepaskan ...Qg5! pada Blackburne Shilling Trap.',
  Qg5: 'Serangan ganda mematikan ke g2 dan kuda e5 sekaligus.',
  'Nf3#': 'Skakmat tercekik (smothered mate) di f3 sementara gajah e2 terpin.',
  'Qc1#': 'Skakmat baris belakang di c1 menuntaskan Englund Gambit Trap.',
  'Bg4#': 'Skakmat gajah melengkapi jaring mat pengorbanan menteri Stafford Gambit.',
  Ng4: 'Memasang umpan Fishing Pole, mengundang h3?? ...h5! hxg4?? untuk membuka lajur-h.',
  Qh4: 'Mengancam ...Qh1# / ...Qh2# tak terbendung di lajur-h terbuka.',
  'fxg1=N+': 'Promosi kuda dengan skak pada Lasker Trap.',
  'Nxc7#': 'Skakmat unik di c7 menuntaskan Halosar Trap.',
  'Qh2#': 'Skakmat di h2 menyelesaikan Siberian Trap setelah ...Nd4!.',
  'Nd3#': 'Skakmat instan di d3 menuntaskan Kieninger Trap.',
};

interface RawOpeningLine {
  id: string;
  eco: string;
  name: string;
  family: 'e4' | 'd4' | 'flank';
  side: 'white' | 'black';
  weight: number;
  w: number;
  d: number;
  b: number;
  moves: string[];
  description: string;
  planWhite: string;
  planBlack: string;
  isGambit?: boolean;
  isTrap?: boolean;
  trapLevel?: 1 | 2 | 3;
  trapTriggerPly?: number;
  trapPayoffId?: string;
  trapPayoffEn?: string;
  trapGoalSpecs?: import('../types/chess').TrapGoalSpec[];
  gambitGoals?: import('../types/chess').GambitGoalTemplate[];
}

const RAW_OPENINGS: RawOpeningLine[] = [
  // ================= E4 OPENINGS =================
  {
    id: 'ruy-lopez-closed',
    eco: 'C84',
    name: 'Ruy Lopez — Closed Defense',
    family: 'e4',
    side: 'white',
    weight: 95,
    w: 36,
    d: 39,
    b: 25,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3'],
    description: 'Pembukaan klasik paling teruji yang memberi Putih tekanan jangka panjang di pusat.',
    planWhite: 'Bangun pusat dengan c3-d4, pindahkan kuda b1-d2-f1-g3 menuju sayap raja.',
    planBlack: 'Tahan pusat dengan ...d6 dan ...Re8, lalu cari kontra-serangan lewat ...Na5 dan ...c5.',
  },
  {
    id: 'ruy-lopez-berlin',
    eco: 'C65',
    name: 'Ruy Lopez — Berlin Defense',
    family: 'e4',
    side: 'black',
    weight: 86,
    w: 30,
    d: 48,
    b: 22,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6', 'Bxc6', 'dxc6', 'dxe5', 'Nf5', 'Qxd8+', 'Kxd8'],
    description: 'Pertahanan kokoh favorit Grandmaster dunia yang sering menuju akhir permainan seimbang.',
    planWhite: 'Manfaatkan mayoritas pion sayap raja 4 vs 3 dan aktifkan perwira dengan cepat.',
    planBlack: 'Andalkan pasangan gajah serta kuda aktif ...Nf5; aktifkan raja di petak aman.',
  },
  {
    id: 'ruy-lopez-exchange',
    eco: 'C68',
    name: 'Ruy Lopez — Exchange Variation',
    family: 'e4',
    side: 'white',
    weight: 68,
    w: 35,
    d: 38,
    b: 27,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'O-O', 'Bg4', 'h3', 'h5'],
    description: 'Merusak struktur pion sayap menteri Hitam sejak awal demi akhir permainan strategis.',
    planWhite: 'Tukar menteri pada saat tepat dan manfaatkan pion ganda c6/c7 Hitam.',
    planBlack: 'Gunakan pasangan gajah untuk membuka posisi dan ciptakan permainan aktif.',
  },
  {
    id: 'italian-giuoco-piano',
    eco: 'C53',
    name: 'Italian Game — Giuoco Piano',
    family: 'e4',
    side: 'white',
    weight: 94,
    w: 35,
    d: 37,
    b: 28,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'a6', 'Re1', 'O-O', 'Nbd2'],
    description: 'Pertempuran posisional harmonis dengan fokus pada pembangunan pusat perlahan.',
    planWhite: 'Persiapkan manuver Nbd2-f1-g3, kuasai pusat d3-d4, dan jaga diagonal b3-f7.',
    planBlack: 'Posisikan perwira secara fleksibel, siapkan ...Ba7 dan kontra-serangan ...d5 atau ...Na5.',
  },
  {
    id: 'italian-two-knights',
    eco: 'C55',
    name: 'Italian Game — Two Knights Defense',
    family: 'e4',
    side: 'black',
    weight: 84,
    w: 34,
    d: 34,
    b: 32,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Be7', 'O-O', 'O-O', 'Re1', 'd6', 'c3', 'Na5', 'Bb5'],
    description: 'Tanggapan dinamis yang menuntut perhitungan taktis cepat di sekitar f7 dan e4.',
    planWhite: 'Tekan titik f7 atau konsolidasikan pusat dengan d3-c3 dan Re1.',
    planBlack: 'Tukarkan atau usir gajah c4 dengan ...Na5 dan raih inisiatif pusat dengan ...d5.',
  },
  {
    id: 'italian-fried-liver',
    eco: 'C57',
    name: 'Italian Game — Knight Attack',
    family: 'e4',
    side: 'white',
    isGambit: true,
    weight: 72,
    w: 41,
    d: 26,
    b: 33,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5', 'Bb5+', 'c6', 'dxc6', 'bxc6', 'Be2', 'h6', 'Nf3', 'e4'],
    description: 'Serangan tajam langsung ke f7 yang memaksa Hitam mengorbankan pion untuk inisiatif.',
    planWhite: 'Amankan pion ekstra dan netralisir serangan dini Hitam lewat konsolidasi.',
    planBlack: 'Gunakan keunggulan perkembangan serta dorongan pion ...e4 untuk menekan sayap raja.',
    gambitGoals: [
      {
        id: 'fl-f7',
        metric: 'target_f7_pressure',
        titleId: 'Tekan Titik Lemah f7',
        titleEn: 'Pressure the f7 Weak Point',
        descId: 'Gabungkan kuda dan gajah ke f7 untuk memaksa pengorbanan atau melemahkan raja lawan.',
        descEn: 'Combine knight and bishop on f7 to force concessions or expose the enemy king.',
      },
      {
        id: 'fl-king',
        metric: 'enemy_king_exposed',
        titleId: 'Ekspos Raja Hitam',
        titleEn: 'Expose the Black King',
        descId: 'Jaga raja Hitam tetap di pusat atau kehilangan hak rokade.',
        descEn: 'Keep the Black king stuck in the center or strip castling rights.',
      },
      {
        id: 'fl-comp',
        metric: 'material_compensation',
        titleId: 'Kompensasi Dinamis (Stockfish)',
        titleEn: 'Dynamic Compensation (Stockfish)',
        descId: 'Pastikan evaluasi tetap dalam batas toleransi skor saat lawan bertahan aktif.',
        descEn: 'Keep engine eval within score tolerance as Black seeks dynamic counterplay.',
      },
    ],
  },
  {
    id: 'italian-evans',
    eco: 'C51',
    name: 'Evans Gambit',
    family: 'e4',
    side: 'white',
    isGambit: true,
    weight: 58,
    w: 43,
    d: 24,
    b: 33,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3', 'Ba5', 'd4', 'exd4', 'O-O'],
    description: 'Gambit romantis mengorbankan pion b4 demi penguasaan pusat dan tempo serangan cepat.',
    planWhite: 'Buka pusat secepatnya dengan d4 dan serang titik f7 bersama menteri dan benteng.',
    planBlack: 'Kembalikan pion bila perlu untuk menyelesaikan perkembangan dan mengamankan raja.',
    gambitGoals: [
      {
        id: 'ev-center',
        metric: 'central_initiative',
        titleId: 'Dominasi Pusat d4–e4',
        titleEn: 'Dominate the d4–e4 Center',
        descId: 'Raih tempo lewat c3 dan d4 untuk membuka jalur serangan cepat.',
        descEn: 'Gain tempo with c3 and d4 to open rapid attacking lines.',
      },
      {
        id: 'ev-dev',
        metric: 'development_lead',
        titleId: 'Keunggulan Perkembangan',
        titleEn: 'Development Lead',
        descId: 'Selesaikan rokade dan keluarkan perwira lebih cepat daripada Hitam.',
        descEn: 'Castle early and deploy pieces ahead of Black.',
      },
      {
        id: 'ev-f7',
        metric: 'target_f7_pressure',
        titleId: 'Incar Diagonal a2–f7',
        titleEn: 'Target the a2–f7 Diagonal',
        descId: 'Manfaatkan gajah c4 dan menteri/benteng untuk menekan f7.',
        descEn: 'Use the c4 bishop and heavy pieces to target f7.',
      },
      {
        id: 'ev-comp',
        metric: 'material_compensation',
        titleId: 'Kompensasi Pion Gambit',
        titleEn: 'Gambit Pawn Compensation',
        descId: 'Jaga evaluasi Stockfish tetap dalam toleransi skor meski mengorbankan pion.',
        descEn: 'Maintain Stockfish evaluation within score tolerance after the pawn sacrifice.',
      },
    ],
  },
  {
    id: 'nakhmanson-gambit',
    eco: 'C56',
    name: 'Nakhmanson Gambit',
    family: 'e4',
    side: 'white',
    isGambit: true,
    weight: 56,
    w: 46,
    d: 18,
    b: 36,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd4', 'exd4', 'O-O', 'Nxe4', 'Nc3', 'dxc3', 'Bxf7+', 'Kxf7', 'Qd5+'],
    description: 'Gambit ganda eksplosif (kuda c3 + gajah f7) untuk menyeret raja Hitam ke pusat dan melancarkan serangan skakmat cepat.',
    planWhite: 'Buka lajur-e/d, kejar raja Hitam dengan Qd5+, Re1, dan Bg5/Ng5 sebelum sempat berlindung.',
    planBlack: 'Hadapi tekanan dengan ...Ke8/...Kg8 secara presisi (uji dengan Stockfish), kembalikan materi bila perlu untuk mengamankan raja.',
    gambitGoals: [
      {
        id: 'nk-king',
        metric: 'enemy_king_exposed',
        titleId: 'Seret Raja Hitam ke Pusat',
        titleEn: 'Drag the Black King Out',
        descId: 'Paksa Kxf7 agar raja kehilangan perisai pion dan hak rokade.',
        descEn: 'Force Kxf7 so the king loses pawn cover and castling rights.',
      },
      {
        id: 'nk-lines',
        metric: 'open_attack_lines',
        titleId: 'Buka Lajur Serangan Tengah',
        titleEn: 'Open Central Attack Files',
        descId: 'Buka lajur-d dan lajur-e bagi benteng Re1 dan menteri Qd5+.',
        descEn: 'Keep the d- and e-files open for Re1 and queen checks.',
      },
      {
        id: 'nk-dev',
        metric: 'development_lead',
        titleId: 'Gelombang Perwira Cepat',
        titleEn: 'Rapid Piece Surge',
        descId: 'Aktifkan menteri, benteng, dan gajah gelap dengan tempo skak.',
        descEn: 'Mobilize queen, rook, and dark-squared bishop with tempo.',
      },
      {
        id: 'nk-comp',
        metric: 'material_compensation',
        titleId: 'Kompensasi Pengorbanan Ganda',
        titleEn: 'Double-Sac Compensation',
        descId: 'Pantau langkah dinamis lawan lewat Stockfish agar serangan tetap dalam batas toleransi.',
        descEn: 'Track dynamic opponent defenses with Stockfish within your score tolerance.',
      },
    ],
  },
  {
    id: 'alien-gambit',
    eco: 'B15',
    name: 'Alien Gambit',
    family: 'e4',
    side: 'white',
    isGambit: true,
    weight: 54,
    w: 44,
    d: 20,
    b: 36,
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nf6', 'Ng5', 'h6', 'Nxf7', 'Kxf7', 'Nf3'],
    description: 'Pengorbanan kuda spektakuler di f7 melawan Caro-Kann demi menghancurkan keamanan raja Hitam dan menciptakan serangan dinamis.',
    planWhite: 'Buka diagonal a2–g8 dengan Bc4+/Bd3, kirim kuda lewat Nf3–e5+, dan tekan raja Hitam yang terbuka dengan menteri dan benteng.',
    planBlack: 'Lindungi raja dengan ...Kg8 atau ...Ke8 secara akurat; Stockfish akan membantu menemukan pertahanan dinamis terbaik.',
    gambitGoals: [
      {
        id: 'al-king',
        metric: 'enemy_king_exposed',
        titleId: 'Hancurkan Perlindungan f7 Raja',
        titleEn: 'Shatter the f7 King Shelter',
        descId: 'Pengorbanan Nxf7 memaksa Kxf7 sehingga raja Hitam kehilangan perlindungan dan rokade.',
        descEn: 'Nxf7 drags the king to f7, stripping pawn cover and castling rights.',
      },
      {
        id: 'al-lines',
        metric: 'open_attack_lines',
        titleId: 'Kuasai Diagonal & Lajur Serangan',
        titleEn: 'Open Diagonals & Attack Files',
        descId: 'Aktifkan gajah terang ke c4/d3 serta lajur-f/e untuk tekanan berkelanjutan.',
        descEn: 'Open the c4/d3 diagonals and central files for relentless pressure.',
      },
      {
        id: 'al-dev',
        metric: 'development_lead',
        titleId: 'Tempo Nf3–e5+ & Aktivasi Cepat',
        titleEn: 'Nf3–e5+ Tempo & Piece Activity',
        descId: 'Masukkan kuda e5 dan perwira lain dengan tempo sebelum Hitam berkonsolidasi.',
        descEn: 'Bring in Ne5 and remaining pieces before Black can consolidate.',
      },
      {
        id: 'al-comp',
        metric: 'material_compensation',
        titleId: 'Kompensasi Kuda (Stockfish)',
        titleEn: 'Knight-Sac Compensation (Stockfish)',
        descId: 'Pantau balasan dinamis Hitam; pindah ke saran Stockfish jika evaluasi keluar toleransi.',
        descEn: 'Track dynamic Black replies and switch to Stockfish if eval crosses tolerance.',
      },
    ],
  },
  {
    id: 'scotch-game',
    eco: 'C45',
    name: 'Scotch Game',
    family: 'e4',
    side: 'white',
    weight: 79,
    w: 36,
    d: 35,
    b: 29,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6', 'e5', 'Qe7', 'Qe2', 'Nd5', 'c4'],
    description: 'Langsung membuka pusat pada langkah ke-3 untuk permainan aktif tanpa teori panjang.',
    planWhite: 'Raih ruang dengan e5, usir kuda d5, dan ciptakan kelemahan struktur di sayap menteri.',
    planBlack: 'Tantang pusat Putih lewat ...d6/...f6 dan manfaatkan lajur-b semi terbuka.',
  },
  {
    id: 'petroff-defense',
    eco: 'C42',
    name: 'Petroff Defense',
    family: 'e4',
    side: 'black',
    weight: 77,
    w: 31,
    d: 46,
    b: 23,
    moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5', 'Bd3', 'Nc6', 'O-O', 'Be7', 'c4'],
    description: 'Pertahanan simetris yang sangat solid untuk menetralisir pembukaan 1.e4 Putih.',
    planWhite: 'Tekan pusat dengan c4 dan aktifkan perwira di lajur-e.',
    planBlack: 'Pertahankan kuda sentral kuat di e4 atau tukar perwira menuju posisi seimbang.',
  },
  {
    id: 'sicilian-najdorf',
    eco: 'B90',
    name: 'Sicilian Defense — Najdorf',
    family: 'e4',
    side: 'black',
    weight: 98,
    w: 36,
    d: 32,
    b: 32,
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5', 'Nb3', 'Be6', 'f3', 'Be7', 'Qd2', 'O-O', 'O-O-O'],
    description: 'Raja dari segala pertahanan Sisilia — tajam, kaya taktik, dan penuh serangan berlawanan.',
    planWhite: 'Lakukan rokade panjang dan luncurkan badai pion g4-h4 menuju sayap raja Hitam.',
    planBlack: 'Cari kontra-serangan cepat di lajur-c melalui ...b5, ...Nbd7-b6-c4 dan tekanan ke e4.',
  },
  {
    id: 'sicilian-dragon',
    eco: 'B76',
    name: 'Sicilian Defense — Dragon',
    family: 'e4',
    side: 'black',
    weight: 82,
    w: 40,
    d: 26,
    b: 34,
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O'],
    description: 'Pertarungan paling eksplosif: fianchetto naga Hitam vs Serangan Yugoslavia Putih.',
    planWhite: 'Tukar gajah gelap dengan Bh6, dorong h4-h5 untuk membuka lajur-h dan skakmat.',
    planBlack: 'Gunakan lajur-c, diagonal h8-a1, bahkan pengorbanan kualitas ...Rxc3 untuk menyerang raja putih.',
  },
  {
    id: 'sicilian-sveshnikov',
    eco: 'B33',
    name: 'Sicilian Defense — Sveshnikov',
    family: 'e4',
    side: 'black',
    weight: 78,
    w: 35,
    d: 36,
    b: 29,
    moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6', 'Bg5', 'a6', 'Na3', 'b5', 'Nd5', 'Be7', 'Bxf6', 'Bxf6'],
    description: 'Hitam rela memberi petak d5 demi pasangan gajah dan aktivitas perwira yang luar biasa.',
    planWhite: 'Kuasai pos terdepan d5 dan tekan kelemahan pion d6 Hitam.',
    planBlack: 'Manfaatkan pasangan gajah serta ekspansi sayap raja lewat ...f5 dan kontrol petak gelap.',
  },
  {
    id: 'sicilian-taimanov',
    eco: 'B47',
    name: 'Sicilian Defense — Taimanov',
    family: 'e4',
    side: 'black',
    weight: 75,
    w: 36,
    d: 33,
    b: 31,
    moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6', 'Nc3', 'Qc7', 'Be3', 'a6', 'Qd2', 'Nf6', 'O-O-O'],
    description: 'Sisilia fleksibel yang menjaga banyak pilihan formasi pion pusat.',
    planWhite: 'Cegah ...d5 dan bangun serangan di sayap raja dengan f3, g4.',
    planBlack: 'Siapkan ...Bb4, ...b5, dan dorongan pembebasan ...d5 pada momen tepat.',
  },
  {
    id: 'sicilian-alapin',
    eco: 'B22',
    name: 'Sicilian Defense — Alapin',
    family: 'e4',
    side: 'white',
    weight: 74,
    w: 35,
    d: 36,
    b: 29,
    moves: ['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'd4', 'cxd4', 'Nf3', 'Nc6', 'cxd4', 'd6', 'Bc4'],
    description: 'Jalur anti-Sisilia praktis untuk membangun pusat d4-e4 tanpa menghafal teori Najdorf.',
    planWhite: 'Pertahankan pusat pion yang aktif dan tekan kuda d5.',
    planBlack: 'Serang pion pusat Putih dengan ...d6, ...Nc6, dan ...Bg4.',
  },
  {
    id: 'sicilian-rossolimo',
    eco: 'B30',
    name: 'Sicilian Defense — Rossolimo',
    family: 'e4',
    side: 'white',
    weight: 76,
    w: 34,
    d: 39,
    b: 27,
    moves: ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5', 'g6', 'O-O', 'Bg7', 'Re1', 'Nf6', 'c3', 'O-O', 'd4'],
    description: 'Pendekatan posisional ala Ruy Lopez menghadapi Sisilia dengan mengancam struktur pion c6.',
    planWhite: 'Tekan pusat dengan c3-d4 atau tukar Bxc6 guna melemahkan struktur pion Hitam.',
    planBlack: 'Gunakan pasangan gajah dan kontrol diagonal panjang melalui ...Bg7.',
  },
  {
    id: 'sicilian-closed',
    eco: 'B23',
    name: 'Closed Sicilian',
    family: 'e4',
    side: 'white',
    weight: 64,
    w: 36,
    d: 33,
    b: 31,
    moves: ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'd3', 'd6', 'f4', 'e6', 'Nf3', 'Nge7'],
    description: 'Menghindari pembukaan pusat dini dengan fokus membangun serangan sayap raja f4-f5.',
    planWhite: 'Tumpuk kekuatan di sayap raja dengan Nf3, Be3, Qd2, dan dorongan f4-f5.',
    planBlack: 'Lawan di sayap menteri lewat ...Rb8, ...b5-b4 dan tekanan diagonal g7.',
  },
  {
    id: 'french-winawer',
    eco: 'C18',
    name: 'French Defense — Winawer',
    family: 'e4',
    side: 'black',
    weight: 85,
    w: 38,
    d: 30,
    b: 32,
    moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3', 'Ne7', 'Qg4', 'Qc7'],
    description: 'Rantai pion tajam di mana Hitam menantang pusat e5 Putih sejak awal.',
    planWhite: 'Manfaatkan pasangan gajah serta serangan cepat ke sayap raja (terutama petak g7).',
    planBlack: 'Tekan pion ganda c3/c4 serta pusat d4 dengan ...c5, ...Nbc6, dan ...Qa5.',
  },
  {
    id: 'french-advance',
    eco: 'C02',
    name: 'French Defense — Advance',
    family: 'e4',
    side: 'white',
    weight: 80,
    w: 36,
    d: 34,
    b: 30,
    moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'a3', 'Nh6'],
    description: 'Rantai pion klasik terkunci yang menentukan rencana strategis kedua sisi dengan jelas.',
    planWhite: 'Lindungi fondasi d4 sekuat mungkin dan manfaatkan keunggulan ruang di sayap raja.',
    planBlack: 'Hancurkan dasar rantai pion d4 dengan ...c5, ...Nc6, ...Qb6, dan ...f6.',
  },
  {
    id: 'french-tarrasch',
    eco: 'C05',
    name: 'French Defense — Tarrasch',
    family: 'e4',
    side: 'white',
    weight: 76,
    w: 36,
    d: 37,
    b: 27,
    moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'Nf6', 'e5', 'Nfd7', 'Bd3', 'c5', 'c3', 'Nc6', 'Ne2'],
    description: 'Alternatif fleksibel melawan Prancis karena menghindari pin ...Bb4.',
    planWhite: 'Pertahankan rantai d4-e5 dengan c3 dan Ne2, siap membalas ...f6 secara solid.',
    planBlack: 'Gempur pusat dengan ...c5 diikuti ...Nc6, ...Qb6, dan ...f6.',
  },
  {
    id: 'caro-kann-classical',
    eco: 'B18',
    name: 'Caro-Kann Defense — Classical',
    family: 'e4',
    side: 'black',
    weight: 90,
    w: 34,
    d: 39,
    b: 27,
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6', 'Nf3', 'Nd7', 'h5', 'Bh7', 'Bd3', 'Bxd3', 'Qxd3'],
    description: 'Sangat kokoh dan terstruktur; Hitam mengembangkan gajah terang sebelum ...e6.',
    planWhite: 'Tekan gajah h7/g6 dengan h4-h5 dan raih ruang pusat yang lebih luas.',
    planBlack: 'Tukar gajah terang, selesaikan perkembangan dengan ...e6/...Ngf6, dan incar akhir permainan solid.',
  },
  {
    id: 'caro-kann-advance',
    eco: 'B12',
    name: 'Caro-Kann Defense — Advance',
    family: 'e4',
    side: 'white',
    weight: 84,
    w: 36,
    d: 34,
    b: 30,
    moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6', 'Be2', 'c5', 'Be3', 'Qb6'],
    description: 'Putih merebut ruang di pusat sementara Hitam memaksimalkan gajah terangnya di f5.',
    planWhite: 'Cegah ruang gerak gajah f5, kendalikan petak terang, dan siapkan serangan sayap raja.',
    planBlack: 'Serang rantai pion Putih dengan ...c5 dan ...Nc6, atau ...Qb6.',
  },
  {
    id: 'scandinavian-defense',
    eco: 'B01',
    name: 'Scandinavian Defense',
    family: 'e4',
    side: 'black',
    weight: 66,
    w: 38,
    d: 31,
    b: 31,
    moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'Bf5', 'Bc4', 'e6'],
    description: 'Langsung memecahkan ketegangan pusat pada langkah pertama dengan struktur pion mirip Caro-Kann.',
    planWhite: 'Raih tempo perkembangan dari menteri Hitam dan tekan diagonal ke f7/d5.',
    planBlack: 'Amankan menteri di a5/d6, kembangkan ...Bf5, dan ciptakan struktur ...c6/...e6 yang kebal.',
  },
  {
    id: 'pirc-defense',
    eco: 'B07',
    name: 'Pirc Defense',
    family: 'e4',
    side: 'black',
    weight: 62,
    w: 38,
    d: 31,
    b: 31,
    moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Nf3', 'Bg7', 'Be2', 'O-O', 'O-O', 'c6'],
    description: 'Pertahanan hipermodern yang mengundang Putih membangun pusat agar dapat digempur kemudian.',
    planWhite: 'Pertahankan pusat d4-e4 yang kuat dan siapkan dorongan e5 atau f4.',
    planBlack: 'Tekan pusat Putih dari sayap lewat ...Bg7, ...c5, atau ...e5.',
  },
  {
    id: 'kings-gambit',
    eco: 'C33',
    name: "King's Gambit",
    family: 'e4',
    side: 'white',
    isGambit: true,
    weight: 52,
    w: 41,
    d: 25,
    b: 34,
    moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5', 'h4', 'g4', 'Ne5'],
    description: 'Pembukaan romantis agresif yang membuka lajur-f demi serangan tajam ke raja Hitam.',
    planWhite: 'Buka lajur-f dan pusat dengan d4 guna menghukum raja Hitam yang terlambat rokade.',
    planBlack: 'Pertahankan pusat dengan ...d5 tepat waktu alih-alih serakah menahan pion.',
    gambitGoals: [
      {
        id: 'kg-lines',
        metric: 'open_attack_lines',
        titleId: 'Buka Lajur-f untuk Serangan',
        titleEn: 'Open the f-File for Attack',
        descId: 'Gunakan lajur-f terbuka bagi benteng dan gajah c4 untuk menekan f7.',
        descEn: 'Use the open f-file for rook and bishop pressure against f7.',
      },
      {
        id: 'kg-center',
        metric: 'central_initiative',
        titleId: 'Kendali Pusat & Ruang',
        titleEn: 'Central Space & Control',
        descId: 'Dorong d4 dan jaga pion e4 agar perwira Hitam tertekan.',
        descEn: 'Push d4 and hold e4 to squeeze Black’s pieces.',
      },
      {
        id: 'kg-f7',
        metric: 'target_f7_pressure',
        titleId: 'Tekanan ke Titik f7',
        titleEn: 'Target the f7 Square',
        descId: 'Arahkan gajah dan kuda ke titik paling rawan di dekat raja Hitam.',
        descEn: 'Aim bishop and knight directly at Black’s weakest point f7.',
      },
      {
        id: 'kg-comp',
        metric: 'material_compensation',
        titleId: 'Kompensasi Dinamis (Stockfish)',
        titleEn: 'Dynamic Compensation (Stockfish)',
        descId: 'Jaga evaluasi tetap dalam ambang toleransi skor melawan reaksi aktif Hitam.',
        descEn: 'Keep eval inside your score tolerance against active defenses.',
      },
    ],
  },
  {
    id: 'vienna-game',
    eco: 'C25',
    name: 'Vienna Game',
    family: 'e4',
    side: 'white',
    weight: 60,
    w: 38,
    d: 31,
    b: 31,
    moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5', 'fxe5', 'Nxe4', 'Nf3'],
    description: 'Pilihan praktis yang memadukan kontrol pusat solid dengan opsi serangan lajur-f.',
    planWhite: 'Bangun tekanan di lajur-f dan raih keunggulan ruang lewat e5 atau d4.',
    planBlack: 'Hantam pusat seketika dengan ...d5 untuk menyaingi inisiatif Putih.',
  },

  // ================= D4 OPENINGS =================
  {
    id: 'qgd-orthodox',
    eco: 'D63',
    name: "Queen's Gambit Declined",
    family: 'd4',
    side: 'white',
    weight: 96,
    w: 36,
    d: 40,
    b: 24,
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'Nbd7', 'Rc1', 'c6', 'Bd3'],
    description: 'Pondasi klasik catur posisional dengan struktur pusat kokoh dan pertarungan strategis.',
    planWhite: 'Jalankan serangan minoritas (b4-b5) di sayap menteri atau kendalikan pusat d5/e4.',
    planBlack: 'Bebaskan gajah c8 dengan dorongan ...c5 atau ...e5 pada momen yang tepat.',
  },
  {
    id: 'qga',
    eco: 'D27',
    name: "Queen's Gambit Accepted",
    family: 'd4',
    side: 'black',
    weight: 70,
    w: 36,
    d: 38,
    b: 26,
    moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3', 'e6', 'Bxc4', 'c5', 'O-O', 'a6'],
    description: 'Hitam menerima pion c4 sementara demi merombak pusat dengan ...c5 dan perkembangan cepat.',
    planWhite: 'Raih keunggulan ruang dan inisiatif sambil merebut kembali pion c4.',
    planBlack: 'Gunakan tempo ...a6 dan ...b5 untuk mendapatkan permainan sayap menteri yang lancar.',
  },
  {
    id: 'slav-defense',
    eco: 'D15',
    name: 'Slav Defense',
    family: 'd4',
    side: 'black',
    weight: 88,
    w: 34,
    d: 41,
    b: 25,
    moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5', 'e3', 'e6', 'Bxc4', 'Bb4'],
    description: 'Menjaga dukungan pion d5 tanpa mengurung gajah terang Hitam.',
    planWhite: 'Kuasai pusat dengan e4 atau cegah ...b5 dengan a4 lalu aktifkan gajah c4.',
    planBlack: 'Kembangkan gajah ke f5 secara aktif dan amankan petak e4.',
  },
  {
    id: 'semi-slav',
    eco: 'D45',
    name: 'Semi-Slav Defense',
    family: 'd4',
    side: 'black',
    weight: 82,
    w: 35,
    d: 38,
    b: 27,
    moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6', 'e3', 'Nbd7', 'Bd3', 'dxc4', 'Bxc4', 'b5'],
    description: 'Gabungan kokoh Slav dan QGD yang siap meledak lewat variasi Meran atau Botvinnik.',
    planWhite: 'Bangun pusat d4-e4 yang dominan sebelum Hitam menuntaskan ekspansi sayap menteri.',
    planBlack: 'Raih ruang di sayap menteri dengan ...dxc4, ...b5, ...a6, lalu dobrak pusat lewat ...c5.',
  },
  {
    id: 'london-system',
    eco: 'D02',
    name: 'London System',
    family: 'd4',
    side: 'white',
    weight: 89,
    w: 35,
    d: 37,
    b: 28,
    moves: ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4', 'c5', 'e3', 'Nc6', 'c3', 'e6', 'Nbd2', 'Bd6', 'Bg3', 'O-O', 'Bd3'],
    description: 'Sistem solid dan praktis dengan struktur piramida c3-d4-e3 serta kendali kuat petak e5.',
    planWhite: 'Amankan petak e5 dengan Ne5 dan lancarkan tekanan sayap raja.',
    planBlack: 'Tantang pusat secara aktif lewat ...c5, ...Qb6, atau dorongan ...Bd6 dan ...e5.',
  },
  {
    id: 'nimzo-indian',
    eco: 'E32',
    name: 'Nimzo-Indian Defense',
    family: 'd4',
    side: 'black',
    weight: 93,
    w: 33,
    d: 40,
    b: 27,
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Qc2', 'O-O', 'a3', 'Bxc3+', 'Qxc3', 'b6', 'Bg5', 'Bb7'],
    description: 'Pertahanan hiper-strategis yang mengunci kuda c3 dan memperjuangkan kontrol petak e4.',
    planWhite: 'Gunakan pasangan gajah dan ruang pusat e4 jika diizinkan.',
    planBlack: 'Kunci petak gelap serta hancurkan struktur pion Putih sebelum menyerang dengan ...c5/...d5.',
  },
  {
    id: 'kings-indian-classical',
    eco: 'E97',
    name: "King's Indian Defense",
    family: 'd4',
    side: 'black',
    weight: 91,
    w: 37,
    d: 30,
    b: 33,
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5', 'Ne7'],
    description: 'Pertempuran balapan sayap paling dramatis: Putih di sayap menteri, Hitam menyerang raja.',
    planWhite: 'Tembus sayap menteri secepatnya lewat c5, b4, dan lajur-c.',
    planBlack: 'Kunci pusat lalu serbu raja Putih dengan ...f5, ...f4, ...g5-g4, dan ...h5.',
  },
  {
    id: 'grunfeld-defense',
    eco: 'D85',
    name: 'Grünfeld Defense',
    family: 'd4',
    side: 'black',
    weight: 84,
    w: 34,
    d: 39,
    b: 27,
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7', 'Nf3', 'c5'],
    description: 'Hitam mengizinkan pusat besar Putih demi menembaknya dengan gajah g7 dan pion ...c5.',
    planWhite: 'Pertahankan pusat d4-e4 yang luas dan dorong d5 pada momen yang tepat.',
    planBlack: 'Berikan tekanan tanpa henti ke pion d4 dan c3 dari jarak jauh.',
  },
  {
    id: 'queens-indian',
    eco: 'E15',
    name: "Queen's Indian Defense",
    family: 'd4',
    side: 'black',
    weight: 74,
    w: 33,
    d: 42,
    b: 25,
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Ba6', 'b3', 'Bb4+', 'Bd2', 'Be7'],
    description: 'Fianchetto sayap menteri yang harmonis untuk mendominasi petak pusat e4.',
    planWhite: 'Bangun tekanan di diagonal panjang g2 dan raih ruang pusat dengan e4.',
    planBlack: 'Pegang kendali atas e4 dan tekan pion c4 secara konsisten.',
  },
  {
    id: 'catalan-opening',
    eco: 'E04',
    name: 'Catalan Opening',
    family: 'd4',
    side: 'white',
    weight: 85,
    w: 37,
    d: 42,
    b: 21,
    moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'dxc4', 'Nf3', 'Be7', 'O-O', 'O-O', 'Qc2'],
    description: 'Kombinasi elegan Queen’s Gambit dan fianchetto raja yang memberi tekanan jangka panjang.',
    planWhite: 'Dominasi diagonal h1-a8 dengan gajah g2 dan tekan sayap menteri Hitam.',
    planBlack: 'Amankan perkembangan sayap menteri dan selesaikan masalah gajah c8 lewat ...b6/...c5.',
  },
  {
    id: 'modern-benoni',
    eco: 'A70',
    name: 'Modern Benoni',
    family: 'd4',
    side: 'black',
    weight: 66,
    w: 38,
    d: 30,
    b: 32,
    moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6', 'e4', 'g6', 'Nf3', 'Bg7'],
    description: 'Struktur asimetris tajam: mayoritas pion pusat Putih vs mayoritas sayap menteri Hitam.',
    planWhite: 'Gunakan keunggulan ruang pusat e4-d5 dan siapkan terobosan e5.',
    planBlack: 'Aktifkan gajah g7 dan lakukan ekspansi ...a6-...b5 di sayap menteri.',
  },
  {
    id: 'dutch-defense',
    eco: 'A84',
    name: 'Dutch Defense',
    family: 'd4',
    side: 'black',
    weight: 60,
    w: 37,
    d: 32,
    b: 31,
    moves: ['d4', 'f5', 'c4', 'Nf6', 'g3', 'e6', 'Bg2', 'Be7', 'Nf3', 'O-O', 'O-O', 'd5'],
    description: 'Langsung merebut petak e4 dari sisi sayap raja untuk menciptakan pertarungan tidak seimbang.',
    planWhite: 'Gunakan fianchetto g2 untuk mengeksploitasi petak lemah diagonal a2-g8 dan e5.',
    planBlack: 'Konsolidasi pusat dan lancarkan serangan sayap raja melalui ...Qe8-h5.',
  },

  // ================= FLANK OPENINGS =================
  {
    id: 'english-symmetrical',
    eco: 'A30',
    name: 'English Opening — Symmetrical',
    family: 'flank',
    side: 'white',
    weight: 78,
    w: 34,
    d: 40,
    b: 26,
    moves: ['c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'Nf3', 'Nf6', 'O-O', 'O-O', 'd4'],
    description: 'Pertarungan strategis kaya transposisi menuju kontrol diagonal panjang dan pusat d5.',
    planWhite: 'Siapkan dorongan d4 atau b4 untuk memecahkan simetri demi keunggulan ruang.',
    planBlack: 'Pertahankan kendali atas d4 dan siap bertransposisi ke struktur Benoni atau Hedgehog.',
  },
  {
    id: 'english-reversed-sicilian',
    eco: 'A20',
    name: 'English Opening — Reversed Sicilian',
    family: 'flank',
    side: 'white',
    weight: 80,
    w: 35,
    d: 39,
    b: 26,
    moves: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3', 'Bb4', 'Bg2', 'O-O', 'O-O', 'e4'],
    description: 'Putih memainkan Pertahanan Sisilia secara terbalik dengan satu tempo tambahan.',
    planWhite: 'Tekan petak d5 lewat gajah g2, kuda c3, dan ekspansi sayap menteri.',
    planBlack: 'Raih ruang aktif dengan ...Bb4 dan dorongan ...e4.',
  },
  {
    id: 'reti-opening',
    eco: 'A04',
    name: 'Réti Opening',
    family: 'flank',
    side: 'white',
    weight: 75,
    w: 35,
    d: 41,
    b: 24,
    moves: ['Nf3', 'd5', 'c4', 'd4', 'e3', 'Nc6', 'exd4', 'Nxd4', 'Nxd4', 'Qxd4', 'Nc3'],
    description: 'Pembukaan hipermodern fleksibel yang menekan pusat dari kejauhan.',
    planWhite: 'Jaga fleksibilitas pion pusat dan arahkan tekanan ke kelemahan sayap menteri.',
    planBlack: 'Pegang pusat secara kokoh dan pastikan koordinasi perwira sebelum bentrok.',
  },
  {
    id: 'grob-gambit',
    eco: 'A00',
    name: 'Grob Gambit',
    family: 'flank',
    side: 'white',
    isGambit: true,
    weight: 48,
    w: 42,
    d: 21,
    b: 37,
    moves: ['g4', 'd5', 'Bg2', 'Bxg4', 'c4', 'c6', 'cxd5', 'cxd5', 'Qb3', 'Nf6', 'Nc3', 'e6', 'Qxb7', 'Nbd7'],
    description: 'Gambit sayap raja paling eksentrik: mengorbankan pion g4 demi diagonal panjang g2-a8 dan serangan cepat ke b7/d5.',
    planWhite: 'Aktifkan gajah g2 dan menteri Qb3 untuk menggempur d5 serta b7, lalu lanjutkan dengan tekanan di sayap menteri.',
    planBlack: 'Pertahankan pusat d5 dengan ...c6/...e6 dan kembangkan perwira cepat sambil menjaga keamanan raja.',
    gambitGoals: [
      {
        id: 'gr-lines',
        metric: 'open_attack_lines',
        titleId: 'Dominasi Diagonal h1–a8',
        titleEn: 'Dominate the h1–a8 Diagonal',
        descId: 'Gunakan gajah Bg2 dan menteri Qb3 untuk menekan titik d5 dan b7.',
        descEn: 'Use Bg2 and Qb3 together to target d5 and b7 along the long diagonal.',
      },
      {
        id: 'gr-center',
        metric: 'central_initiative',
        titleId: 'Hantam Pusat dengan c4',
        titleEn: 'Strike the Center with c4',
        descId: 'Buka ketegangan pusat secepatnya setelah Hitam memakan pion g4.',
        descEn: 'Challenge Black’s d5 center immediately with c4 after ...Bxg4.',
      },
      {
        id: 'gr-dev',
        metric: 'development_lead',
        titleId: 'Tempo Aktivasi Perwira',
        titleEn: 'Piece Activity & Tempo',
        descId: 'Kembangkan Bg2, Qb3, dan Nc3 dengan ancaman langsung ke struktur Hitam.',
        descEn: 'Develop Bg2, Qb3, and Nc3 with immediate threats.',
      },
      {
        id: 'gr-comp',
        metric: 'material_compensation',
        titleId: 'Kompensasi Pion g4 (Stockfish)',
        titleEn: 'g4-Pawn Compensation (Stockfish)',
        descId: 'Pantau balasan dinamis Hitam lewat Stockfish dalam batas toleransi skor.',
        descEn: 'Track dynamic opponent replies with Stockfish within your score tolerance.',
      },
    ],
  },

  // ================= DEADLY TRAPS (BEGINNER -> ADVANCED) =================
  {
    id: 'trap-scholars-mate',
    eco: 'C20',
    name: "Scholar's Mate Trap (4-Move Mate)",
    family: 'e4',
    side: 'white',
    isTrap: true,
    trapLevel: 1,
    trapTriggerPly: 6,
    trapPayoffId: 'Skakmat langsung di f7 (4 langkah)',
    trapPayoffEn: 'Instant checkmate on f7 (4 moves)',
    trapGoalSpecs: [
      { id: 'sm-f7', titleId: 'Tekan Titik Lemah f7', titleEn: 'Target Weak f7 Square', targetSquares: ['f7', 'e5'], focus: 'target_squares' },
      { id: 'sm-mate', titleId: 'Koordinasi Bc4 + Qh5', titleEn: 'Bc4 + Qh5 Battery', targetSquares: ['c4', 'h5', 'f7'], focus: 'king_exposed' },
    ],
    weight: 60,
    w: 58,
    d: 8,
    b: 34,
    moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'],
    description: 'Trap Pemula #1: Ancaman skakmat 4 langkah langsung ke titik lemah f7 jika Hitam lengah memainkan ...Nf6??.',
    planWhite: 'Arahkan Bc4 dan Qh5 ke titik f7; jika Hitam membalas ...Nf6?? bukan ...g6 atau ...Qe7, langsung Qxf7#.',
    planBlack: 'Jaga e5 dengan ...Nc6 lebih dulu, lalu blok diagonal dengan ...g6 atau ...Qe7 sebelum mengembangkan kuda f6.',
  },
  {
    id: 'trap-legals-mate',
    eco: 'C41',
    name: "Legal's Mate Trap (Queen Sacrifice)",
    family: 'e4',
    side: 'white',
    isTrap: true,
    trapLevel: 1,
    trapTriggerPly: 8,
    trapPayoffId: 'Korban menteri untuk skakmat Nd5#',
    trapPayoffEn: 'Queen sacrifice into Nd5# mate',
    trapGoalSpecs: [
      { id: 'lm-f7', titleId: 'Serang f7 & Pusat d5', titleEn: 'Strike f7 & Central d5', targetSquares: ['f7', 'd5', 'e5'], focus: 'target_squares' },
      { id: 'lm-king', titleId: 'Seret Raja Hitam ke e7', titleEn: 'Drag Enemy King to e7', targetSquares: ['f7', 'd5'], focus: 'king_exposed' },
    ],
    weight: 64,
    w: 56,
    d: 14,
    b: 30,
    moves: ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#'],
    description: 'Trap Pemula #2: Pengorbanan menteri legendaris! Pancing ...Bxd1?? lalu hukum dengan Bxf7+ Ke7 Nd5#.',
    planWhite: 'Biarkan pin Bg4, pancing dengan Nc3, lalu korbankan menteri lewat Nxe5! dan tuntaskan Bxf7+ Ke7 Nd5#.',
    planBlack: 'Balas 5.Nxe5 dengan ...dxe5 ketimbang rakus memukul menteri di d1.',
  },
  {
    id: 'trap-fried-liver',
    eco: 'C57',
    name: 'Fried Liver Trap (Fegatello)',
    family: 'e4',
    side: 'white',
    isGambit: true,
    isTrap: true,
    trapLevel: 1,
    trapTriggerPly: 10,
    trapPayoffId: 'Korban kuda f7 seret raja ke e6',
    trapPayoffEn: 'Knight sac on f7 drags king to e6',
    trapGoalSpecs: [
      { id: 'fl-f7', titleId: 'Hancurkan Perisai f7', titleEn: 'Shatter the f7 Shield', targetSquares: ['f7', 'd5'], focus: 'target_squares' },
      { id: 'fl-king', titleId: 'Ekspos Raja di Pusat', titleEn: 'Expose King in Center', targetSquares: ['e6', 'e5', 'd5'], focus: 'king_exposed' },
    ],
    weight: 70,
    w: 55,
    d: 15,
    b: 30,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7', 'Kxf7', 'Qf3+', 'Ke6', 'Nc3', 'Nb4', 'Qe4'],
    description: 'Trap Pemula #3: Korban kuda Nxf7! setelah ...Nxd5?! untuk menyeret raja Hitam ke tengah papan dan menghajar kuda d5.',
    planWhite: 'Mainkan Ng5 dan setelah ...Nxd5?! korbankan Nxf7! Kxf7 Qf3+ Ke6 Nc3 untuk menekan pin d5 secara brutal.',
    planBlack: 'Hindari ...Nxd5?! dan mainkan ...Na5! (serangan balik Two Knights).',
  },
  {
    id: 'trap-blackburne-shilling',
    eco: 'C50',
    name: 'Blackburne Shilling Trap',
    family: 'e4',
    side: 'black',
    isTrap: true,
    trapLevel: 1,
    trapTriggerPly: 7,
    trapPayoffId: 'Jebak pion e5 → skakmat Nf3#',
    trapPayoffEn: 'Poisoned e5 bait → smothered Nf3#',
    trapGoalSpecs: [
      { id: 'bs-g2', titleId: 'Tekan g2, f3 & e5', titleEn: 'Target g2, f3 & e5', targetSquares: ['g2', 'f3', 'e4', 'e5'], focus: 'tempo_bait' },
      { id: 'bs-king', titleId: 'Kepung Raja Putih di e1', titleEn: 'Trap White King on e1', targetSquares: ['f3', 'g2'], focus: 'king_exposed' },
    ],
    weight: 58,
    w: 32,
    d: 12,
    b: 56,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Nxf7', 'Qxg2', 'Rf1', 'Qxe4+', 'Be2', 'Nf3#'],
    description: 'Trap Pemula #4: Umpan pion e5 beracun dengan 3...Nd4!?; jika Putih memukul 4.Nxe5??, ...Qg5! menghancurkan sayap raja hingga ...Nf3#.',
    planWhite: 'Abaikan pion e5 dengan 4.Nxd4 exd4 atau 4.O-O lalu rokade aman.',
    planBlack: 'Pancing dengan 3...Nd4, hukum 4.Nxe5?? lewat ...Qg5! mengincar g2 dan e5 menuju skakmat tercekik ...Nf3#.',
  },
  {
    id: 'trap-englund-gambit',
    eco: 'A40',
    name: 'Englund Gambit Queen Trap',
    family: 'd4',
    side: 'black',
    isGambit: true,
    isTrap: true,
    trapLevel: 2,
    trapTriggerPly: 11,
    trapPayoffId: 'Jaring mat Qc1# atau menang benteng a1',
    trapPayoffEn: 'Back-rank mate Qc1# or win a1 rook',
    trapGoalSpecs: [
      { id: 'eg-b2', titleId: 'Tekan b2, e5 & Petak c1', titleEn: 'Hit b2, e5 & c1 Back-Rank', targetSquares: ['b2', 'e5', 'c3', 'c1'], focus: 'target_squares' },
      { id: 'eg-center', titleId: 'Buka Garis Menteri & Gajah', titleEn: 'Open Queen & Bishop Diagonals', targetSquares: ['b4', 'b2', 'e5'], focus: 'open_center' },
    ],
    weight: 55,
    w: 34,
    d: 12,
    b: 54,
    moves: ['d4', 'e5', 'dxe5', 'Nc6', 'Nf3', 'Qe7', 'Bf4', 'Qb4+', 'Bd2', 'Qxb2', 'Bc3', 'Bb4', 'Qd2', 'Bxc3', 'Qxc3', 'Qc1#'],
    description: 'Trap Menengah #1: Baterai menteri ...Qb4+ dan gajah ...Bb4 menargetkan b2 dan menjebak Putih ke skakmat ...Qc1#.',
    planWhite: 'Hindari 6.Bc3? (mainkan Nc3 dengan tempo) dan jaga petak c1 serta b2 dengan cermat.',
    planBlack: 'Serang e5 dengan ...Qe7, skak ...Qb4+, ambil b2, lalu ikat gajah c3 dengan ...Bb4 menuju ...Qc1#.',
  },
  {
    id: 'trap-stafford-gambit',
    eco: 'C42',
    name: 'Stafford Gambit Mate Trap',
    family: 'e4',
    side: 'black',
    isGambit: true,
    isTrap: true,
    trapLevel: 2,
    trapTriggerPly: 11,
    trapPayoffId: 'Korban menteri ...Nxe4! → Bg4#',
    trapPayoffEn: 'Queen sac ...Nxe4! → Bg4# mate',
    trapGoalSpecs: [
      { id: 'st-f2', titleId: 'Bidik f2 & e4 Terbuka', titleEn: 'Attack f2 & Open e4', targetSquares: ['f2', 'e4', 'g4'], focus: 'target_squares' },
      { id: 'st-king', titleId: 'Jaring Mat di Sayap Raja', titleEn: 'Build f2/g4 Mating Net', targetSquares: ['f2', 'e2', 'g4'], focus: 'king_exposed' },
    ],
    weight: 60,
    w: 33,
    d: 13,
    b: 54,
    moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nc6', 'Nxc6', 'dxc6', 'd3', 'Bc5', 'Bg5', 'Nxe4', 'Bxd8', 'Bxf2+', 'Ke2', 'Bg4#'],
    description: 'Trap Menengah #2: Jebakan mematikan Stafford Gambit! Jika Putih mengepin dengan 6.Bg5?, balas 6...Nxe4! untuk skakmat kilat Bg4#.',
    planWhite: 'Jangan mainkan 6.Bg5?; tutup lajur dengan f3 atau Be2/Be3 untuk mematikan taktik di f2.',
    planBlack: 'Arahkan ...Bc5 ke f2; saat Putih lengah dengan Bg5?, langsung korbankan menteri via ...Nxe4! Bxf2+ Bg4#.',
  },
  {
    id: 'trap-fishing-pole',
    eco: 'C65',
    name: 'Fishing Pole Trap (Ruy Lopez)',
    family: 'e4',
    side: 'black',
    isTrap: true,
    trapLevel: 2,
    trapTriggerPly: 11,
    trapPayoffId: 'Buka lajur-h untuk serangan mat Qh4',
    trapPayoffEn: 'Rip open h-file for lethal Qh4 mate',
    trapGoalSpecs: [
      { id: 'fp-hfile', titleId: 'Buka Lajur-h Menuju h2/h1', titleEn: 'Rip Open the h-File', targetSquares: ['h4', 'h2', 'g4'], focus: 'open_file_h' },
      { id: 'fp-king', titleId: 'Ancam Raja Rokade Putih', titleEn: 'Storm Castled White King', targetSquares: ['h2', 'f2', 'g4'], focus: 'king_exposed' },
    ],
    weight: 56,
    w: 34,
    d: 14,
    b: 52,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Ng4', 'h3', 'h5', 'hxg4', 'hxg4', 'Ne1', 'Qh4'],
    description: 'Trap Menengah #3: Memasang umpan kuda ...Ng4 dan ...h5! Mengundang Putih memukul hxg4?? yang membuka lajur-h untuk ...Qh4 mematikan.',
    planWhite: 'Jangan pernah memukul kuda g4 dengan hxg4??; dorong d4 atau mainkan Be2/Re1 secara tenang.',
    planBlack: 'Tancapkan ...Ng4 dan ...h5; begitu Putih terpancing hxg4??, balas ...hxg4 dan serbu dengan ...Qh4.',
  },
  {
    id: 'trap-elephant-qgd',
    eco: 'D51',
    name: 'Elephant Trap (QGD)',
    family: 'd4',
    side: 'black',
    isTrap: true,
    trapLevel: 2,
    trapTriggerPly: 11,
    trapPayoffId: 'Skewer Bb4+ menang satu perwira bersih',
    trapPayoffEn: 'Bb4+ skewer wins a clean piece',
    trapGoalSpecs: [
      { id: 'el-d5', titleId: 'Umpan d5 & Diagonal a5–e1', titleEn: 'd5 Bait & a5–e1 Pin Line', targetSquares: ['d5', 'b4', 'd2'], focus: 'tempo_bait' },
      { id: 'el-piece', titleId: 'Menang Perwira via ...Bb4+', titleEn: 'Win Piece via ...Bb4+', targetSquares: ['b4', 'd2', 'e1'], focus: 'piece_trap' },
    ],
    weight: 62,
    w: 31,
    d: 18,
    b: 51,
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5', 'Nxd5', 'Bxd8', 'Bb4+', 'Qd2', 'Bxd2+', 'Kxd2', 'Kxd8'],
    description: 'Trap Menengah #4: Jebakan klasik QGD yang menghukum 6.Nxd5? lewat pengorbanan menteri sementara ...Nxd5! Bxd8 Bb4+ dan menang perwira.',
    planWhite: 'Pertahankan ketegangan di pusat atau mainkan e3 ketimbang memukul pion d5 terlalu dini.',
    planBlack: 'Pancing Nxd5? lewat ...Nbd7; setelah Nxd5?, pukul ...Nxd5! lalu ikat raja dengan ...Bb4+ untuk unggul perwira.',
  },
  {
    id: 'trap-lasker-albin',
    eco: 'D08',
    name: 'Lasker Trap (Albin Countergambit)',
    family: 'd4',
    side: 'black',
    isGambit: true,
    isTrap: true,
    trapLevel: 2,
    trapTriggerPly: 11,
    trapPayoffId: 'Promosi kuda ...fxg1=N+ menang besar',
    trapPayoffEn: 'Underpromotion ...fxg1=N+ wins big',
    trapGoalSpecs: [
      { id: 'lk-wedge', titleId: 'Tusuk Pion d4–e3–f2', titleEn: 'Drive d4–e3–f2 Pawn Wedge', targetSquares: ['d4', 'e3', 'f2', 'g1'], focus: 'target_squares' },
      { id: 'lk-king', titleId: 'Guncang Raja e1/e2', titleEn: 'Disrupt King on e1/e2', targetSquares: ['b4', 'f2', 'h4'], focus: 'king_exposed' },
    ],
    weight: 54,
    w: 33,
    d: 15,
    b: 52,
    moves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'e3', 'Bb4+', 'Bd2', 'dxe3', 'Bxb4', 'exf2+', 'Ke2', 'fxg1=N+', 'Ke1', 'Qh4+'],
    description: 'Trap Menengah #5: Mahakarya taktis Albin Countergambit dengan promosi bawah mengejutkan 7...fxg1=N+! yang merobohkan posisi Putih.',
    planWhite: 'Hindari 4.e3? (mainkan Nf3 atau g3) dan jangan memukul gajah b4 setelah ...dxe3!.',
    planBlack: 'Dorong ...d4, jawab e3? dengan ...Bb4+ dan ...dxe3!, lalu promosi ...fxg1=N+! untuk menyapu posisi lawan.',
  },
  {
    id: 'trap-halosar',
    eco: 'D00',
    name: 'Halosar Trap (Blackmar-Diemer)',
    family: 'd4',
    side: 'white',
    isGambit: true,
    isTrap: true,
    trapLevel: 2,
    trapTriggerPly: 14,
    trapPayoffId: 'Korban menteri 8.Nb5! → Nxc7#',
    trapPayoffEn: 'Queen sac 8.Nb5! → Nxc7# mate',
    trapGoalSpecs: [
      { id: 'hl-c7', titleId: 'Tekan c7 & Sayap Menteri', titleEn: 'Pressure c7 & Queenside', targetSquares: ['c7', 'b5', 'd5'], focus: 'target_squares' },
      { id: 'hl-open', titleId: 'Buka Lajur d/e/f untuk Mat', titleEn: 'Open d/e/f Attack Lines', targetSquares: ['c7', 'e4', 'f3'], focus: 'open_center' },
    ],
    weight: 52,
    w: 55,
    d: 12,
    b: 33,
    moves: ['d4', 'd5', 'e4', 'dxe4', 'Nc3', 'Nf6', 'f3', 'exf3', 'Qxf3', 'Qxd4', 'Be3', 'Qb4', 'O-O-O', 'Bg4', 'Nb5', 'Bxf3', 'Nxc7#'],
    description: 'Trap Menengah #6: Jebakan korban menteri Blackmar-Diemer! 8.Nb5! membiarkan menteri f3 dipukul demi skakmat 9.Nxc7#.',
    planWhite: 'Rokade panjang cepat, pancing ...Bg4?, lalu lompat Nb5! mengancam skakmat langsung Nxc7#.',
    planBlack: 'Hindari mengambil pion d4/b2 secara serakah atau amankan petak c7 sebelum menyerang menteri.',
  },
  {
    id: 'trap-noahs-ark',
    eco: 'C71',
    name: "Noah's Ark Trap (Ruy Lopez)",
    family: 'e4',
    side: 'black',
    isTrap: true,
    trapLevel: 3,
    trapTriggerPly: 15,
    trapPayoffId: 'Kurung gajah terang b3 dengan ...c5 & ...c4',
    trapPayoffEn: 'Cage the b3 bishop with ...c5 & ...c4',
    trapGoalSpecs: [
      { id: 'na-cage', titleId: 'Kurung Gajah b3 (c5–c4)', titleEn: 'Cage the b3 Bishop (c5–c4)', targetSquares: ['b3', 'c4', 'c5', 'd4'], focus: 'piece_trap' },
      { id: 'na-center', titleId: 'Ekspansi Sayap Menteri ...b5', titleEn: 'Queenside Push ...b5–...c4', targetSquares: ['b5', 'c4', 'd4'], focus: 'target_squares' },
    ],
    weight: 64,
    w: 30,
    d: 18,
    b: 52,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4', 'Qxd4', 'c5', 'Qd5', 'Be6', 'Qc6+', 'Bd7', 'Qd5', 'c4'],
    description: 'Trap Advance #1: Jebakan posisional Ruy Lopez yang mengurung habis gajah terang Putih di b3 dengan rantai pion ...c5 dan ...c4.',
    planWhite: 'Mainkan c3 sebelum d4 atau hindari memukul 8.Qxd4? agar gajah b3 tidak terkurung.',
    planBlack: 'Tukar di d4 agar menteri Putih keluar ke d4, lalu dorong ...c5, ...Be6, dan ...c4 mengurung gajah Putih.',
  },
  {
    id: 'trap-siberian',
    eco: 'B21',
    name: 'Siberian Trap (Smith-Morra)',
    family: 'e4',
    side: 'black',
    isTrap: true,
    trapLevel: 3,
    trapTriggerPly: 17,
    trapPayoffId: '9...Nd4! memaksa skakmat Qh2# atau menang menteri',
    trapPayoffEn: '9...Nd4! forces Qh2# or wins queen',
    trapGoalSpecs: [
      { id: 'sb-h2', titleId: 'Baterai ...Qc7 + ...Ng4 ke h2', titleEn: '...Qc7 + ...Ng4 Aiming h2', targetSquares: ['h2', 'd4', 'e2'], focus: 'target_squares' },
      { id: 'sb-king', titleId: 'Hukum Raja Rokade via ...Nd4!', titleEn: 'Strike Castled King via ...Nd4!', targetSquares: ['h2', 'f3', 'd4'], focus: 'king_exposed' },
    ],
    weight: 58,
    w: 31,
    d: 14,
    b: 55,
    moves: ['e4', 'c5', 'd4', 'cxd4', 'c3', 'dxc3', 'Nxc3', 'Nc6', 'Nf3', 'e6', 'Bc4', 'Nf6', 'O-O', 'Qc7', 'Qe2', 'Ng4', 'h3', 'Nd4', 'Nxd4', 'Qh2#'],
    description: 'Trap Advance #2: Kontra-jebakan mematikan melawan Smith-Morra! 8...Ng4 mengundang 9.h3?? dan meledak dengan 9...Nd4! menuju ...Qh2#.',
    planWhite: 'Jangan mainkan 9.h3?? melawan ...Ng4; pilih Be3 atau Rd1 menjaga h2 dan d4.',
    planBlack: 'Susun baterai ...Qc7 dan ...Ng4 menuju h2; begitu Putih bermain 9.h3??, hantam 9...Nd4! untuk mat di h2.',
  },
  {
    id: 'trap-kieninger',
    eco: 'A52',
    name: 'Kieninger Trap (Budapest Gambit)',
    family: 'd4',
    side: 'black',
    isGambit: true,
    isTrap: true,
    trapLevel: 3,
    trapTriggerPly: 15,
    trapPayoffId: 'Skakmat tercekik instan 8...Nd3#',
    trapPayoffEn: 'Instant smothered mate 8...Nd3#',
    trapGoalSpecs: [
      { id: 'kn-d3', titleId: 'Pin Lajur-e & Incar Petak d3', titleEn: 'e-File Pin & Target d3', targetSquares: ['d3', 'e5', 'b4'], focus: 'target_squares' },
      { id: 'kn-king', titleId: 'Skakmat Tercekik Raja e1', titleEn: 'Smother the White King on e1', targetSquares: ['d3', 'e2', 'd2'], focus: 'king_exposed' },
    ],
    weight: 56,
    w: 30,
    d: 14,
    b: 56,
    moves: ['d4', 'Nf6', 'c4', 'e5', 'dxe5', 'Ng4', 'Bf4', 'Nc6', 'Nf3', 'Bb4+', 'Nbd2', 'Qe7', 'a3', 'Ngxe5', 'axb4', 'Nd3#'],
    description: 'Trap Advance #3: Jebakan tingkat master pada Budapest Gambit! Setelah 7...Ngxe5!, memukul gajah 8.axb4?? langsung terkena skakmat 8...Nd3#.',
    planWhite: 'Jangan pernah memukul 8.axb4??; mainkan e3 atau Nxe5 untuk melepaskan pin di lajur-e.',
    planBlack: 'Pin kuda d2 dengan ...Bb4+, perkuat tekanan dengan ...Qe7, lalu umpankan gajah lewat ...Ngxe5! menuju ...Nd3#.',
  },
  {
    id: 'rousseau-gambit',
    eco: 'C50',
    name: 'Rousseau Gambit',
    family: 'e4',
    side: 'black',
    isGambit: true,
    weight: 56,
    w: 38,
    d: 18,
    b: 44,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'f5', 'd3', 'Nf6', 'Nc3', 'Bb4', 'O-O', 'd6'],
    description: 'Gambit agresif Hitam melawan Italian Game yang langsung menyerang pusat dan membuka lajur-f.',
    planWhite: 'Pertahankan pusat dengan d3, hindari memukul exf5 terlalu dini, atau pukul d4 langsung.',
    planBlack: 'Buka lajur-f untuk benteng setelah rokade, pin kuda c3 dengan ...Bb4, dan tekan petak f2/e4.',
    gambitGoals: [
      {
        id: 'rg-lines',
        metric: 'open_attack_lines',
        titleId: 'Buka Lajur-f untuk Serangan Hitam',
        titleEn: 'Open the f-File for Black',
        descId: 'Tukarkan atau dorong pion-f agar benteng f8 dan gajah aktif menekan sayap raja Putih.',
        descEn: 'Open the f-file so the f8 rook and bishops pressure White’s kingside.',
      },
      {
        id: 'rg-f2',
        metric: 'target_f7_pressure',
        titleId: 'Tekan Titik f2 & e4',
        titleEn: 'Pressure f2 & e4',
        descId: 'Gabungkan kuda, gajah, dan menteri untuk membidik titik lemah f2.',
        descEn: 'Coordinate knights, bishop, and queen toward White’s weak f2 square.',
      },
      {
        id: 'rg-comp',
        metric: 'material_compensation',
        titleId: 'Kompensasi Inisiatif (Stockfish)',
        titleEn: 'Initiative Compensation (Stockfish)',
        descId: 'Pastikan aktivitas perwira Hitam tetap seimbang dengan evaluasi Stockfish.',
        descEn: 'Keep Black’s dynamic counterplay within Stockfish score tolerance.',
      },
    ],
  },
  {
    id: 'budapest-gambit',
    eco: 'A52',
    name: 'Budapest Gambit',
    family: 'd4',
    side: 'black',
    isGambit: true,
    weight: 64,
    w: 36,
    d: 24,
    b: 40,
    moves: ['d4', 'Nf6', 'c4', 'e5', 'dxe5', 'Ng4', 'Bf4', 'Nc6', 'Nf3', 'Bb4+', 'Nbd2', 'Qe7'],
    description: 'Gambit aktif Hitam melawan 1.d4: mengorbankan pion e5 sementara untuk memburu pion e5 dengan perwira cepat.',
    planWhite: 'Kembalikan pion e5 pada saat tepat untuk unggul ruang dan menjaga struktur pusat.',
    planBlack: 'Tekan pion e5 dengan ...Nc6, ...Bb4+, dan ...Qe7; ciptakan serangan cepat di petak e5/f2.',
    gambitGoals: [
      {
        id: 'bg-center',
        metric: 'central_initiative',
        titleId: 'Kepung Pion Pusat e5',
        titleEn: 'Surround the e5 Pawn',
        descId: 'Gunakan ...Ng4, ...Nc6, ...Qe7, dan ...Bb4+ untuk menguasai petak e5.',
        descEn: 'Use ...Ng4, ...Nc6, ...Qe7, and ...Bb4+ to dominate e5.',
      },
      {
        id: 'bg-dev',
        metric: 'development_lead',
        titleId: 'Keunggulan Tempo Perwira Hitam',
        titleEn: 'Black Piece Activity Lead',
        descId: 'Keluarkan gajah, kuda, dan menteri dengan tempo ancaman langsung ke pusat.',
        descEn: 'Mobilize bishop, knights, and queen with direct threats.',
      },
      {
        id: 'bg-comp',
        metric: 'material_compensation',
        titleId: 'Kompensasi Gambit Hitam (Stockfish)',
        titleEn: 'Black Gambit Compensation (Stockfish)',
        descId: 'Jaga evaluasi Stockfish tetap dalam toleransi skor sambil menekan Putih.',
        descEn: 'Keep Stockfish evaluation within score tolerance while pressing White.',
      },
    ],
  },
  {
    id: 'benko-gambit',
    eco: 'A57',
    name: 'Benko Gambit',
    family: 'd4',
    side: 'black',
    isGambit: true,
    weight: 68,
    w: 35,
    d: 27,
    b: 38,
    moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5', 'cxb5', 'a6', 'bxa6', 'Bxa6', 'Nc3', 'd6', 'e4', 'Bxf1', 'Kxf1', 'g6'],
    description: 'Gambit posisional paling terkenal untuk Hitam: mengorbankan pion b5 demi lajur-a dan lajur-b terbuka abadi.',
    planWhite: 'Konsolidasi sayap menteri dan manfaatkan keunggulan mayoritas pusat e4-d5.',
    planBlack: 'Gunakan lajur-a/b terbuka bagi benteng serta diagonal panjang ...Bg7 untuk menekan sayap menteri Putih.',
    gambitGoals: [
      {
        id: 'bk-lines',
        metric: 'open_attack_lines',
        titleId: 'Dominasi Lajur-a/b & Diagonal g7',
        titleEn: 'Own a/b-Files & g7 Diagonal',
        descId: 'Tempatkan benteng di lajur-a/b dan gajah di g7 untuk tekanan jangka panjang.',
        descEn: 'Plant rooks on the open a/b-files and fianchetto the bishop to g7.',
      },
      {
        id: 'bk-king',
        metric: 'enemy_king_exposed',
        titleId: 'Hilangkan Hak Rokade Putih',
        titleEn: 'Strip White’s Castling Rights',
        descId: 'Tukar ...Bxf1 memaksa Kxf1 sehingga koordinasi benteng Putih terganggu.',
        descEn: 'Trade ...Bxf1 forcing Kxf1 to disrupt White’s rook coordination.',
      },
      {
        id: 'bk-comp',
        metric: 'material_compensation',
        titleId: 'Kompensasi Jangka Panjang (Stockfish)',
        titleEn: 'Long-Term Compensation (Stockfish)',
        descId: 'Pertahankan tekanan posisi sayap menteri dalam batas toleransi Stockfish.',
        descEn: 'Maintain queenside pressure within Stockfish score tolerance.',
      },
    ],
  },
  {
    id: 'trap-traxler',
    eco: 'C57',
    name: 'Traxler Counterattack Trap',
    family: 'e4',
    side: 'black',
    isGambit: true,
    isTrap: true,
    trapLevel: 2,
    trapTriggerPly: 9,
    trapPayoffId: 'Korban ...Bxf2+! buru raja Putih di pusat',
    trapPayoffEn: 'Sacrifice ...Bxf2+! to hunt the White king',
    trapGoalSpecs: [
      { id: 'tx-f2', titleId: 'Hancurkan Perisai f2', titleEn: 'Shatter the f2 Shield', targetSquares: ['f2', 'e4', 'h4'], focus: 'target_squares' },
      { id: 'tx-king', titleId: 'Seret & Buru Raja Putih', titleEn: 'Drag & Hunt White King', targetSquares: ['f2', 'e4', 'g3'], focus: 'king_exposed' },
    ],
    weight: 60,
    w: 35,
    d: 14,
    b: 51,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'Bc5', 'Nxf7', 'Bxf2+', 'Kxf2', 'Nxe4+', 'Kg1', 'Qh4'],
    description: 'Trap Menengah (Hitam): Serangan balik paling liar melawan Knight Attack! Biarkan 5.Nxf7 lalu ledakkan 5...Bxf2+!.',
    planWhite: 'Hindari 5.Nxf7?!; pilih 5.Bxf7+ Ke7 6.Bb3 agar raja Putih tetap aman.',
    planBlack: 'Jawab Ng5 dengan 4...Bc5! mengincar f2; jika Putih memukul Nxf7, pukul balik ...Bxf2+! Kxf2 Nxe4+.',
  },
  {
    id: 'trap-mortimer',
    eco: 'C65',
    name: 'Mortimer Trap (Ruy Lopez)',
    family: 'e4',
    side: 'black',
    isTrap: true,
    trapLevel: 3,
    trapTriggerPly: 9,
    trapPayoffId: '5...c6! & 6...Qa5+ menang kuda e5',
    trapPayoffEn: '5...c6! & 6...Qa5+ wins the e5 knight',
    trapGoalSpecs: [
      { id: 'mt-e5', titleId: 'Umpan e5 & Fork ...c6 / ...Qa5+', titleEn: 'e5 Bait & ...c6 / ...Qa5+ Fork', targetSquares: ['e5', 'a5', 'c6'], focus: 'tempo_bait' },
      { id: 'mt-piece', titleId: 'Jebak Gajah a4 / Kuda e5', titleEn: 'Trap a4 Bishop or e5 Knight', targetSquares: ['e5', 'b5', 'a4'], focus: 'piece_trap' },
    ],
    weight: 59,
    w: 32,
    d: 19,
    b: 49,
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'd3', 'Ne7', 'Nxe5', 'c6', 'Ba4', 'Qa5+', 'Nc3', 'Qxe5'],
    description: 'Trap Advance #4: Jebakan halus Ruy Lopez! 4...Ne7 mengumpankan pion e5; jika Putih memukul 5.Nxe5?, maka 5...c6! dan 6...Qa5+ memenangkan perwira.',
    planWhite: 'Abaikan pion e5 pada langkah ke-5 dan mainkan c3 atau rokade.',
    planBlack: 'Geser kuda ke e7; jika Putih tergoda 5.Nxe5?, dorong ...c6! lalu skak ganda ...Qa5+ untuk merebut kuda e5.',
  },
];

// Export clean presets for the UI opening picker
export const OPENING_PRESETS: OpeningPreset[] = RAW_OPENINGS.map((o) => {
  const en = OPENING_TEXT_EN[o.id];
  return {
    id: o.id,
    eco: o.eco,
    name: o.name,
    family: o.family,
    side: o.side,
    isGambit: o.isGambit,
    isTrap: o.isTrap,
    trapLevel: o.trapLevel,
    trapTriggerPly: o.trapTriggerPly,
    trapPayoffId: o.trapPayoffId,
    trapPayoffEn: o.trapPayoffEn,
    trapGoalSpecs: o.trapGoalSpecs,
    moves: o.moves,
    description: o.description,
    descriptionEn: en?.description,
    planWhite: o.planWhite,
    planWhiteEn: en?.planWhite,
    planBlack: o.planBlack,
    planBlackEn: en?.planBlack,
    gambitGoals: o.gambitGoals,
  };
});

function addOpeningToIndex(
  index: Map<string, PositionBookRecord>,
  opening: RawOpeningLine
): void {
  const chess = new Chess();
  const enText = OPENING_TEXT_EN[opening.id];

  for (let i = 0; i < opening.moves.length; i++) {
    const fenKey = normalizeFenKey(chess.fen());
    let record = index.get(fenKey);
    if (!record) {
      record = {
        eco: opening.eco,
        openingName: opening.name,
        planWhite: opening.planWhite,
        planWhiteEn: enText?.planWhite,
        planBlack: opening.planBlack,
        planBlackEn: enText?.planBlack,
        moves: new Map(),
      };
      index.set(fenKey, record);
    } else if (i >= 2) {
      // Keep the higher-weight opening name as representative label at deeper nodes
      record.planWhite = record.planWhite || opening.planWhite;
      record.planWhiteEn = record.planWhiteEn || enText?.planWhite;
      record.planBlack = record.planBlack || opening.planBlack;
      record.planBlackEn = record.planBlackEn || enText?.planBlack;
    }

    const moveSan = opening.moves[i];
    let moveResult;
    try {
      moveResult = chess.move(moveSan);
    } catch {
      break;
    }
    if (!moveResult) break;

    const uci = moveResult.from + moveResult.to + (moveResult.promotion || '');
    const existing = record.moves.get(uci);
    if (existing) {
      // Combine weights from overlapping lines
      existing.weight = Math.min(100, Math.round(existing.weight + opening.weight * 0.28));
      if (opening.weight > 85) {
        existing.openingName = opening.name;
        existing.eco = opening.eco;
      }
    } else {
      const cleanSan = moveResult.san.replace(/[+#]/g, '');
      record.moves.set(uci, {
        uci,
        san: moveResult.san,
        from: moveResult.from,
        to: moveResult.to,
        eco: opening.eco,
        openingName: opening.name,
        weight: opening.weight,
        whiteWin: opening.w,
        draw: opening.d,
        blackWin: opening.b,
        note: MOVE_NOTES[moveResult.san] || MOVE_NOTES[cleanSan] || `Jalur utama dalam ${opening.name}.`,
        noteEn:
          MOVE_NOTES_EN[moveResult.san] ||
          MOVE_NOTES_EN[cleanSan] ||
          `Main line move in ${opening.name}.`,
      });
    }

    // Also ensure the resulting position knows its current opening name & ECO
    const nextKey = normalizeFenKey(chess.fen());
    if (!index.has(nextKey)) {
      index.set(nextKey, {
        eco: opening.eco,
        openingName: opening.name,
        planWhite: opening.planWhite,
        planWhiteEn: enText?.planWhite,
        planBlack: opening.planBlack,
        planBlackEn: enText?.planBlack,
        moves: new Map(),
      });
    }
  }
}

// Build transposition-safe opening book indexes (global + per-opening) using chess.js
function buildBookIndexes(): {
  globalIndex: Map<string, PositionBookRecord>;
  perOpeningIndex: Map<string, Map<string, PositionBookRecord>>;
} {
  const globalIndex = new Map<string, PositionBookRecord>();
  const perOpeningIndex = new Map<string, Map<string, PositionBookRecord>>();

  for (const opening of RAW_OPENINGS) {
    // Keep general opening book clean of trap-victim blunders
    if (!opening.isTrap) {
      addOpeningToIndex(globalIndex, opening);
    }
    const singleIndex = new Map<string, PositionBookRecord>();
    addOpeningToIndex(singleIndex, opening);
    perOpeningIndex.set(opening.id, singleIndex);
  }

  return { globalIndex, perOpeningIndex };
}

const { globalIndex: BOOK_INDEX, perOpeningIndex: PER_OPENING_INDEX } = buildBookIndexes();

export interface BookLookupResult {
  inBook: boolean;
  eco: string;
  openingName: string;
  planWhite?: string;
  planBlack?: string;
  candidates: BookMoveCandidate[];
}

function localizeCandidates(moves: Map<string, IndexedMove>, lang: AppLanguage): BookMoveCandidate[] {
  return Array.from(moves.values())
    .sort((a, b) => b.weight - a.weight)
    .map((m) => ({
      uci: m.uci,
      san: m.san,
      from: m.from,
      to: m.to,
      eco: m.eco,
      openingName: m.openingName,
      weight: m.weight,
      whiteWin: m.whiteWin,
      draw: m.draw,
      blackWin: m.blackWin,
      note: lang === 'en' ? m.noteEn : m.note,
    }));
}

export function lookupOpeningBook(
  fen: string,
  moveHistorySan?: string[],
  selectedOpeningId?: string | null,
  lang: AppLanguage = 'en'
): BookLookupResult {
  const key = normalizeFenKey(fen);
  const en = lang === 'en';

  // When a specific opening book is selected, return moves strictly matching that chosen book
  if (selectedOpeningId) {
    const selectedPreset = RAW_OPENINGS.find((o) => o.id === selectedOpeningId);
    const singleIndex = PER_OPENING_INDEX.get(selectedOpeningId);
    if (selectedPreset && singleIndex) {
      const record = singleIndex.get(key);
      if (record) {
        const candidates = localizeCandidates(record.moves, lang);
        return {
          inBook: candidates.length > 0,
          eco: record.eco,
          openingName: record.openingName,
          planWhite: en ? record.planWhiteEn || record.planWhite : record.planWhite,
          planBlack: en ? record.planBlackEn || record.planBlack : record.planBlack,
          candidates,
        };
      }
      const enText = OPENING_TEXT_EN[selectedPreset.id];
      return {
        inBook: false,
        eco: selectedPreset.eco,
        openingName: selectedPreset.name,
        planWhite: en ? enText?.planWhite || selectedPreset.planWhite : selectedPreset.planWhite,
        planBlack: en ? enText?.planBlack || selectedPreset.planBlack : selectedPreset.planBlack,
        candidates: [],
      };
    }
  }

  const record = BOOK_INDEX.get(key);

  if (record) {
    const candidates = localizeCandidates(record.moves, lang);
    return {
      inBook: candidates.length > 0,
      eco: record.eco,
      openingName: record.openingName,
      planWhite: en ? record.planWhiteEn || record.planWhite : record.planWhite,
      planBlack: en ? record.planBlackEn || record.planBlack : record.planBlack,
      candidates,
    };
  }

  // Fallback: trace back the game history to preserve the last recognized opening name
  if (moveHistorySan && moveHistorySan.length > 0) {
    const replay = new Chess();
    let lastKnown: {
      eco: string;
      openingName: string;
      planWhite?: string;
      planBlack?: string;
    } | null = null;
    for (const san of moveHistorySan) {
      try {
        replay.move(san);
        const histRec = BOOK_INDEX.get(normalizeFenKey(replay.fen()));
        if (histRec && histRec.openingName) {
          lastKnown = {
            eco: histRec.eco,
            openingName: histRec.openingName,
            planWhite: en ? histRec.planWhiteEn || histRec.planWhite : histRec.planWhite,
            planBlack: en ? histRec.planBlackEn || histRec.planBlack : histRec.planBlack,
          };
        }
      } catch {
        break;
      }
    }
    if (lastKnown) {
      return {
        inBook: false,
        eco: lastKnown.eco,
        openingName: lastKnown.openingName,
        planWhite: lastKnown.planWhite,
        planBlack: lastKnown.planBlack,
        candidates: [],
      };
    }
  }

  const isStart = fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR');
  return {
    inBook: false,
    eco: '',
    openingName: isStart
      ? en
        ? 'Starting Position'
        : 'Posisi Awal'
      : en
      ? 'Out of Opening Book'
      : 'Di Luar Buku Teori',
    candidates: [],
  };
}
