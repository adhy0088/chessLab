import { Chess } from 'chess.js';
import type { MoveClassification, MoveNode } from '../types/chess';

export interface ClassificationMeta {
  type: MoveClassification;
  label: string;
  symbol: string;
  bgColor: string;
  textColor: string;
  shortLabel: string;
}

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    type: 'brilliant',
    label: 'Brilian',
    symbol: '!!',
    bgColor: '#1baca6',
    textColor: '#ffffff',
    shortLabel: '!!',
  },
  book: {
    type: 'book',
    label: 'Buku',
    symbol: 'B',
    bgColor: '#a88865',
    textColor: '#ffffff',
    shortLabel: 'B',
  },
  best: {
    type: 'best',
    label: 'Terbaik',
    symbol: '★',
    bgColor: '#7eb84c',
    textColor: '#ffffff',
    shortLabel: '★',
  },
  excellent: {
    type: 'excellent',
    label: 'Sangat Baik',
    symbol: '✓',
    bgColor: '#96bc4b',
    textColor: '#ffffff',
    shortLabel: '✓',
  },
  good: {
    type: 'good',
    label: 'Baik',
    symbol: '!',
    bgColor: '#8fa876',
    textColor: '#ffffff',
    shortLabel: '!',
  },
  inaccuracy: {
    type: 'inaccuracy',
    label: 'Kurang Akurat',
    symbol: '?!',
    bgColor: '#e6b82e',
    textColor: '#1f1d18',
    shortLabel: '?!',
  },
  mistake: {
    type: 'mistake',
    label: 'Kesalahan',
    symbol: '?',
    bgColor: '#e68a2e',
    textColor: '#ffffff',
    shortLabel: '?',
  },
  blunder: {
    type: 'blunder',
    label: 'Blunder',
    symbol: '??',
    bgColor: '#e04238',
    textColor: '#ffffff',
    shortLabel: '??',
  },
};

/** Lichess-style win probability curve from White's centipawn perspective (0..100) */
export function evalToWinPercent(cp: number | null | undefined, mate: number | null | undefined): number | null {
  if (mate !== null && mate !== undefined) {
    if (mate === 0) return null;
    return mate > 0 ? 100 : 0;
  }
  if (cp === null || cp === undefined) return null;
  const win = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  return Math.max(0, Math.min(100, win));
}

function formatEvalText(cp: number | null | undefined, mate: number | null | undefined): string {
  if (mate !== null && mate !== undefined && mate !== 0) {
    return `${mate > 0 ? '+' : '-'}M${Math.abs(mate)}`;
  }
  if (cp === null || cp === undefined) return '';
  const pawns = cp / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

const MAT_VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function materialForSide(fen: string, color: 'w' | 'b'): number {
  const c = new Chess(fen);
  let total = 0;
  for (const row of c.board()) {
    for (const p of row) {
      if (p && p.color === color) total += MAT_VAL[p.type] || 0;
    }
  }
  return total;
}

export interface ComputedMoveQuality {
  classification: MoveClassification;
  winLoss: number;
  evalText: string;
  missedBestSan?: string;
}

/**
 * Classifies a played move node comparing the parent position's Stockfish evaluation
 * and bestMove against the resulting position's evaluation.
 */
export function classifyMoveNode(
  parentNode: MoveNode | undefined,
  currentNode: MoveNode | undefined,
  isBookMove: boolean
): ComputedMoveQuality | null {
  if (!parentNode || !currentNode || !currentNode.uci || !currentNode.san) return null;

  // Check checkmate first — delivering mate is always Best
  try {
    const after = new Chess(currentNode.fen);
    if (after.isCheckmate()) {
      return {
        classification: 'best',
        winLoss: 0,
        evalText: '#',
      };
    }
  } catch {
    // Ignore malformed fen
  }

  const evalText = formatEvalText(currentNode.evalCp, currentNode.evalMate);

  // If the move matches our opening theory book, mark as Book
  if (isBookMove) {
    return {
      classification: 'book',
      winLoss: 0,
      evalText,
    };
  }

  const isWhiteMove = currentNode.ply % 2 === 1;
  const whiteWinBefore = evalToWinPercent(parentNode.evalCp, parentNode.evalMate);
  const whiteWinAfter = evalToWinPercent(currentNode.evalCp, currentNode.evalMate);

  // Fallback: if we don't have both evals yet, check if played move matched engine bestMove directly
  if (whiteWinBefore === null || whiteWinAfter === null) {
    if (parentNode.bestMoveUci && parentNode.bestMoveUci === currentNode.uci) {
      return {
        classification: 'best',
        winLoss: 0,
        evalText,
      };
    }
    return null;
  }

  const moverWinBefore = isWhiteMove ? whiteWinBefore : 100 - whiteWinBefore;
  const moverWinAfter = isWhiteMove ? whiteWinAfter : 100 - whiteWinAfter;
  const winLoss = Math.max(0, moverWinBefore - moverWinAfter);

  // Determine missed best SAN move if user deviated
  let missedBestSan: string | undefined;
  if (parentNode.bestMoveUci && parentNode.bestMoveUci !== currentNode.uci) {
    try {
      const c = new Chess(parentNode.fen);
      const uci = parentNode.bestMoveUci;
      const m = c.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length === 5 ? uci[4] : undefined,
      });
      if (m) missedBestSan = m.san;
    } catch {
      missedBestSan = undefined;
    }
  }

  const matchedBest = Boolean(parentNode.bestMoveUci && parentNode.bestMoveUci === currentNode.uci);

  // Check Brilliant: matched engine best move, sacrificed non-pawn material or stayed strongly positive while dropping material
  if (matchedBest && moverWinAfter >= 55) {
    try {
      const moverColor = isWhiteMove ? 'w' : 'b';
      const oppColor = isWhiteMove ? 'b' : 'w';
      const diffBefore = materialForSide(parentNode.fen, moverColor) - materialForSide(parentNode.fen, oppColor);
      const diffAfter = materialForSide(currentNode.fen, moverColor) - materialForSide(currentNode.fen, oppColor);
      if (diffAfter <= diffBefore - 2) {
        return {
          classification: 'brilliant',
          winLoss,
          evalText,
        };
      }
    } catch {
      // ignore
    }
  }

  // Classify strictly by win-probability drop (similar to Lichess / Chess.com)
  let classification: MoveClassification;
  if (matchedBest) {
    classification = 'best';
  } else if (winLoss <= 1.2) {
    classification = 'best';
  } else if (winLoss <= 3.0) {
    classification = 'excellent';
  } else if (winLoss <= 6.2) {
    classification = 'good';
  } else if (winLoss <= 11.5) {
    classification = 'inaccuracy';
  } else if (winLoss <= 21.0) {
    classification = 'mistake';
  } else {
    classification = 'blunder';
  }

  // Forced mate blunder override
  if (parentNode.evalMate == null && currentNode.evalMate != null) {
    const oppGotMate = isWhiteMove ? currentNode.evalMate < 0 : currentNode.evalMate > 0;
    if (oppGotMate) classification = 'blunder';
  }

  return {
    classification,
    winLoss: Math.round(winLoss * 10) / 10,
    evalText,
    missedBestSan: ['inaccuracy', 'mistake', 'blunder'].includes(classification) ? missedBestSan : undefined,
  };
}

/** Lichess win-percent-loss to move accuracy score (0..100) */
export function winLossToAccuracy(winLoss: number): number {
  const raw = 103.1668 * Math.exp(-0.04354 * Math.max(0, winLoss)) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

export interface MainlineAnalysisStats {
  counts: Record<MoveClassification, number>;
  whiteCounts: Record<MoveClassification, number>;
  blackCounts: Record<MoveClassification, number>;
  analyzedMoves: number;
  totalMoves: number;
  whiteAccuracy: number | null;
  blackAccuracy: number | null;
  overallAccuracy: number | null;
}

const EMPTY_COUNTS = (): Record<MoveClassification, number> => ({
  brilliant: 0,
  best: 0,
  excellent: 0,
  good: 0,
  book: 0,
  inaccuracy: 0,
  mistake: 0,
  blunder: 0,
});

/**
 * Aggregates classification counts and accuracy points across all moves on the mainline
 * using cached Stockfish evaluations on MoveNode entries.
 */
export function computeMainlineStats(
  nodes: Record<string, MoveNode>,
  rootId: string,
  checkBookMove?: (parentNode: MoveNode, moveNode: MoveNode) => boolean
): MainlineAnalysisStats {
  const counts = EMPTY_COUNTS();
  const whiteCounts = EMPTY_COUNTS();
  const blackCounts = EMPTY_COUNTS();
  const whiteAccs: number[] = [];
  const blackAccs: number[] = [];
  let totalMoves = 0;
  let analyzedMoves = 0;

  let cursor = nodes[rootId];
  while (cursor && cursor.childrenIds.length > 0) {
    const next = nodes[cursor.childrenIds[0]];
    if (!next) break;
    totalMoves += 1;

    const isBook =
      next.isBookMove ?? (checkBookMove ? checkBookMove(cursor, next) : false);
    const res = classifyMoveNode(cursor, next, isBook);

    if (res) {
      analyzedMoves += 1;
      counts[res.classification] += 1;
      const isWhite = next.ply % 2 === 1;
      if (isWhite) {
        whiteCounts[res.classification] += 1;
      } else {
        blackCounts[res.classification] += 1;
      }

      // Compute accuracy strictly from non-book Stockfish comparisons when both evals exist
      // (or count book moves as 100% only when no engine-only evals exist yet, actually Lichess excludes book?
      // Including exact 100% for matched best/mate & book when evaluated feels intuitive for short openings.)
      const acc = winLossToAccuracy(res.winLoss);
      if (isWhite) {
        whiteAccs.push(acc);
      } else {
        blackAccs.push(acc);
      }
    }

    cursor = next;
  }

  const avg = (arr: number[]): number | null =>
    arr.length === 0
      ? null
      : Math.round((arr.reduce((sum, v) => sum + v, 0) / arr.length) * 10) / 10;

  return {
    counts,
    whiteCounts,
    blackCounts,
    analyzedMoves,
    totalMoves,
    whiteAccuracy: avg(whiteAccs),
    blackAccuracy: avg(blackAccs),
    overallAccuracy: avg([...whiteAccs, ...blackAccs]),
  };
}

