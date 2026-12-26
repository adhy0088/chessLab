import { Chess, Square } from 'chess.js';
import type {
  BookMoveEval,
  EngineLine,
  EvaluatedTrapGoal,
  OpeningPreset,
  TrapAnalysisResult,
  TrapGoalSpec,
  TrapGpsStep,
  TrapLikelihoodTier,
  TrapRadarCandidate,
  TrapRadarResult,
} from '../types/chess';
import {
  formatCpDelta,
  formatScoreForDisplay,
  scoreToSideCp,
} from './gambitEvaluator';
import { evalToWinPercent } from './moveClassification';
import { lookupOpeningBook, normalizeFenKey, OPENING_PRESETS } from '../data/openings';
import type { AppLanguage } from './i18n';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function buildStepsFromSan(
  fen: string,
  sanMoves: string[],
  trapSide: 'w' | 'b',
  triggerStepOffset: number,
  maxSteps = 8
): TrapGpsStep[] {
  const replay = new Chess(fen);
  const steps: TrapGpsStep[] = [];
  for (let i = 0; i < Math.min(sanMoves.length, maxSteps); i++) {
    const turn = replay.turn();
    let mv;
    try {
      mv = replay.move(sanMoves[i]);
    } catch {
      break;
    }
    if (!mv) break;
    steps.push({
      step: i + 1,
      from: mv.from,
      to: mv.to,
      uci: mv.from + mv.to + (mv.promotion || ''),
      san: mv.san,
      isTrapSide: turn === trapSide,
      isExpectedBait: turn !== trapSide && i >= triggerStepOffset,
    });
  }
  return steps;
}

function buildStepsFromEngineLine(
  fen: string,
  line: EngineLine,
  trapSide: 'w' | 'b',
  maxSteps = 8
): TrapGpsStep[] {
  const replay = new Chess(fen);
  const steps: TrapGpsStep[] = [];
  for (let i = 0; i < Math.min(line.pvUci.length, maxSteps); i++) {
    const uci = line.pvUci[i];
    if (!uci || uci.length < 4) break;
    const turn = replay.turn();
    let mv;
    try {
      mv = replay.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length === 5 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
      });
    } catch {
      break;
    }
    if (!mv) break;
    steps.push({
      step: i + 1,
      from: mv.from,
      to: mv.to,
      uci: mv.from + mv.to + (mv.promotion || ''),
      san: mv.san,
      isTrapSide: turn === trapSide,
    });
  }
  return steps;
}

function computeWinLossFromBest(
  bestLine: EngineLine,
  targetEval: BookMoveEval,
  side: 'w' | 'b'
): number | null {
  const bestCp = bestLine.scoreType === 'cp' ? bestLine.scoreValue : null;
  const bestMate = bestLine.scoreType === 'mate' ? bestLine.scoreValue : null;
  const targetCp = targetEval.scoreType === 'cp' ? targetEval.scoreValue : null;
  const targetMate = targetEval.scoreType === 'mate' ? targetEval.scoreValue : null;

  const whiteWinBest = evalToWinPercent(bestCp, bestMate);
  const whiteWinTarget = evalToWinPercent(targetCp, targetMate);
  if (whiteWinBest === null || whiteWinTarget === null) return null;

  const moverWinBest = side === 'w' ? whiteWinBest : 100 - whiteWinBest;
  const moverWinTarget = side === 'w' ? whiteWinTarget : 100 - whiteWinTarget;
  return Math.round(Math.max(0, moverWinBest - moverWinTarget) * 10) / 10;
}

function findKing(chess: Chess, color: 'w' | 'b'): { file: number; rank: number; sq: string } | null {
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

function countKingRingAttacks(chess: Chess, attacker: 'w' | 'b', king: { file: number; rank: number }): number {
  let total = 0;
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (df === 0 && dr === 0) continue;
      const f = king.file + df;
      const r = king.rank + dr;
      if (f < 0 || f > 7 || r < 1 || r > 8) continue;
      const sq = (FILES[f] + r) as Square;
      total += chess.attackers(sq, attacker).length > 0 ? 1 : 0;
    }
  }
  return total;
}

function getDefaultTrapSpecs(
  preset: OpeningPreset,
  orientation: 'white' | 'black' = 'white'
): TrapGoalSpec[] {
  const effectiveSide = preset.side === 'both' ? orientation : preset.side;
  const weakSq = effectiveSide === 'black' ? 'f2' : 'f7';
  return [
    {
      id: `${preset.id}-target`,
      titleId: `Tekan Petak Kritis (${weakSq})`,
      titleEn: `Pressure Critical Square (${weakSq})`,
      targetSquares: [weakSq, 'e5', 'd4'],
      focus: 'target_squares',
    },
    {
      id: `${preset.id}-king`,
      titleId: 'Ekspos & Ancam Raja Lawan',
      titleEn: 'Expose & Threaten Enemy King',
      targetSquares: [weakSq],
      focus: 'king_exposed',
    },
  ];
}

function evaluateTrapGoals(params: {
  chess: Chess;
  preset: OpeningPreset;
  trapSide: 'w' | 'b';
  targetStatus: 'on-track' | 'complete' | 'deviated';
  stepIndex: number;
  triggerPly: number;
  sprung: boolean;
  leadSideCpForTrap: number | null;
  deltaCpFromBest: number | null;
  engineWinLoss: number | null;
  toleranceCp: number;
  allowInaccuracy: boolean;
  lang: AppLanguage;
}): { trapGoals: EvaluatedTrapGoal[]; goalProgressPct: number } {
  const {
    chess,
    preset,
    trapSide,
    targetStatus,
    stepIndex,
    triggerPly,
    sprung,
    leadSideCpForTrap,
    deltaCpFromBest,
    engineWinLoss,
    toleranceCp,
    allowInaccuracy,
    lang,
  } = params;
  const en = lang === 'en';
  const defender: 'w' | 'b' = trapSide === 'w' ? 'b' : 'w';
  const specs = preset.trapGoalSpecs && preset.trapGoalSpecs.length > 0
    ? preset.trapGoalSpecs
    : getDefaultTrapSpecs(preset, trapSide === 'b' ? 'black' : 'white');

  const enemyKing = findKing(chess, defender);
  const fen = chess.fen();
  const castling = fen.split(' ')[2] || '-';
  const defCanCastle =
    defender === 'w'
      ? castling.includes('K') || castling.includes('Q')
      : castling.includes('k') || castling.includes('q');
  const ringPressure = enemyKing ? countKingRingAttacks(chess, trapSide, enemyKing) : 0;
  const setupRatio = triggerPly > 0 ? Math.min(1, stepIndex / triggerPly) : 1;

  const evaluated: EvaluatedTrapGoal[] = specs.map((spec) => {
    let hitCount = 0;
    let occupyCount = 0;
    for (const rawSq of spec.targetSquares) {
      const sq = rawSq as Square;
      try {
        if (chess.attackers(sq, trapSide).length > 0) hitCount++;
        const piece = chess.get(sq);
        if (piece && piece.color === trapSide) occupyCount++;
      } catch {
        // ignore invalid square strings
      }
    }
    const sqCount = Math.max(spec.targetSquares.length, 1);
    const controlRatio = Math.min(1, (hitCount + occupyCount * 0.6) / sqCount);

    let progress = Math.round(20 + setupRatio * 35 + controlRatio * 45);
    let status: EvaluatedTrapGoal['status'] = 'active';
    let detail = '';

    if (sprung || chess.isCheckmate() || (leadSideCpForTrap !== null && leadSideCpForTrap >= 220)) {
      progress = 100;
      status = 'achieved';
      detail = en ? 'Trap payoff triggered!' : 'Goal trap terpicu!';
    } else if (spec.focus === 'king_exposed') {
      const exposedBonus = (!defCanCastle ? 25 : 0) + Math.min(35, ringPressure * 10);
      progress = Math.min(100, Math.round(15 + setupRatio * 30 + exposedBonus + controlRatio * 20));
      status = progress >= 68 ? 'achieved' : progress >= 35 ? 'active' : 'at-risk';
      detail = enemyKing
        ? en
          ? `King ${enemyKing.sq} · ${ringPressure} ring hits`
          : `Raja ${enemyKing.sq} · ${ringPressure} tekanan ring`
        : '';
    } else if (spec.focus === 'open_file_h') {
      let hPawns = 0;
      for (let r = 2; r <= 7; r++) {
        const p = chess.get((`h${r}`) as Square);
        if (p && p.type === 'p') hPawns++;
      }
      const hOpenBonus = hPawns <= 1 ? 35 : 0;
      progress = Math.min(100, Math.round(20 + setupRatio * 30 + hOpenBonus + controlRatio * 25));
      status = progress >= 68 ? 'achieved' : 'active';
      detail = en
        ? `${hPawns <= 1 ? 'h-file opened' : 'Preparing h-file'} · ${hitCount}/${sqCount} targets`
        : `${hPawns <= 1 ? 'Lajur-h terbuka' : 'Siapkan lajur-h'} · ${hitCount}/${sqCount} petak`;
    } else {
      progress = Math.min(100, Math.round(18 + (targetStatus === 'on-track' ? setupRatio * 36 : 16) + controlRatio * 46));
      status = progress >= 68 ? 'achieved' : progress >= 32 ? 'active' : 'at-risk';
      detail = en
        ? `${hitCount}/${sqCount} key squares aimed`
        : `${hitCount}/${sqCount} petak kritis dibidik`;
    }

    return {
      id: spec.id,
      title: en ? spec.titleEn : spec.titleId,
      progress,
      status,
      detail,
    };
  });

  // 3rd goal: Engine Tolerance & Inaccuracy Allowance aligned with Trap Goal
  const effTol = allowInaccuracy ? Math.max(toleranceCp, 135) : toleranceCp;
  let tolProgress = 60;
  let tolStatus: EvaluatedTrapGoal['status'] = 'active';
  let tolDetail = en ? 'Checking Stockfish…' : 'Menilai Stockfish…';

  if (sprung || (leadSideCpForTrap !== null && leadSideCpForTrap >= 200)) {
    tolProgress = 100;
    tolStatus = 'achieved';
    tolDetail = en ? 'Winning payoff confirmed' : 'Keunggulan trap terkonfirmasi';
  } else if (deltaCpFromBest !== null) {
    const absDelta = Math.abs(deltaCpFromBest);
    const isInaccuracyAllowed =
      allowInaccuracy && ((engineWinLoss !== null && engineWinLoss <= 11.5) || absDelta <= effTol);
    if (deltaCpFromBest >= -45 || (engineWinLoss !== null && engineWinLoss <= 6.2)) {
      tolProgress = 96;
      tolStatus = 'achieved';
      tolDetail = en ? `Solid (${formatCpDelta(deltaCpFromBest)})` : `Solid (${formatCpDelta(deltaCpFromBest)})`;
    } else if (isInaccuracyAllowed) {
      tolProgress = 82;
      tolStatus = 'achieved';
      tolDetail = en
        ? `?! Inaccuracy tolerated (${formatCpDelta(deltaCpFromBest)})`
        : `?! Inakurasi ditoleransi (${formatCpDelta(deltaCpFromBest)})`;
    } else if (absDelta <= toleranceCp) {
      tolProgress = 72;
      tolStatus = 'active';
      tolDetail = en
        ? `Inside ±${(toleranceCp / 100).toFixed(1)} tolerance`
        : `Dalam toleransi ±${(toleranceCp / 100).toFixed(1)}`;
    } else {
      tolProgress = Math.max(15, Math.round(50 - (absDelta - effTol) / 8));
      tolStatus = 'at-risk';
      tolDetail = en
        ? `Beyond tolerance (${formatCpDelta(deltaCpFromBest)})`
        : `Lewati toleransi (${formatCpDelta(deltaCpFromBest)})`;
    }
  }

  evaluated.push({
    id: `${preset.id}-tolerance`,
    title: allowInaccuracy
      ? en
        ? 'Engine Inaccuracy Tolerance (?!)'
        : 'Toleransi Inakurasi Engine (?!)'
      : en
      ? 'Engine Score Tolerance'
      : 'Toleransi Skor Engine',
    progress: tolProgress,
    status: tolStatus,
    detail: tolDetail,
  });

  const avg = Math.round(evaluated.reduce((sum, g) => sum + g.progress, 0) / Math.max(evaluated.length, 1));
  return { trapGoals: evaluated, goalProgressPct: avg };
}

/**
 * Picks the Stockfish MultiPV line that best advances the active Trap's goal squares/king/file
 * while allowing engine inaccuracies (?!) up to effective tolerance.
 */
export function pickTrapGoalEngineLine(params: {
  fen: string;
  lines: EngineLine[];
  preset: OpeningPreset;
  toleranceCp: number;
  allowInaccuracy: boolean;
  orientation?: 'white' | 'black';
}): { line: EngineLine; reasonId: string; reasonEn: string } | null {
  const { fen, lines, preset, toleranceCp, allowInaccuracy, orientation = 'white' } = params;
  if (lines.length === 0) return null;

  const side = (fen.split(' ')[1] || 'w') as 'w' | 'b';
  const trapSide: 'w' | 'b' =
    preset.side === 'black'
      ? 'b'
      : preset.side === 'white'
      ? 'w'
      : orientation === 'black'
      ? 'b'
      : 'w';
  if (side !== trapSide) return null;

  const lead = lines[0];
  const bestCp = scoreToSideCp(lead.scoreType, lead.scoreValue, side);
  const effectiveTol = allowInaccuracy ? Math.max(toleranceCp, 135) : toleranceCp;
  const specs = preset.trapGoalSpecs && preset.trapGoalSpecs.length > 0
    ? preset.trapGoalSpecs
    : getDefaultTrapSpecs(preset, trapSide === 'b' ? 'black' : 'white');
  const allTargetSquares = Array.from(new Set(specs.flatMap((s) => s.targetSquares)));
  const wantsOpenH = specs.some((s) => s.focus === 'open_file_h');

  const beforeChess = new Chess(fen);
  const beforeAttacks = new Map<string, number>();
  for (const sq of allTargetSquares) {
    try {
      beforeAttacks.set(sq, beforeChess.attackers(sq as Square, trapSide).length);
    } catch {
      beforeAttacks.set(sq, 0);
    }
  }

  let bestPick: { line: EngineLine; score: number; reasonId: string; reasonEn: string } | null = null;

  for (const line of lines) {
    const uci = line.pvUci[0];
    if (!uci || uci.length < 4) continue;
    const lineCp = scoreToSideCp(line.scoreType, line.scoreValue, side);
    const cpGap = bestCp - lineCp;
    const winLoss = computeWinLossFromBest(
      lead,
      {
        uci,
        scoreType: line.scoreType,
        scoreValue: line.scoreValue,
        depth: line.depth,
        source: 'multipv',
      },
      side
    );

    const withinInaccuracy = allowInaccuracy && ((winLoss !== null && winLoss <= 11.5) || cpGap <= effectiveTol);
    if (cpGap > toleranceCp && !withinInaccuracy) continue;

    let goalBonus = 0;
    const tagsId: string[] = [];
    const tagsEn: string[] = [];

    try {
      const after = new Chess(fen);
      const mv = after.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length === 5 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
      });
      if (!mv) continue;

      if (after.isCheckmate()) {
        return {
          line,
          reasonId: 'skakmat goal trap',
          reasonEn: 'trap goal checkmate',
        };
      }
      if (after.inCheck()) {
        goalBonus += 28;
        tagsId.push('skak tempo');
        tagsEn.push('check tempo');
      }

      for (const sq of allTargetSquares) {
        if (mv.to === sq) {
          goalBonus += 24;
          tagsId.push(`serang ${sq}`);
          tagsEn.push(`hits ${sq}`);
        } else {
          try {
            const afterAtk = after.attackers(sq as Square, trapSide).length;
            const prevAtk = beforeAttacks.get(sq) ?? 0;
            if (afterAtk > prevAtk) {
              goalBonus += 20;
              tagsId.push(`tekan ${sq}`);
              tagsEn.push(`targets ${sq}`);
            }
          } catch {
            // ignore
          }
        }
      }

      if (wantsOpenH && (mv.to.startsWith('h') || mv.from.startsWith('h'))) {
        goalBonus += 22;
        tagsId.push('buka lajur-h');
        tagsEn.push('h-file attack');
      }

      if (mv.captured) {
        goalBonus += 10;
        tagsId.push('buka jalur');
        tagsEn.push('opens line');
      }
    } catch {
      continue;
    }

    const total = goalBonus - cpGap * 0.03;
    if (!bestPick || total > bestPick.score) {
      bestPick = {
        line,
        score: total,
        reasonId: tagsId.length > 0 ? tagsId.slice(0, 2).join(' · ') : 'eval terbaik',
        reasonEn: tagsEn.length > 0 ? tagsEn.slice(0, 2).join(' · ') : 'top eval',
      };
    }
  }

  return bestPick
    ? {
        line: bestPick.line,
        reasonId: bestPick.reasonId,
        reasonEn: bestPick.reasonEn,
      }
    : null;
}

export function analyzeActiveTrap(params: {
  preset: OpeningPreset;
  fen: string;
  currentPly: number;
  targetStatus: 'on-track' | 'complete' | 'deviated';
  stepIndex: number;
  nextMove?: {
    from: string;
    to: string;
    uci: string;
    san: string;
    moveNumberLabel: string;
  };
  engineLines: EngineLine[];
  bookMoveEvals: Record<string, BookMoveEval>;
  toleranceCp: number;
  allowInaccuracy?: boolean;
  orientation?: 'white' | 'black';
  lang: AppLanguage;
}): TrapAnalysisResult {
  const {
    preset,
    fen,
    currentPly,
    targetStatus,
    stepIndex,
    nextMove,
    engineLines,
    bookMoveEvals,
    toleranceCp,
    allowInaccuracy = true,
    orientation = 'white',
    lang,
  } = params;

  const en = lang === 'en';
  const chess = new Chess(fen);
  const currentTurn = chess.turn();
  const trapSide: 'w' | 'b' =
    preset.side === 'black'
      ? 'b'
      : preset.side === 'white'
      ? 'w'
      : orientation === 'black'
      ? 'b'
      : 'w';
  const isTrapSidesTurn = currentTurn === trapSide;
  const triggerPly = preset.trapTriggerPly ?? Math.max(2, preset.moves.length - 2);

  const leadLine = engineLines[0] || null;
  const engineScoreText = leadLine
    ? formatScoreForDisplay(leadLine.scoreType, leadLine.scoreValue)
    : null;
  const engineBestSan = leadLine?.pvSan[0] || null;
  const engineBestUci = leadLine?.pvUci[0] || null;
  const engineBestEvalText = engineScoreText;

  const leadSideCpForTrap = leadLine
    ? scoreToSideCp(leadLine.scoreType, leadLine.scoreValue, trapSide)
    : null;
  const leadSideCpForMover = leadLine
    ? scoreToSideCp(leadLine.scoreType, leadLine.scoreValue, currentTurn)
    : null;

  const goalPick = isTrapSidesTurn
    ? pickTrapGoalEngineLine({
        fen,
        lines: engineLines,
        preset,
        toleranceCp,
        allowInaccuracy,
        orientation,
      })
    : null;

  // 1. Game over / Checkmate reached
  if (chess.isCheckmate()) {
    const trapWon = currentTurn !== trapSide;
    const { trapGoals, goalProgressPct } = evaluateTrapGoals({
      chess,
      preset,
      trapSide,
      targetStatus,
      stepIndex,
      triggerPly,
      sprung: trapWon,
      leadSideCpForTrap,
      deltaCpFromBest: 0,
      engineWinLoss: 0,
      toleranceCp,
      allowInaccuracy,
      lang,
    });
    return {
      condition: 'complete',
      conditionLabel: trapWon
        ? en
          ? 'Checkmate! Trap Complete'
          : 'Skakmat! Jebakan Berhasil'
        : en
        ? 'Game Over'
        : 'Permainan Selesai',
      conditionSummary: trapWon
        ? en
          ? `The ${preset.name} delivered checkmate!`
          : `${preset.name} berhasil menuntaskan skakmat!`
        : en
        ? 'Checkmate on the board.'
        : 'Posisi skakmat di papan.',
      gpsSteps: [],
      gpsSource: 'trap-line',
      engineScoreText: '#',
      trapMoveEvalText: null,
      deltaCpFromBest: null,
      engineWinLoss: null,
      engineQualityTag: trapWon ? 'best' : 'waiting',
      soundness: trapWon ? 'winning' : 'waiting',
      soundnessLabel: trapWon ? (en ? 'Winning!' : 'Menang Mutlak!') : '#',
      allowInaccuracyActive: allowInaccuracy,
      trapGoals,
      goalProgressPct,
      goalAlignedMultipv: null,
      goalAlignedReasonId: null,
      goalAlignedReasonEn: null,
      engineBestSan: null,
      engineBestUci: null,
      engineBestEvalText: '#',
      expectedBaitSan: null,
      recommendedPlayUci: null,
      recommendedPlaySan: null,
    };
  }

  // 2. Trap Sprung! Either we passed the opponent's blunder ply OR Stockfish sees >= +220 cp / mate for trapSide
  const engineSeesTrapPayoff =
    leadSideCpForTrap !== null &&
    leadSideCpForTrap >= 220 &&
    (currentPly >= 4 || targetStatus === 'on-track');
  const lineReachedPayoff =
    targetStatus === 'on-track' && stepIndex >= triggerPly && isTrapSidesTurn;

  if (lineReachedPayoff || (engineSeesTrapPayoff && isTrapSidesTurn)) {
    const activeStrikeLine = goalPick?.line || leadLine;
    const engineSteps = activeStrikeLine
      ? buildStepsFromEngineLine(fen, activeStrikeLine, trapSide, 16)
      : [];
    const trapSteps =
      targetStatus === 'on-track'
        ? buildStepsFromSan(fen, preset.moves.slice(stepIndex), trapSide, 0, 16)
        : [];
    const engineReachesMate = engineSteps.some((s) => s.san.endsWith('#'));
    const useEngineSteps =
      engineSteps.length > 0 &&
      (targetStatus !== 'on-track' ||
        trapSteps.length === 0 ||
        engineReachesMate ||
        (engineSteps.length >= trapSteps.length && engineSteps[0]?.uci === trapSteps[0]?.uci));
    const gpsSteps = useEngineSteps ? engineSteps : trapSteps;
    const firstStep = gpsSteps[0];

    const { trapGoals, goalProgressPct } = evaluateTrapGoals({
      chess,
      preset,
      trapSide,
      targetStatus,
      stepIndex,
      triggerPly,
      sprung: true,
      leadSideCpForTrap,
      deltaCpFromBest: 0,
      engineWinLoss: 0,
      toleranceCp,
      allowInaccuracy,
      lang,
    });

    return {
      condition: 'sprung',
      conditionLabel: en ? 'Trap Sprung! Strike Now' : 'Jebakan Terkena! Eksekusi!',
      conditionSummary:
        engineSteps.length > 0 && engineScoreText
          ? en
            ? `Trap Goal unlocked! Stockfish confirms ${engineScoreText} — follow the Trap strike line.`
            : `Goal Trap terpicu! Stockfish mengonfirmasi ${engineScoreText} — ikuti jalur eksekusi Trap.`
          : en
          ? 'Opponent took the bait! Execute the trap payoff sequence now.'
          : 'Lawan memakan umpan! Segera eksekusi kombinasi jebakan.',
      primaryMove: firstStep
        ? {
            from: firstStep.from,
            to: firstStep.to,
            uci: firstStep.uci,
            san: firstStep.san,
            label: 'Trap!',
            color: '#f5b027',
            dashed: false,
          }
        : undefined,
      gpsSteps,
      gpsSource: useEngineSteps ? 'engine-punish' : 'trap-line',
      engineScoreText,
      trapMoveEvalText: engineScoreText,
      deltaCpFromBest: 0,
      engineWinLoss: 0,
      engineQualityTag: 'best',
      soundness: 'winning',
      soundnessLabel: en ? 'Winning Payoff' : 'Menang Mutlak',
      allowInaccuracyActive: allowInaccuracy,
      trapGoals,
      goalProgressPct,
      goalAlignedMultipv: goalPick?.line.multipv ?? null,
      goalAlignedReasonId: goalPick?.reasonId ?? null,
      goalAlignedReasonEn: goalPick?.reasonEn ?? null,
      engineBestSan,
      engineBestUci,
      engineBestEvalText,
      expectedBaitSan: null,
      recommendedPlayUci: firstStep?.uci || null,
      recommendedPlaySan: firstStep?.san || null,
    };
  }

  // 3. On-Track inside the Trap sequence
  if (targetStatus === 'on-track' && nextMove) {
    const remainingMoves = preset.moves.slice(stepIndex);
    const triggerOffset = Math.max(0, triggerPly - stepIndex - 1);
    const gpsSteps = buildStepsFromSan(fen, remainingMoves, trapSide, triggerOffset, 16);

    const multipvHit = engineLines.find((l) => l.pvUci[0] === nextMove.uci);
    const targetEval: BookMoveEval | undefined = multipvHit
      ? {
          uci: nextMove.uci,
          scoreType: multipvHit.scoreType,
          scoreValue: multipvHit.scoreValue,
          depth: multipvHit.depth,
          source: 'multipv',
        }
      : bookMoveEvals[nextMove.uci];

    const trapMoveEvalText = targetEval
      ? formatScoreForDisplay(targetEval.scoreType, targetEval.scoreValue)
      : null;

    let deltaCpFromBest: number | null = null;
    let engineWinLoss: number | null = null;
    if (targetEval && leadLine && leadSideCpForMover !== null) {
      const targetCp = scoreToSideCp(targetEval.scoreType, targetEval.scoreValue, currentTurn);
      deltaCpFromBest = targetCp - leadSideCpForMover;
      engineWinLoss = computeWinLossFromBest(leadLine, targetEval, currentTurn);
    }

    const { trapGoals, goalProgressPct } = evaluateTrapGoals({
      chess,
      preset,
      trapSide,
      targetStatus,
      stepIndex,
      triggerPly,
      sprung: false,
      leadSideCpForTrap,
      deltaCpFromBest,
      engineWinLoss,
      toleranceCp,
      allowInaccuracy,
      lang,
    });

    if (isTrapSidesTurn) {
      let engineQualityTag: TrapAnalysisResult['engineQualityTag'] = 'waiting';
      let soundness: TrapAnalysisResult['soundness'] = 'waiting';
      let soundnessLabel = en ? 'Checking Stockfish…' : 'Menilai Stockfish…';
      let primaryColor = '#e0a838';
      let dashed = false;

      const effectiveTol = allowInaccuracy ? Math.max(toleranceCp, 135) : toleranceCp;

      if (deltaCpFromBest !== null) {
        const absDelta = Math.abs(deltaCpFromBest);
        const isSolid = deltaCpFromBest >= -45 || (engineWinLoss !== null && engineWinLoss <= 6.2);
        const isToleratedInaccuracy =
          allowInaccuracy && ((engineWinLoss !== null && engineWinLoss <= 11.5) || absDelta <= effectiveTol);

        if (isSolid) {
          engineQualityTag = deltaCpFromBest >= -15 ? 'best' : 'good';
          soundness = 'sound';
          soundnessLabel = en ? 'Sound per Stockfish' : 'Solid di Engine';
        } else if (isToleratedInaccuracy) {
          engineQualityTag = 'inaccuracy';
          soundness = 'speculative';
          soundnessLabel = en
            ? `?! Inaccuracy OK (${formatCpDelta(deltaCpFromBest)})`
            : `?! Inakurasi OK (${formatCpDelta(deltaCpFromBest)})`;
          // Keep solid gold Vision arrow so focus remains squarely on the Trap Goal!
          primaryColor = '#e0a838';
          dashed = false;
        } else if (absDelta <= toleranceCp) {
          engineQualityTag = 'mistake';
          soundness = 'speculative';
          soundnessLabel = en
            ? `Goal Focus (${formatCpDelta(deltaCpFromBest)})`
            : `Fokus Goal (${formatCpDelta(deltaCpFromBest)})`;
          primaryColor = '#e0a838';
          dashed = false;
        } else {
          engineQualityTag = 'mistake';
          soundness = 'risky';
          soundnessLabel = en
            ? `Beyond Tolerance (${formatCpDelta(deltaCpFromBest)})`
            : `Lewati Toleransi (${formatCpDelta(deltaCpFromBest)})`;
          primaryColor = '#e07a38';
          dashed = true;
        }
      }

      const payoffText = en ? preset.trapPayoffEn || preset.name : preset.trapPayoffId || preset.name;
      const summary =
        engineQualityTag === 'inaccuracy' && deltaCpFromBest !== null
          ? en
            ? `Play ${nextMove.san} (${formatCpDelta(deltaCpFromBest)}, ?! inaccuracy allowed) to pursue Goal: ${payoffText}.`
            : `Mainkan ${nextMove.san} (${formatCpDelta(deltaCpFromBest)}, inakurasi ?! diizinkan) demi Goal Trap: ${payoffText}.`
          : soundness === 'risky' && deltaCpFromBest !== null && engineBestSan
          ? en
            ? `${nextMove.san} exceeds tolerance (${formatCpDelta(deltaCpFromBest)}). Engine prefers ${engineBestSan}.`
            : `Langkah ${nextMove.san} melewati toleransi (${formatCpDelta(deltaCpFromBest)}). Engine sarankan ${engineBestSan}.`
          : en
          ? `Play ${nextMove.san} to steer toward Goal: ${payoffText}.`
          : `Mainkan ${nextMove.san} untuk mengarahkan ke Goal: ${payoffText}.`;

      return {
        condition: 'setup',
        conditionLabel:
          engineQualityTag === 'inaccuracy'
            ? en
              ? 'Goal-Focused Trap Setup (?!)'
              : 'Persiapan Goal Trap (?!)'
            : en
            ? 'Setting the Trap'
            : 'Menyiapkan Jebakan',
        conditionSummary: summary,
        primaryMove: {
          from: nextMove.from,
          to: nextMove.to,
          uci: nextMove.uci,
          san: nextMove.san,
          label: 'Trap',
          color: '#e0a838',
          dashed,
        },
        gpsSteps,
        gpsSource: 'trap-line',
        engineScoreText,
        trapMoveEvalText,
        deltaCpFromBest,
        engineWinLoss,
        engineQualityTag,
        soundness,
        soundnessLabel,
        allowInaccuracyActive: allowInaccuracy,
        trapGoals,
        goalProgressPct,
        goalAlignedMultipv: goalPick?.line.multipv ?? null,
        goalAlignedReasonId: goalPick?.reasonId ?? null,
        goalAlignedReasonEn: goalPick?.reasonEn ?? null,
        engineBestSan,
        engineBestUci,
        engineBestEvalText,
        expectedBaitSan: null,
        recommendedPlayUci: nextMove.uci,
        recommendedPlaySan: nextMove.san,
      };
    }

    // Opponent's turn inside the trap -> Bait Turn!
    const isFinalBaitMove = stepIndex === triggerPly - 1 || stepIndex === triggerPly;
    return {
      condition: 'bait-turn',
      conditionLabel: isFinalBaitMove
        ? en
          ? 'Bait Set — Waiting Opponent Blunder'
          : 'Umpan Terpasang — Tunggu Lawan Terpancing'
        : en
        ? 'Opponent Turn (Trap Line)'
        : 'Giliran Lawan (Jalur Jebakan)',
      conditionSummary:
        engineBestSan && engineBestSan !== nextMove.san
          ? en
            ? `Goal awaits ${nextMove.san}, while Stockfish #1 defense is ${engineBestSan} (${engineScoreText || '...'}).`
            : `Goal Trap menanti ${nextMove.san}, sedangkan pertahanan #1 Stockfish adalah ${engineBestSan} (${engineScoreText || '...'}).`
          : en
          ? `Watching for opponent’s ${nextMove.san} along the trap line.`
          : `Memantau balasan lawan ${nextMove.san} pada jalur jebakan.`,
      primaryMove: {
        from: nextMove.from,
        to: nextMove.to,
        uci: nextMove.uci,
        san: nextMove.san,
        label: en ? 'Bait' : 'Umpan',
        color: '#d98a36',
        dashed: true,
      },
      gpsSteps,
      gpsSource: 'trap-line',
      engineScoreText,
      trapMoveEvalText,
      deltaCpFromBest,
      engineWinLoss,
      engineQualityTag: 'waiting',
      soundness: 'speculative',
      soundnessLabel: en ? 'Awaiting Reply' : 'Menunggu Balasan',
      allowInaccuracyActive: allowInaccuracy,
      trapGoals,
      goalProgressPct,
      goalAlignedMultipv: null,
      goalAlignedReasonId: null,
      goalAlignedReasonEn: null,
      engineBestSan,
      engineBestUci,
      engineBestEvalText,
      expectedBaitSan: nextMove.san,
      recommendedPlayUci: null,
      recommendedPlaySan: null,
    };
  }

  // 4. Trap Complete OR Opponent Dodged -> Goal-Focused Adaptive Engine Trap Plan keeps Vision ON!
  const activeEngineLine = goalPick?.line || leadLine;
  const gpsSteps = activeEngineLine
    ? buildStepsFromEngineLine(fen, activeEngineLine, trapSide, 16)
    : [];
  const firstStep = gpsSteps[0];

  let dodgedDelta: number | null = 0;
  let dodgedWinLoss: number | null = 0;
  if (activeEngineLine && leadLine && leadSideCpForMover !== null) {
    const pickCp = scoreToSideCp(activeEngineLine.scoreType, activeEngineLine.scoreValue, currentTurn);
    dodgedDelta = pickCp - leadSideCpForMover;
    dodgedWinLoss = computeWinLossFromBest(
      leadLine,
      {
        uci: activeEngineLine.pvUci[0] || '',
        scoreType: activeEngineLine.scoreType,
        scoreValue: activeEngineLine.scoreValue,
        depth: activeEngineLine.depth,
        source: 'multipv',
      },
      currentTurn
    );
  }

  const { trapGoals, goalProgressPct } = evaluateTrapGoals({
    chess,
    preset,
    trapSide,
    targetStatus,
    stepIndex,
    triggerPly,
    sprung: false,
    leadSideCpForTrap,
    deltaCpFromBest: dodgedDelta,
    engineWinLoss: dodgedWinLoss,
    toleranceCp,
    allowInaccuracy,
    lang,
  });

  const isComplete = targetStatus === 'complete';
  const isWinning = leadSideCpForTrap !== null && leadSideCpForTrap >= 150;
  const goalReasonText = goalPick ? (en ? goalPick.reasonEn : goalPick.reasonId) : null;
  const pickedGoalInaccuracy = Boolean(dodgedDelta !== null && dodgedDelta < -45);

  return {
    condition: isComplete ? 'complete' : 'dodged',
    conditionLabel: isComplete
      ? en
        ? 'Trap Complete — Engine Conversion'
        : 'Jebakan Selesai — Konversi Engine'
      : pickedGoalInaccuracy
      ? en
        ? 'Trap Focus Active (?! Inaccuracy OK)'
        : 'Trap Fokus Goal Aktif (?! Inakurasi OK)'
      : en
      ? 'Opponent Dodged — Trap Plan Active'
      : 'Lawan Menghindar — Rencana Trap Aktif',
    conditionSummary: isComplete
      ? en
        ? `Trap sequence finished (${engineScoreText || 'analyzing'}). Follow Stockfish trap plan to convert.`
        : `Urutan jebakan selesai (${engineScoreText || 'menganalisis'}). Ikuti rencana Trap engine untuk menuntaskan.`
      : firstStep
      ? en
        ? `Opponent dodged. Trap plan picks ${firstStep.san}${goalReasonText ? ` (${goalReasonText})` : ''} (${engineScoreText || '...'}).`
        : `Lawan menghindar. Rencana Trap memilih ${firstStep.san}${goalReasonText ? ` (${goalReasonText})` : ''} (${engineScoreText || '...'}).`
      : en
      ? 'Opponent avoided the trap. Waiting for Stockfish Trap line…'
      : 'Lawan menghindari jebakan. Menunggu jalur Trap dari Stockfish…',
    primaryMove: firstStep
      ? {
          from: firstStep.from,
          to: firstStep.to,
          uci: firstStep.uci,
          san: firstStep.san,
          label: 'Trap',
          color: isWinning ? '#f5b027' : '#e0a838',
          dashed: !isWinning && !pickedGoalInaccuracy,
        }
      : undefined,
    gpsSteps,
    gpsSource: isWinning ? 'engine-punish' : 'engine-recovery',
    engineScoreText,
    trapMoveEvalText: engineScoreText,
    deltaCpFromBest: dodgedDelta,
    engineWinLoss: dodgedWinLoss,
    engineQualityTag: !leadLine ? 'waiting' : pickedGoalInaccuracy ? 'inaccuracy' : 'best',
    soundness: !leadLine ? 'waiting' : isWinning ? 'winning' : pickedGoalInaccuracy ? 'speculative' : 'sound',
    soundnessLabel: !leadLine
      ? en
        ? 'Analyzing…'
        : 'Menganalisis…'
      : isWinning
      ? en
        ? 'Winning Advantage'
        : 'Keunggulan Menang'
      : pickedGoalInaccuracy
      ? en
        ? `?! Goal Inaccuracy (${formatCpDelta(dodgedDelta!)})`
        : `?! Inakurasi Goal (${formatCpDelta(dodgedDelta!)})`
      : en
      ? 'Goal-Aligned Trap Plan'
      : 'Rencana Fokus Goal Trap',
    allowInaccuracyActive: allowInaccuracy,
    trapGoals,
    goalProgressPct,
    goalAlignedMultipv: goalPick?.line.multipv ?? null,
    goalAlignedReasonId: goalPick?.reasonId ?? null,
    goalAlignedReasonEn: goalPick?.reasonEn ?? null,
    engineBestSan,
    engineBestUci,
    engineBestEvalText,
    expectedBaitSan: null,
    recommendedPlayUci: isTrapSidesTurn && firstStep ? firstStep.uci : null,
    recommendedPlaySan: isTrapSidesTurn && firstStep ? firstStep.san : null,
  };
}

interface IndexedTrapStep {
  stepIndex: number;
  nextMove?: {
    from: string;
    to: string;
    uci: string;
    san: string;
    moveNumberLabel: string;
  };
}

interface IndexedTrapEntry {
  preset: OpeningPreset;
  triggerPly: number;
  stepMap: Map<string, IndexedTrapStep>;
  baitFenKey: string | null;
  baitMoveSan: string | null;
  baitIsCapture: boolean;
  baitIsBookMove: boolean;
}

let cachedTrapIndex: IndexedTrapEntry[] | null = null;

function getTrapIndex(): IndexedTrapEntry[] {
  if (cachedTrapIndex) return cachedTrapIndex;
  const traps = OPENING_PRESETS.filter((p) => p.isTrap);
  cachedTrapIndex = traps.map((preset) => {
    const replay = new Chess();
    const stepMap = new Map<string, IndexedTrapStep>();
    const triggerPly = preset.trapTriggerPly ?? Math.max(2, preset.moves.length - 2);
    let baitFenKey: string | null = null;
    let baitMoveSan: string | null = null;
    let baitIsCapture = false;
    let baitIsBookMove = false;

    for (let i = 0; i < preset.moves.length; i++) {
      const preMoveFen = replay.fen();
      const fenKey = normalizeFenKey(preMoveFen);
      let mv;
      try {
        mv = replay.move(preset.moves[i]);
      } catch {
        break;
      }
      if (!mv) break;
      const moveNumberLabel = `${Math.floor(i / 2) + 1}.${i % 2 === 0 ? '' : '..'}`;
      if (!stepMap.has(fenKey)) {
        stepMap.set(fenKey, {
          stepIndex: i,
          nextMove: {
            from: mv.from,
            to: mv.to,
            uci: mv.from + mv.to + (mv.promotion || ''),
            san: mv.san,
            moveNumberLabel,
          },
        });
      }
      // The opponent's bait move is right before triggerPly (step index === triggerPly - 1)
      if (i === triggerPly - 1) {
        baitFenKey = fenKey;
        baitMoveSan = mv.san;
        baitIsCapture = Boolean(mv.captured);
        const uci = mv.from + mv.to + (mv.promotion || '');
        baitIsBookMove = lookupOpeningBook(preMoveFen).candidates.some((c) => c.uci === uci);
      }
    }

    const finalKey = normalizeFenKey(replay.fen());
    if (!stepMap.has(finalKey)) {
      stepMap.set(finalKey, { stepIndex: preset.moves.length });
    }

    return {
      preset,
      triggerPly,
      stepMap,
      baitFenKey,
      baitMoveSan,
      baitIsCapture,
      baitIsBookMove,
    };
  });
  return cachedTrapIndex;
}

/** Fast lookup of trap move UCIs at the current FEN so Stockfish searchmoves validates them */
export function getMatchedTrapCandidateUcis(
  fen: string,
  orientation: 'white' | 'black'
): string[] {
  const key = normalizeFenKey(fen);
  const currentTurn = (fen.split(' ')[1] || 'w') as 'w' | 'b';
  const myTurn = currentTurn === (orientation === 'white' ? 'w' : 'b');
  if (!myTurn) return [];

  const ucis: string[] = [];
  for (const entry of getTrapIndex()) {
    if (entry.preset.side !== 'both' && entry.preset.side !== orientation) continue;
    const match = entry.stepMap.get(key);
    if (match?.nextMove?.uci) {
      ucis.push(match.nextMove.uci);
    }
  }
  return Array.from(new Set(ucis));
}

/**
 * Automatically scans the entire Trap Library against the current position (transposition-safe)
 * and uses Stockfish evaluation + bait plausibility to score execution likelihood.
 */
export function scanTrapLibrary(params: {
  fen: string;
  currentPly: number;
  orientation: 'white' | 'black';
  engineLines: EngineLine[];
  bookMoveEvals: Record<string, BookMoveEval>;
  toleranceCp: number;
  allowInaccuracy: boolean;
  lang: AppLanguage;
}): TrapRadarResult {
  const {
    fen,
    currentPly,
    orientation,
    engineLines,
    bookMoveEvals,
    toleranceCp,
    allowInaccuracy,
    lang,
  } = params;
  const en = lang === 'en';
  const key = normalizeFenKey(fen);
  const candidates: TrapRadarCandidate[] = [];
  const candidateUcis: string[] = [];

  let boardOver = false;
  try {
    boardOver = new Chess(fen).isGameOver();
  } catch {
    boardOver = false;
  }

  for (const entry of getTrapIndex()) {
    if (entry.preset.side !== 'both' && entry.preset.side !== orientation) continue;
    const match = entry.stepMap.get(key);
    if (!match) continue;
    const isCompleteStep = !match.nextMove;
    if (isCompleteStep && boardOver) continue;

    if (match.nextMove?.uci) {
      candidateUcis.push(match.nextMove.uci);
    }

    const analysis = analyzeActiveTrap({
      preset: entry.preset,
      fen,
      currentPly,
      targetStatus: isCompleteStep ? 'complete' : 'on-track',
      stepIndex: match.stepIndex,
      nextMove: match.nextMove,
      engineLines,
      bookMoveEvals,
      toleranceCp,
      allowInaccuracy,
      orientation,
      lang,
    });

    if (isCompleteStep && !analysis.primaryMove && analysis.gpsSteps.length === 0) {
      continue;
    }

    const pliesToTrigger = Math.max(0, entry.triggerPly - match.stepIndex);
    let likelihoodPct = 42;
    let likelihoodTier: TrapLikelihoodTier = 'medium';

    if (analysis.condition === 'sprung') {
      likelihoodPct = 98;
      likelihoodTier = 'ready';
    } else {
      // Proximity bonus: closer to the bait trigger => much higher probability of reaching it
      const proximityScore = Math.max(0, 32 - pliesToTrigger * 4);

      // Engine safety / soundness bonus
      let soundnessScore = 8;
      if (analysis.soundness === 'winning') soundnessScore = 30;
      else if (analysis.soundness === 'sound') soundnessScore = 24;
      else if (analysis.soundness === 'speculative') soundnessScore = 13;
      else if (analysis.soundness === 'risky') soundnessScore = -14;

      // Bait attractiveness: captures ("free" pawn/piece) or book-plausible moves tempt opponents more
      let baitBonus = 4;
      if (entry.baitIsCapture) baitBonus += 12;
      if (entry.baitIsBookMove) baitBonus += 10;
      if (analysis.condition === 'bait-turn') {
        const expectedInTopLines = engineLines.some(
          (l) => l.pvSan[0] === entry.baitMoveSan && l.multipv <= 3
        );
        if (expectedInTopLines) baitBonus += 16;
      }

      // Beginner traps succeed more frequently against human opponents than obscure 16-ply lines
      const levelBonus =
        entry.preset.trapLevel === 1 ? 8 : entry.preset.trapLevel === 2 ? 4 : 0;

      likelihoodPct = Math.max(
        18,
        Math.min(95, Math.round(22 + proximityScore + soundnessScore + baitBonus + levelBonus))
      );

      if (likelihoodPct >= 72) likelihoodTier = 'high';
      else if (likelihoodPct >= 48) likelihoodTier = 'medium';
      else likelihoodTier = 'low';
    }

    const likelihoodLabel =
      likelihoodTier === 'ready'
        ? en
          ? 'Ready to Strike'
          : 'Siap Eksekusi'
        : likelihoodTier === 'high'
        ? en
          ? 'High Chance'
          : 'Peluang Tinggi'
        : likelihoodTier === 'medium'
        ? en
          ? 'Moderate'
          : 'Peluang Sedang'
        : en
        ? 'Speculative'
        : 'Spekulatif';

    const baitHint = entry.baitMoveSan
      ? en
        ? `Bait: ${entry.baitMoveSan}`
        : `Umpan: ${entry.baitMoveSan}`
      : null;

    candidates.push({
      preset: entry.preset,
      stepIndex: match.stepIndex,
      totalSteps: entry.preset.moves.length,
      triggerPly: entry.triggerPly,
      pliesToTrigger,
      nextMove: match.nextMove,
      likelihoodPct,
      likelihoodTier,
      likelihoodLabel,
      baitHint,
      analysis,
    });
  }

  // Sort: Sprung first, then highest likelihoodPct, then closest to trigger, then higher soundness
  candidates.sort((a, b) => {
    if (a.analysis.condition === 'sprung' && b.analysis.condition !== 'sprung') return -1;
    if (b.analysis.condition === 'sprung' && a.analysis.condition !== 'sprung') return 1;
    if (b.likelihoodPct !== a.likelihoodPct) return b.likelihoodPct - a.likelihoodPct;
    return a.pliesToTrigger - b.pliesToTrigger;
  });

  return {
    candidates,
    bestCandidate: candidates[0] || null,
    candidateUcis: Array.from(new Set(candidateUcis)),
  };
}
