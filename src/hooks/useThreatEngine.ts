import { useEffect, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import type { EngineLine, ThreatInfo, ThreatKind, ThreatSeverity } from '../types/chess';
import { evalToWinPercent } from '../utils/moveClassification';
import type { AppLanguage } from '../utils/i18n';

interface UseThreatEngineOptions {
  fen: string;
  enabled: boolean;
  /** Main engine top line (White perspective) to compute exact threat swing */
  mainEvalLine: EngineLine | null;
  lang?: AppLanguage;
}

const PIECE_VALUE: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const PIECE_NAMES: Record<AppLanguage, Record<string, string>> = {
  en: {
    p: 'Pawn',
    n: 'Knight',
    b: 'Bishop',
    r: 'Rook',
    q: 'Queen',
    k: 'King',
  },
  id: {
    p: 'Pion',
    n: 'Kuda',
    b: 'Gajah',
    r: 'Benteng',
    q: 'Menteri',
    k: 'Raja',
  },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export const THREAT_COLORS: Record<ThreatSeverity, string> = {
  mate: '#ff1a96',
  critical: '#e01b84',
  tactical: '#c72c82',
  positional: '#a8477f',
};

export const THREAT_LABELS_I18N: Record<AppLanguage, Record<ThreatSeverity, string>> = {
  en: {
    mate: 'Mate Threat',
    critical: 'Critical',
    tactical: 'Tactical',
    positional: 'Positional',
  },
  id: {
    mate: 'Ancaman Mat',
    critical: 'Kritis',
    tactical: 'Taktis',
    positional: 'Posisional',
  },
};

export const THREAT_LABELS: Record<ThreatSeverity, string> = THREAT_LABELS_I18N.id;

function makeNullMoveFen(fen: string): string | null {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) return null;
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-'; // clear en passant after null move
  const flipped = parts.join(' ');
  try {
    // Validate legality with chess.js
    const test = new Chess(flipped);
    if (test.isGameOver()) return null;
    return flipped;
  } catch {
    return null;
  }
}

/** Find attacking pieces when side to move is currently in check */
function getDirectCheckThreat(chess: Chess, lang: AppLanguage): ThreatInfo | null {
  if (!chess.inCheck()) return null;
  const turn = chess.turn();
  const opp = turn === 'w' ? 'b' : 'w';
  const board = chess.board();
  let kingSq: string | null = null;

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (p && p.type === 'k' && p.color === turn) {
        kingSq = FILES[f] + (8 - r);
        break;
      }
    }
    if (kingSq) break;
  }
  if (!kingSq) return null;

  const attackers = chess.attackers(kingSq as Square, opp);
  if (attackers.length === 0) return null;

  const primary = attackers[0];
  const attackerPiece = chess.get(primary as Square);
  const attackerName = attackerPiece
    ? PIECE_NAMES[lang][attackerPiece.type]
    : lang === 'en'
    ? 'Piece'
    : 'Buah';

  return {
    uci: `${primary}${kingSq}`,
    san: `${attackerPiece?.type === 'p' ? '' : attackerPiece?.type.toUpperCase() || ''}x${kingSq}`,
    from: primary,
    to: kingSq,
    severity: 'mate',
    severityLabel: lang === 'en' ? 'Check!' : 'Skak!',
    color: THREAT_COLORS.mate,
    threatKind: 'tactical',
    description:
      attackers.length > 1
        ? lang === 'en'
          ? `Double check attacking King on ${kingSq}`
          : `Skak ganda menyerang Raja di ${kingSq}`
        : lang === 'en'
        ? `${attackerName} on ${primary} attacks King on ${kingSq}`
        : `${attackerName} di ${primary} menyerang Raja di ${kingSq}`,
    extraArrows: attackers.slice(1).map((sq) => ({ from: sq, to: kingSq! })),
  };
}

function classifyThreat(
  nullFen: string,
  uci: string,
  threatScoreType: 'cp' | 'mate',
  threatScoreRaw: number,
  mainEvalLine: EngineLine | null,
  originalTurn: 'w' | 'b',
  lang: AppLanguage
): ThreatInfo | null {
  if (!uci || uci.length < 4) return null;

  let chess: Chess;
  let moveObj;
  try {
    chess = new Chess(nullFen);
    moveObj = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length === 5 ? uci[4] : undefined,
    });
  } catch {
    return null;
  }
  if (!moveObj) return null;

  // threatScoreRaw is from the opponent's perspective (who is moving in nullFen)
  const threateningSideIsWhite = originalTurn === 'b';
  const threatWinAfter =
    threatScoreType === 'mate'
      ? threatScoreRaw > 0
        ? 100
        : 0
      : evalToWinPercent(threatScoreRaw, null) ?? 50;

  let baselineWinForOpponent: number | null = null;
  if (mainEvalLine) {
    const whiteWinNow = evalToWinPercent(
      mainEvalLine.scoreType === 'cp' ? mainEvalLine.scoreValue : null,
      mainEvalLine.scoreType === 'mate' ? mainEvalLine.scoreValue : null
    );
    if (whiteWinNow !== null) {
      baselineWinForOpponent = threateningSideIsWhite ? whiteWinNow : 100 - whiteWinNow;
    }
  }

  const winGain =
    baselineWinForOpponent !== null
      ? Math.max(0, threatWinAfter - baselineWinForOpponent)
      : Math.max(0, threatWinAfter - 50);

  // Check whether a captured target piece was undefended prior to the threat move
  let isUndefendedCapture = false;
  if (moveObj.captured) {
    const isEnPassant = moveObj.flags.includes('e');
    const victimSq = (isEnPassant ? `${moveObj.to[0]}${moveObj.from[1]}` : moveObj.to) as Square;
    chess.undo();
    isUndefendedCapture = chess.attackers(victimSq, originalTurn).length === 0;
    chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length === 5 ? uci[4] : undefined,
    });
  }

  const capturedVal = moveObj.captured ? PIECE_VALUE[moveObj.captured] || 0 : 0;
  const isMateThreat = threatScoreType === 'mate' && threatScoreRaw > 0;
  const givesCheck = chess.inCheck();

  let severity: ThreatSeverity = 'positional';
  if (isMateThreat || chess.isCheckmate()) {
    severity = 'mate';
  } else if (capturedVal >= 5 || winGain >= 18 || (threatScoreType === 'cp' && threatScoreRaw >= 350 && capturedVal >= 3)) {
    severity = 'critical';
  } else if (capturedVal >= 3 || givesCheck || winGain >= 7 || (capturedVal >= 1 && winGain >= 4)) {
    severity = 'tactical';
  }

  // Only show genuinely meaningful threats (avoid noise when position is totally quiet unless it's a capture/check/mate)
  if (severity === 'positional' && winGain < 2.5 && !moveObj.captured && !givesCheck) {
    return null;
  }

  let threatKind: ThreatKind | undefined;
  if (isMateThreat || chess.isCheckmate()) {
    threatKind = 'mate';
  } else if (isUndefendedCapture) {
    threatKind = 'undefended';
  } else if (severity === 'critical' || severity === 'tactical') {
    threatKind = 'tactical';
  } else {
    threatKind = 'space';
  }

  let description =
    lang === 'en' ? `Maneuver threat ${moveObj.san}` : `Ancaman manuver ${moveObj.san}`;
  if (chess.isCheckmate()) {
    description =
      lang === 'en'
        ? `Immediate checkmate threat (${moveObj.san})`
        : `Ancaman skakmat langsung (${moveObj.san})`;
  } else if (isMateThreat) {
    const mateSteps = Math.abs(threatScoreRaw);
    description =
      lang === 'en'
        ? `Checkmate threat in ${mateSteps} (${moveObj.san})`
        : `Ancaman skakmat dalam ${mateSteps} langkah (${moveObj.san})`;
  } else if (moveObj.captured) {
    const targetName =
      PIECE_NAMES[lang][moveObj.captured] || (lang === 'en' ? 'Piece' : 'Buah');
    description = isUndefendedCapture
      ? lang === 'en'
        ? `Threatens undefended ${targetName} on ${moveObj.to} (${moveObj.san})`
        : `Mengancam ${targetName} tak terjaga di ${moveObj.to} (${moveObj.san})`
      : lang === 'en'
      ? `Threatens to capture ${targetName} on ${moveObj.to} (${moveObj.san})`
      : `Mengancam makan ${targetName} di ${moveObj.to} (${moveObj.san})`;
  } else if (givesCheck) {
    description =
      lang === 'en'
        ? `Check threat against the king (${moveObj.san})`
        : `Ancaman skak ke raja (${moveObj.san})`;
  } else if (severity === 'critical') {
    description =
      lang === 'en'
        ? `Severe tactical threat (${moveObj.san})`
        : `Ancaman taktis berat (${moveObj.san})`;
  } else if (severity === 'tactical') {
    description =
      lang === 'en'
        ? `Tactical threat (${moveObj.san})`
        : `Ancaman taktis (${moveObj.san})`;
  } else {
    description =
      lang === 'en'
        ? `Space control threat (${moveObj.san})`
        : `Ancaman penguasaan ruang (${moveObj.san})`;
  }

  return {
    uci,
    san: moveObj.san,
    from: moveObj.from,
    to: moveObj.to,
    severity,
    severityLabel: THREAT_LABELS_I18N[lang][severity],
    color: THREAT_COLORS[severity],
    threatKind,
    description,
    mateIn: isMateThreat ? Math.abs(threatScoreRaw) : undefined,
    scoreCp: threatScoreType === 'cp' ? threatScoreRaw : undefined,
  };
}

/**
 * Lightweight secondary Stockfish WASM worker that calculates real opponent threats
 * via null-move analysis (same principle as Lichess & Chessis Threat Arrow).
 */
export function useThreatEngine({
  fen,
  enabled,
  mainEvalLine,
  lang = 'en',
}: UseThreatEngineOptions): { threat: ThreatInfo | null; loading: boolean } {
  const workerRef = useRef<Worker | null>(null);
  const readyRef = useRef<boolean>(false);
  const activeNullFenRef = useRef<string | null>(null);
  const originalFenRef = useRef<string>(fen);
  const mainEvalRef = useRef<EngineLine | null>(mainEvalLine);
  const langRef = useRef<AppLanguage>(lang);
  const bestCandidateRef = useRef<{
    uci: string;
    scoreType: 'cp' | 'mate';
    scoreRaw: number;
    depth: number;
  } | null>(null);

  const [threat, setThreat] = useState<ThreatInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    mainEvalRef.current = mainEvalLine;
  }, [mainEvalLine]);

  useEffect(() => {
    langRef.current = lang;
    if (!enabled) return;
    try {
      const chess = new Chess(originalFenRef.current);
      if (chess.isGameOver()) return;
      if (chess.inCheck()) {
        setThreat(getDirectCheckThreat(chess, lang));
        return;
      }
      const cand = bestCandidateRef.current;
      const nullFen = activeNullFenRef.current;
      if (cand && nullFen) {
        const origTurn = (originalFenRef.current.split(' ')[1] || 'w') as 'w' | 'b';
        setThreat(
          classifyThreat(
            nullFen,
            cand.uci,
            cand.scoreType,
            cand.scoreRaw,
            mainEvalRef.current,
            origTurn,
            lang
          )
        );
      }
    } catch {
      // ignore invalid fen
    }
  }, [lang, enabled]);

  // Boot lightweight threat worker only when enabled
  useEffect(() => {
    if (!enabled) {
      if (workerRef.current) {
        workerRef.current.postMessage('quit');
        workerRef.current.terminate();
        workerRef.current = null;
      }
      readyRef.current = false;
      setThreat(null);
      setLoading(false);
      return;
    }

    const worker = new Worker('/stockfish/stockfish-19-lite-single.js');
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent) => {
      const msg = typeof event.data === 'string' ? event.data : String(event.data || '');

      if (msg === 'uciok') {
        worker.postMessage('setoption name Hash value 16');
        worker.postMessage('setoption name MultiPV value 1');
        worker.postMessage('isready');
        return;
      }

      if (msg === 'readyok') {
        readyRef.current = true;
        if (activeNullFenRef.current) {
          bestCandidateRef.current = null;
          worker.postMessage(`position fen ${activeNullFenRef.current}`);
          worker.postMessage('go depth 10');
        }
        return;
      }

      if (msg.startsWith('info ') && msg.includes(' pv ') && activeNullFenRef.current) {
        const depthMatch = msg.match(/\bdepth (\d+)/);
        const cpMatch = msg.match(/\bscore cp (-?\d+)/);
        const mateMatch = msg.match(/\bscore mate (-?\d+)/);
        const pvMatch = msg.match(/\bpv (\S+)/);
        if (!depthMatch || !pvMatch || (!cpMatch && !mateMatch)) return;

        const depth = parseInt(depthMatch[1], 10);
        const scoreType: 'cp' | 'mate' = mateMatch ? 'mate' : 'cp';
        const scoreRaw = mateMatch ? parseInt(mateMatch[1], 10) : parseInt(cpMatch![1], 10);
        const uci = pvMatch[1];

        bestCandidateRef.current = { uci, scoreType, scoreRaw, depth };

        if (depth >= 7) {
          const origTurn = (originalFenRef.current.split(' ')[1] || 'w') as 'w' | 'b';
          const info = classifyThreat(
            activeNullFenRef.current,
            uci,
            scoreType,
            scoreRaw,
            mainEvalRef.current,
            origTurn,
            langRef.current
          );
          setThreat(info);
        }
        return;
      }

      if (msg.startsWith('bestmove ') && activeNullFenRef.current) {
        const bm = msg.split(/\s+/)[1];
        const cand = bestCandidateRef.current;
        if (cand && bm && bm !== '(none)') {
          bestCandidateRef.current = { ...cand, uci: bm };
          const origTurn = (originalFenRef.current.split(' ')[1] || 'w') as 'w' | 'b';
          const info = classifyThreat(
            activeNullFenRef.current,
            bm,
            cand.scoreType,
            cand.scoreRaw,
            mainEvalRef.current,
            origTurn,
            langRef.current
          );
          setThreat(info);
        }
        setLoading(false);
      }
    };

    worker.onerror = () => {
      readyRef.current = false;
      setLoading(false);
    };

    worker.postMessage('uci');

    return () => {
      worker.postMessage('quit');
      worker.terminate();
      workerRef.current = null;
      readyRef.current = false;
    };
  }, [enabled]);

  // Run fast null-move threat check whenever FEN changes
  useEffect(() => {
    originalFenRef.current = fen;
    bestCandidateRef.current = null;

    if (!enabled) {
      setThreat(null);
      setLoading(false);
      return;
    }

    let chess: Chess;
    try {
      chess = new Chess(fen);
    } catch {
      setThreat(null);
      setLoading(false);
      return;
    }

    if (chess.isGameOver()) {
      activeNullFenRef.current = null;
      setThreat(null);
      setLoading(false);
      return;
    }

    // Immediate direct-check attacker arrow(s) — zero latency!
    if (chess.inCheck()) {
      activeNullFenRef.current = null;
      if (workerRef.current && readyRef.current) {
        workerRef.current.postMessage('stop');
      }
      setThreat(getDirectCheckThreat(chess, langRef.current));
      setLoading(false);
      return;
    }

    const nullFen = makeNullMoveFen(fen);
    activeNullFenRef.current = nullFen;

    if (!nullFen) {
      setThreat(null);
      setLoading(false);
      return;
    }

    setThreat(null);
    setLoading(true);

    const timer = window.setTimeout(() => {
      if (workerRef.current && readyRef.current && activeNullFenRef.current === nullFen) {
        workerRef.current.postMessage('stop');
        workerRef.current.postMessage(`position fen ${nullFen}`);
        workerRef.current.postMessage('go depth 10');
      }
    }, 80);

    return () => window.clearTimeout(timer);
  }, [fen, enabled]);

  return { threat, loading };
}
