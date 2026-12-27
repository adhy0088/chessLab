import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square as ChessSquare } from 'chess.js';
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  FlipVertical2,
  Pencil,
  RotateCcw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { CLASSIFICATION_META, type MainlineAnalysisStats } from '../utils/moveClassification';
import { CLASSIFICATION_LABELS, TRANSLATIONS, type AppLanguage } from '../utils/i18n';
import type { MoveClassification, MoveNode } from '../types/chess';

export interface ActiveMoveSummary {
  san: string;
  classification: MoveClassification;
  evalText: string;
  missedBestSan?: string;
  winLoss: number;
}

export interface BoardNavBarProps {
  lang?: AppLanguage;
  editMode?: boolean;
  onFlipBoard: () => void;
  onResetBoard: () => void;
  onToggleEditMode?: () => void;
  onPrev: () => void;
  onNext: () => void;
  onFirst: () => void;
  onLast: () => void;
}

export const BoardNavBar: React.FC<BoardNavBarProps> = ({
  lang = 'en',
  editMode = false,
  onFlipBoard,
  onResetBoard,
  onToggleEditMode,
  onPrev,
  onNext,
  onFirst,
  onLast,
}) => {
  const t = TRANSLATIONS[lang];
  return (
    <div
      className={`grid ${
        onToggleEditMode ? 'grid-cols-7' : 'grid-cols-6'
      } border border-[#383632] bg-[#21201d] rounded-[4px] overflow-hidden divide-x divide-[#312f2b]`}
    >
      <button
        type="button"
        onClick={onFlipBoard}
        className="py-2.5 flex items-center justify-center text-[#b5b0a8] hover:text-white hover:bg-[#32302b] transition-colors cursor-pointer"
        title={t.flipBoard}
        aria-label={t.flipBoard}
      >
        <FlipVertical2 className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onFirst}
        className="py-2.5 flex items-center justify-center text-[#b5b0a8] hover:text-white hover:bg-[#32302b] transition-colors cursor-pointer"
        title={t.firstMove}
        aria-label={t.firstMove}
      >
        <ChevronFirst className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onPrev}
        className="py-2.5 flex items-center justify-center text-[#b5b0a8] hover:text-white hover:bg-[#32302b] transition-colors cursor-pointer"
        title={t.prevMove}
        aria-label={t.prevMove}
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onNext}
        className="py-2.5 flex items-center justify-center text-[#b5b0a8] hover:text-white hover:bg-[#32302b] transition-colors cursor-pointer"
        title={t.nextMove}
        aria-label={t.nextMove}
      >
        <ChevronRight className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onLast}
        className="py-2.5 flex items-center justify-center text-[#b5b0a8] hover:text-white hover:bg-[#32302b] transition-colors cursor-pointer"
        title={t.lastMove}
        aria-label={t.lastMove}
      >
        <ChevronLast className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onResetBoard}
        className="py-2.5 flex items-center justify-center text-[#b5b0a8] hover:text-white hover:bg-[#32302b] transition-colors cursor-pointer"
        title={t.resetBoard}
        aria-label={t.resetBoard}
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>
      {onToggleEditMode && (
        <button
          type="button"
          onClick={onToggleEditMode}
          className={`py-2.5 flex items-center justify-center transition-colors cursor-pointer ${
            editMode
              ? 'bg-[#363126] text-[#f5cf76]'
              : 'text-[#b5b0a8] hover:text-white hover:bg-[#32302b]'
          }`}
          title={t.editPositionTitle}
          aria-label={t.navEditPosition}
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

export interface BoardArrowToggleBarProps {
  lang?: AppLanguage;
  showBookArrows: boolean;
  showEngineArrows: boolean;
  showStrategyArrows: boolean;
  showThreatArrows: boolean;
  showTrapArrows: boolean;
  onToggleBookArrows: () => void;
  onToggleEngineArrows: () => void;
  onToggleStrategyArrows: () => void;
  onToggleThreatArrows: () => void;
  onToggleTrapArrows: () => void;
}

export const BoardArrowToggleBar: React.FC<BoardArrowToggleBarProps> = ({
  lang = 'en',
  showBookArrows,
  showEngineArrows,
  showStrategyArrows,
  showThreatArrows,
  showTrapArrows,
  onToggleBookArrows,
  onToggleEngineArrows,
  onToggleStrategyArrows,
  onToggleThreatArrows,
  onToggleTrapArrows,
}) => {
  const t = TRANSLATIONS[lang];
  const onLabel = lang === 'en' ? 'ON' : 'ON';
  const offLabel = lang === 'en' ? 'OFF' : 'OFF';

  return (
    <div
      className="grid grid-cols-5 border border-[#383632] bg-[#1e1d1a] rounded-[4px] overflow-hidden divide-x divide-[#312f2b]"
      role="group"
      aria-label={lang === 'en' ? 'Board arrow toggles' : 'Sakelar panah papan'}
    >
      <button
        type="button"
        aria-pressed={showBookArrows}
        onClick={onToggleBookArrows}
        className={`h-8 px-1.5 sm:px-2 flex items-center justify-center gap-1.5 text-[10.5px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
          showBookArrows
            ? 'bg-[#2c2a26] text-[#f2efe9] shadow-[inset_0_-2px_0_#d8d4cb]'
            : 'bg-[#1a1916] text-[#78746c] hover:text-[#b8b3ab] hover:bg-[#23211e]'
        }`}
        title={t.toggleBookTitle}
      >
        <span
          className={`inline-flex items-center px-1 py-0.5 rounded-[2px] shrink-0 ${
            showBookArrows ? 'bg-[#dcd8cf]' : 'bg-[#35332f]'
          }`}
        >
          <span className="w-2.5 border-t-2 border-dashed border-[#171614] inline-block" />
        </span>
        <span className="truncate">{t.toggleBook}</span>
        <span
          className={`hidden sm:inline font-mono text-[9.5px] shrink-0 ${
            showBookArrows ? 'text-[#d8d4cb]' : 'text-[#5d5a53]'
          }`}
        >
          {showBookArrows ? onLabel : offLabel}
        </span>
      </button>

      <button
        type="button"
        aria-pressed={showEngineArrows}
        onClick={onToggleEngineArrows}
        className={`h-8 px-1.5 sm:px-2 flex items-center justify-center gap-1.5 text-[10.5px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
          showEngineArrows
            ? 'bg-[#1b78b8]/22 text-[#e1f1fc] shadow-[inset_0_-2px_0_#2f8fd0]'
            : 'bg-[#1a1916] text-[#78746c] hover:text-[#b8b3ab] hover:bg-[#23211e]'
        }`}
        title={t.toggleEngineTitle}
      >
        <span
          className={`w-2.5 h-1 rounded-full shrink-0 ${
            showEngineArrows ? 'bg-[#2f8fd0]' : 'bg-[#54514b]'
          }`}
        />
        <span className="truncate">{t.toggleEngine}</span>
        <span
          className={`hidden sm:inline font-mono text-[9.5px] shrink-0 ${
            showEngineArrows ? 'text-[#7fd0ff]' : 'text-[#5d5a53]'
          }`}
        >
          {showEngineArrows ? onLabel : offLabel}
        </span>
      </button>

      <button
        type="button"
        aria-pressed={showStrategyArrows}
        onClick={onToggleStrategyArrows}
        className={`h-8 px-1.5 sm:px-2 flex items-center justify-center gap-1.5 text-[10.5px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
          showStrategyArrows
            ? 'bg-[#6b6d72]/25 text-[#eef0f2] shadow-[inset_0_-2px_0_#a9aeb5]'
            : 'bg-[#1a1916] text-[#78746c] hover:text-[#b8b3ab] hover:bg-[#23211e]'
        }`}
        title={t.toggleStrategyTitle}
      >
        <Sparkles
          className={`w-3 h-3 shrink-0 ${
            showStrategyArrows ? 'text-[#c2c6cc]' : 'text-[#615d56]'
          }`}
        />
        <span className="truncate">{t.toggleStrategy}</span>
        <span
          className={`hidden sm:inline font-mono text-[9.5px] shrink-0 ${
            showStrategyArrows ? 'text-[#c2c6cc]' : 'text-[#5d5a53]'
          }`}
        >
          {showStrategyArrows ? onLabel : offLabel}
        </span>
      </button>

      <button
        type="button"
        aria-pressed={showThreatArrows}
        onClick={onToggleThreatArrows}
        className={`h-8 px-1.5 sm:px-2 flex items-center justify-center gap-1.5 text-[10.5px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
          showThreatArrows
            ? 'bg-[#e01b84]/20 text-[#ffd6ec] shadow-[inset_0_-2px_0_#e01b84]'
            : 'bg-[#1a1916] text-[#78746c] hover:text-[#b8b3ab] hover:bg-[#23211e]'
        }`}
        title={t.toggleThreatTitle}
      >
        <span
          className={`w-2.5 h-1 rounded-full shrink-0 ${
            showThreatArrows ? 'bg-[#e01b84]' : 'bg-[#54514b]'
          }`}
        />
        <span className="truncate">{t.toggleThreat}</span>
        <span
          className={`hidden sm:inline font-mono text-[9.5px] shrink-0 ${
            showThreatArrows ? 'text-[#ff8cc8]' : 'text-[#5d5a53]'
          }`}
        >
          {showThreatArrows ? onLabel : offLabel}
        </span>
      </button>

      <button
        type="button"
        aria-pressed={showTrapArrows}
        onClick={onToggleTrapArrows}
        className={`h-8 px-1.5 sm:px-2 flex items-center justify-center gap-1.5 text-[10.5px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
          showTrapArrows
            ? 'bg-[#e0a838]/20 text-[#ffe196] shadow-[inset_0_-2px_0_#e0a838]'
            : 'bg-[#1a1916] text-[#78746c] hover:text-[#b8b3ab] hover:bg-[#23211e]'
        }`}
        title={t.toggleTrapTitle}
      >
        <Zap
          className={`w-3 h-3 shrink-0 ${
            showTrapArrows ? 'text-[#e0a838] fill-[#e0a838]/30' : 'text-[#615d56]'
          }`}
        />
        <span className="truncate">{t.toggleTrap}</span>
        <span
          className={`hidden sm:inline font-mono text-[9.5px] shrink-0 ${
            showTrapArrows ? 'text-[#f5c766]' : 'text-[#5d5a53]'
          }`}
        >
          {showTrapArrows ? onLabel : offLabel}
        </span>
      </button>
    </div>
  );
};

export interface ParsedCoordMove {
  from: string;
  to: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
}

type CoordParseResult =
  | { status: 'empty' }
  | { status: 'incomplete' }
  | { status: 'needs_promotion' }
  | { status: 'illegal'; reason: 'illegal' | 'wrong_turn' }
  | { status: 'execute'; moves: ParsedCoordMove[] };

function stripSanAnnotations(san: string): string {
  return san.replace(/[+#!?]+$/g, '');
}

function tryFlexibleSanMove(chess: Chess, rawToken: string): ParsedCoordMove | null {
  const trimmed = rawToken.trim();
  if (!trimmed) return null;

  const base = stripSanAnnotations(trimmed);
  if (!base) return null;

  const normalizedCastling = base
    .replace(/^[o0]-[o0]-[o0]$/i, 'O-O-O')
    .replace(/^[o0]-[o0]$/i, 'O-O');

  const legal = chess.moves({ verbose: true });

  // 1. Prefer exact case match (preserves b-pawn vs Bishop distinction when explicitly cased)
  const exact = legal.find(
    (m) => m.san === trimmed || stripSanAnnotations(m.san) === normalizedCastling
  );
  if (exact) {
    return {
      from: exact.from,
      to: exact.to,
      promotion: exact.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
    };
  }

  // 2. Auto case-insensitive SAN match (nf3, NF3, E4, o-o, e8=q, e8q, bxc4/Bxc4, etc.)
  const canonicalInput = normalizedCastling.replace(/=/g, '').toLowerCase();
  const matches = legal.filter(
    (m) => stripSanAnnotations(m.san).replace(/=/g, '').toLowerCase() === canonicalInput
  );

  if (matches.length === 1) {
    const mv = matches[0];
    return {
      from: mv.from,
      to: mv.to,
      promotion: mv.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
    };
  }

  // 3. If both b-pawn capture (bxc4) and Bishop capture (Bxc4) exist, prefer the first character's case
  if (matches.length > 1) {
    const firstChar = normalizedCastling[0];
    const preferred =
      firstChar === 'B'
        ? matches.find((m) => m.san[0] === 'B')
        : firstChar === 'b'
        ? matches.find((m) => m.san[0] === 'b')
        : undefined;
    const picked = preferred ?? matches[0];
    return {
      from: picked.from,
      to: picked.to,
      promotion: picked.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
    };
  }

  return null;
}

function tryCoordinateToken(
  chess: Chess,
  token: string,
  allowDefaultPromo: boolean
): { move?: ParsedCoordMove; needsPromotion?: boolean; wrongTurn?: boolean } {
  const compact = token
    .replace(/[-=]/g, '')
    .replace(/[+#!?]+$/g, '')
    .toLowerCase();
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(compact)) {
    return {};
  }
  const from = compact.slice(0, 2);
  const to = compact.slice(2, 4);
  const promoChar = compact.length === 5 ? (compact[4] as 'q' | 'r' | 'b' | 'n') : undefined;
  const legal = chess.moves({ verbose: true }).filter((m) => m.from === from && m.to === to);

  if (legal.length === 0) {
    const piece = chess.get(from as ChessSquare);
    return { wrongTurn: Boolean(piece && piece.color !== chess.turn()) };
  }

  const hasPromo = legal.some((m) => Boolean(m.promotion));
  if (hasPromo) {
    if (promoChar) {
      const matched = legal.find((m) => m.promotion === promoChar);
      if (matched) return { move: { from, to, promotion: promoChar } };
      return {};
    }
    if (allowDefaultPromo) {
      return { move: { from, to, promotion: 'q' } };
    }
    return { needsPromotion: true };
  }

  if (promoChar) return {};
  return { move: { from, to } };
}

function parseContinuousMoveInput(
  raw: string,
  fen: string,
  submitOnEnter: boolean
): CoordParseResult {
  const trimmed = raw.trim();
  if (!trimmed) return { status: 'empty' };

  const tokens = trimmed
    .split(/[\s,;]+/)
    .filter((tok) => Boolean(tok) && !/^\d+\.{1,3}$/.test(tok) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok));

  if (tokens.length === 0) return { status: 'empty' };

  if (tokens.length > 1) {
    const joined = tokens.join('').replace(/[-=]/g, '').toLowerCase();
    if (tokens.length === 2 && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(joined)) {
      const singleChess = new Chess(fen);
      const res = tryCoordinateToken(singleChess, joined, submitOnEnter);
      if (res.move) return { status: 'execute', moves: [res.move] };
      if (res.needsPromotion) return { status: 'needs_promotion' };
      return { status: 'illegal', reason: res.wrongTurn ? 'wrong_turn' : 'illegal' };
    }

    const seqChess = new Chess(fen);
    const seqMoves: ParsedCoordMove[] = [];
    for (const tok of tokens) {
      const coordRes = tryCoordinateToken(seqChess, tok, true);
      if (coordRes.move) {
        try {
          const mv = seqChess.move(coordRes.move);
          if (!mv) return submitOnEnter ? { status: 'illegal', reason: 'illegal' } : { status: 'incomplete' };
          seqMoves.push(coordRes.move);
          continue;
        } catch {
          return submitOnEnter ? { status: 'illegal', reason: 'illegal' } : { status: 'incomplete' };
        }
      }
      const sanMove = tryFlexibleSanMove(seqChess, tok);
      if (!sanMove) {
        return submitOnEnter ? { status: 'illegal', reason: 'illegal' } : { status: 'incomplete' };
      }
      try {
        const mv = seqChess.move(sanMove);
        if (!mv) return submitOnEnter ? { status: 'illegal', reason: 'illegal' } : { status: 'incomplete' };
        seqMoves.push({
          from: mv.from,
          to: mv.to,
          promotion: mv.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
        });
      } catch {
        return submitOnEnter ? { status: 'illegal', reason: 'illegal' } : { status: 'incomplete' };
      }
    }
    if (seqMoves.length > 0) return { status: 'execute', moves: seqMoves };
  }

  const singleToken = tokens[0];
  const compact = singleToken.replace(/[\s-=]+/g, '').toLowerCase();

  // Support pasting concatenated coordinate strings (e.g. "e2e4e7e5g1f3" or "E2E4E7E5")
  if (compact.length >= 8 && /^[a-h1-8qrbn]+$/.test(compact)) {
    const seqChess = new Chess(fen);
    const seqMoves: ParsedCoordMove[] = [];
    let idx = 0;
    while (idx + 4 <= compact.length) {
      const from = compact.slice(idx, idx + 2);
      const to = compact.slice(idx + 2, idx + 4);
      if (!/^[a-h][1-8][a-h][1-8]$/.test(from + to)) break;
      const legal = seqChess.moves({ verbose: true }).filter((m) => m.from === from && m.to === to);
      if (legal.length === 0) break;
      const hasPromo = legal.some((m) => Boolean(m.promotion));
      if (hasPromo) {
        const nextChar = compact[idx + 4];
        if (!nextChar || !'qrbn'.includes(nextChar)) break;
        const promo = nextChar as 'q' | 'r' | 'b' | 'n';
        try {
          seqChess.move({ from, to, promotion: promo });
          seqMoves.push({ from, to, promotion: promo });
          idx += 5;
        } catch {
          break;
        }
      } else {
        try {
          seqChess.move({ from, to });
          seqMoves.push({ from, to });
          idx += 4;
        } catch {
          break;
        }
      }
    }
    if (idx === compact.length && seqMoves.length > 0) {
      return { status: 'execute', moves: seqMoves };
    }
  }

  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(compact)) {
    const chess = new Chess(fen);
    const res = tryCoordinateToken(chess, compact, submitOnEnter);
    if (res.move) return { status: 'execute', moves: [res.move] };
    if (res.needsPromotion) return { status: 'needs_promotion' };
    return { status: 'illegal', reason: res.wrongTurn ? 'wrong_turn' : 'illegal' };
  }

  if (/^[a-h][1-8][a-h][1-8].$/.test(compact)) {
    return { status: 'illegal', reason: 'illegal' };
  }

  if (submitOnEnter) {
    const chess = new Chess(fen);
    const sanMove = tryFlexibleSanMove(chess, singleToken);
    if (sanMove) {
      return { status: 'execute', moves: [sanMove] };
    }
    return { status: 'illegal', reason: 'illegal' };
  }

  return { status: 'incomplete' };
}

export interface AnalysisStatsBarProps {
  stats: MainlineAnalysisStats;
  playerSide: 'white' | 'black';
  fen: string;
  disabled?: boolean;
  lang?: AppLanguage;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onPlayMoves?: (moves: ParsedCoordMove[]) => boolean;
}

/**
 * Single-row Stockfish accuracy percentage strip & continuous auto-alternating coordinate input
 * placed directly below MoveStrip above the chessboard.
 */
export const AnalysisStatsBar: React.FC<AnalysisStatsBarProps> = ({
  stats,
  playerSide,
  fen,
  disabled = false,
  lang = 'en',
  inputRef: externalInputRef,
  onPlayMoves,
}) => {
  const t = TRANSLATIONS[lang];
  const internalInputRef = useRef<HTMLInputElement>(null);
  const inputRef = externalInputRef ?? internalInputRef;
  const scrollBeforeFocusRef = useRef<{ x: number; y: number } | null>(null);
  const scrollRestoreRafRef = useRef<number | null>(null);

  const [coordInput, setCoordInput] = useState<string>('');
  const [inputFocused, setInputFocused] = useState<boolean>(false);
  const [inputFeedback, setInputFeedback] = useState<'none' | 'promo' | 'illegal' | 'wrong_turn'>('none');

  useEffect(() => {
    const cancelRestore = () => {
      if (scrollRestoreRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRestoreRafRef.current);
        scrollRestoreRafRef.current = null;
      }
    };
    window.addEventListener('wheel', cancelRestore, { passive: true });
    window.addEventListener('touchmove', cancelRestore, { passive: true });
    return () => {
      cancelRestore();
      window.removeEventListener('wheel', cancelRestore);
      window.removeEventListener('touchmove', cancelRestore);
    };
  }, []);

  const restoreScrollPosition = (x: number, y: number) => {
    if (window.scrollX !== x || window.scrollY !== y) {
      window.scrollTo({ left: x, top: y, behavior: 'instant' as ScrollBehavior });
    }
    if (scrollRestoreRafRef.current !== null) {
      window.cancelAnimationFrame(scrollRestoreRafRef.current);
    }
    scrollRestoreRafRef.current = window.requestAnimationFrame(() => {
      scrollRestoreRafRef.current = null;
      if (window.scrollX !== x || window.scrollY !== y) {
        window.scrollTo({ left: x, top: y, behavior: 'instant' as ScrollBehavior });
      }
    });
  };

  const boardMeta = useMemo(() => {
    try {
      const chess = new Chess(fen);
      return {
        turn: chess.turn(),
        gameOver: chess.isGameOver(),
      };
    } catch {
      return { turn: 'w' as const, gameOver: false };
    }
  }, [fen]);

  useEffect(() => {
    setInputFeedback('none');
  }, [fen]);

  const executeParsedMoves = (moves: ParsedCoordMove[]): boolean => {
    if (!onPlayMoves || moves.length === 0) return false;
    const sx = window.scrollX;
    const sy = window.scrollY;
    const ok = onPlayMoves(moves);
    if (ok) {
      setCoordInput('');
      setInputFeedback('none');
    } else {
      setInputFeedback('illegal');
    }
    restoreScrollPosition(sx, sy);
    return ok;
  };

  const submitCoordInput = () => {
    if (!coordInput.trim()) return;
    const sx = window.scrollX;
    const sy = window.scrollY;
    const parsed = parseContinuousMoveInput(coordInput, fen, true);
    if (parsed.status === 'execute') {
      executeParsedMoves(parsed.moves);
    } else if (parsed.status === 'illegal') {
      setInputFeedback(parsed.reason === 'wrong_turn' ? 'wrong_turn' : 'illegal');
      restoreScrollPosition(sx, sy);
    } else {
      restoreScrollPosition(sx, sy);
    }
  };

  const handleCoordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sx = window.scrollX;
    const sy = window.scrollY;
    const nextVal = e.target.value;
    setCoordInput(nextVal);

    if (!nextVal.trim()) {
      setInputFeedback('none');
      restoreScrollPosition(sx, sy);
      return;
    }

    const parsed = parseContinuousMoveInput(nextVal, fen, false);
    if (parsed.status === 'execute') {
      executeParsedMoves(parsed.moves);
    } else if (parsed.status === 'needs_promotion') {
      setInputFeedback('promo');
      restoreScrollPosition(sx, sy);
    } else if (parsed.status === 'illegal') {
      setInputFeedback(parsed.reason === 'wrong_turn' ? 'wrong_turn' : 'illegal');
      restoreScrollPosition(sx, sy);
    } else {
      setInputFeedback('none');
      restoreScrollPosition(sx, sy);
    }
  };

  const handleCoordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    submitCoordInput();
  };

  const handleCoordKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      submitCoordInput();
      return;
    }
    if (
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'PageUp' ||
      e.key === 'PageDown'
    ) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.key === 'Escape') {
      if (coordInput) {
        setCoordInput('');
        setInputFeedback('none');
      } else {
        inputRef.current?.blur();
      }
    }
  };

  const formatAcc = (v: number | null) => (v === null ? '—' : `${v.toFixed(1)}%`);
  const activeCounts = playerSide === 'white' ? stats.whiteCounts : stats.blackCounts;
  const sideLabel = playerSide === 'white' ? t.white : t.black;
  const sideAnalyzed = Object.values(activeCounts).reduce((sum, count) => sum + count, 0);
  const sideTotal =
    playerSide === 'white' ? Math.ceil(stats.totalMoves / 2) : Math.floor(stats.totalMoves / 2);

  const turnLabel = boardMeta.turn === 'w' ? t.white : t.black;
  const feedbackLabel =
    inputFeedback === 'promo'
      ? t.coordPromoHint
      : inputFeedback === 'wrong_turn'
      ? t.coordWrongTurn(turnLabel)
      : inputFeedback === 'illegal'
      ? t.coordIllegalMove
      : null;

  return (
    <div
      className="mt-1.5 border border-[#383632] bg-[#21201d] rounded-[4px] overflow-hidden scroll-mt-20"
      aria-label={t.statsSummaryAria(sideLabel)}
    >
      {/* Accuracy Points Row (both sides) + Coordinate Move Input */}
      <div className="pl-2.5 sm:pl-3 h-9 flex items-center justify-between gap-2 text-xs overflow-hidden">
        <div className="flex items-center gap-1 sm:gap-2 min-w-0">
          {(() => {
            const isWhiteTurn = !boardMeta.gameOver && boardMeta.turn === 'w';
            const isBlackTurn = !boardMeta.gameOver && boardMeta.turn === 'b';
            return (
              <>
                <span
                  aria-current={isWhiteTurn ? 'true' : undefined}
                  title={isWhiteTurn ? `${t.turn}: ${t.white}` : undefined}
                  className={`inline-flex items-center gap-1.5 px-1.5 sm:px-2 py-0.5 rounded-[3px] border whitespace-nowrap transition-colors ${
                    isWhiteTurn
                      ? 'bg-[#363229] border-[#e0a838]/75 text-white shadow-[0_0_0_1px_rgba(224,168,56,0.16)]'
                      : 'border-transparent text-[#8c877f]'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-[2px] shrink-0 transition-colors ${
                      isWhiteTurn ? 'bg-[#f4f1ea] ring-1 ring-[#e0a838]/70' : 'bg-[#edeae2]/65'
                    }`}
                  />
                  <span className={isWhiteTurn ? 'text-[#ffd67a] font-semibold' : 'text-[#9b968e]'}>
                    {t.white}
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums inline-block min-w-[34px] sm:min-w-[42px] ${
                      isWhiteTurn ? 'text-white' : 'text-[#a8a39b]'
                    }`}
                  >
                    {formatAcc(stats.whiteAccuracy)}
                  </span>
                </span>
                <span aria-hidden="true" className="text-[#4a4640]">·</span>
                <span
                  aria-current={isBlackTurn ? 'true' : undefined}
                  title={isBlackTurn ? `${t.turn}: ${t.black}` : undefined}
                  className={`inline-flex items-center gap-1.5 px-1.5 sm:px-2 py-0.5 rounded-[3px] border whitespace-nowrap transition-colors ${
                    isBlackTurn
                      ? 'bg-[#363229] border-[#e0a838]/75 text-white shadow-[0_0_0_1px_rgba(224,168,56,0.16)]'
                      : 'border-transparent text-[#8c877f]'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-[2px] border shrink-0 transition-colors ${
                      isBlackTurn ? 'bg-[#1a1815] border-[#e0a838]' : 'bg-[#36332e] border-[#6e6a62]'
                    }`}
                  />
                  <span className={isBlackTurn ? 'text-[#ffd67a] font-semibold' : 'text-[#9b968e]'}>
                    {t.black}
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums inline-block min-w-[34px] sm:min-w-[42px] ${
                      isBlackTurn ? 'text-white' : 'text-[#a8a39b]'
                    }`}
                  >
                    {formatAcc(stats.blackAccuracy)}
                  </span>
                </span>
              </>
            );
          })()}
        </div>

        <div className="flex items-center gap-2 h-full shrink-0">
          <span
            className="hidden md:inline text-[11px] font-mono tabular-nums text-[#8a857d] whitespace-nowrap"
            title={t.statsSideTooltip(sideLabel, sideAnalyzed, sideTotal)}
          >
            {sideLabel} {sideAnalyzed}/{sideTotal}
          </span>

          {onPlayMoves && (
            <form
              onSubmit={handleCoordSubmit}
              onClick={() => {
                if (!disabled && !boardMeta.gameOver) {
                  inputRef.current?.focus({ preventScroll: true });
                }
              }}
              title={t.coordInputTitle(turnLabel)}
              className={`h-full flex items-center gap-1.5 px-2.5 border-l border-[#312f2b] bg-[#181714] transition-colors cursor-text ${
                inputFeedback === 'illegal' || inputFeedback === 'wrong_turn'
                  ? 'shadow-[inset_0_-2px_0_#d15656] bg-[#241b1b]'
                  : 'focus-within:bg-[#211f1b] focus-within:shadow-[inset_0_-2px_0_#366b96]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`w-2.5 h-2.5 rounded-[2px] shrink-0 transition-colors ${
                  boardMeta.turn === 'w'
                    ? 'bg-[#edeae2] border border-[#c7c2b8]'
                    : 'bg-[#2a2824] border border-[#7c776e]'
                }`}
              />
              <input
                ref={inputRef}
                type="text"
                value={coordInput}
                onChange={handleCoordChange}
                onKeyDown={handleCoordKeyDown}
                onMouseDown={(e) => {
                  if (!inputFocused && !disabled && !boardMeta.gameOver && !coordInput) {
                    e.preventDefault();
                    inputRef.current?.focus({ preventScroll: true });
                  } else {
                    scrollBeforeFocusRef.current = { x: window.scrollX, y: window.scrollY };
                  }
                }}
                onFocus={() => {
                  setInputFocused(true);
                  const saved = scrollBeforeFocusRef.current;
                  scrollBeforeFocusRef.current = null;
                  if (saved) {
                    restoreScrollPosition(saved.x, saved.y);
                  }
                }}
                onBlur={() => {
                  scrollBeforeFocusRef.current = null;
                  setInputFocused(false);
                }}
                disabled={disabled || boardMeta.gameOver}
                placeholder={boardMeta.gameOver ? t.coordGameOver : t.coordInputPlaceholder}
                aria-label={t.coordInputAria}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                className={`w-[78px] sm:w-[104px] bg-transparent font-mono text-xs focus:outline-none placeholder:text-[#6f6b64] disabled:opacity-45 disabled:cursor-not-allowed ${
                  inputFeedback === 'illegal' || inputFeedback === 'wrong_turn'
                    ? 'text-[#f6a5a5]'
                    : 'text-[#f2efe9]'
                }`}
              />
              {feedbackLabel ? (
                <span
                  className={`text-[10px] font-medium whitespace-nowrap shrink-0 ${
                    inputFeedback === 'promo' ? 'font-mono text-[#f5cf76]' : 'text-[#f27c7c]'
                  }`}
                >
                  {feedbackLabel}
                </span>
              ) : (
                !coordInput &&
                !inputFocused &&
                !disabled &&
                !boardMeta.gameOver && (
                  <kbd
                    aria-hidden="true"
                    className="hidden sm:inline-flex items-center justify-center px-1 h-4 text-[10px] font-mono text-[#78746d] bg-[#23211d] border border-[#36332e] rounded-[2px] select-none shrink-0"
                  >
                    /
                  </kbd>
                )
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

/** Collect the main line sequence from root following childrenIds[0] */
function getMainline(nodes: Record<string, MoveNode>, rootId: string): MoveNode[] {
  const result: MoveNode[] = [];
  let cursor = nodes[rootId];
  while (cursor && cursor.childrenIds.length > 0) {
    const next = nodes[cursor.childrenIds[0]];
    if (!next) break;
    result.push(next);
    cursor = next;
  }
  return result;
}

function collectBranch(nodes: Record<string, MoveNode>, startId: string): MoveNode[] {
  const result: MoveNode[] = [];
  let cursor: MoveNode | undefined = nodes[startId];
  while (cursor) {
    result.push(cursor);
    if (cursor.childrenIds.length === 0) break;
    cursor = nodes[cursor.childrenIds[0]];
  }
  return result;
}

interface MoveStripProps {
  nodes: Record<string, MoveNode>;
  rootId: string;
  currentNodeId: string;
  lang?: AppLanguage;
  onSelectNode: (nodeId: string) => void;
}

/**
 * Single-row horizontally scrollable move ribbon placed above the chessboard.
 * New moves appear from the right and push older moves leftward; scroll never affects the page.
 */
export const MoveStrip: React.FC<MoveStripProps> = ({
  nodes,
  rootId,
  currentNodeId,
  lang = 'en',
  onSelectNode,
}) => {
  const t = TRANSLATIONS[lang];
  const classLabels = CLASSIFICATION_LABELS[lang];
  const stripRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const mainline = getMainline(nodes, rootId);

  // Build flat sequence keeping natural reading order anchored to the right edge
  useEffect(() => {
    const container = stripRef.current;
    const el = activeRef.current;
    if (!container) return;

    if (!el) {
      container.scrollLeft = container.scrollWidth;
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const offsetLeft = elRect.left - containerRect.left + container.scrollLeft;
    const offsetRight = offsetLeft + elRect.width;

    if (offsetLeft < container.scrollLeft + 8) {
      container.scrollLeft = Math.max(0, offsetLeft - 8);
    } else if (offsetRight > container.scrollLeft + container.clientWidth - 8) {
      container.scrollLeft = offsetRight - container.clientWidth + 8;
    }
  }, [currentNodeId, mainline.length]);

  // Smooth horizontal wheel scroll on desktop mouse
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const container = stripRef.current;
    if (!container || container.scrollWidth <= container.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      container.scrollLeft += e.deltaY;
    }
  };

  return (
    <div
      ref={stripRef}
      onWheel={handleWheel}
      className="h-9 w-full bg-[#1e1d1a] border border-[#383632] rounded-[4px] overflow-x-auto overflow-y-hidden flex items-center [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      aria-label={t.moveListAria}
    >
      <div className="flex flex-row items-center justify-end w-max min-w-full px-2 gap-1 h-full">
        {mainline.length === 0 ? (
          <span className="text-[11px] text-[#78746d] whitespace-nowrap pr-1">
            {t.moveStripEmpty}
          </span>
        ) : (
          mainline.map((node, idx) => {
            const isActive = node.id === currentNodeId;
            const moveNum = Math.ceil(node.ply / 2);
            const showNum = node.ply % 2 === 1;
            const meta = node.classification ? CLASSIFICATION_META[node.classification] : null;
            const prefix = showNum ? `${moveNum}.` : idx === 0 ? `${moveNum}...` : '';

            return (
              <button
                key={node.id}
                ref={isActive ? activeRef : undefined}
                type="button"
                onClick={() => onSelectNode(node.id)}
                title={meta ? classLabels[node.classification!] : undefined}
                style={meta ? { borderColor: meta.bgColor } : undefined}
                className={`inline-flex items-center gap-1 px-2 h-6 rounded-[3px] border-[1.5px] font-mono text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  meta ? '' : 'border-transparent'
                } ${
                  isActive
                    ? 'bg-[#366b96] text-white font-semibold'
                    : 'text-[#dcd8d0] hover:bg-[#2f2d29]'
                }`}
              >
                {prefix && (
                  <span className={`text-[11px] tabular-nums ${isActive ? 'text-[#cfe3f5]' : 'text-[#7f7a72]'}`}>
                    {prefix}
                  </span>
                )}
                <span>{node.san}</span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

interface MoveListPanelProps {
  nodes: Record<string, MoveNode>;
  rootId: string;
  currentNodeId: string;
  currentMoveSummary: ActiveMoveSummary | null;
  reviewing: boolean;
  reviewProgress: { done: number; total: number } | null;
  lang?: AppLanguage;
  onStartReview: () => void;
  onSelectNode: (nodeId: string) => void;
}

export const MoveListPanel: React.FC<MoveListPanelProps> = ({
  nodes,
  rootId,
  currentNodeId,
  lang = 'en',
  onSelectNode,
}) => {
  const t = TRANSLATIONS[lang];
  const mainline = getMainline(nodes, rootId);

  // Collect any alternative sideline branches created during analysis
  const sidelines: Array<{ parentMoveLabel: string; branch: MoveNode[]; key: string }> = [];
  for (const node of [nodes[rootId], ...mainline]) {
    if (!node || node.childrenIds.length <= 1) continue;
    for (const altId of node.childrenIds.slice(1)) {
      const branch = collectBranch(nodes, altId);
      if (branch.length > 0) {
        const first = branch[0];
        const mn = Math.ceil(first.ply / 2);
        sidelines.push({
          key: altId,
          parentMoveLabel: first.ply % 2 === 1 ? `${mn}.` : `${mn}...`,
          branch,
        });
      }
    }
  }

  if (sidelines.length === 0) return null;

  return (
    <div className="bg-[#262421] border border-[#383632] rounded-[4px] overflow-hidden shrink-0">
      <div className="bg-[#1a1917] px-3 py-2 max-h-[160px] overflow-y-auto space-y-1.5">
        <div className="text-[11px] text-[#8c877f]">{t.altVariations}</div>
        {sidelines.map((sl) => (
            <div
              key={sl.key}
              className="flex flex-wrap items-center gap-1 text-[11px] font-mono text-[#a5a098]"
            >
              <span className="text-[#6f6b64]">(</span>
              {sl.branch.map((bn, idx) => {
                const isActive = bn.id === currentNodeId;
                const moveNum = Math.ceil(bn.ply / 2);
                const prefix =
                  bn.ply % 2 === 1 ? `${moveNum}.` : idx === 0 ? `${moveNum}...` : '';
                return (
                  <button
                    key={bn.id}
                    type="button"
                    onClick={() => onSelectNode(bn.id)}
                    className={`px-1 rounded-[2px] cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#366b96] text-white font-semibold'
                        : 'hover:bg-[#312f2b] hover:text-[#ece9e2]'
                    }`}
                  >
                    {prefix}
                    {bn.san}
                  </button>
                );
              })}
              <span className="text-[#6f6b64]">)</span>
            </div>
          ))}
      </div>
    </div>
  );
};
