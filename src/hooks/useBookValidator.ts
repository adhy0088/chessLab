import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { BookMoveEval, EngineLine } from '../types/chess';

interface UseBookValidatorOptions {
  fen: string;
  enabled: boolean;
  /** UCI candidate moves to validate (target opening move + visible book candidates) */
  candidateUcis: string[];
  /** Main Stockfish MultiPV lines so we skip re-evaluating moves already scored */
  mainLines: EngineLine[];
}

/**
 * Lightweight secondary Stockfish WASM worker that scores specific book / gambit
 * moves using UCI `go searchmoves <uci> depth 11`, giving exact centipawn
 * comparisons even when a gambit sacrifice ranks below MultiPV #3/#5.
 */
export function useBookValidator({
  fen,
  enabled,
  candidateUcis,
  mainLines,
}: UseBookValidatorOptions): {
  evals: Record<string, BookMoveEval>;
  validating: boolean;
} {
  const workerRef = useRef<Worker | null>(null);
  const readyRef = useRef<boolean>(false);
  const activeJobRef = useRef<{ fen: string; uci: string } | null>(null);
  const currentFenRef = useRef<string>(fen);
  const queueRef = useRef<Array<{ fen: string; uci: string }>>([]);
  const lastParsedRef = useRef<{ scoreType: 'cp' | 'mate'; scoreValue: number; depth: number } | null>(null);

  const [evals, setEvals] = useState<Record<string, BookMoveEval>>({});
  const [validating, setValidating] = useState<boolean>(false);

  const mainCoveredSet = useMemo(() => {
    const s = new Set<string>();
    for (const l of mainLines) {
      if (l.pvUci[0] && l.depth >= 6) s.add(l.pvUci[0]);
    }
    return s;
  }, [mainLines]);

  const missingUcisKey = useMemo(() => {
    if (!enabled) return '';
    const unique = Array.from(new Set(candidateUcis)).filter(
      (uci) => uci && uci.length >= 4 && !mainCoveredSet.has(uci)
    );
    return unique.slice(0, 10).join(',');
  }, [candidateUcis, enabled, mainCoveredSet]);

  const dispatchNextRef = useRef<() => void>(() => {});

  dispatchNextRef.current = () => {
    const worker = workerRef.current;
    if (!worker || !readyRef.current) return;
    const next = queueRef.current.shift();
    if (!next) {
      activeJobRef.current = null;
      setValidating(false);
      return;
    }
    activeJobRef.current = next;
    lastParsedRef.current = null;
    setValidating(true);
    worker.postMessage('stop');
    worker.postMessage(`position fen ${next.fen}`);
    worker.postMessage(`go depth 11 searchmoves ${next.uci}`);
  };

  // Boot lightweight validator worker when enabled
  useEffect(() => {
    if (!enabled) {
      if (workerRef.current) {
        workerRef.current.postMessage('quit');
        workerRef.current.terminate();
        workerRef.current = null;
      }
      readyRef.current = false;
      activeJobRef.current = null;
      queueRef.current = [];
      setValidating(false);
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
        if (queueRef.current.length > 0 && !activeJobRef.current) {
          dispatchNextRef.current();
        }
        return;
      }

      if (msg.startsWith('info ') && activeJobRef.current) {
        const job = activeJobRef.current;
        const depthMatch = msg.match(/\bdepth (\d+)/);
        const cpMatch = msg.match(/\bscore cp (-?\d+)/);
        const mateMatch = msg.match(/\bscore mate (-?\d+)/);
        if (!depthMatch || (!cpMatch && !mateMatch)) return;

        const turn = (job.fen.split(' ')[1] || 'w') as 'w' | 'b';
        const sign = turn === 'w' ? 1 : -1;
        const scoreType: 'cp' | 'mate' = mateMatch ? 'mate' : 'cp';
        const rawScore = mateMatch ? parseInt(mateMatch[1], 10) : parseInt(cpMatch![1], 10);
        const scoreValue = rawScore * sign;
        const depth = parseInt(depthMatch[1], 10);

        lastParsedRef.current = { scoreType, scoreValue, depth };
        return;
      }

      if (msg.startsWith('bestmove ')) {
        const finished = activeJobRef.current;
        const parsed = lastParsedRef.current;
        activeJobRef.current = null;
        if (finished && parsed && finished.fen === currentFenRef.current) {
          setEvals((prev) => ({
            ...prev,
            [finished.uci]: {
              uci: finished.uci,
              scoreType: parsed.scoreType,
              scoreValue: parsed.scoreValue,
              depth: parsed.depth,
              source: 'searchmoves',
            },
          }));
        }
        dispatchNextRef.current();
      }
    };

    worker.onerror = () => {
      readyRef.current = false;
      activeJobRef.current = null;
      setValidating(false);
    };

    worker.postMessage('uci');

    return () => {
      worker.postMessage('quit');
      worker.terminate();
      workerRef.current = null;
      readyRef.current = false;
      activeJobRef.current = null;
    };
  }, [enabled]);

  // Reset cached evaluations whenever FEN changes
  useEffect(() => {
    currentFenRef.current = fen;
    setEvals({});
    queueRef.current = [];
    activeJobRef.current = null;
    if (workerRef.current && readyRef.current) {
      workerRef.current.postMessage('stop');
    }
  }, [fen]);

  // Enqueue any missing candidate moves for validation
  useEffect(() => {
    if (!enabled || !missingUcisKey) return;

    let chess: Chess;
    try {
      chess = new Chess(fen);
      if (chess.isGameOver()) return;
    } catch {
      return;
    }

    const legalUcis = new Set(
      chess.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion || ''))
    );

    const targets = missingUcisKey
      .split(',')
      .filter((uci) => legalUcis.has(uci) && !evals[uci]);

    if (targets.length === 0) return;

    const timer = window.setTimeout(() => {
      queueRef.current = targets.map((uci) => ({ fen, uci }));
      if (workerRef.current && readyRef.current && !activeJobRef.current) {
        dispatchNextRef.current();
      }
    }, 120);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, fen, missingUcisKey]);

  return { evals, validating };
}
