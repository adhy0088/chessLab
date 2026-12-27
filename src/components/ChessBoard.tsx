import React, { useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import {
  BOARD_THEMES,
  BoardArrow,
  BoardColorTheme,
  EngineLine,
  HighlightColor,
  SquareHighlight,
} from '../types/chess';
import { ChessPiece } from './ChessPieces';
import { TRANSLATIONS, type AppLanguage } from '../utils/i18n';

interface ChessBoardProps {
  fen: string;
  orientation: 'white' | 'black';
  theme: BoardColorTheme;
  lastMove: { from: string; to: string } | null;
  arrows: BoardArrow[];
  highlights: SquareHighlight[];
  evalLine: EngineLine | null;
  showEvalBar: boolean;
  evalBarPosition?: 'left' | 'right';
  lastMoveBadge?: {
    square: string;
    symbol: string;
    bgColor: string;
    textColor: string;
    label: string;
  } | null;
  onMove: (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => boolean;
  onAddUserArrow: (from: string, to: string, color: HighlightColor) => void;
  onToggleHighlight: (square: string, color: HighlightColor) => void;
  onClearAnnotations: () => void;
  onArrowClick?: (arrow: BoardArrow) => void;
  editMode?: boolean;
  editBoard?: Array<Array<{ type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: 'w' | 'b' } | null>>;
  editBrush?: 'move' | 'erase' | { type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: 'w' | 'b' };
  onEditClickSquare?: (square: string) => void;
  onEditRightClickSquare?: (square: string) => void;
  onEditMovePiece?: (from: string, to: string) => void;
  onEditDeleteSquare?: (square: string) => void;
  mateSquares?: string[];
  mateSquareColors?: Record<string, string>;
  bestMoveSquare?: string | null;
  lang?: AppLanguage;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

const USER_ARROW_HEX: Record<HighlightColor, string> = {
  green: '#15781b',
  red: '#9c2525',
  blue: '#1b6ea8',
  amber: '#d98a12',
};

const HIGHLIGHT_RGBA: Record<HighlightColor, string> = {
  green: 'rgba(21, 120, 27, 0.5)',
  red: 'rgba(170, 38, 38, 0.52)',
  blue: 'rgba(27, 110, 168, 0.5)',
  amber: 'rgba(217, 138, 18, 0.5)',
};

const THREAT_STAR_PATH =
  'M 0 -0.148 L 0.038 -0.052 L 0.141 -0.046 L 0.061 0.02 L 0.087 0.12 L 0 0.064 L -0.087 0.12 L -0.061 0.02 L -0.141 -0.046 L -0.038 -0.052 Z';

const MateBoxGlyph: React.FC<{ color: string; outlineColor?: string }> = ({
  color,
  outlineColor = '#141311',
}) => (
  <>
    <rect
      x={-0.142}
      y={-0.142}
      width={0.284}
      height={0.284}
      rx={0.055}
      fill={outlineColor}
    />
    <rect
      x={-0.118}
      y={-0.118}
      width={0.236}
      height={0.236}
      rx={0.038}
      fill={outlineColor}
      stroke={color}
      strokeWidth={0.038}
    />
    <text
      x={0}
      y={0.006}
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={0.18}
      fontWeight={900}
      fontFamily="'JetBrains Mono', monospace"
      fill={color}
    >
      #
    </text>
  </>
);

const TacticalStarGlyph: React.FC<{ color: string; outlineColor?: string }> = ({
  color,
  outlineColor = '#141311',
}) => (
  <>
    <path
      d={THREAT_STAR_PATH}
      fill={outlineColor}
      stroke={outlineColor}
      strokeWidth={0.055}
      strokeLinejoin="round"
    />
    <path d={THREAT_STAR_PATH} fill={color} />
  </>
);

function isCompactHeadLabel(arrow: BoardArrow): boolean {
  if (!arrow.label) return false;
  return (
    /^(?:[TtVv#]?\d+!?|[Tt]!?|\d{1,3}%)$/.test(arrow.label.trim())
  );
}

function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '#ffffff';
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.56 ? '#141311' : '#ffffff';
}

function squareToCoord(square: string, orientation: 'white' | 'black'): { x: number; y: number } {
  const f = FILES.indexOf(square[0]);
  const r = RANKS.indexOf(square[1]);
  const col = orientation === 'white' ? f : 7 - f;
  const row = orientation === 'white' ? r : 7 - r;
  return { x: col + 0.5, y: row + 0.5 };
}

function distanceToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function getHighlightColorFromEvent(e: React.MouseEvent | MouseEvent): HighlightColor {
  if (e.shiftKey && e.altKey) return 'amber';
  if (e.shiftKey) return 'red';
  if (e.altKey || e.ctrlKey || e.metaKey) return 'blue';
  return 'green';
}

/** Convert White-normalized score into White fill percentage (0..100) using Lichess tanh-like curve */
function computeEvalBarPercent(line: EngineLine | null): { percent: number; label: string; whiteWinning: boolean } {
  if (!line) return { percent: 50, label: '0.0', whiteWinning: true };
  if (line.scoreType === 'mate') {
    if (line.pvSan[0] === 'Skakmat' || line.pvSan[0] === 'Checkmate') {
      return { percent: 50, label: '#', whiteWinning: true };
    }
    const isWhite = line.scoreValue > 0;
    return {
      percent: isWhite ? 98 : 2,
      label: `M${Math.abs(line.scoreValue)}`,
      whiteWinning: isWhite,
    };
  }
  const cp = line.scoreValue;
  const pawns = cp / 100;
  // Smooth sigmoid curve closely matching Lichess eval bar feel
  const winChance = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  const clamped = Math.max(3, Math.min(97, winChance));
  const absVal = Math.abs(pawns);
  const formatted = absVal >= 10 ? absVal.toFixed(0) : absVal.toFixed(1);
  return {
    percent: clamped,
    label: cp === 0 ? '0.0' : `${cp > 0 ? '+' : '-'}${formatted}`,
    whiteWinning: cp >= 0,
  };
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  orientation,
  theme,
  lastMove,
  arrows,
  highlights,
  evalLine,
  showEvalBar,
  evalBarPosition = 'right',
  lastMoveBadge,
  onMove,
  onAddUserArrow,
  onToggleHighlight,
  onClearAnnotations,
  onArrowClick,
  editMode = false,
  editBoard,
  editBrush = 'move',
  onEditClickSquare,
  onEditRightClickSquare,
  onEditMovePiece,
  onEditDeleteSquare,
  mateSquares,
  mateSquareColors,
  bestMoveSquare,
  lang = 'en',
}) => {
  const t = TRANSLATIONS[lang];
  const boardRef = useRef<HTMLDivElement>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const editHadSelectedBeforeDownRef = useRef<boolean>(false);
  const [draggingPiece, setDraggingPiece] = useState<{
    from: string;
    type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
    color: 'w' | 'b';
    clientX: number;
    clientY: number;
  } | null>(null);
  const [rightDragStart, setRightDragStart] = useState<{
    square: string;
    color: HighlightColor;
  } | null>(null);
  const [rightDragCurrent, setRightDragCurrent] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: 'w' | 'b';
  } | null>(null);

  const palette = BOARD_THEMES[theme];

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);
  const boardMatrix = useMemo(
    () => (editMode && editBoard ? editBoard : chess.board()),
    [chess, editBoard, editMode]
  );
  const inCheck = editMode ? false : chess.inCheck();

  const kingInCheckSquare = useMemo(() => {
    if (editMode || !inCheck) return null;
    const turn = chess.turn();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = boardMatrix[r][f];
        if (p && p.type === 'k' && p.color === turn) {
          return FILES[f] + RANKS[r];
        }
      }
    }
    return null;
  }, [editMode, inCheck, chess, boardMatrix]);

  const legalTargets = useMemo(() => {
    if (editMode || !selectedSquare) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, editMode, selectedSquare]);

  const getBoardCoordFromPoint = (clientX: number, clientY: number): { x: number; y: number } | null => {
    if (!boardRef.current) return null;
    const rect = boardRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 8;
    const y = ((clientY - rect.top) / rect.height) * 8;
    if (x < 0 || y < 0 || x >= 8 || y >= 8) return null;
    return { x, y };
  };

  const getSquareFromPoint = (clientX: number, clientY: number): string | null => {
    const pt = getBoardCoordFromPoint(clientX, clientY);
    if (!pt) return null;
    const col = Math.floor(pt.x);
    const row = Math.floor(pt.y);
    const fileIdx = orientation === 'white' ? col : 7 - col;
    const rankIdx = orientation === 'white' ? row : 7 - row;
    return FILES[fileIdx] + RANKS[rankIdx];
  };

  // Layer ordering: strategy -> book (gray) -> engine (blue) -> vision (gold) -> threat (magenta) -> user -> preview
  // Within the same layer, lower priority number (e.g. step #1) renders LAST so it stays on top of #2, #3...
  const sortedArrows = useMemo(() => {
    const order: Record<BoardArrow['layer'], number> = {
      strategy: 0,
      book: 1,
      engine: 2,
      vision: 3,
      threat: 4,
      user: 5,
      preview: 6,
    };
    return [...arrows].sort((a, b) => {
      const layerDiff = order[a.layer] - order[b.layer];
      if (layerDiff !== 0) return layerDiff;
      const pa = a.priority ?? 999;
      const pb = b.priority ?? 999;
      return pb - pa;
    });
  }, [arrows]);

  const curvedArrows = useMemo(() => {
    interface ArrowMeta {
      idx: number;
      isKnight: boolean;
      start: { x: number; y: number };
      end: { x: number; y: number };
      len: number;
      cx: number;
      cy: number;
      canonPerpX: number;
      canonPerpY: number;
      lineDist: number;
      minT: number;
      maxT: number;
    }

    const metas: Array<ArrowMeta | null> = sortedArrows.map((arrow, idx) => {
      const start = squareToCoord(arrow.from, orientation);
      const end = squareToCoord(arrow.to, orientation);
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.1) return null;
      const adx = Math.round(Math.abs(dx));
      const ady = Math.round(Math.abs(dy));
      const isKnight = (adx === 2 && ady === 1) || (adx === 1 && ady === 2);
      const ux = dx / len;
      const uy = dy / len;
      const flip = Math.abs(ux) > 1e-4 ? ux < 0 : uy < 0;
      const cx = flip ? -ux : ux;
      const cy = flip ? -uy : uy;
      const canonPerpX = -cy;
      const canonPerpY = cx;
      const lineDist = start.x * canonPerpX + start.y * canonPerpY;
      const t1 = start.x * cx + start.y * cy;
      const t2 = end.x * cx + end.y * cy;
      return {
        idx,
        isKnight,
        start,
        end,
        len,
        cx,
        cy,
        canonPerpX,
        canonPerpY,
        lineDist,
        minT: Math.min(t1, t2),
        maxT: Math.max(t1, t2),
      };
    });

    const n = sortedArrows.length;
    const visited = new Array<boolean>(n).fill(false);
    const offsets = new Array<number>(n).fill(0);
    const knightShifts = new Array<number>(n).fill(0);
    const perps = sortedArrows.map((_, i) => ({
      x: metas[i]?.canonPerpX ?? 0,
      y: metas[i]?.canonPerpY ?? 1,
    }));

    const overlaps = (a: ArrowMeta, b: ArrowMeta) =>
      !a.isKnight &&
      !b.isKnight &&
      Math.abs(a.cx - b.cx) < 0.025 &&
      Math.abs(a.cy - b.cy) < 0.025 &&
      Math.abs(a.lineDist - b.lineDist) < 0.08 &&
      Math.min(a.maxT, b.maxT) - Math.max(a.minT, b.minT) > 0.35;

    for (let i = 0; i < n; i++) {
      if (visited[i] || !metas[i] || metas[i]!.isKnight) continue;
      const component: number[] = [i];
      visited[i] = true;
      for (let q = 0; q < component.length; q++) {
        const cur = metas[component[q]]!;
        for (let j = 0; j < n; j++) {
          if (visited[j] || !metas[j] || metas[j]!.isKnight) continue;
          if (overlaps(cur, metas[j]!)) {
            visited[j] = true;
            component.push(j);
          }
        }
      }

      if (component.length >= 2) {
        component.sort((a, b) => a - b);
        const k = component.length;
        const refMeta = metas[component[0]]!;
        for (let r = 0; r < k; r++) {
          const arrowIdx = component[r];
          let rawOffset: number;
          if (k === 2) {
            rawOffset = r === 0 ? -0.11 : 0.11;
          } else if (k === 3) {
            rawOffset = r === 0 ? -0.16 : r === 1 ? 0 : 0.16;
          } else {
            rawOffset = (r - (k - 1) / 2) * 0.12;
          }
          offsets[arrowIdx] = rawOffset;
          perps[arrowIdx] = { x: refMeta.canonPerpX, y: refMeta.canonPerpY };
        }
      }
    }

    // Group identical knight-jump L-arrows (same from -> to) so they stay crisp L-shapes side-by-side
    const knightGroups = new Map<string, number[]>();
    for (let i = 0; i < n; i++) {
      if (!metas[i]?.isKnight) continue;
      const key = `${sortedArrows[i].from}->${sortedArrows[i].to}`;
      const list = knightGroups.get(key) || [];
      list.push(i);
      knightGroups.set(key, list);
    }
    for (const group of knightGroups.values()) {
      const k = group.length;
      if (k < 2) continue;
      for (let r = 0; r < k; r++) {
        const idx = group[r];
        if (k === 2) {
          knightShifts[idx] = r === 0 ? -0.11 : 0.11;
        } else if (k === 3) {
          knightShifts[idx] = r === 0 ? -0.16 : r === 1 ? 0 : 0.16;
        } else {
          knightShifts[idx] = (r - (k - 1) / 2) * 0.12;
        }
      }
    }

    return sortedArrows.map((arrow, i) => ({
      arrow,
      curveOffset: offsets[i],
      knightShift: knightShifts[i],
      canonPerpX: perps[i].x,
      canonPerpY: perps[i].y,
    }));
  }, [orientation, sortedArrows]);

  const getArrowGeometry = (
    arrow: BoardArrow,
    curveOffset = 0,
    canonPerpX = 0,
    canonPerpY = 1,
    knightShift = 0
  ) => {
    const start = squareToCoord(arrow.from, orientation);
    const end = squareToCoord(arrow.to, orientation);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.1) return null;

    const ux = dx / len;
    const uy = dy / len;
    const strokeWidth = arrow.width ?? 0.105;
    const hasHeadLabel = isCompactHeadLabel(arrow);
    const labelLen = arrow.label ? arrow.label.trim().length : 0;
    const minHeadLength = hasHeadLabel
      ? labelLen >= 4
        ? 0.48
        : labelLen === 3
        ? 0.43
        : labelLen === 2
        ? 0.37
        : 0.32
      : 0.17;
    const minHeadWidth = hasHeadLabel
      ? labelLen >= 4
        ? 0.54
        : labelLen === 3
        ? 0.48
        : labelLen === 2
        ? 0.42
        : 0.36
      : 0.19;
    const headLength = Math.max(minHeadLength, strokeWidth * 2.35);
    const headWidth = Math.max(minHeadWidth, strokeWidth * 2.55);
    const startOffset = 0.24;
    const endOffset = 0.1;
    const adx = Math.round(Math.abs(dx));
    const ady = Math.round(Math.abs(dy));
    const isKnightL = (adx === 2 && ady === 1) || (adx === 1 && ady === 2);

    let sx: number;
    let sy: number;
    let ex: number;
    let ey: number;
    let lineEndX: number;
    let lineEndY: number;
    let tipDirX: number;
    let tipDirY: number;
    let tipPerpX: number;
    let tipPerpY: number;
    let cornerX = 0;
    let cornerY = 0;
    let badgeX: number;
    let badgeY: number;

    if (isKnightL) {
      const cornerBase =
        adx === 2 ? { x: end.x, y: start.y } : { x: start.x, y: end.y };
      const u1x = Math.sign(cornerBase.x - start.x);
      const u1y = Math.sign(cornerBase.y - start.y);
      const u2x = Math.sign(end.x - cornerBase.x);
      const u2y = Math.sign(end.y - cornerBase.y);

      const startShiftedX = start.x - u2x * knightShift;
      const startShiftedY = start.y - u2y * knightShift;
      cornerX = cornerBase.x - u2x * knightShift + u1x * knightShift;
      cornerY = cornerBase.y - u2y * knightShift + u1y * knightShift;
      const endShiftedX = end.x + u1x * knightShift;
      const endShiftedY = end.y + u1y * knightShift;

      sx = startShiftedX + u1x * startOffset;
      sy = startShiftedY + u1y * startOffset;
      ex = endShiftedX - u2x * endOffset;
      ey = endShiftedY - u2y * endOffset;
      lineEndX = ex - u2x * (headLength * 0.78);
      lineEndY = ey - u2y * (headLength * 0.78);
      tipDirX = u2x;
      tipDirY = u2y;
      tipPerpX = -u2y;
      tipPerpY = u2x;
      badgeX = sx + (cornerX - sx) * 0.52;
      badgeY = sy + (cornerY - sy) * 0.52;
    } else {
      const shiftX = canonPerpX * curveOffset;
      const shiftY = canonPerpY * curveOffset;
      const shiftedStartX = start.x + shiftX;
      const shiftedStartY = start.y + shiftY;
      const shiftedEndX = end.x + shiftX;
      const shiftedEndY = end.y + shiftY;

      sx = shiftedStartX + ux * startOffset;
      sy = shiftedStartY + uy * startOffset;
      ex = shiftedEndX - ux * endOffset;
      ey = shiftedEndY - uy * endOffset;
      lineEndX = ex - ux * (headLength * 0.78);
      lineEndY = ey - uy * (headLength * 0.78);
      tipDirX = ux;
      tipDirY = uy;
      tipPerpX = -uy;
      tipPerpY = ux;
      badgeX = sx + (lineEndX - sx) * 0.5;
      badgeY = sy + (lineEndY - sy) * 0.5;
    }

    const p1x = ex;
    const p1y = ey;
    const p2x = lineEndX + tipPerpX * (headWidth / 2);
    const p2y = lineEndY + tipPerpY * (headWidth / 2);
    const p3x = lineEndX - tipPerpX * (headWidth / 2);
    const p3y = lineEndY - tipPerpY * (headWidth / 2);
    const headBaseDist = headLength * 0.78;
    const headCenterX = ex - tipDirX * (headBaseDist * 0.67);
    const headCenterY = ey - tipDirY * (headBaseDist * 0.67);

    return {
      start,
      end,
      ux,
      uy,
      strokeWidth,
      isKnightL,
      sx,
      sy,
      ex,
      ey,
      tipDirX,
      tipDirY,
      lineEndX,
      lineEndY,
      cornerX,
      cornerY,
      badgeX,
      badgeY,
      headCenterX,
      headCenterY,
      headWidth,
      p1x,
      p1y,
      p2x,
      p2y,
      p3x,
      p3y,
    };
  };

  const findClickedArrow = (clientX: number, clientY: number): BoardArrow | null => {
    if (!onArrowClick) return null;
    const pt = getBoardCoordFromPoint(clientX, clientY);
    if (!pt) return null;
    for (let i = curvedArrows.length - 1; i >= 0; i--) {
      const { arrow, curveOffset, knightShift, canonPerpX, canonPerpY } = curvedArrows[i];
      if (arrow.gpsMultipv === undefined && !arrow.goalText) continue;
      const geom = getArrowGeometry(arrow, curveOffset, canonPerpX, canonPerpY, knightShift);
      if (!geom) continue;
      const threshold = Math.max(0.22, geom.strokeWidth + 0.12);

      if (geom.isKnightL) {
        if (
          distanceToSegment(pt.x, pt.y, geom.sx, geom.sy, geom.cornerX, geom.cornerY) <= threshold ||
          distanceToSegment(pt.x, pt.y, geom.cornerX, geom.cornerY, geom.ex, geom.ey) <= threshold
        ) {
          return arrow;
        }
      } else {
        const hitStartX = geom.sx - geom.ux * 0.14;
        const hitStartY = geom.sy - geom.uy * 0.14;
        if (distanceToSegment(pt.x, pt.y, hitStartX, hitStartY, geom.ex, geom.ey) <= threshold) {
          return arrow;
        }
      }
    }
    return null;
  };

  const attemptMove = (from: string, to: string) => {
    if (from === to) return false;
    const moves = chess.moves({ square: from as Square, verbose: true });
    const matching = moves.filter((m) => m.to === to);
    if (matching.length === 0) return false;

    const needsPromotion = matching.some((m) => Boolean(m.promotion));
    if (needsPromotion) {
      const piece = chess.get(from as Square);
      setPendingPromotion({ from, to, color: piece?.color || 'w' });
      setSelectedSquare(null);
      return true;
    }

    const ok = onMove(from, to);
    if (ok) {
      setSelectedSquare(null);
      onClearAnnotations();
    }
    return ok;
  };

  const handlePointerDown = (e: React.PointerEvent, squareName: string) => {
    if (editMode) {
      if (e.button === 2) {
        e.preventDefault();
        setSelectedSquare(null);
        onEditRightClickSquare?.(squareName);
        return;
      }
      if (e.button !== 0) return;

      const boardR = RANKS.indexOf(squareName[1]);
      const boardF = FILES.indexOf(squareName[0]);
      const piece = boardMatrix[boardR]?.[boardF] || null;

      if (editBrush === 'move') {
        if (selectedSquare && selectedSquare !== squareName) {
          onEditMovePiece?.(selectedSquare, squareName);
          setSelectedSquare(null);
          return;
        }
        if (piece) {
          editHadSelectedBeforeDownRef.current = selectedSquare === squareName;
          setSelectedSquare(squareName);
          setDraggingPiece({
            from: squareName,
            type: piece.type,
            color: piece.color,
            clientX: e.clientX,
            clientY: e.clientY,
          });
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } else {
          setSelectedSquare(null);
        }
      } else {
        setSelectedSquare(null);
        onEditClickSquare?.(squareName);
      }
      return;
    }

    if (pendingPromotion) return;

    // Right click: draw arrow or highlight square
    if (e.button === 2) {
      e.preventDefault();
      const color = getHighlightColorFromEvent(e.nativeEvent);
      setRightDragStart({ square: squareName, color });
      setRightDragCurrent(squareName);
      return;
    }

    if (e.button !== 0) return;

    // 1. Legal move destination ALWAYS takes top priority over arrows
    if (selectedSquare && legalTargets.has(squareName)) {
      attemptMove(selectedSquare, squareName);
      return;
    }

    const piece = chess.get(squareName as Square);
    const isMovablePiece = Boolean(piece && piece.color === chess.turn());
    const pt = getBoardCoordFromPoint(e.clientX, e.clientY);
    const sqCenter = squareToCoord(squareName, orientation);
    const distFromCenter = pt ? Math.hypot(pt.x - sqCenter.x, pt.y - sqCenter.y) : 0;

    // 2. Clicking on a movable piece always selects/drags it immediately (never blocked by arrows)
    if (isMovablePiece && piece && distFromCenter <= 0.42) {
      setSelectedSquare(squareName);
      setDraggingPiece({
        from: squareName,
        type: piece.type,
        color: piece.color,
        clientX: e.clientX,
        clientY: e.clientY,
      });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    // 3. Otherwise check if the user clicked an arrow shaft on an empty/non-movable area
    const hitArrow = findClickedArrow(e.clientX, e.clientY);
    if (hitArrow && onArrowClick) {
      setSelectedSquare(null);
      onArrowClick(hitArrow);
      return;
    }

    // 4. Fallback for outer corner clicks on a movable piece
    if (isMovablePiece && piece) {
      setSelectedSquare(squareName);
      setDraggingPiece({
        from: squareName,
        type: piece.type,
        color: piece.color,
        clientX: e.clientX,
        clientY: e.clientY,
      });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } else {
      setSelectedSquare(null);
      onClearAnnotations();
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (draggingPiece) {
      setDraggingPiece((prev) =>
        prev ? { ...prev, clientX: e.clientX, clientY: e.clientY } : null
      );
    } else if (rightDragStart) {
      const sq = getSquareFromPoint(e.clientX, e.clientY);
      setRightDragCurrent(sq);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (editMode && draggingPiece) {
      const targetSq = getSquareFromPoint(e.clientX, e.clientY);
      const fromSq = draggingPiece.from;
      setDraggingPiece(null);
      if (!targetSq) {
        onEditDeleteSquare?.(fromSq);
        setSelectedSquare(null);
      } else if (targetSq !== fromSq) {
        onEditMovePiece?.(fromSq, targetSq);
        setSelectedSquare(null);
      } else if (editHadSelectedBeforeDownRef.current) {
        setSelectedSquare(null);
      }
      return;
    }

    if (rightDragStart) {
      const targetSq = getSquareFromPoint(e.clientX, e.clientY);
      if (targetSq) {
        if (targetSq === rightDragStart.square) {
          onToggleHighlight(targetSq, rightDragStart.color);
        } else {
          onAddUserArrow(rightDragStart.square, targetSq, rightDragStart.color);
        }
      }
      setRightDragStart(null);
      setRightDragCurrent(null);
      return;
    }

    if (draggingPiece) {
      const targetSq = getSquareFromPoint(e.clientX, e.clientY);
      const fromSq = draggingPiece.from;
      setDraggingPiece(null);
      if (targetSq && targetSq !== fromSq) {
        attemptMove(fromSq, targetSq);
      }
    }
  };

  const orderedRanks = orientation === 'white' ? RANKS : [...RANKS].reverse();
  const orderedFiles = orientation === 'white' ? FILES : [...FILES].reverse();

  const evalData = useMemo(() => computeEvalBarPercent(evalLine), [evalLine]);
  // Eval bar orientation: White at bottom when orientation === 'white'
  const topIsBlack = orientation === 'white';
  const whiteHeightPct = evalData.percent;

  // Render SVG arrow helper with clean shortened shaft (straight, L-shaped knight, or curved) & crisp arrowhead
  const renderArrow = (
    arrow: BoardArrow,
    key: string,
    curveOffset = 0,
    canonPerpX = 0,
    canonPerpY = 1,
    knightShift = 0
  ) => {
    const geom = getArrowGeometry(arrow, curveOffset, canonPerpX, canonPerpY, knightShift);
    if (!geom) return null;

    const {
      strokeWidth,
      isKnightL,
      sx,
      sy,
      ex,
      ey,
      tipDirX,
      tipDirY,
      lineEndX,
      lineEndY,
      cornerX,
      cornerY,
      badgeX,
      badgeY,
      headCenterX,
      headCenterY,
      p1x,
      p1y,
      p2x,
      p2y,
      p3x,
      p3y,
    } = geom;

    const opacity = arrow.opacity ?? 0.85;
    const outlinePad = Math.max(0.02, Math.min(0.03, strokeWidth * 0.24));
    const isBlackArrow =
      arrow.color.toLowerCase() === '#171614' ||
      arrow.color.toLowerCase() === '#111111' ||
      arrow.color.toLowerCase() === '#000000';
    const outlineColor = isBlackArrow ? '#ece8df' : '#141311';
    const dashArray = arrow.dashed
      ? `0.14 ${(strokeWidth + outlinePad * 2 + 0.085).toFixed(3)}`
      : undefined;
    const compactHeadLabel = isCompactHeadLabel(arrow);
    const labelText = arrow.label?.trim() || '';
    const labelWidth = arrow.label ? Math.max(0.56, arrow.label.length * 0.125 + 0.18) : 0.56;
    const headTextColor = getContrastTextColor(arrow.color);
    const headFontSize =
      labelText.length >= 4
        ? 0.095
        : labelText.length === 3
        ? 0.108
        : labelText.length === 2
        ? 0.124
        : 0.138;
    const shaftPathD = isKnightL
      ? `M ${sx} ${sy} L ${cornerX} ${cornerY} L ${lineEndX} ${lineEndY}`
      : '';

    return (
      <g key={key} style={{ pointerEvents: 'none' }}>
        <g opacity={opacity} style={{ pointerEvents: 'none' }}>
          {/* Unified contrast outline pass (shaft + arrowhead) */}
          {shaftPathD ? (
            <path
              d={shaftPathD}
              fill="none"
              stroke={outlineColor}
              strokeWidth={strokeWidth + outlinePad * 2}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={dashArray}
            />
          ) : (
            <line
              x1={sx}
              y1={sy}
              x2={lineEndX}
              y2={lineEndY}
              stroke={outlineColor}
              strokeWidth={strokeWidth + outlinePad * 2}
              strokeLinecap="round"
              strokeDasharray={dashArray}
            />
          )}
          <polygon
            points={`${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y}`}
            fill={outlineColor}
            stroke={outlineColor}
            strokeWidth={outlinePad * 2}
            strokeLinejoin="round"
          />
          {/* Inner colored fill pass */}
          {shaftPathD ? (
            <path
              d={shaftPathD}
              fill="none"
              stroke={arrow.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={dashArray}
            />
          ) : (
            <line
              x1={sx}
              y1={sy}
              x2={lineEndX}
              y2={lineEndY}
              stroke={arrow.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={dashArray}
            />
          )}
          <polygon points={`${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y}`} fill={arrow.color} />
          {arrow.threatMarker && (
            <g transform={`translate(${ex + tipDirX * 0.045}, ${ey + tipDirY * 0.045})`}>
              {arrow.threatMarker === 'undefended' && (
                <>
                  <circle cx={0} cy={0} r={0.14} fill={outlineColor} />
                  <circle
                    cx={0}
                    cy={0}
                    r={0.102}
                    fill={outlineColor}
                    stroke={arrow.color}
                    strokeWidth={0.048}
                  />
                </>
              )}
              {arrow.threatMarker === 'mate' && (
                <MateBoxGlyph color={arrow.color} outlineColor={outlineColor} />
              )}
              {arrow.threatMarker === 'tactical' && (
                <TacticalStarGlyph color={arrow.color} outlineColor={outlineColor} />
              )}
              {arrow.threatMarker === 'space' && (
                <>
                  <path
                    d="M -0.075 0.132 L -0.075 -0.132 M -0.12 0.132 L -0.03 0.132"
                    fill="none"
                    stroke={outlineColor}
                    strokeWidth={0.09}
                    strokeLinecap="round"
                  />
                  <polygon
                    points="-0.075,-0.128 0.125,-0.056 -0.075,0.016"
                    fill={outlineColor}
                    stroke={outlineColor}
                    strokeWidth={0.058}
                    strokeLinejoin="round"
                  />
                  <path
                    d="M -0.075 0.132 L -0.075 -0.132 M -0.12 0.132 L -0.03 0.132"
                    fill="none"
                    stroke={arrow.color}
                    strokeWidth={0.04}
                    strokeLinecap="round"
                  />
                  <polygon
                    points="-0.075,-0.128 0.125,-0.056 -0.075,0.016"
                    fill={arrow.color}
                    stroke={arrow.color}
                    strokeWidth={0.014}
                    strokeLinejoin="round"
                  />
                </>
              )}
            </g>
          )}
        </g>
        {arrow.label && compactHeadLabel && (
          <text
            x={headCenterX}
            y={headCenterY}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={headFontSize}
            fontWeight={800}
            fontFamily="'JetBrains Mono', monospace"
            fill={headTextColor}
            letterSpacing={labelText.length >= 2 ? '-0.01em' : undefined}
            style={{ pointerEvents: 'none' }}
          >
            {labelText}
          </text>
        )}
        {arrow.label && !compactHeadLabel && (
          <g transform={`translate(${badgeX}, ${badgeY})`} style={{ pointerEvents: 'none' }}>
            <rect
              x={-labelWidth / 2}
              y={-0.145}
              width={labelWidth}
              height={0.29}
              rx={0.07}
              fill="#1a1917"
              fillOpacity={0.92}
              stroke={arrow.color}
              strokeWidth={0.025}
            />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={0.165}
              fontWeight={600}
              fontFamily="'JetBrains Mono', monospace"
              fill="#f3f1ec"
            >
              {arrow.label}
            </text>
          </g>
        )}
      </g>
    );
  };

  const promotionPieceOptions: Array<'q' | 'r' | 'b' | 'n'> = ['q', 'r', 'b', 'n'];

  return (
    <div
      className={`flex items-stretch gap-2 sm:gap-2.5 w-full select-none ${
        evalBarPosition === 'right' ? 'flex-row-reverse' : 'flex-row'
      }`}
    >
      {/* Lichess-style Vertical Evaluation Bar */}
      {showEvalBar && (
        <div
          className="relative w-6 sm:w-7 shrink-0 rounded-[3px] overflow-hidden border border-[#3a3733] bg-[#2a2825] flex flex-col justify-between"
          title={`${t.evalTitle}: ${evalData.label} · ${
            evalLine && Math.abs(evalLine.scoreValue) < 15 && evalLine.scoreType === 'cp'
              ? t.evalBalanced
              : t.evalAdvantage(evalData.whiteWinning ? t.white : t.black)
          }`}
          aria-label={`${t.evalTitle} ${evalData.label}`}
        >
          {/* White background portion anchored via transform */}
          <div
            className="absolute inset-0 bg-[#edeae2] eval-bar-fill origin-bottom"
            style={{
              transform: topIsBlack
                ? `translateY(${100 - whiteHeightPct}%)`
                : `translateY(-${100 - whiteHeightPct}%)`,
            }}
          />
          {/* Subtle 50% midpoint notch */}
          <div className="absolute left-0 right-0 top-1/2 h-px bg-[#b85240]/60 z-10 pointer-events-none" />

          {/* Score text cleanly placed in winning or appropriate end */}
          <span
            className={`relative z-10 text-[10px] font-mono font-semibold tabular-nums text-center pt-1 leading-none ${
              (topIsBlack && !evalData.whiteWinning) || (!topIsBlack && evalData.whiteWinning)
                ? topIsBlack
                  ? 'text-[#f2efe9]'
                  : 'text-[#1e1d1a]'
                : 'opacity-0'
            }`}
          >
            {evalData.label}
          </span>
          <span
            className={`relative z-10 text-[10px] font-mono font-semibold tabular-nums text-center pb-1 leading-none ${
              (topIsBlack && evalData.whiteWinning) || (!topIsBlack && !evalData.whiteWinning)
                ? topIsBlack
                  ? 'text-[#1e1d1a]'
                  : 'text-[#f2efe9]'
                : 'opacity-0'
            }`}
          >
            {evalData.label}
          </span>
        </div>
      )}

      {/* Main 8x8 Interactive Board */}
      <div
        ref={boardRef}
        className={`relative flex-1 aspect-square rounded-[3px] overflow-hidden shadow-[0_10px_28px_rgba(0,0,0,0.45)] border touch-none ${
          editMode ? 'border-[#e0a838] ring-1 ring-[#e0a838]/40' : 'border-[#3a3733]'
        }`}
        onContextMenu={(e) => e.preventDefault()}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
          {orderedRanks.map((rank, rowIdx) =>
            orderedFiles.map((file, colIdx) => {
              const squareName = file + rank;
              const boardR = RANKS.indexOf(rank);
              const boardF = FILES.indexOf(file);
              const isLight = (boardR + boardF) % 2 === 0;
              const piece = boardMatrix[boardR]?.[boardF] || null;

              const isLastMove =
                !editMode &&
                lastMove &&
                (lastMove.from === squareName || lastMove.to === squareName);
              const isSelected = selectedSquare === squareName;
              const isCaptureTarget = !editMode && legalTargets.get(squareName) === true;
              const isQuietTarget = !editMode && legalTargets.get(squareName) === false;
              const isCheckKing = !editMode && kingInCheckSquare === squareName;
              const squareHighlight = editMode
                ? undefined
                : highlights.find((h) => h.square === squareName);
              const isMateSquare = !editMode && Boolean(mateSquares?.includes(squareName));
              const isBestMoveSquare = !editMode && bestMoveSquare === squareName;
              const mateIconColor =
                mateSquareColors?.[squareName] ||
                arrows.find((a) => a.to === squareName && (a.layer === 'threat' || a.layer === 'vision' || a.layer === 'engine'))?.color ||
                '#1687c9';
              const bestMoveIconColor =
                arrows.find(
                  (a) =>
                    a.to === squareName &&
                    (a.layer === 'engine' || a.layer === 'preview') &&
                    a.priority !== undefined &&
                    a.priority <= 1
                )?.color || '#1687c9';

              let bgColor = isLight ? palette.light : palette.dark;
              if (isLastMove || isSelected) {
                bgColor = isLight ? palette.highlightLight : palette.highlightDark;
              }

              const showRankCoord = colIdx === 0;
              const showFileCoord = rowIdx === 7;
              const coordColor = isLight ? palette.coordOnLight : palette.coordOnDark;
              const isBeingDragged = draggingPiece?.from === squareName;

              return (
                <div
                  key={squareName}
                  data-square={squareName}
                  title={
                    lastMoveBadge && lastMoveBadge.square === squareName
                      ? lastMoveBadge.label
                      : undefined
                  }
                  onPointerDown={(e) => handlePointerDown(e, squareName)}
                  className="relative flex items-center justify-center cursor-pointer min-w-0 min-h-0 overflow-hidden"
                  style={{ backgroundColor: bgColor }}
                >
                  {/* User Right-Click Highlight */}
                  {squareHighlight && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        borderRadius: '50%',
                        boxShadow: `inset 0 0 0 4px ${HIGHLIGHT_RGBA[squareHighlight.color]}`,
                      }}
                    />
                  )}

                  {/* Checkmate Potential Icon (Threat # box asset matched to arrow color) */}
                  {isMateSquare && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                      <svg
                        viewBox="-0.18 -0.18 0.36 0.36"
                        className="w-[50%] h-[50%] opacity-[0.4]"
                        aria-hidden="true"
                      >
                        <MateBoxGlyph color={mateIconColor} />
                      </svg>
                    </div>
                  )}

                  {/* Best Move Potential Star (Threat star asset matched to best-move arrow color) */}
                  {isBestMoveSquare && !isMateSquare && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                      <svg
                        viewBox="-0.18 -0.18 0.36 0.36"
                        className="w-[52%] h-[52%] opacity-[0.42]"
                        aria-hidden="true"
                      >
                        <TacticalStarGlyph color={bestMoveIconColor} />
                      </svg>
                    </div>
                  )}

                  {/* Check King Radial Warning Glow */}
                  {isCheckKing && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(255,0,0,0.88) 0%, rgba(231,0,0,0.75) 28%, rgba(169,0,0,0.22) 68%, rgba(158,0,0,0) 88%)',
                      }}
                    />
                  )}

                  {/* Rank coordinate (left edge) */}
                  {showRankCoord && (
                    <span
                      className="absolute top-[2px] left-[3px] text-[10px] sm:text-[11px] font-semibold leading-none pointer-events-none"
                      style={{ color: coordColor }}
                    >
                      {rank}
                    </span>
                  )}

                  {/* File coordinate (bottom edge) */}
                  {showFileCoord && (
                    <span
                      className="absolute bottom-[2px] right-[3px] text-[10px] sm:text-[11px] font-semibold leading-none pointer-events-none"
                      style={{ color: coordColor }}
                    >
                      {file}
                    </span>
                  )}

                  {/* Corner markers matching Threat icon assets & arrow styles when piece occupies square */}
                  {isMateSquare && (
                    <svg
                      viewBox="-0.18 -0.18 0.36 0.36"
                      className="absolute top-[2px] right-[2px] w-[15px] h-[15px] sm:w-[17px] sm:h-[17px] pointer-events-none z-30 opacity-90"
                      aria-hidden="true"
                    >
                      <MateBoxGlyph color={mateIconColor} />
                    </svg>
                  )}

                  {isBestMoveSquare && (
                    <svg
                      viewBox="-0.18 -0.18 0.36 0.36"
                      className="absolute bottom-[2px] left-[2px] w-[15px] h-[15px] sm:w-[17px] sm:h-[17px] pointer-events-none z-30 opacity-90"
                      aria-hidden="true"
                    >
                      <TacticalStarGlyph color={bestMoveIconColor} />
                    </svg>
                  )}

                  {/* Legal Move Indicator (Dot or Capture Ring) */}
                  {isQuietTarget && (
                    <div
                      className="absolute w-[28%] h-[28%] rounded-full pointer-events-none z-10"
                      style={{ backgroundColor: 'rgba(20, 85, 30, 0.42)' }}
                    />
                  )}
                  {isCaptureTarget && (
                    <div
                      className="absolute inset-0 rounded-full pointer-events-none z-10"
                      style={{
                        border: '5px solid rgba(20, 85, 30, 0.38)',
                      }}
                    />
                  )}

                  {/* Piece */}
                  {piece && (
                    <ChessPiece
                      type={piece.type}
                      color={piece.color}
                      className={`w-[88%] h-[88%] z-20 transition-opacity duration-75 ${
                        isBeingDragged ? 'opacity-25' : 'opacity-100'
                      }`}
                    />
                  )}

                  {/* Move Classification Outline on Destination Square */}
                  {!editMode && lastMoveBadge && lastMoveBadge.square === squareName && (
                    <div
                      className="absolute inset-0 z-40 pointer-events-none"
                      style={{
                        boxShadow: `inset 0 0 0 3px ${lastMoveBadge.bgColor}`,
                      }}
                    />
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* SVG Arrow Overlay (Gray Book + Strategy + Lichess Engine + User Annotations) */}
        {!editMode && (
          <svg
            viewBox="0 0 8 8"
            className="absolute inset-0 w-full h-full pointer-events-none z-30"
            aria-hidden="true"
          >
            {curvedArrows.map(({ arrow, curveOffset, knightShift, canonPerpX, canonPerpY }, idx) =>
              renderArrow(
                arrow,
                `${arrow.layer}-${arrow.from}-${arrow.to}-${idx}`,
                curveOffset,
                canonPerpX,
                canonPerpY,
                knightShift
              )
            )}
            {rightDragStart &&
              rightDragCurrent &&
              rightDragCurrent !== rightDragStart.square &&
              renderArrow(
                {
                  from: rightDragStart.square,
                  to: rightDragCurrent,
                  color: USER_ARROW_HEX[rightDragStart.color],
                  opacity: 0.72,
                  width: 0.11,
                  layer: 'user',
                },
                'right-drag-preview'
              )}
          </svg>
        )}

        {/* Pawn Promotion Picker Overlay */}
        {pendingPromotion && (
          <div className="absolute inset-0 z-50 bg-black/45 flex items-center justify-center">
            <div className="bg-[#262421] border border-[#4a4640] rounded-lg p-3 shadow-2xl">
              <p className="text-xs font-medium text-[#c9c5be] text-center mb-2">
                {t.choosePromotion}
              </p>
              <div className="flex items-center gap-1.5">
                {promotionPieceOptions.map((pt) => (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => {
                      onMove(pendingPromotion.from, pendingPromotion.to, pt);
                      setPendingPromotion(null);
                      onClearAnnotations();
                    }}
                    className="w-14 h-14 flex items-center justify-center rounded-md bg-[#36332f] hover:bg-[#4b4741] border border-[#4f4b45] transition-colors cursor-pointer"
                    aria-label={`${t.promoteTo} ${pt}`}
                  >
                    <ChessPiece type={pt} color={pendingPromotion.color} className="w-11 h-11" />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPendingPromotion(null)}
                className="w-full mt-2 py-1 text-xs text-[#a5a098] hover:text-white transition-colors cursor-pointer"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating dragged piece */}
      {draggingPiece && (
        <div
          className="fixed z-[100] pointer-events-none piece-drag-shadow"
          style={{
            left: draggingPiece.clientX,
            top: draggingPiece.clientY,
            width: boardRef.current ? boardRef.current.getBoundingClientRect().width / 8 : 64,
            height: boardRef.current ? boardRef.current.getBoundingClientRect().height / 8 : 64,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <ChessPiece
            type={draggingPiece.type}
            color={draggingPiece.color}
            className="w-full h-full"
          />
        </div>
      )}
    </div>
  );
};
