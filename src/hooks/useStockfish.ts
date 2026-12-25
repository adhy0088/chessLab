import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { EngineLine, EngineState } from '../types/chess';
import type { AppLanguage } from '../utils/i18n';

interface UseStockfishOptions {
  fen: string;
  enabled: boolean;
  multiPv: number;
  targetDepth: number;
  engineStepPct?: number;
  lang?: AppLanguage;
}

function uciLineToSan(fen: string, pvUci: string[]): string[] {
  const chess = new Chess(fen);
  const sanMoves: string[] = [];
  for (const uci of pvUci.slice(0, 12)) {
    if (uci.length < 4) break;
    try {
      const m = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length === 5 ? uci[4] : undefined,
      });
      if (!m) break;
      sanMoves.push(m.san);
    } catch {
      break;
    }
  }
  return sanMoves;
}

function parseInfoLine(
  line: string,
  fen: string,
  turn: 'w' | 'b'
): EngineLine | null {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null;
  if (line.includes('lowerbound') || line.includes('upperbound')) return null;

  const depthMatch = line.match(/\bdepth (\d+)/);
  const seldepthMatch = line.match(/\bseldepth (\d+)/);
  const multipvMatch = line.match(/\bmultipv (\d+)/);
  const cpMatch = line.match(/\bscore cp (-?\d+)/);
  const mateMatch = line.match(/\bscore mate (-?\d+)/);
  const nodesMatch = line.match(/\bnodes (\d+)/);
  const npsMatch = line.match(/\bnps (\d+)/);
  const timeMatch = line.match(/\btime (\d+)/);
  const wdlMatch = line.match(/\bwdl (\d+) (\d+) (\d+)/);
  const pvMatch = line.match(/\bpv (.+)$/);

  if (!depthMatch || !pvMatch || (!cpMatch && !mateMatch)) return null;

  const sign = turn === 'w' ? 1 : -1;
  const scoreType: 'cp' | 'mate' = mateMatch ? 'mate' : 'cp';
  const rawScore = mateMatch ? parseInt(mateMatch[1], 10) : parseInt(cpMatch![1], 10);
  const scoreValue = rawScore * sign;

  const pvUci = pvMatch[1].trim().split(/\s+/);
  const pvSan = uciLineToSan(fen, pvUci);

  let wdl: [number, number, number] | undefined;
  if (wdlMatch) {
    const w = parseInt(wdlMatch[1], 10);
    const d = parseInt(wdlMatch[2], 10);
    const l = parseInt(wdlMatch[3], 10);
    wdl = turn === 'w' ? [w, d, l] : [l, d, w];
  }

  return {
    multipv: multipvMatch ? parseInt(multipvMatch[1], 10) : 1,
    depth: parseInt(depthMatch[1], 10),
    seldepth: seldepthMatch ? parseInt(seldepthMatch[1], 10) : parseInt(depthMatch[1], 10),
    scoreType,
    scoreValue,
    nodes: nodesMatch ? parseInt(nodesMatch[1], 10) : 0,
    nps: npsMatch ? parseInt(npsMatch[1], 10) : 0,
    time: timeMatch ? parseInt(timeMatch[1], 10) : 0,
    pvUci,
    pvSan,
    wdl,
  };
}

export function useStockfish({
  fen,
  enabled,
  multiPv,
  targetDepth,
  engineStepPct = 70,
  lang = 'en',
}: UseStockfishOptions): {
  state: EngineState;
  restart: () => void;
} {
  const workerRef = useRef<Worker | null>(null);
  const activeFenRef = useRef<string>(fen);
  const linesMapRef = useRef<Map<number, EngineLine>>(new Map());
  const readyRef = useRef<boolean>(false);
  const pendingSearchRef = useRef<boolean>(false);
  const stepPctRef = useRef<number>(engineStepPct);
  stepPctRef.current = engineStepPct;
  const langRef = useRef<AppLanguage>(lang);

  const [state, setState] = useState<EngineState>({
    ready: false,
    enabled,
    analyzing: false,
    error: null,
    engineName: 'Stockfish 19 Lite WASM',
    depth: 0,
    nps: 0,
    nodes: 0,
    lines: [],
    bestMoveUci: null,
    evaluatedFen: null,
  });

  const startSearch = useCallback(
    (targetFen: string, mpv: number, depth: number, stepPct: number) => {
      const worker = workerRef.current;
      if (!worker || !readyRef.current) {
        pendingSearchRef.current = true;
        return;
      }

      // Check game over so engine doesn't spin on mate/stalemate
      try {
        const test = new Chess(targetFen);
        if (test.isGameOver()) {
          worker.postMessage('stop');
          linesMapRef.current.clear();
          const isCheckmate = test.isCheckmate();
          setState((prev) => ({
            ...prev,
            analyzing: false,
            depth: 0,
            bestMoveUci: null,
            lines: isCheckmate
              ? [
                  {
                    multipv: 1,
                    depth: 0,
                    seldepth: 0,
                    scoreType: 'mate',
                    scoreValue: test.turn() === 'w' ? -0 : 0,
                    nodes: 0,
                    nps: 0,
                    time: 0,
                    pvUci: [],
                    pvSan: [langRef.current === 'en' ? 'Checkmate' : 'Skakmat'],
                  },
                ]
              : [],
          }));
          return;
        }
      } catch {
        return;
      }

      activeFenRef.current = targetFen;
      linesMapRef.current.clear();

      const clampedStep = Math.max(10, Math.min(100, Math.round(stepPct)));
      const skillLevel = Math.max(0, Math.min(20, Math.round((clampedStep / 100) * 20)));

      worker.postMessage('stop');
      worker.postMessage(`setoption name MultiPV value ${mpv}`);
      worker.postMessage(`setoption name Skill Level value ${skillLevel}`);
      worker.postMessage('setoption name UCI_ShowWDL value true');
      worker.postMessage(`position fen ${targetFen}`);
      if (clampedStep >= 100) {
        if (depth >= 28) {
          worker.postMessage('go infinite');
        } else {
          worker.postMessage(`go depth ${depth}`);
        }
      } else {
        const scaledDepth = Math.max(4, Math.round((depth * clampedStep) / 100));
        worker.postMessage(`go depth ${scaledDepth}`);
      }

      setState((prev) => ({
        ...prev,
        analyzing: true,
        depth: 0,
        nodes: 0,
        nps: 0,
        lines: [],
        bestMoveUci: null,
        evaluatedFen: targetFen,
      }));
    },
    []
  );

  const bootWorker = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    readyRef.current = false;

    try {
      const worker = new Worker('/stockfish/stockfish-19-lite-single.js');
      workerRef.current = worker;

      worker.onmessage = (event: MessageEvent) => {
        const msg = typeof event.data === 'string' ? event.data : String(event.data || '');

        if (msg.startsWith('id name ')) {
          const name = msg.replace('id name ', '').trim();
          setState((prev) => ({ ...prev, engineName: name }));
          return;
        }

        if (msg === 'uciok') {
          worker.postMessage('setoption name Hash value 32');
          worker.postMessage('setoption name UCI_ShowWDL value true');
          worker.postMessage(`setoption name MultiPV value ${multiPv}`);
          worker.postMessage('isready');
          return;
        }

        if (msg === 'readyok') {
          readyRef.current = true;
          setState((prev) => ({ ...prev, ready: true, error: null }));
          if (pendingSearchRef.current) {
            pendingSearchRef.current = false;
            startSearch(activeFenRef.current, multiPv, targetDepth, stepPctRef.current);
          }
          return;
        }

        if (msg.startsWith('info ') && msg.includes(' pv ')) {
          const currentFen = activeFenRef.current;
          const turn = (currentFen.split(' ')[1] || 'w') as 'w' | 'b';
          const parsed = parseInfoLine(msg, currentFen, turn);
          if (!parsed) return;

          // Ignore stale info lines with lower depth only if a newer search started
          linesMapRef.current.set(parsed.multipv, parsed);
          const sorted = Array.from(linesMapRef.current.values())
            .sort((a, b) => a.multipv - b.multipv)
            .slice(0, multiPv);

          const lead = sorted[0];
          setState((prev) => ({
            ...prev,
            analyzing: true,
            depth: lead ? lead.depth : prev.depth,
            nps: lead ? lead.nps : prev.nps,
            nodes: lead ? lead.nodes : prev.nodes,
            lines: sorted,
            bestMoveUci: lead?.pvUci[0] ?? prev.bestMoveUci,
            evaluatedFen: currentFen,
          }));
          return;
        }

        if (msg.startsWith('bestmove ')) {
          const bm = msg.split(/\s+/)[1];
          setState((prev) => ({
            ...prev,
            analyzing: false,
            bestMoveUci: bm && bm !== '(none)' ? bm : prev.bestMoveUci,
          }));
        }
      };

      worker.onerror = (err) => {
        setState((prev) => ({
          ...prev,
          ready: false,
          analyzing: false,
          error:
            err.message ||
            (langRef.current === 'en'
              ? 'Failed to load Stockfish WebAssembly engine.'
              : 'Gagal memuat mesin Stockfish WebAssembly.'),
        }));
      };

      worker.postMessage('uci');
    } catch (e) {
      setState((prev) => ({
        ...prev,
        ready: false,
        analyzing: false,
        error:
          e instanceof Error
            ? e.message
            : langRef.current === 'en'
            ? 'Browser does not support Web Workers.'
            : 'Browser tidak mendukung Web Worker.',
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    langRef.current = lang;
    const mateLabel = lang === 'en' ? 'Checkmate' : 'Skakmat';
    setState((prev) => {
      const first = prev.lines[0];
      if (!first || (first.pvSan[0] !== 'Skakmat' && first.pvSan[0] !== 'Checkmate')) {
        return prev;
      }
      return {
        ...prev,
        lines: [{ ...first, pvSan: [mateLabel] }, ...prev.lines.slice(1)],
      };
    });
  }, [lang]);

  // Boot once on mount
  useEffect(() => {
    bootWorker();
    return () => {
      if (workerRef.current) {
        workerRef.current.postMessage('quit');
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, [bootWorker]);

  // Trigger search when FEN, enabled, multiPv, or depth changes
  useEffect(() => {
    activeFenRef.current = fen;
    setState((prev) => ({ ...prev, enabled }));

    if (!enabled) {
      if (workerRef.current && readyRef.current) {
        workerRef.current.postMessage('stop');
      }
      setState((prev) => ({ ...prev, analyzing: false }));
      return;
    }

    const timer = window.setTimeout(() => {
      startSearch(fen, multiPv, targetDepth, engineStepPct);
    }, 60);

    return () => window.clearTimeout(timer);
  }, [fen, enabled, multiPv, targetDepth, engineStepPct, startSearch]);

  const restart = useCallback(() => {
    bootWorker();
    pendingSearchRef.current = enabled;
  }, [bootWorker, enabled]);

  return { state, restart };
}
