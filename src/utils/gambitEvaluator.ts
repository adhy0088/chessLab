import { Chess, Square } from 'chess.js';
import type {
  BookMoveEval,
  EngineLine,
  EvaluatedGambitGoal,
  GambitGoalMetric,
  GambitGoalTemplate,
  HybridDecisionStatus,
  OpeningPreset,
} from '../types/chess';
import type { AppLanguage } from './i18n';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

const DEFAULT_GAMBIT_GOALS: GambitGoalTemplate[] = [
  {
    id: 'default-king',
    metric: 'enemy_king_exposed',
    titleId: 'Tekan & Ekspos Raja Lawan',
    titleEn: 'Expose the Enemy King',
    descId: 'Hancurkan perisai pion atau cegah rokade agar raja lawan tetap rentan di pusat.',
    descEn: 'Weaken the pawn shield or prevent castling so the enemy king remains exposed.',
  },
  {
    id: 'default-dev',
    metric: 'development_lead',
    titleId: 'Unggul Tempo & Perkembangan',
    titleEn: 'Development & Tempo Lead',
    descId: 'Keluarkan perwira lebih cepat daripada lawan untuk memaksimalkan inisiatif gambit.',
    descEn: 'Deploy pieces ahead of your opponent to capitalize on gambit momentum.',
  },
  {
    id: 'default-lines',
    metric: 'open_attack_lines',
    titleId: 'Buka Lajur Serangan',
    titleEn: 'Open Attacking Lines',
    descId: 'Buka lajur tengah/f atau diagonal utama untuk penetrasi benteng, gajah, dan menteri.',
    descEn: 'Open central/f files or diagonals for rooks, bishops, and queen penetration.',
  },
  {
    id: 'default-comp',
    metric: 'material_compensation',
    titleId: 'Kompensasi Evaluasi (Stockfish)',
    titleEn: 'Engine Compensation',
    descId: 'Pastikan evaluasi Stockfish tetap dalam ambang toleransi skor saat lawan bereaksi dinamis.',
    descEn: 'Keep Stockfish eval within your score tolerance against dynamic opponent replies.',
  },
];

export function isPresetGambit(preset: OpeningPreset | null | undefined): boolean {
  if (!preset) return false;
  if (preset.isGambit) return true;
  const lower = preset.name.toLowerCase();
  return lower.includes('gambit') && !lower.includes("queen's gambit");
}

function getGoalsForPreset(preset: OpeningPreset): GambitGoalTemplate[] {
  if (preset.gambitGoals && preset.gambitGoals.length > 0) {
    return preset.gambitGoals;
  }
  return DEFAULT_GAMBIT_GOALS;
}

/**
 * Convert any EngineLine or BookMoveEval score into centipawns from `side`'s perspective.
 * Positive = good for `side`, negative = worse for `side`.
 */
export function scoreToSideCp(
  scoreType: 'cp' | 'mate',
  scoreValue: number,
  side: 'w' | 'b'
): number {
  const sign = side === 'w' ? 1 : -1;
  if (scoreType === 'mate') {
    const abs = Math.abs(scoreValue);
    // Mate in 1 = +9900, mate in 5 = +9500 (from mating side perspective)
    const rawMate = scoreValue === 0 ? -10000 : (scoreValue > 0 ? 10000 - abs * 100 : -10000 + abs * 100);
    return rawMate * sign;
  }
  return scoreValue * sign;
}

export function formatCpDelta(deltaCp: number): string {
  const pawns = deltaCp / 100;
  if (Math.abs(pawns) < 0.01) return '0.00';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

export function formatScoreForDisplay(scoreType: 'cp' | 'mate', scoreValue: number): string {
  if (scoreType === 'mate') {
    if (scoreValue === 0) return '#';
    return `${scoreValue > 0 ? '+' : '-'}M${Math.abs(scoreValue)}`;
  }
  const pawns = scoreValue / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

function countDevelopedMinorPieces(chess: Chess, color: 'w' | 'b'): number {
  const board = chess.board();
  const homeRank = color === 'w' ? 1 : 8;
  let developed = 0;

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (!p || p.color !== color) continue;
      const rank = 8 - r;
      if (p.type === 'n' && !(rank === homeRank && (f === 1 || f === 6))) developed++;
      if (p.type === 'b' && !(rank === homeRank && (f === 2 || f === 5))) developed++;
    }
  }
  return developed;
}

function findKingSquare(chess: Chess, color: 'w' | 'b'): { file: number; rank: number; sq: string } | null {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (p && p.type === 'k' && p.color === color) {
        return { file: f, rank: 8 - r, sq: FILES[f] + (8 - r) };
      }
    }
  }
  return null;
}

function getCastlingFlags(fen: string, color: 'w' | 'b'): { k: boolean; q: boolean } {
  const castling = fen.split(' ')[2] || '-';
  return color === 'w'
    ? { k: castling.includes('K'), q: castling.includes('Q') }
    : { k: castling.includes('k'), q: castling.includes('q') };
}

function countOpenFiles(chess: Chess, targetFiles: number[]): number {
  const board = chess.board();
  let open = 0;
  for (const f of targetFiles) {
    let pawns = 0;
    for (let r = 0; r < 8; r++) {
      const p = board[r][f];
      if (p && p.type === 'p') pawns++;
    }
    if (pawns <= 1) open++;
  }
  return open;
}

function countKingRingPressure(chess: Chess, attacker: 'w' | 'b', enemyKing: { file: number; rank: number }): number {
  let pressure = 0;
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (df === 0 && dr === 0) continue;
      const f = enemyKing.file + df;
      const r = enemyKing.rank + dr;
      if (f < 0 || f > 7 || r < 1 || r > 8) continue;
      const sq = (FILES[f] + r) as Square;
      const count = chess.attackers(sq, attacker).length;
      if (count > 0) pressure += Math.min(count, 2);
    }
  }
  return pressure;
}

function hasPawnAt(chess: Chess, file: number, rank: number, color: 'w' | 'b'): boolean {
  if (file < 0 || file > 7 || rank < 1 || rank > 8) return false;
  const p = chess.get((FILES[file] + rank) as Square);
  return Boolean(p && p.type === 'p' && p.color === color);
}

/**
 * Dynamically evaluates all gambit objectives against the live board and Stockfish line.
 * Works for ALL gambits (Alien, Nakhmanson, Evans, King's, Knight Attack, or any future gambit),
 * even after the opponent plays a dynamic non-book defense.
 */
export function evaluateGambitGoals(
  chess: Chess,
  preset: OpeningPreset,
  leadLine: EngineLine | null,
  toleranceCp: number,
  lang: AppLanguage
): EvaluatedGambitGoal[] {
  const templates = getGoalsForPreset(preset);
  const attacker: 'w' | 'b' = preset.side === 'black' ? 'b' : 'w';
  const defender: 'w' | 'b' = attacker === 'w' ? 'b' : 'w';
  const fen = chess.fen();

  const enemyKing = findKingSquare(chess, defender);
  const myKing = findKingSquare(chess, attacker);
  const defCastling = getCastlingFlags(fen, defender);
  const attCastling = getCastlingFlags(fen, attacker);

  const myDev = countDevelopedMinorPieces(chess, attacker);
  const oppDev = countDevelopedMinorPieces(chess, defender);
  const myCastled = myKing
    ? attacker === 'w'
      ? myKing.rank === 1 && (myKing.file >= 6 || myKing.file <= 2)
      : myKing.rank === 8 && (myKing.file >= 6 || myKing.file <= 2)
    : false;
  const oppCastled = enemyKing
    ? defender === 'w'
      ? enemyKing.rank === 1 && (enemyKing.file >= 6 || enemyKing.file <= 2)
      : enemyKing.rank === 8 && (enemyKing.file >= 6 || enemyKing.file <= 2)
    : false;

  const targetSquare = (defender === 'b' ? 'f7' : 'f2') as Square;
  const f7Attackers = chess.attackers(targetSquare, attacker).length;
  const f7PawnPresent = hasPawnAt(chess, 5, defender === 'b' ? 7 : 2, defender);
  const openCentralFiles = countOpenFiles(chess, [3, 4, 5]); // d, e, f files

  const centerSquares: Square[] = ['d4', 'e4', 'd5', 'e5'];
  let centerControl = 0;
  for (const sq of centerSquares) {
    centerControl += chess.attackers(sq, attacker).length > 0 ? 1 : 0;
  }

  return templates.map((tpl) => {
    let progress = 25;
    let status: EvaluatedGambitGoal['status'] = 'in-progress';
    let detail = '';

    const title = lang === 'en' ? tpl.titleEn : tpl.titleId;
    const description = lang === 'en' ? tpl.descEn : tpl.descId;

    switch (tpl.metric) {
      case 'enemy_king_exposed': {
        const lostCastling = !defCastling.k && !defCastling.q && !oppCastled;
        const kingOut =
          enemyKing &&
          (defender === 'b'
            ? enemyKing.rank <= 7 && enemyKing.file >= 2 && enemyKing.file <= 5
            : enemyKing.rank >= 2 && enemyKing.file >= 2 && enemyKing.file <= 5);
        const fMissing = !f7PawnPresent;
        const ringPressure = enemyKing ? countKingRingPressure(chess, attacker, enemyKing) : 0;

        progress = Math.min(
          100,
          (lostCastling ? 40 : 0) +
            (kingOut ? 30 : 0) +
            (fMissing ? 20 : 0) +
            Math.min(30, ringPressure * 6)
        );
        if (oppCastled && f7PawnPresent && ringPressure < 3) {
          progress = Math.min(progress, 20);
          status = 'at-risk';
          detail = lang === 'en' ? 'Enemy king castled safely' : 'Raja lawan sudah rokade aman';
        } else if (progress >= 65) {
          status = 'achieved';
          detail =
            lang === 'en'
              ? `Exposed on ${enemyKing?.sq || 'center'} · pressure ${ringPressure}`
              : `Terbuka di ${enemyKing?.sq || 'pusat'} · tekanan ${ringPressure}`;
        } else {
          status = 'in-progress';
          detail =
            lang === 'en'
              ? `King at ${enemyKing?.sq || '-'} · ${fMissing ? 'f-pawn gone' : 'keep attacking f-file'}`
              : `Raja di ${enemyKing?.sq || '-'} · ${fMissing ? 'pion-f hilang' : 'targetkan perisai pion'}`;
        }
        break;
      }

      case 'development_lead': {
        const devDiff = myDev - oppDev + (myCastled && !oppCastled ? 1 : 0) - (!myCastled && oppCastled ? 1 : 0);
        progress = Math.max(0, Math.min(100, 45 + devDiff * 22 + (myDev >= 3 ? 12 : 0)));
        if (devDiff >= 1 || (myDev >= 3 && myCastled)) {
          status = 'achieved';
          detail =
            lang === 'en'
              ? `Lead: ${myDev} vs ${oppDev} minor${myCastled ? ' · castled' : ''}`
              : `Unggul: ${myDev} vs ${oppDev} perwira${myCastled ? ' · rokade' : ''}`;
        } else if (devDiff <= -2) {
          status = 'at-risk';
          detail =
            lang === 'en'
              ? `Behind: ${myDev} vs ${oppDev} minor`
              : `Tertinggal: ${myDev} vs ${oppDev} perwira`;
        } else {
          status = 'in-progress';
          detail =
            lang === 'en'
              ? `Active: ${myDev} vs ${oppDev} minor${attCastling.k || attCastling.q ? ' · castle soon' : ''}`
              : `Aktif: ${myDev} vs ${oppDev} perwira${attCastling.k || attCastling.q ? ' · siapkan rokade' : ''}`;
        }
        break;
      }

      case 'open_attack_lines': {
        const ringPressure = enemyKing ? countKingRingPressure(chess, attacker, enemyKing) : 0;
        const raw = openCentralFiles * 28 + Math.min(30, ringPressure * 6);
        progress = Math.min(100, Math.max(10, raw));
        status = progress >= 65 ? 'achieved' : progress >= 35 ? 'in-progress' : 'at-risk';
        detail =
          lang === 'en'
            ? `${openCentralFiles}/3 open d/e/f files · ${ringPressure} ring hits`
            : `${openCentralFiles}/3 lajur d/e/f terbuka · ${ringPressure} serangan ring`;
        break;
      }

      case 'target_f7_pressure': {
        if (!f7PawnPresent) {
          progress = 95;
          status = 'achieved';
          detail = lang === 'en' ? `${targetSquare} breached` : `Titik ${targetSquare} berhasil ditembus`;
        } else {
          progress = Math.min(100, f7Attackers * 38 + (f7Attackers > 0 ? 10 : 0));
          status = f7Attackers >= 2 ? 'achieved' : f7Attackers === 1 ? 'in-progress' : 'at-risk';
          detail =
            lang === 'en'
              ? `${f7Attackers} attacker${f7Attackers === 1 ? '' : 's'} on ${targetSquare}`
              : `${f7Attackers} perwira menekan ${targetSquare}`;
        }
        break;
      }

      case 'central_initiative': {
        progress = Math.min(100, centerControl * 25);
        status = centerControl >= 3 ? 'achieved' : centerControl >= 2 ? 'in-progress' : 'at-risk';
        detail =
          lang === 'en'
            ? `Controls ${centerControl}/4 center squares`
            : `Menguasai ${centerControl}/4 petak pusat`;
        break;
      }

      case 'material_compensation': {
        if (!leadLine) {
          progress = 45;
          status = 'in-progress';
          detail = lang === 'en' ? 'Waiting for Stockfish…' : 'Menunggu evaluasi Stockfish…';
        } else {
          const sideCp = scoreToSideCp(leadLine.scoreType, leadLine.scoreValue, attacker);
          const tolText = `±${(toleranceCp / 100).toFixed(1)}`;
          const displayEval = formatScoreForDisplay(leadLine.scoreType, leadLine.scoreValue);
          if (sideCp >= 0) {
            progress = 100;
            status = 'achieved';
            detail =
              lang === 'en'
                ? `${displayEval} · Full compensation (${tolText})`
                : `${displayEval} · Kompensasi penuh (${tolText})`;
          } else if (sideCp >= -toleranceCp) {
            const ratio = 1 - Math.abs(sideCp) / Math.max(toleranceCp, 1);
            progress = Math.round(50 + ratio * 45);
            status = 'in-progress';
            detail =
              lang === 'en'
                ? `${displayEval} · Inside ${tolText} tolerance`
                : `${displayEval} · Dalam toleransi ${tolText}`;
          } else {
            progress = Math.max(8, Math.round(45 - (Math.abs(sideCp) - toleranceCp) / 10));
            status = 'at-risk';
            detail =
              lang === 'en'
                ? `${displayEval} · Exceeds ${tolText} tolerance`
                : `${displayEval} · Lewati toleransi ${tolText}`;
          }
        }
        break;
      }
    }

    return {
      id: tpl.id,
      metric: tpl.metric,
      title,
      description,
      progress,
      status,
      detail,
    };
  });
}

/**
 * Scores a Stockfish MultiPV line for how strongly it advances the active gambit's objectives
 * while remaining within the user's score tolerance from the #1 engine move.
 */
export function pickObjectiveAlignedEngineLine(
  fen: string,
  lines: EngineLine[],
  preset: OpeningPreset,
  toleranceCp: number
): { line: EngineLine; reasonId: string; reasonEn: string } | null {
  if (lines.length === 0) return null;
  const side = (fen.split(' ')[1] || 'w') as 'w' | 'b';
  const attacker: 'w' | 'b' = preset.side === 'black' ? 'b' : 'w';
  if (side !== attacker) return null;

  const bestCp = scoreToSideCp(lines[0].scoreType, lines[0].scoreValue, side);
  const targetSq = defenderSquare(attacker);

  let winner: { line: EngineLine; bonus: number; reasonId: string; reasonEn: string } | null = null;

  for (const line of lines) {
    const uci = line.pvUci[0];
    if (!uci || uci.length < 4) continue;
    const lineCp = scoreToSideCp(line.scoreType, line.scoreValue, side);
    // Must stay within user's score tolerance of Stockfish #1
    if (bestCp - lineCp > toleranceCp) continue;

    let bonus = 0;
    const tagsId: string[] = [];
    const tagsEn: string[] = [];

    try {
      const replay = new Chess(fen);
      const mv = replay.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length === 5 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
      });
      if (!mv) continue;

      if (replay.inCheck()) {
        bonus += 30;
        tagsId.push('skak/tempo');
        tagsEn.push('check/tempo');
      }
      if (mv.to === targetSq || replay.attackers(targetSq, attacker).length > new Chess(fen).attackers(targetSq, attacker).length) {
        bonus += 24;
        tagsId.push(`tekan ${targetSq}`);
        tagsEn.push(`hits ${targetSq}`);
      }
      if (mv.flags.includes('k') || mv.flags.includes('q')) {
        bonus += 18;
        tagsId.push('rokade cepat');
        tagsEn.push('fast castle');
      }
      if (mv.piece === 'n' || mv.piece === 'b') {
        const fromRank = Number(mv.from[1]);
        if ((attacker === 'w' && fromRank === 1) || (attacker === 'b' && fromRank === 8)) {
          bonus += 18;
          tagsId.push('aktivasi perwira');
          tagsEn.push('develops piece');
        }
      }
      if (mv.piece === 'r' && ['d', 'e', 'f'].includes(mv.to[0])) {
        bonus += 16;
        tagsId.push(`lajur-${mv.to[0]}`);
        tagsEn.push(`${mv.to[0]}-file rook`);
      }
      if (mv.captured) {
        bonus += 10;
        tagsId.push('buka jalur');
        tagsEn.push('opens line');
      }
    } catch {
      continue;
    }

    // Small preference for stronger engine eval if bonuses are similar
    const totalScore = bonus - (bestCp - lineCp) * 0.04;
    if (!winner || totalScore > winner.bonus) {
      winner = {
        line,
        bonus: totalScore,
        reasonId: tagsId.length > 0 ? tagsId.slice(0, 2).join(' · ') : 'eval terbaik',
        reasonEn: tagsEn.length > 0 ? tagsEn.slice(0, 2).join(' · ') : 'top eval',
      };
    }
  }

  return winner
    ? {
        line: winner.line,
        reasonId: winner.reasonId,
        reasonEn: winner.reasonEn,
      }
    : null;
}

function defenderSquare(attacker: 'w' | 'b'): Square {
  return attacker === 'w' ? 'f7' : 'f2';
}

export interface HybridDecisionResult {
  status: HybridDecisionStatus;
  targetMoveEval?: BookMoveEval;
  bestEngineLine?: EngineLine;
  /** Signed centipawn diff from side-to-move perspective (negative means target is worse than #1) */
  deltaCpFromBest?: number;
  /** True when the target move is worse than best by more than toleranceCp */
  exceedsTolerance: boolean;
}

export function computeHybridDecision(params: {
  targetStatus: 'on-track' | 'complete' | 'deviated';
  targetNextUci?: string;
  fen: string;
  engineLines: EngineLine[];
  validatedEvals: Record<string, BookMoveEval>;
  toleranceCp: number;
}): HybridDecisionResult {
  const { targetStatus, targetNextUci, fen, engineLines, validatedEvals, toleranceCp } = params;
  const bestLine = engineLines[0];

  if (targetStatus === 'complete') {
    return {
      status: 'complete',
      bestEngineLine: bestLine,
      exceedsTolerance: false,
    };
  }

  if (targetStatus === 'deviated' || !targetNextUci) {
    return {
      status: 'dynamic-engine',
      bestEngineLine: bestLine,
      exceedsTolerance: false,
    };
  }

  // Locate Stockfish evaluation for the target book move (MultiPV hit first, then searchmoves hit)
  const multipvMatch = engineLines.find((l) => l.pvUci[0] === targetNextUci);
  const targetMoveEval: BookMoveEval | undefined = multipvMatch
    ? {
        uci: targetNextUci,
        scoreType: multipvMatch.scoreType,
        scoreValue: multipvMatch.scoreValue,
        depth: multipvMatch.depth,
        source: 'multipv',
      }
    : validatedEvals[targetNextUci];

  if (!bestLine || !targetMoveEval) {
    return {
      status: 'waiting-engine',
      targetMoveEval,
      bestEngineLine: bestLine,
      exceedsTolerance: false,
    };
  }

  const side = (fen.split(' ')[1] || 'w') as 'w' | 'b';
  const bestCp = scoreToSideCp(bestLine.scoreType, bestLine.scoreValue, side);
  const targetCp = scoreToSideCp(targetMoveEval.scoreType, targetMoveEval.scoreValue, side);
  const deltaCpFromBest = targetCp - bestCp;

  if (bestLine.pvUci[0] === targetNextUci || deltaCpFromBest >= -15) {
    return {
      status: 'book-synced',
      targetMoveEval,
      bestEngineLine: bestLine,
      deltaCpFromBest,
      exceedsTolerance: false,
    };
  }

  if (Math.abs(deltaCpFromBest) <= toleranceCp) {
    return {
      status: 'within-tolerance',
      targetMoveEval,
      bestEngineLine: bestLine,
      deltaCpFromBest,
      exceedsTolerance: false,
    };
  }

  return {
    status: 'exceeds-tolerance',
    targetMoveEval,
    bestEngineLine: bestLine,
    deltaCpFromBest,
    exceedsTolerance: true,
  };
}
