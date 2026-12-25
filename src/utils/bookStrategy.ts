import { Chess, Square } from 'chess.js';
import type { PositionStrategyReport, StrategySuggestion } from '../types/chess';
import type { BookLookupResult } from '../data/openings';
import type { AppLanguage } from './i18n';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function sq(fileIdx: number, rankIdx: number): string {
  // rankIdx: 0 = rank 8, 7 = rank 1
  return FILES[fileIdx] + (8 - rankIdx);
}

/**
 * Dynamically inspects the live board piece placement to deliver real-time
 * Book Strategy recommendations matching the evolving position — even outside opening theory.
 */
export function analyzePositionStrategy(
  chess: Chess,
  bookInfo: BookLookupResult,
  lang: AppLanguage = 'en',
  targetSide?: 'w' | 'b'
): PositionStrategyReport {
  const en = lang === 'en';
  const board = chess.board();
  const actualTurn = chess.turn();
  const turn: 'w' | 'b' = targetSide ?? actualTurn;
  const isPreparation = turn !== actualTurn;
  const ply = chess.history().length;

  let whiteMat = 0;
  let blackMat = 0;
  let nonPawnPieces = 0;

  const whitePawnsByFile = Array(8).fill(0);
  const blackPawnsByFile = Array(8).fill(0);
  const whitePawnRanks: number[][] = Array.from({ length: 8 }, () => []);
  const blackPawnRanks: number[][] = Array.from({ length: 8 }, () => []);

  let whiteKingSq: string | null = null;
  let blackKingSq: string | null = null;
  let whiteKingFile = 4;
  let blackKingFile = 4;
  let whiteBishops = 0;
  let blackBishops = 0;
  let whiteQueens = 0;
  let blackQueens = 0;
  let whiteUndeveloped = 0;
  let blackUndeveloped = 0;

  const whiteRooks: Array<{ file: number; rank: number; square: string }> = [];
  const blackRooks: Array<{ file: number; rank: number; square: string }> = [];
  const whiteKnights: Array<{ file: number; rank: number; square: string }> = [];
  const blackKnights: Array<{ file: number; rank: number; square: string }> = [];

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r][f];
      if (!piece) continue;
      const val = PIECE_VALUES[piece.type] || 0;
      const squareName = sq(f, r);
      const actualRank = 8 - r;

      if (piece.color === 'w') {
        whiteMat += val;
        if (piece.type !== 'p' && piece.type !== 'k') nonPawnPieces += val;
        if (piece.type === 'p') {
          whitePawnsByFile[f]++;
          whitePawnRanks[f].push(actualRank);
        } else if (piece.type === 'k') {
          whiteKingSq = squareName;
          whiteKingFile = f;
        } else if (piece.type === 'b') {
          whiteBishops++;
          if (actualRank === 1 && (f === 2 || f === 5)) whiteUndeveloped++;
        } else if (piece.type === 'n') {
          whiteKnights.push({ file: f, rank: actualRank, square: squareName });
          if (actualRank === 1 && (f === 1 || f === 6)) whiteUndeveloped++;
        } else if (piece.type === 'r') {
          whiteRooks.push({ file: f, rank: actualRank, square: squareName });
        } else if (piece.type === 'q') {
          whiteQueens++;
        }
      } else {
        blackMat += val;
        if (piece.type !== 'p' && piece.type !== 'k') nonPawnPieces += val;
        if (piece.type === 'p') {
          blackPawnsByFile[f]++;
          blackPawnRanks[f].push(actualRank);
        } else if (piece.type === 'k') {
          blackKingSq = squareName;
          blackKingFile = f;
        } else if (piece.type === 'b') {
          blackBishops++;
          if (actualRank === 8 && (f === 2 || f === 5)) blackUndeveloped++;
        } else if (piece.type === 'n') {
          blackKnights.push({ file: f, rank: actualRank, square: squareName });
          if (actualRank === 8 && (f === 1 || f === 6)) blackUndeveloped++;
        } else if (piece.type === 'r') {
          blackRooks.push({ file: f, rank: actualRank, square: squareName });
        } else if (piece.type === 'q') {
          blackQueens++;
        }
      }
    }
  }

  // Determine game phase key + localized label
  let phaseKey: 'opening' | 'early_mid' | 'middlegame' | 'endgame' = 'middlegame';
  if (nonPawnPieces <= 22 || (whiteQueens === 0 && blackQueens === 0 && nonPawnPieces <= 30)) {
    phaseKey = 'endgame';
  } else if (ply <= 14 || (whiteUndeveloped >= 2 && blackUndeveloped >= 2)) {
    phaseKey = 'opening';
  } else if (ply <= 24) {
    phaseKey = 'early_mid';
  }

  const phaseLabels = en
    ? {
        opening: 'Opening',
        early_mid: 'Early Middlegame',
        middlegame: 'Middlegame',
        endgame: 'Endgame',
      }
    : {
        opening: 'Pembukaan',
        early_mid: 'Tengah Awal',
        middlegame: 'Permainan Tengah',
        endgame: 'Akhir Permainan',
      };
  const phase = phaseLabels[phaseKey];

  const categories = en
    ? {
        opening: 'Opening',
        structure: 'Structure',
        safety: 'Safety',
        activity: 'Activity',
        endgame: 'Endgame',
      }
    : {
        opening: 'Pembukaan',
        structure: 'Struktur',
        safety: 'Keamanan',
        activity: 'Aktivitas',
        endgame: 'Akhir',
      };

  // Detect pawn structure features
  const hasWhiteDoubled = whitePawnsByFile.some((c) => c >= 2);
  const hasBlackDoubled = blackPawnsByFile.some((c) => c >= 2);
  const whiteIQP =
    whitePawnsByFile[3] === 1 && whitePawnsByFile[2] === 0 && whitePawnsByFile[4] === 0;
  const blackIQP =
    blackPawnsByFile[3] === 1 && blackPawnsByFile[2] === 0 && blackPawnsByFile[4] === 0;

  const openFiles: number[] = [];
  const semiOpenWhite: number[] = [];
  const semiOpenBlack: number[] = [];
  for (let f = 0; f < 8; f++) {
    if (whitePawnsByFile[f] === 0 && blackPawnsByFile[f] === 0) openFiles.push(f);
    else if (whitePawnsByFile[f] === 0 && blackPawnsByFile[f] > 0) semiOpenWhite.push(f);
    else if (blackPawnsByFile[f] === 0 && whitePawnsByFile[f] > 0) semiOpenBlack.push(f);
  }

  const centerClosed =
    whitePawnRanks[4].includes(5) &&
    blackPawnRanks[4].includes(6) &&
    whitePawnRanks[3].includes(4) &&
    blackPawnRanks[3].includes(5);

  let pawnStructure = en
    ? 'Balanced & flexible central pawn structure'
    : 'Struktur pusat seimbang & fleksibel';
  if (whiteIQP) {
    pawnStructure = en
      ? 'Isolated Queen Pawn (White IQP on d4)'
      : 'Pion Menteri Terisolasi (IQP Putih di d4)';
  } else if (blackIQP) {
    pawnStructure = en
      ? 'Isolated Queen Pawn (Black IQP on d5)'
      : 'Pion Menteri Terisolasi (IQP Hitam di d5)';
  } else if (centerClosed) {
    pawnStructure = en
      ? 'Locked central pawn chain (French / King’s Indian style)'
      : 'Rantai pion tertutup (pola Prancis / Hindia Raja)';
  } else if (hasWhiteDoubled && hasBlackDoubled) {
    pawnStructure = en
      ? 'Asymmetric structure with doubled pawns on both sides'
      : 'Struktur asimetris dengan pion ganda di kedua sisi';
  } else if (hasWhiteDoubled) {
    pawnStructure = en
      ? 'White has doubled pawns in its structure'
      : 'Struktur pion Putih memiliki pion ganda';
  } else if (hasBlackDoubled) {
    pawnStructure = en
      ? 'Black has doubled pawns in its structure'
      : 'Struktur pion Hitam memiliki pion ganda';
  } else if (openFiles.length >= 2) {
    pawnStructure = en
      ? 'Open position with multiple active files'
      : 'Posisi terbuka dengan banyak lajur aktif';
  }

  // King safety analysis
  const whiteCastled = whiteKingFile >= 6 || whiteKingFile <= 2;
  const blackCastled = blackKingFile >= 6 || blackKingFile <= 2;
  const oppositeCastling =
    whiteCastled &&
    blackCastled &&
    ((whiteKingFile <= 2 && blackKingFile >= 6) || (whiteKingFile >= 6 && blackKingFile <= 2));

  let kingSafety = en
    ? 'Both kings are in relatively safe positions'
    : 'Kedua raja berada dalam posisi relatif aman';
  if (phaseKey !== 'endgame') {
    if (oppositeCastling) {
      kingSafety = en
        ? 'Opposite-side castling — mutual wing attack race'
        : 'Rokade berlawanan arah — balapan serangan sayap';
    } else if (!whiteCastled && !blackCastled && ply >= 8) {
      kingSafety = en
        ? 'Both kings still in the center — prioritize castling'
        : 'Kedua raja masih di tengah — utamakan rokade';
    } else if (!whiteCastled && ply >= 10) {
      kingSafety = en
        ? 'White king still uncastled — vulnerable to central breakthroughs'
        : 'Raja Putih masih di pusat — rentan terhadap terobosan lajur tengah';
    } else if (!blackCastled && ply >= 10) {
      kingSafety = en
        ? 'Black king still uncastled — seek central file openings'
        : 'Raja Hitam masih di pusat — cari pembukaan lajur tengah';
    }
  } else {
    kingSafety = en
      ? 'Endgame phase — activate the king toward the center'
      : 'Fase akhir permainan — raja wajib aktif menuju pusat';
  }

  // Generate dynamic clickable strategy suggestions with target gray/gold arrows
  const suggestions: StrategySuggestion[] = [];
  let legalMoves = !isPreparation ? chess.moves({ verbose: true }) : [];

  if (isPreparation && !chess.inCheck()) {
    try {
      const parts = chess.fen().trim().split(/\s+/);
      if (parts.length >= 4) {
        parts[1] = turn;
        parts[3] = '-';
        const prepChess = new Chess(parts.join(' '));
        // Exclude immediate captures during opponent's turn so suggestions remain realistic positional plans
        legalMoves = prepChess.moves({ verbose: true }).filter((m) => !m.captured);
      }
    } catch {
      legalMoves = [];
    }
  }

  const findLegal = (from?: string, to?: string, piece?: string) =>
    legalMoves.find(
      (m) =>
        (!from || m.from === from) &&
        (!to || m.to === to) &&
        (!piece || m.piece === piece)
    );

  // 1. Castling recommendation if legal & still early/midgame
  if (phaseKey !== 'endgame') {
    const castleMove = legalMoves.find((m) => m.flags.includes('k') || m.flags.includes('q'));
    if (castleMove) {
      suggestions.push({
        id: 'castle-now',
        title: castleMove.flags.includes('k')
          ? en
            ? 'Secure the king by castling kingside'
            : 'Amankan raja dengan rokade pendek'
          : en
          ? 'Castle queenside to activate the rook'
          : 'Rokade panjang untuk mengaktifkan benteng',
        category: categories.safety,
        description: en
          ? turn === 'w'
            ? 'Tucks the king away from the center while connecting rooks toward central files.'
            : 'Removes the king from e/d-file tactics and prepares rook activation.'
          : turn === 'w'
          ? 'Memindahkan raja dari pusat sekaligus menghubungkan benteng menuju lajur tengah.'
          : 'Menghindarkan raja dari taktik di lajur-e/d dan mempersiapkan aktivasi benteng.',
        side: turn,
        arrows: [{ from: castleMove.from, to: castleMove.to, label: castleMove.san }],
        highlightSquares: [castleMove.to],
      });
    }
  }

  // 2. Opening development suggestions
  if (phaseKey === 'opening' || (turn === 'w' ? whiteUndeveloped >= 2 : blackUndeveloped >= 2)) {
    const preferredDevSquares =
      turn === 'w'
        ? ['f3', 'c3', 'c4', 'b5', 'f4', 'e2', 'd3', 'g2']
        : ['f6', 'c6', 'c5', 'b4', 'e7', 'd6', 'g7', 'f5'];
    let devMove = undefined;
    for (const targetSq of preferredDevSquares) {
      devMove = legalMoves.find((m) => {
        if (m.piece !== 'n' && m.piece !== 'b') return false;
        const fromRank = Number(m.from[1]);
        return m.to === targetSq && ((turn === 'w' && fromRank === 1) || (turn === 'b' && fromRank === 8));
      });
      if (devMove) break;
    }
    if (!devMove) {
      devMove = legalMoves.find((m) => {
        if (m.piece !== 'n' && m.piece !== 'b') return false;
        const fromRank = Number(m.from[1]);
        return (turn === 'w' && fromRank === 1) || (turn === 'b' && fromRank === 8);
      });
    }
    if (devMove) {
      const pieceName = en
        ? devMove.piece === 'n'
          ? 'knight'
          : 'bishop'
        : devMove.piece === 'n'
        ? 'kuda'
        : 'gajah';
      suggestions.push({
        id: 'develop-piece',
        title: en ? `Develop ${pieceName} to ${devMove.to}` : `Kembangkan ${pieceName} ke ${devMove.to}`,
        category: categories.opening,
        description: en
          ? `Boosts central square control and speeds up castling readiness (${devMove.san}).`
          : `Menambah kendali petak pusat dan mempercepat kesiapan rokade (${devMove.san}).`,
        side: turn,
        arrows: [{ from: devMove.from, to: devMove.to, label: devMove.san }],
        highlightSquares: [devMove.to],
      });
    }
  }

  // 3. Central control / pawn break recommendation (prioritized order, not alphabetical!)
  const centerTargets =
    turn === 'w'
      ? ['e4', 'd4', 'c4', 'e5', 'd5', 'f4']
      : ['e5', 'd5', 'c5', 'c6', 'e6', 'f5'];
  let centerPawnMove = undefined;
  for (const sqTarget of centerTargets) {
    centerPawnMove = legalMoves.find((m) => m.piece === 'p' && m.to === sqTarget);
    if (centerPawnMove) break;
  }
  if (centerPawnMove && phaseKey !== 'endgame') {
    suggestions.push({
      id: 'center-break',
      title: en
        ? `Challenge the center with ${centerPawnMove.san}`
        : `Tekan pusat dengan pion ${centerPawnMove.san}`,
      category: categories.structure,
      description: en
        ? 'Claims central space or alters pawn tension to open lines for your pieces.'
        : 'Menguasai ruang pusat atau mengubah ketegangan pion untuk membuka jalur perwira.',
      side: turn,
      arrows: [{ from: centerPawnMove.from, to: centerPawnMove.to, label: centerPawnMove.san }],
      highlightSquares: [centerPawnMove.to],
    });
  }

  // 3b. Counter-style / Fianchetto / Asymmetric pawn break idea in Opening for rich multi-option plans
  if (phaseKey === 'opening' && suggestions.length < 4) {
    const flankPawnSq = turn === 'w' ? 'c4' : 'c5';
    const flankMove = legalMoves.find(
      (m) => m.piece === 'p' && m.to === flankPawnSq && centerPawnMove?.to !== flankPawnSq
    );
    if (flankMove) {
      suggestions.push({
        id: `asymmetric-${flankPawnSq}`,
        title: en
          ? turn === 'b'
            ? `Counter asymmetrically with ...${flankMove.san}`
            : `Expand on the flank with ${flankMove.san}`
          : turn === 'b'
          ? `Serangan balik asimetris ...${flankMove.san}`
          : `Ekspansi sayap menteri ${flankMove.san}`,
        category: categories.structure,
        description: en
          ? turn === 'b'
            ? 'Fights for d4 control asymmetrically (Sicilian / Benoni / QGD break style).'
            : 'Controls d5 from the flank and creates dynamic imbalance.'
          : turn === 'b'
          ? 'Merebut kontrol petak d4 secara asimetris (pola Sisilia / Benoni / terobosan QGD).'
          : 'Menekan petak d5 dari sayap menteri untuk permainan asimetris.',
        side: turn,
        arrows: [{ from: flankMove.from, to: flankMove.to, label: flankMove.san }],
        highlightSquares: [flankMove.to],
      });
    } else {
      const fianchettoSq = turn === 'w' ? 'g3' : 'g6';
      const fianchettoMove = legalMoves.find((m) => m.piece === 'p' && m.to === fianchettoSq);
      if (fianchettoMove) {
        suggestions.push({
          id: `fianchetto-${fianchettoSq}`,
          title: en
            ? `Prepare kingside fianchetto (${fianchettoMove.san})`
            : `Siapkan fianchetto sayap raja (${fianchettoMove.san})`,
          category: categories.opening,
          description: en
            ? `Prepares to post the bishop on the long diagonal (${turn === 'w' ? 'Bg2' : '...Bg7'}).`
            : `Menyiapkan gajah di diagonal panjang (${turn === 'w' ? 'Bg2' : '...Bg7'}) untuk menekan pusat.`,
          side: turn,
          arrows: [{ from: fianchettoMove.from, to: fianchettoMove.to, label: fianchettoMove.san }],
          highlightSquares: [fianchettoMove.to],
        });
      }
    }
  }

  // 4. Rook to open or semi-open file
  const rooks = turn === 'w' ? whiteRooks : blackRooks;
  const targetFiles = [...openFiles, ...(turn === 'w' ? semiOpenWhite : semiOpenBlack)];
  for (const rook of rooks) {
    if (!targetFiles.includes(rook.file)) {
      const rookToOpen = legalMoves.find(
        (m) => m.from === rook.square && targetFiles.includes(FILES.indexOf(m.to[0]))
      );
      if (rookToOpen) {
        suggestions.push({
          id: `rook-open-${rook.square}`,
          title: en
            ? `Place rook on open ${rookToOpen.to[0]}-file`
            : `Tempatkan benteng di lajur terbuka ${rookToOpen.to[0]}`,
          category: categories.activity,
          description: en
            ? `The ${rookToOpen.to[0]}-file gives the rook direct penetration into the opponent’s camp (${rookToOpen.san}).`
            : `Lajur-${rookToOpen.to[0]} memberi benteng jangkauan penetrasi langsung ke posisi lawan (${rookToOpen.san}).`,
          side: turn,
          arrows: [{ from: rookToOpen.from, to: rookToOpen.to, label: rookToOpen.san }],
          highlightSquares: [rookToOpen.to],
        });
        break;
      }
    }
  }

  // 5. Opposite-side castling pawn storm
  if (oppositeCastling && phaseKey !== 'endgame') {
    const stormFiles =
      (turn === 'w' ? blackKingFile : whiteKingFile) >= 5 ? [5, 6, 7] : [0, 1, 2];
    const stormMove = legalMoves.find(
      (m) => m.piece === 'p' && stormFiles.includes(FILES.indexOf(m.from[0]))
    );
    if (stormMove) {
      suggestions.push({
        id: 'pawn-storm',
        title: en
          ? `Launch wing pawn storm with ${stormMove.san}`
          : `Luncurkan serangan sayap dengan ${stormMove.san}`,
        category: categories.safety,
        description: en
          ? 'With opposite-side castling, opening lines toward the enemy king first is decisive.'
          : 'Pada rokade berlawanan arah, kecepatan membuka lajur ke raja lawan sangat menentukan.',
        side: turn,
        arrows: [{ from: stormMove.from, to: stormMove.to, label: stormMove.san }],
        highlightSquares: [stormMove.to],
      });
    }
  }

  // 6. Endgame: King activation & passed pawn push
  if (phaseKey === 'endgame') {
    const activeKingMove = legalMoves
      .filter((m) => m.piece === 'k')
      .sort((a, b) => {
        const distA = Math.abs(FILES.indexOf(a.to[0]) - 3.5) + Math.abs(Number(a.to[1]) - 4.5);
        const distB = Math.abs(FILES.indexOf(b.to[0]) - 3.5) + Math.abs(Number(b.to[1]) - 4.5);
        return distA - distB;
      })[0];
    if (activeKingMove) {
      suggestions.push({
        id: 'activate-king',
        title: en
          ? `Centralize the king (${activeKingMove.san})`
          : `Aktifkan raja menuju pusat (${activeKingMove.san})`,
        category: categories.endgame,
        description: en
          ? 'In the endgame, the king becomes an active attacking piece to escort passed pawns.'
          : 'Dalam akhir permainan, raja menjadi perwira penyerang utama untuk mengawal pion promosi.',
        side: turn,
        arrows: [{ from: activeKingMove.from, to: activeKingMove.to, label: activeKingMove.san }],
        highlightSquares: [activeKingMove.to],
      });
    }

    // Look for passed pawn pushes
    const passedMove = legalMoves.find((m) => {
      if (m.piece !== 'p') return false;
      const f = FILES.indexOf(m.to[0]);
      const toRank = Number(m.to[1]);
      if (turn === 'w') {
        const blockers = [f - 1, f, f + 1]
          .filter((x) => x >= 0 && x < 8)
          .flatMap((x) => blackPawnRanks[x])
          .some((r) => r >= toRank);
        return !blockers;
      } else {
        const blockers = [f - 1, f, f + 1]
          .filter((x) => x >= 0 && x < 8)
          .flatMap((x) => whitePawnRanks[x])
          .some((r) => r <= toRank);
        return !blockers;
      }
    });
    if (passedMove) {
      suggestions.push({
        id: 'push-passed-pawn',
        title: en
          ? `Push passed pawn ${passedMove.san}`
          : `Dorong pion bebas ${passedMove.san}`,
        category: categories.endgame,
        description: en
          ? 'An unobstructed passed pawn forces opponent pieces into passive defense of the promotion square.'
          : 'Pion tanpa penghalang lawan memaksa perwira musuh menjaga petak promosi.',
        side: turn,
        arrows: [{ from: passedMove.from, to: passedMove.to, label: passedMove.san }],
        highlightSquares: [passedMove.to],
      });
    }
  }

  // 7. Knight outpost / centralization idea
  const knights = turn === 'w' ? whiteKnights : blackKnights;
  for (const kn of knights) {
    const centralMove = findLegal(kn.square, undefined, 'n');
    if (
      centralMove &&
      ['c3', 'd4', 'e4', 'f3', 'c6', 'd5', 'e5', 'f6', 'd6', 'e6', 'd3', 'e3'].includes(centralMove.to) &&
      kn.square !== centralMove.to &&
      suggestions.length < 4
    ) {
      suggestions.push({
        id: `knight-center-${kn.square}`,
        title: en
          ? `Centralize knight to ${centralMove.to}`
          : `Sentralisasi kuda ke ${centralMove.to}`,
        category: categories.activity,
        description: en
          ? `A centralized knight radiates maximum influence across eight squares (${centralMove.san}).`
          : `Kuda di petak pusat memancarkan kendali maksimal ke delapan arah (${centralMove.san}).`,
        side: turn,
        arrows: [{ from: centralMove.from, to: centralMove.to, label: centralMove.san }],
        highlightSquares: [centralMove.to],
      });
      break;
    }
  }

  // 8. Bishop pair note if relevant
  if (
    ((turn === 'w' && whiteBishops === 2 && blackBishops < 2) ||
      (turn === 'b' && blackBishops === 2 && whiteBishops < 2)) &&
    suggestions.length < 4
  ) {
    const capturePawn = legalMoves.find((m) => m.piece === 'p' && m.captured);
    if (capturePawn) {
      suggestions.push({
        id: 'open-for-bishops',
        title: en
          ? 'Open the position for the bishop pair'
          : 'Buka posisi untuk pasangan gajah',
        category: categories.structure,
        description: en
          ? `The bishop pair thrives in open positions. Consider ${capturePawn.san}.`
          : `Pasangan gajah unggul di posisi terbuka. Pertimbangkan ${capturePawn.san}.`,
        side: turn,
        arrows: [{ from: capturePawn.from, to: capturePawn.to, label: capturePawn.san }],
      });
    }
  }

  const topSuggestions = suggestions.slice(0, 4);

  // Add subtle positional arrow on active king if exposed (only when it is that side's turn to escape check)
  if (!isPreparation && chess.inCheck() && (turn === 'w' ? whiteKingSq : blackKingSq)) {
    const kSq = (turn === 'w' ? whiteKingSq : blackKingSq) as Square;
    topSuggestions.unshift({
      id: 'escape-check',
      title: en ? 'Escape the check threat' : 'Keluar dari ancaman skak',
      category: categories.safety,
      description: en
        ? 'Your king is under attack — block, capture the attacker, or step to a safe square.'
        : 'Raja sedang diserang — segera blokir, pukul penyerang, atau geser raja ke petak aman.',
      side: turn,
      arrows: legalMoves.slice(0, 2).map((m) => ({ from: m.from, to: m.to, label: m.san })),
      highlightSquares: [kSq],
    });
  }

  const fileList = openFiles.slice(0, 2).map((f) => FILES[f]).join(', ');

  const whitePlan =
    (phaseKey === 'opening' || ply <= 18) && bookInfo.planWhite
      ? bookInfo.planWhite
      : phaseKey === 'endgame'
      ? en
        ? 'Activate the king toward the center, coordinate rooks, and create a passed pawn on the stronger wing.'
        : 'Aktifkan raja ke pusat, koordinasikan benteng, dan ciptakan pion bebas di sayap yang kuat.'
      : oppositeCastling
      ? en
        ? 'Accelerate the pawn storm toward the Black king while slowing down opponent counterplay.'
        : 'Akselerasi serangan pion ke arah raja Hitam sembari memperlambat kontra-serangan lawan.'
      : openFiles.length > 0
      ? en
        ? `Dominate open file(s) (${fileList}) and target structural weaknesses in Black’s camp.`
        : `Dominasi lajur terbuka (${fileList}) dan bidik kelemahan struktur Hitam.`
      : en
      ? 'Improve your worst-placed minor piece, seize outposts, and prepare a favorable pawn break.'
      : 'Tingkatkan koordinasi perwira terkecil, kuasai pos terdepan, dan cari terobosan pion yang menguntungkan.';

  const blackPlan =
    (phaseKey === 'opening' || ply <= 18) && bookInfo.planBlack
      ? bookInfo.planBlack
      : phaseKey === 'endgame'
      ? en
        ? 'Centralize the king promptly, blockade White’s passed pawns, and generate counterplay on the opposite wing.'
        : 'Segera sentralisasi raja, halangi pion bebas Putih, dan buat kontra-ancaman di sisi seberang.'
      : oppositeCastling
      ? en
        ? 'Waste no time launching counter-attack against the White king; open lines with a pawn sacrifice if needed.'
        : 'Jangan terlambat memulai serangan balik ke raja Putih; buka lajur dengan pengorbanan pion bila perlu.'
      : openFiles.length > 0
      ? en
        ? `Contest control of the open file(s) (${fileList}) and keep the king well sheltered.`
        : `Tandingi kendali lajur terbuka (${fileList}) dan jaga keselamatan raja.`
      : en
      ? 'Reinforce weak central squares, trade passive pieces, and prepare a counter-attacking pawn break.'
      : 'Perkuat petak lemah di pusat, tukar perwira pasif, dan persiapkan kontra-serangan pion.';

  return {
    analyzedSide: turn,
    isPreparation,
    phase,
    pawnStructure,
    kingSafety,
    materialDiff: whiteMat - blackMat,
    whitePlan,
    blackPlan,
    suggestions: topSuggestions.slice(0, 4),
  };
}
