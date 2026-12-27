import React, { useEffect, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Check, Crown, Eraser, FlipVertical2, Hand, RotateCcw, Trash2, X } from 'lucide-react';
import { ChessPiece } from './ChessPieces';
import { TRANSLATIONS, type AppLanguage } from '../utils/i18n';

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PieceColor = 'w' | 'b';

export interface EditorPiece {
  type: PieceType;
  color: PieceColor;
}

export type EditorGrid = Array<Array<EditorPiece | null>>;
export type EditorBrush = 'move' | 'erase' | EditorPiece;

export interface EditorCastling {
  K: boolean;
  Q: boolean;
  k: boolean;
  q: boolean;
}

export interface EditorState {
  grid: EditorGrid;
  turn: PieceColor;
  castling: EditorCastling;
  fullmove: number;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export function createEmptyGrid(): EditorGrid {
  return Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => null));
}

export function createKingsOnlyGrid(): EditorGrid {
  const g = createEmptyGrid();
  g[0][4] = { type: 'k', color: 'b' };
  g[7][4] = { type: 'k', color: 'w' };
  return g;
}

export function fenToEditorState(fen: string): EditorState {
  const parts = fen.trim().split(/\s+/);
  const placement = parts[0] || '8/8/8/8/8/8/8/8';
  const turn: PieceColor = parts[1] === 'b' ? 'b' : 'w';
  const castlingStr = parts[2] || '-';
  const fullmove = Math.max(1, parseInt(parts[5] || '1', 10) || 1);

  const grid = createEmptyGrid();
  const rows = placement.split('/');
  for (let r = 0; r < 8 && r < rows.length; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (f >= 8) break;
      const digit = parseInt(ch, 10);
      if (!Number.isNaN(digit)) {
        f += digit;
      } else {
        const lower = ch.toLowerCase();
        if (['p', 'n', 'b', 'r', 'q', 'k'].includes(lower)) {
          grid[r][f] = {
            type: lower as PieceType,
            color: ch === ch.toUpperCase() ? 'w' : 'b',
          };
        }
        f += 1;
      }
    }
  }

  return {
    grid,
    turn,
    castling: {
      K: castlingStr.includes('K'),
      Q: castlingStr.includes('Q'),
      k: castlingStr.includes('k'),
      q: castlingStr.includes('q'),
    },
    fullmove,
  };
}

export function getAvailableCastling(grid: EditorGrid): EditorCastling {
  const wk = grid[7][4]?.type === 'k' && grid[7][4]?.color === 'w';
  const wrH = grid[7][7]?.type === 'r' && grid[7][7]?.color === 'w';
  const wrA = grid[7][0]?.type === 'r' && grid[7][0]?.color === 'w';
  const bk = grid[0][4]?.type === 'k' && grid[0][4]?.color === 'b';
  const brH = grid[0][7]?.type === 'r' && grid[0][7]?.color === 'b';
  const brA = grid[0][0]?.type === 'r' && grid[0][0]?.color === 'b';
  return {
    K: wk && wrH,
    Q: wk && wrA,
    k: bk && brH,
    q: bk && brA,
  };
}

export function buildEditorFen(state: EditorState): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let rowStr = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = state.grid[r][f];
      if (!p) {
        empty += 1;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += p.color === 'w' ? p.type.toUpperCase() : p.type;
      }
    }
    if (empty > 0) rowStr += String(empty);
    rows.push(rowStr);
  }

  const avail = getAvailableCastling(state.grid);
  let castling = '';
  if (state.castling.K && avail.K) castling += 'K';
  if (state.castling.Q && avail.Q) castling += 'Q';
  if (state.castling.k && avail.k) castling += 'k';
  if (state.castling.q && avail.q) castling += 'q';
  if (!castling) castling = '-';

  return `${rows.join('/')} ${state.turn} ${castling} - 0 ${Math.max(1, state.fullmove)}`;
}

export function validateEditorState(
  state: EditorState,
  lang: AppLanguage
): { valid: true; fen: string } | { valid: false; error: string } {
  const t = TRANSLATIONS[lang];
  let wkCount = 0;
  let bkCount = 0;
  let wkSq: string | null = null;
  let bkSq: string | null = null;

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = state.grid[r][f];
      if (!p) continue;
      if (p.type === 'p' && (r === 0 || r === 7)) {
        return { valid: false, error: t.editErrPawnRank };
      }
      if (p.type === 'k') {
        const sq = FILES[f] + RANKS[r];
        if (p.color === 'w') {
          wkCount += 1;
          wkSq = sq;
        } else {
          bkCount += 1;
          bkSq = sq;
        }
      }
    }
  }

  if (wkCount !== 1 || bkCount !== 1 || !wkSq || !bkSq) {
    return { valid: false, error: t.editErrKings };
  }

  const fen = buildEditorFen(state);
  try {
    const chess = new Chess(fen);
    const nonMovingKingSq = (state.turn === 'w' ? bkSq : wkSq) as Square;
    if (chess.attackers(nonMovingKingSq, state.turn).length > 0) {
      return { valid: false, error: t.editErrOppInCheck };
    }
    return { valid: true, fen: chess.fen() };
  } catch {
    return { valid: false, error: t.editErrInvalidFen };
  }
}

interface PositionEditorPanelProps {
  lang?: AppLanguage;
  editorState: EditorState;
  brush: EditorBrush;
  onChangeBrush: (brush: EditorBrush) => void;
  onChangeTurn: (turn: PieceColor) => void;
  onToggleCastling: (key: keyof EditorCastling) => void;
  onSetStartPos: () => void;
  onSetKingsOnly: () => void;
  onClearBoard: () => void;
  onFlipBoard: () => void;
  onLoadFenDraft: (fen: string) => boolean;
  onApply: () => void;
  onCancel: () => void;
}

const PIECE_ORDER: PieceType[] = ['k', 'q', 'r', 'b', 'n', 'p'];

export const PositionEditorPanel: React.FC<PositionEditorPanelProps> = ({
  lang = 'en',
  editorState,
  brush,
  onChangeBrush,
  onChangeTurn,
  onToggleCastling,
  onSetStartPos,
  onSetKingsOnly,
  onClearBoard,
  onFlipBoard,
  onLoadFenDraft,
  onApply,
  onCancel,
}) => {
  const t = TRANSLATIONS[lang];
  const liveFen = buildEditorFen(editorState);
  const validation = validateEditorState(editorState, lang);
  const availCastling = getAvailableCastling(editorState.grid);

  const [fenDraft, setFenDraft] = useState<string>(liveFen);
  const [fenInputError, setFenInputError] = useState<boolean>(false);

  useEffect(() => {
    setFenDraft(liveFen);
    setFenInputError(false);
  }, [liveFen]);

  const isPieceSelected = (color: PieceColor, type: PieceType) =>
    typeof brush === 'object' && brush.color === color && brush.type === type;

  const handlePieceClick = (color: PieceColor, type: PieceType) => {
    if (isPieceSelected(color, type)) {
      onChangeBrush('move');
    } else {
      onChangeBrush({ color, type });
    }
  };

  return (
    <div className="bg-[#21201d] border border-[#383632] rounded-[4px] p-3 sm:p-3.5 space-y-3">
      {/* Header + Turn Selector ("Tentukan Turn") */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#312f2b]">
        <div className="text-xs font-semibold text-[#edeae2]">
          {t.editPositionTitle}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-[#9c978f] mr-0.5 sm:mr-1">{t.editTurnLabel}:</span>
          <div className="inline-flex items-center p-0.5 bg-[#161512] border border-[#36332f] rounded-[4px]">
            <button
              type="button"
              onClick={() => onChangeTurn('w')}
              title={t.editTurnWhite}
              aria-label={t.editTurnWhite}
              className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                editorState.turn === 'w'
                  ? 'bg-[#edeae2] text-[#191816] font-semibold'
                  : 'text-[#a8a39b] hover:text-white'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-[2px] bg-white border border-[#555] shrink-0" />
              <span className="sm:hidden">{t.white}</span>
              <span className="hidden sm:inline">{t.editTurnWhite}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTurn('b')}
              title={t.editTurnBlack}
              aria-label={t.editTurnBlack}
              className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                editorState.turn === 'b'
                  ? 'bg-[#36332e] text-white border border-[#e0a838]/70 font-semibold'
                  : 'text-[#a8a39b] hover:text-white border border-transparent'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#1b1a18] border border-[#8e8980] shrink-0" />
              <span className="sm:hidden">{t.black}</span>
              <span className="hidden sm:inline">{t.editTurnBlack}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Piece Palette + Tools (White & Black rows, 40px targets) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
          {/* Tools: Move & Erase */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeBrush('move')}
              title={t.editToolMove}
              aria-label={t.editToolMove}
              className={`h-9 w-9 sm:w-auto sm:h-10 sm:px-3 rounded-[4px] border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                brush === 'move'
                  ? 'bg-[#33312c] border-[#e0a838] text-white'
                  : 'bg-[#1a1917] border-[#34312d] text-[#b5b0a8] hover:text-white hover:border-[#57534d]'
              }`}
            >
              <Hand className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="hidden sm:inline">{t.editToolMove}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeBrush(brush === 'erase' ? 'move' : 'erase')}
              title={t.editToolErase}
              aria-label={t.editToolErase}
              className={`h-9 w-9 sm:w-auto sm:h-10 sm:px-3 rounded-[4px] border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                brush === 'erase'
                  ? 'bg-[#462624] border-[#e06c60] text-[#ffd7d4]'
                  : 'bg-[#1a1917] border-[#34312d] text-[#b5b0a8] hover:text-white hover:border-[#57534d]'
              }`}
            >
              <Eraser className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="hidden sm:inline">{t.editToolErase}</span>
            </button>
          </div>

          {/* Quick Board Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onSetStartPos}
              title={t.editStartPos}
              aria-label={t.editStartPos}
              className="h-9 w-9 sm:w-auto sm:px-2.5 rounded-[4px] border border-[#34312d] bg-[#1a1917] hover:bg-[#2c2a26] text-[11px] text-[#ccc7bf] hover:text-white inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 sm:w-3 sm:h-3 shrink-0" />
              <span className="hidden sm:inline">{t.editStartPos}</span>
            </button>
            <button
              type="button"
              onClick={onSetKingsOnly}
              title={t.editKingsOnly}
              aria-label={t.editKingsOnly}
              className="h-9 w-9 sm:w-auto sm:px-2.5 rounded-[4px] border border-[#34312d] bg-[#1a1917] hover:bg-[#2c2a26] text-[11px] text-[#ccc7bf] hover:text-white inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crown className="w-4 h-4 sm:w-3 sm:h-3 shrink-0" />
              <span className="hidden sm:inline">{t.editKingsOnly}</span>
            </button>
            <button
              type="button"
              onClick={onClearBoard}
              title={t.editClearBoard}
              aria-label={t.editClearBoard}
              className="h-9 w-9 sm:w-auto sm:px-2.5 rounded-[4px] border border-[#34312d] bg-[#1a1917] hover:bg-[#2c2a26] text-[11px] text-[#ccc7bf] hover:text-white inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4 sm:w-3 sm:h-3 shrink-0" />
              <span className="hidden sm:inline">{t.editClearBoard}</span>
            </button>
            <button
              type="button"
              onClick={onFlipBoard}
              className="h-9 w-9 sm:w-auto sm:px-2.5 rounded-[4px] border border-[#34312d] bg-[#1a1917] hover:bg-[#2c2a26] text-[11px] text-[#ccc7bf] hover:text-white inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title={t.flipBoard}
              aria-label={t.flipBoard}
            >
              <FlipVertical2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
            </button>
          </div>
        </div>

        {/* Unified White & Black Piece Brushes on Grey Background */}
        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1 bg-[#6e6b65] border border-[#827e77] rounded-[4px] p-1">
          {(['w', 'b'] as const).flatMap((color) =>
            PIECE_ORDER.map((type) => {
              const active = isPieceSelected(color, type);
              return (
                <button
                  key={`${color}-${type}`}
                  type="button"
                  onClick={() => handlePieceClick(color, type)}
                  className={`h-10 w-full flex items-center justify-center rounded-[3px] border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#4f4c46] border-[#e0a838]'
                      : 'bg-transparent border-transparent hover:bg-[#7d7a73]'
                  }`}
                  aria-label={`${color === 'w' ? t.white : t.black} ${type.toUpperCase()}`}
                >
                  <ChessPiece type={type} color={color} className="w-8 h-8" />
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Castling & FEN Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
        <div className="flex flex-wrap items-center gap-2 text-[#a8a39b]">
          <span className="text-[#87827b]">{t.editCastlingLabel}:</span>
          {([
            { key: 'K', label: `${t.white} O-O` },
            { key: 'Q', label: `${t.white} O-O-O` },
            { key: 'k', label: `${t.black} O-O` },
            { key: 'q', label: `${t.black} O-O-O` },
          ] as const).map((c) => {
            const possible = availCastling[c.key];
            const checked = possible && editorState.castling[c.key];
            return (
              <label
                key={c.key}
                className={`inline-flex items-center gap-1 select-none ${
                  possible ? 'cursor-pointer text-[#dcd8d0]' : 'opacity-40 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!possible}
                  checked={checked}
                  onChange={() => onToggleCastling(c.key)}
                  className="accent-[#e0a838] rounded cursor-pointer disabled:cursor-not-allowed"
                />
                <span className="font-mono">{c.label}</span>
              </label>
            );
          })}
        </div>

        <span className="text-[#7f7a72]">{t.editHint}</span>
      </div>

      {/* Live FEN Input / Sync */}
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-mono text-[#87827b] shrink-0">{t.editFenLabel}</span>
        <input
          type="text"
          value={fenDraft}
          onChange={(e) => {
            const val = e.target.value;
            setFenDraft(val);
            const ok = onLoadFenDraft(val);
            setFenInputError(!ok && val.trim().length > 0);
          }}
          className={`flex-1 min-w-0 bg-[#161512] border rounded-[3px] px-2.5 py-1.5 font-mono text-[11px] text-[#e5e2dc] focus:outline-none ${
            fenInputError
              ? 'border-[#e06c60]'
              : 'border-[#34312d] focus:border-[#e0a838]'
          }`}
          spellCheck={false}
        />
      </div>

      {/* Validation Error + Apply / Cancel */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="min-w-0 flex-1">
          {!validation.valid && (
            <p className="text-[11px] text-[#f08b80] leading-snug">{validation.error}</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            title={t.editCancelBtn}
            aria-label={t.editCancelBtn}
            className="h-9 w-9 sm:w-auto sm:h-auto sm:px-3.5 sm:py-1.5 rounded-[4px] border border-[#3a3733] bg-[#1a1917] hover:bg-[#2c2a26] text-xs font-medium text-[#c9c5be] hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.editCancelBtn}</span>
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={onApply}
            title={t.editApplyBtn}
            aria-label={t.editApplyBtn}
            className="h-9 w-9 sm:w-auto sm:h-auto sm:px-4 sm:py-1.5 rounded-[4px] border border-[#4d9e4a]/70 bg-[#3a7a38] hover:bg-[#458f43] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.editApplyBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
