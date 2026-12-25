import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { CalibratedMovePick, EngineLine } from '../types/chess';
import { evalToWinPercent, winLossToAccuracy } from '../utils/moveClassification';

interface CandidateEval {
  uci: string;
  scoreType: 'cp' | 'mate';
  /** Normalized strictly to White's perspective */
  scoreValue: number;
  depth: number;
}

interface LegalMoveMeta {
  uci: string;
  san: string;
  from: string;
  to: string;
}

type Job =
  | { kind: 'scan'; fen: string; multiPv: number }
  | { kind: 'probe'; fen: string; uci: string; depth: number };

interface UseAccuracyCalibratorOptions {
  fen: string;
  enabled: boolean;
  targetOverallAcc: number;
  desiredMoveAcc: number;
  currentSideAcc: number | null;
  mainLines: EngineLine[];
  bookMoveUcis: string[];
}

export function useAccuracyCalibrator({
  fen,
  enabled,
  targetOverallAcc,
  desiredMoveAcc,
  currentSideAcc,
  mainLines,
  bookMoveUcis,
}: UseAccuracyCalibratorOptions): {
  pick: CalibratedMovePick | null;
  calibrating: boolean;
} {
  const workerRef = useRef<Worker | null>(null);
  const readyRef = useRef<boolean>(false);
  const awaitingReadyToStartRef = useRef<boolean>(false);
  const activeJobRef = useRef<Job | null>(null);
  const pendingJobRef = useRef<Job | null>(null);
  const probeQueueRef = useRef<Job[]>([]);
  const currentFenRef = useRef<string>(fen);

  const legalMovesRef = useRef<Map<string, LegalMoveMeta>>(new Map());
  const candidatesRef = useRef<Map<string, CandidateEval>>(new Map());
  const scanDoneRef = useRef<boolean>(false);
  const refinedUcisRef = useRef<Set<string>>(new Set());
  const extraProbedRef = useRef<boolean>(false);
  const lastProbeParsedRef = useRef<{ scoreType: 'cp' | 'mate'; scoreValue: number; depth: number } | null>(null);

  const [candidatesVersion, setCandidatesVersion] = useState<number>(0);
  const [calibrating, setCalibrating] = useState<boolean>(false);

  const startJobWithFlush = useCallback((job: Job) => {
    const worker = workerRef.current;
    if (!worker || !readyRef.current) {
      pendingJobRef.current = job;
      return;
    }
    pendingJobRef.current = job;
    awaitingReadyToStartRef.current = true;
    activeJobRef.current = null;
    lastProbeParsedRef.current = null;
    setCalibrating(true);
    worker.postMessage('stop');
    worker.postMessage('isready');
  }, []);

  const dispatchNextProbeOrStop = useCallback(() => {
    const next = probeQueueRef.current.shift();
    if (next && next.fen === currentFenRef.current) {
      startJobWithFlush(next);
    } else {
      activeJobRef.current = null;
      setCalibrating(false);
    }
  }, [startJobWithFlush]);

  // Boot lightweight worker only when enabled (targetOverallAcc < 100 and engine enabled)
  useEffect(() => {
    if (!enabled) {
      if (workerRef.current) {
        workerRef.current.postMessage('quit');
        workerRef.current.terminate();
        workerRef.current = null;
      }
      readyRef.current = false;
      awaitingReadyToStartRef.current = false;
      activeJobRef.current = null;
      pendingJobRef.current = null;
      probeQueueRef.current = [];
      setCalibrating(false);
      return;
    }

    const worker = new Worker('/stockfish/stockfish-19-lite-single.js');
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent) => {
      const msg = typeof event.data === 'string' ? event.data : String(event.data || '');

      if (msg === 'uciok') {
        worker.postMessage('setoption name Hash value 16');
        worker.postMessage('setoption name Skill Level value 20');
        worker.postMessage('isready');
        return;
      }

      if (msg === 'readyok') {
        readyRef.current = true;
        if (awaitingReadyToStartRef.current || pendingJobRef.current) {
          awaitingReadyToStartRef.current = false;
          const job = pendingJobRef.current;
          pendingJobRef.current = null;
          if (job && job.fen === currentFenRef.current) {
            activeJobRef.current = job;
            lastProbeParsedRef.current = null;
            if (job.kind === 'scan') {
              worker.postMessage(`setoption name MultiPV value ${job.multiPv}`);
              worker.postMessage(`position fen ${job.fen}`);
              worker.postMessage('go depth 7');
            } else {
              worker.postMessage('setoption name MultiPV value 1');
              worker.postMessage(`position fen ${job.fen}`);
              worker.postMessage(`go depth ${job.depth} searchmoves ${job.uci}`);
            }
          } else {
            activeJobRef.current = null;
            setCalibrating(false);
          }
        }
        return;
      }

      // Ignore any stale info lines while waiting for stop+readyok flush
      if (awaitingReadyToStartRef.current) return;

      const job = activeJobRef.current;
      if (!job || job.fen !== currentFenRef.current) return;

      if (msg.startsWith('info ') && msg.includes(' pv ')) {
        if (msg.includes('lowerbound') || msg.includes('upperbound')) return;
        const depthMatch = msg.match(/\bdepth (\d+)/);
        const cpMatch = msg.match(/\bscore cp (-?\d+)/);
        const mateMatch = msg.match(/\bscore mate (-?\d+)/);
        const pvMatch = msg.match(/\bpv (\S+)/);
        if (!depthMatch || !pvMatch || (!cpMatch && !mateMatch)) return;

        const uci = pvMatch[1];
        if (!legalMovesRef.current.has(uci)) return;

        const turn = (job.fen.split(' ')[1] || 'w') as 'w' | 'b';
        const sign = turn === 'w' ? 1 : -1;
        const scoreType: 'cp' | 'mate' = mateMatch ? 'mate' : 'cp';
        const rawScore = mateMatch ? parseInt(mateMatch[1], 10) : parseInt(cpMatch![1], 10);
        const scoreValue = rawScore * sign;
        const depth = parseInt(depthMatch[1], 10);

        if (job.kind === 'probe') {
          lastProbeParsedRef.current = { scoreType, scoreValue, depth };
          if (depth >= 7) {
            const existing = candidatesRef.current.get(job.uci);
            if (!existing || depth >= existing.depth) {
              candidatesRef.current.set(job.uci, {
                uci: job.uci,
                scoreType,
                scoreValue,
                depth,
              });
            }
          }
        } else {
          const existing = candidatesRef.current.get(uci);
          if (!existing || depth >= existing.depth) {
            candidatesRef.current.set(uci, {
              uci,
              scoreType,
              scoreValue,
              depth,
            });
            if (depth >= 5) {
              setCandidatesVersion((v) => v + 1);
            }
          }
        }
        return;
      }

      if (msg.startsWith('bestmove ')) {
        if (job.kind === 'scan') {
          scanDoneRef.current = true;
        } else if (job.kind === 'probe' && lastProbeParsedRef.current) {
          const parsed = lastProbeParsedRef.current;
          candidatesRef.current.set(job.uci, {
            uci: job.uci,
            scoreType: parsed.scoreType,
            scoreValue: parsed.scoreValue,
            depth: parsed.depth,
          });
        }
        setCandidatesVersion((v) => v + 1);
        dispatchNextProbeOrStop();
      }
    };

    worker.onerror = () => {
      readyRef.current = false;
      setCalibrating(false);
    };

    worker.postMessage('uci');

    return () => {
      worker.postMessage('quit');
      worker.terminate();
      workerRef.current = null;
      readyRef.current = false;
      awaitingReadyToStartRef.current = false;
      activeJobRef.current = null;
      pendingJobRef.current = null;
      probeQueueRef.current = [];
    };
  }, [dispatchNextProbeOrStop, enabled]);

  // Trigger fast MultiPV scan whenever FEN changes while enabled
  useEffect(() => {
    currentFenRef.current = fen;
    candidatesRef.current = new Map();
    scanDoneRef.current = false;
    refinedUcisRef.current = new Set();
    extraProbedRef.current = false;
    probeQueueRef.current = [];
    setCandidatesVersion((v) => v + 1);

    if (!enabled) {
      legalMovesRef.current = new Map();
      setCalibrating(false);
      return;
    }

    let legalMap = new Map<string, LegalMoveMeta>();
    try {
      const chess = new Chess(fen);
      if (chess.isGameOver()) {
        legalMovesRef.current = legalMap;
        setCalibrating(false);
        return;
      }
      for (const m of chess.moves({ verbose: true })) {
        const uci = m.from + m.to + (m.promotion || '');
        legalMap.set(uci, { uci, san: m.san, from: m.from, to: m.to });
      }
    } catch {
      legalMovesRef.current = legalMap;
      setCalibrating(false);
      return;
    }

    legalMovesRef.current = legalMap;
    if (legalMap.size <= 1) {
      scanDoneRef.current = true;
      setCalibrating(false);
      return;
    }

    const scanMultiPv = Math.min(legalMap.size, 22);
    const timer = window.setTimeout(() => {
      if (currentFenRef.current === fen) {
        startJobWithFlush({ kind: 'scan', fen, multiPv: scanMultiPv });
      }
    }, 85);

    return () => window.clearTimeout(timer);
  }, [enabled, fen, startJobWithFlush]);

  // Merge main Stockfish lines + scanned candidates and pick the move matching desiredMoveAcc
  const selection = useMemo(() => {
    if (!enabled || mainLines.length === 0) {
      return { pick: null as CalibratedMovePick | null, minAcc: 100 };
    }

    const lead = mainLines[0];
    const isCheckmate = lead.pvSan[0] === 'Skakmat' || lead.pvSan[0] === 'Checkmate';
    if (isCheckmate || (lead.depth < 5 && lead.scoreType !== 'mate')) {
      return { pick: null as CalibratedMovePick | null, minAcc: 100 };
    }

    const turn = (fen.split(' ')[1] || 'w') as 'w' | 'b';
    const whiteWinBest =
      evalToWinPercent(
        lead.scoreType === 'cp' ? lead.scoreValue : null,
        lead.scoreType === 'mate' ? lead.scoreValue : null
      ) ?? 50;
    const moverWinBest = turn === 'w' ? whiteWinBest : 100 - whiteWinBest;

    const merged = new Map<string, CandidateEval>();
    for (const [uci, cand] of candidatesRef.current.entries()) {
      merged.set(uci, cand);
    }
    for (const line of mainLines) {
      const uci = line.pvUci[0];
      if (!uci || !legalMovesRef.current.has(uci)) continue;
      const existing = merged.get(uci);
      if (!existing || line.depth >= existing.depth) {
        merged.set(uci, {
          uci,
          scoreType: line.scoreType,
          scoreValue: line.scoreValue,
          depth: line.depth,
        });
      }
    }

    if (merged.size === 0) {
      return { pick: null as CalibratedMovePick | null, minAcc: 100 };
    }

    const bookSet = new Set(bookMoveUcis);
    let bestCand: CandidateEval | null = null;
    let bestMeta: LegalMoveMeta | null = null;
    let bestError = Infinity;
    let bestPredAcc = 100;
    let minAcc = 100;

    for (const cand of merged.values()) {
      const meta = legalMovesRef.current.get(cand.uci);
      if (!meta) continue;

      const whiteWinCand =
        evalToWinPercent(
          cand.scoreType === 'cp' ? cand.scoreValue : null,
          cand.scoreType === 'mate' ? cand.scoreValue : null
        ) ?? 50;
      const moverWinCand = turn === 'w' ? whiteWinCand : 100 - whiteWinCand;
      const winLoss = Math.max(0, moverWinBest - moverWinCand);

      // Opening book moves are automatically classified as 100% accuracy in classifyMoveNode
      const isBook = bookSet.has(cand.uci);
      const predictedAcc = isBook ? 100 : winLossToAccuracy(winLoss);
      if (predictedAcc < minAcc) minAcc = predictedAcc;

      const err = Math.abs(predictedAcc - desiredMoveAcc);
      if (
        err < bestError - 0.15 ||
        (Math.abs(err - bestError) <= 0.15 && bestCand && cand.depth > bestCand.depth)
      ) {
        bestError = err;
        bestCand = cand;
        bestMeta = meta;
        bestPredAcc = predictedAcc;
      }
    }

    if (!bestCand || !bestMeta) {
      return { pick: null as CalibratedMovePick | null, minAcc };
    }

    return {
      pick: {
        uci: bestCand.uci,
        san: bestMeta.san,
        from: bestMeta.from,
        to: bestMeta.to,
        scoreType: bestCand.scoreType,
        scoreValue: bestCand.scoreValue,
        predictedMoveAcc: Math.round(bestPredAcc * 10) / 10,
        desiredMoveAcc: Math.round(desiredMoveAcc * 10) / 10,
        targetOverallAcc,
        currentSideAcc,
        isRefining: calibrating || bestCand.depth < 10,
      },
      minAcc,
      bestCandDepth: bestCand.depth,
    };
  }, [
    bookMoveUcis,
    calibrating,
    candidatesVersion,
    currentSideAcc,
    desiredMoveAcc,
    enabled,
    fen,
    mainLines,
    targetOverallAcc,
  ]);

  // After scan finishes: (1) sample extra legal moves if target accuracy is below all top-22 moves,
  // and (2) refine the chosen move at depth 10 for tighter eval agreement with main Stockfish.
  useEffect(() => {
    if (!enabled || !scanDoneRef.current || !selection.pick) return;
    if (activeJobRef.current || awaitingReadyToStartRef.current) return;

    const chosen = selection.pick;

    if (
      !extraProbedRef.current &&
      desiredMoveAcc < selection.minAcc - 9 &&
      legalMovesRef.current.size > candidatesRef.current.size
    ) {
      extraProbedRef.current = true;
      const unscanned = Array.from(legalMovesRef.current.keys()).filter(
        (uci) => !candidatesRef.current.has(uci)
      );
      if (unscanned.length > 0) {
        const step = Math.max(1, Math.floor(unscanned.length / 6));
        const sampled: Job[] = [];
        for (let i = 0; i < unscanned.length && sampled.length < 6; i += step) {
          sampled.push({ kind: 'probe', fen, uci: unscanned[i], depth: 7 });
        }
        if (sampled.length > 0) {
          const [first, ...rest] = sampled;
          probeQueueRef.current.push(...rest);
          startJobWithFlush(first);
          return;
        }
      }
    }

    if (
      (selection.bestCandDepth ?? 0) < 10 &&
      !refinedUcisRef.current.has(chosen.uci) &&
      refinedUcisRef.current.size < 2
    ) {
      refinedUcisRef.current.add(chosen.uci);
      startJobWithFlush({ kind: 'probe', fen, uci: chosen.uci, depth: 10 });
    }
  }, [desiredMoveAcc, enabled, fen, selection, startJobWithFlush]);

  return {
    pick: selection.pick,
    calibrating,
  };
}
