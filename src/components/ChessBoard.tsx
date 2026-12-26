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
    const perps = sortedArrows.map((_, i) => ({
      x: metas[i]?.canonPerpX ?? 0,
      y: metas[i]?.canonPerpY ?? 1,
    }));

    const overlaps = (a: ArrowMeta, b: ArrowMeta) =>
      Math.abs(a.cx - b.cx) < 0.025 &&
      Math.abs(a.cy - b.cy) < 0.025 &&
      Math.abs(a.lineDist - b.lineDist) < 0.08 &&
      Math.min(a.maxT, b.maxT) - Math.max(a.minT, b.minT) > 0.35;

    for (let i = 0; i < n; i++) {
      if (visited[i] || !metas[i]) continue;
      const component: number[] = [i];
      visited[i] = true;
      for (let q = 0; q < component.length; q++) {
        const cur = metas[component[q]]!;
        for (let j = 0; j < n; j++) {
          if (visited[j] || !metas[j]) continue;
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
          const arrowLen = metas[arrowIdx]!.len;
          let rawOffset: number;
          if (k === 2) {
            rawOffset = r === 0 ? -0.25 : 0.25;
          } else if (k === 3) {
            rawOffset = r === 0 ? -0.32 : r === 1 ? 0 : 0.32;
          } else if (k === 4) {
            rawOffset = [-0.42, -0.15, 0.15, 0.42][r];
          } else {
            rawOffset = (r - (k - 1) / 2) * 0.25;
          }
          offsets[arrowIdx] = arrowLen < 1.35 ? rawOffset * 0.82 : rawOffset;
          perps[arrowIdx] = { x: refMeta.canonPerpX, y: refMeta.canonPerpY };
        }
      }
    }

    return sortedArrows.map((arrow, i) => ({
      arrow,
      curveOffset: offsets[i],
      canonPerpX: perps[i].x,
      canonPerpY: perps[i].y,
    }));
  }, [orientation, sortedArrows]);

  const getArrowGeometry = (
    arrow: BoardArrow,
    curveOffset = 0,
    canonPerpX = 0,
    canonPerpY = 1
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
    const headLength = Math.max(0.17, strokeWidth * 2.35);
    const headWidth = Math.max(0.19, strokeWidth * 2.55);
    const startOffset = 0.24;
    const endOffset = 0.1;
    const isCurved = Math.abs(curveOffset) >= 0.005;

    let sx: number;
    let sy: number;
    let ex: number;
    let ey: number;
    let lineEndX: number;
    let lineEndY: number;
    let tipPerpX: number;
    let tipPerpY: number;
    let scx = 0;
    let scy = 0;
    let badgeX: number;
    let badgeY: number;

    if (!isCurved) {
      sx = start.x + ux * startOffset;
      sy = start.y + uy * startOffset;
      ex = end.x - ux * endOffset;
      ey = end.y - uy * endOffset;
      lineEndX = ex - ux * (headLength * 0.78);
      lineEndY = ey - uy * (headLength * 0.78);
      tipPerpX = -uy;
      tipPerpY = ux;
      badgeX = sx + (lineEndX - sx) * 0.5;
      badgeY = sy + (lineEndY - sy) * 0.5;
    } else {
      const midX = (start.x + end.x) / 2;
      const midY = (start.y + end.y) / 2;
      const ctrlX = midX + canonPerpX * (curveOffset * 2);
      const ctrlY = midY + canonPerpY * (curveOffset * 2);

      const d0x = ctrlX - start.x;
      const d0y = ctrlY - start.y;
      const d0Len = Math.hypot(d0x, d0y) || 1;
      const u0x = d0x / d0Len;
      const u0y = d0y / d0Len;

      const d1x = end.x - ctrlX;
      const d1y = end.y - ctrlY;
      const d1Len = Math.hypot(d1x, d1y) || 1;
      const u1x = d1x / d1Len;
      const u1y = d1y / d1Len;

      sx = start.x + u0x * startOffset;
      sy = start.y + u0y * startOffset;
      ex = end.x - u1x * endOffset;
      ey = end.y - u1y * endOffset;
      lineEndX = ex - u1x * (headLength * 0.78);
      lineEndY = ey - u1y * (headLength * 0.78);
      tipPerpX = -u1y;
      tipPerpY = u1x;

      const peakX = midX + canonPerpX * curveOffset;
      const peakY = midY + canonPerpY * curveOffset;
      scx = 2 * peakX - 0.5 * (sx + lineEndX);
      scy = 2 * peakY - 0.5 * (sy + lineEndY);
      badgeX = peakX;
      badgeY = peakY;
    }

    const p1x = ex;
    const p1y = ey;
    const p2x = lineEndX + tipPerpX * (headWidth / 2);
    const p2y = lineEndY + tipPerpY * (headWidth / 2);
    const p3x = lineEndX - tipPerpX * (headWidth / 2);
    const p3y = lineEndY - tipPerpY * (headWidth / 2);

    return {
      start,
      end,
      ux,
      uy,
      strokeWidth,
      isCurved,
      sx,
      sy,
      ex,
      ey,
      lineEndX,
      lineEndY,
      scx,
      scy,
      badgeX,
      badgeY,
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
      const { arrow, curveOffset, canonPerpX, canonPerpY } = curvedArrows[i];
      if (arrow.gpsMultipv === undefined && !arrow.goalText) continue;
      const geom = getArrowGeometry(arrow, curveOffset, canonPerpX, canonPerpY);
      if (!geom) continue;
      const threshold = Math.max(0.22, geom.strokeWidth + 0.12);

      if (!geom.isCurved) {
        const hitStartX = geom.start.x + geom.ux * 0.1;
        const hitStartY = geom.start.y + geom.uy * 0.1;
        if (distanceToSegment(pt.x, pt.y, hitStartX, hitStartY, geom.ex, geom.ey) <= threshold) {
          return arrow;
        }
      } else {
        const tailX = geom.start.x + (geom.sx - geom.start.x) * 0.4;
        const tailY = geom.start.y + (geom.sy - geom.start.y) * 0.4;
        if (distanceToSegment(pt.x, pt.y, tailX, tailY, geom.sx, geom.sy) <= threshold) {
          return arrow;
        }
        let prevX = geom.sx;
        let prevY = geom.sy;
        const segments = 10;
        for (let s = 1; s <= segments; s++) {
          const t = s / segments;
          const mt = 1 - t;
          const nx = mt * mt * geom.sx + 2 * mt * t * geom.scx + t * t * geom.lineEndX;
          const ny = mt * mt * geom.sy + 2 * mt * t * geom.scy + t * t * geom.lineEndY;
          if (distanceToSegment(pt.x, pt.y, prevX, prevY, nx, ny) <= threshold) {
            return arrow;
          }
          prevX = nx;
          prevY = ny;
        }
        if (
          distanceToSegment(pt.x, pt.y, geom.lineEndX, geom.lineEndY, geom.ex, geom.ey) <=
          threshold
        ) {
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

  // Render SVG arrow helper with clean shortened shaft (straight or curved) & crisp arrowhead
  const renderArrow = (
    arrow: BoardArrow,
    key: string,
    curveOffset = 0,
    canonPerpX = 0,
    canonPerpY = 1
  ) => {
    const geom = getArrowGeometry(arrow, curveOffset, canonPerpX, canonPerpY);
    if (!geom) return null;

    const {
      strokeWidth,
      isCurved,
      sx,
      sy,
      lineEndX,
      lineEndY,
      scx,
      scy,
      badgeX,
      badgeY,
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
    const isTrapTextLabel = Boolean(arrow.label && /^trap\b/i.test(arrow.label));
    const isPrimaryTrapLabel = Boolean(
      arrow.label && /^trap(?:\s*1|!)?$/i.test(arrow.label)
    );
    const isCompactNumberLabel = Boolean(
      arrow.label &&
        (arrow.layer === 'vision' ||
          arrow.layer === 'book' ||
          isTrapTextLabel ||
          /^(?:#?\d+|v\d+!?)$/i.test(arrow.label))
    );
    const labelWidth = arrow.label ? Math.max(0.56, arrow.label.length * 0.125 + 0.18) : 0.56;
    const tipFillColor =
      arrow.color === '#e09648' || arrow.color === '#d98236' || arrow.color === '#d98a36'
        ? '#ffe0b8'
        : arrow.layer === 'vision'
        ? '#fff2bd'
        : '#ffffff';
    const curvePathD = isCurved ? `M ${sx} ${sy} Q ${scx} ${scy} ${lineEndX} ${lineEndY}` : '';

    return (
      <g key={key} style={{ pointerEvents: 'none' }}>
        <g opacity={opacity} style={{ pointerEvents: 'none' }}>
          {/* Unified contrast outline pass (shaft + arrowhead) */}
          {isCurved ? (
            <path
              d={curvePathD}
              fill="none"
              stroke={outlineColor}
              strokeWidth={strokeWidth + outlinePad * 2}
              strokeLinecap="round"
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
          {isCurved ? (
            <path
              d={curvePathD}
              fill="none"
              stroke={arrow.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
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
        </g>
        {arrow.label && isCompactNumberLabel && (
          <text
            x={badgeX}
            y={badgeY}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={
              isPrimaryTrapLabel
                ? 0.18
                : isTrapTextLabel
                ? 0.142
                : arrow.label.startsWith('#') || arrow.layer === 'vision' || arrow.layer === 'book'
                ? 0.215
                : 0.2
            }
            fontWeight={isTrapTextLabel && !isPrimaryTrapLabel ? 700 : 800}
            fontFamily="'JetBrains Mono', monospace"
            fill={tipFillColor}
            stroke="#141311"
            strokeWidth={isPrimaryTrapLabel ? 0.062 : isTrapTextLabel ? 0.046 : 0.068}
            strokeLinejoin="round"
            style={{ paintOrder: 'stroke', pointerEvents: 'none' }}
          >
            {arrow.label}
          </text>
        )}
        {arrow.label && !isCompactNumberLabel && (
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

                  {/* Faded Checkmate Potential Square Box ("kotak buram") */}
                  {isMateSquare && (
                    <div
                      className="absolute inset-[3px] rounded-[3px] pointer-events-none z-10"
                      style={{
                        backgroundColor: 'rgba(224, 62, 56, 0.16)',
                        border: '2px solid rgba(248, 113, 113, 0.44)',
                        boxShadow: 'inset 0 0 10px rgba(224, 62, 56, 0.2)',
                        filter: 'blur(0.4px)',
                      }}
                    />
                  )}

                  {/* Faded Best Move Potential Star ("bintang buram") */}
                  {isBestMoveSquare && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                      <svg
                        viewBox="0 0 24 24"
                        className="w-[56%] h-[56%] opacity-[0.34]"
                        style={{ filter: 'blur(0.45px)' }}
                        aria-hidden="true"
                      >
                        <path
                          d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.51L12 17.3l-5.84 3.08 1.11-6.51-4.72-4.6 6.53-.95L12 2.4z"
                          fill="#f5d05c"
                          stroke="#f5d05c"
                          strokeWidth="0.9"
                          strokeLinejoin="round"
                        />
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

                  {/* Subtle corner markers when piece occupies square */}
                  {isMateSquare && (
                    <span
                      className="absolute top-[2px] right-[3px] text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none z-30 opacity-65"
                      style={{
                        color: '#fecaca',
                        textShadow: '0 1px 2px rgba(0,0,0,0.65)',
                      }}
                    >
                      #
                    </span>
                  )}

                  {isBestMoveSquare && (
                    <svg
                      viewBox="0 0 24 24"
                      className="absolute bottom-[2px] left-[3px] w-[11px] h-[11px] pointer-events-none z-30 opacity-55"
                      style={{ filter: 'drop-shadow(0 1px 1px rgba(0,0,0,0.65))' }}
                      aria-hidden="true"
                    >
                      <path
                        d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.51L12 17.3l-5.84 3.08 1.11-6.51-4.72-4.6 6.53-.95L12 2.4z"
                        fill="#f5d05c"
                      />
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
            {curvedArrows.map(({ arrow, curveOffset, canonPerpX, canonPerpY }, idx) =>
              renderArrow(
                arrow,
                `${arrow.layer}-${arrow.from}-${arrow.to}-${idx}`,
                curveOffset,
                canonPerpX,
                canonPerpY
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
