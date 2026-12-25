import React, { useEffect, useRef } from 'react';
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  FlipVertical2,
  Pencil,
  RotateCcw,
  Sparkles,
  Square,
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

export interface AnalysisStatsBarProps {
  stats: MainlineAnalysisStats;
  playerSide: 'white' | 'black';
  reviewing: boolean;
  reviewProgress: { done: number; total: number } | null;
  lang?: AppLanguage;
  onStartReview: () => void;
}

/**
 * Single-row Stockfish accuracy percentage strip placed directly below MoveStrip above the chessboard.
 */
export const AnalysisStatsBar: React.FC<AnalysisStatsBarProps> = ({
  stats,
  playerSide,
  reviewing,
  reviewProgress,
  lang = 'en',
  onStartReview,
}) => {
  const t = TRANSLATIONS[lang];
  const formatAcc = (v: number | null) => (v === null ? '—' : `${v.toFixed(1)}%`);
  const activeCounts = playerSide === 'white' ? stats.whiteCounts : stats.blackCounts;
  const sideLabel = playerSide === 'white' ? t.white : t.black;
  const sideAnalyzed = Object.values(activeCounts).reduce((sum, count) => sum + count, 0);
  const sideTotal =
    playerSide === 'white' ? Math.ceil(stats.totalMoves / 2) : Math.floor(stats.totalMoves / 2);

  return (
    <div
      className="mt-1.5 border border-[#383632] bg-[#21201d] rounded-[4px] overflow-hidden"
      aria-label={t.statsSummaryAria(sideLabel)}
    >
      {/* Accuracy Points Row (both sides) */}
      <div className="px-3 h-8 flex items-center justify-between gap-2 text-xs overflow-hidden">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#edeae2] shrink-0" />
            <span className={playerSide === 'white' ? 'text-[#e5e2dc] font-medium' : 'text-[#9b968e]'}>
              {t.white}
            </span>
            <span className="font-mono font-semibold tabular-nums text-[#f2efe9] inline-block min-w-[44px]">
              {formatAcc(stats.whiteAccuracy)}
            </span>
          </span>
          <span aria-hidden="true" className="text-[#4a4640]">·</span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#36332e] border border-[#6e6a62] shrink-0" />
            <span className={playerSide === 'black' ? 'text-[#e5e2dc] font-medium' : 'text-[#9b968e]'}>
              {t.black}
            </span>
            <span className="font-mono font-semibold tabular-nums text-[#f2efe9] inline-block min-w-[44px]">
              {formatAcc(stats.blackAccuracy)}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className="hidden sm:inline text-[11px] font-mono tabular-nums text-[#8a857d] whitespace-nowrap"
            title={t.statsSideTooltip(sideLabel, sideAnalyzed, sideTotal)}
          >
            {sideLabel} {sideAnalyzed}/{sideTotal}
          </span>
          <button
            type="button"
            onClick={onStartReview}
            disabled={stats.totalMoves === 0 && !reviewing}
            className={`inline-flex items-center justify-center gap-1 min-w-[68px] px-2 py-0.5 rounded-[3px] text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              reviewing
                ? 'bg-[#e0a838]/20 border-[#e0a838]/70 text-[#ffd67a]'
                : 'bg-[#2a2824] border-[#3f3c37] text-[#dcd8d0] hover:text-white hover:bg-[#36332e]'
            }`}
            title={reviewing ? t.reviewStopTitle : t.reviewStartTitle}
          >
            {reviewing ? (
              <>
                <Square className="w-2.5 h-2.5 fill-current" />
                <span className="font-mono tabular-nums">
                  {reviewProgress ? `${reviewProgress.done}/${reviewProgress.total}` : t.stop}
                </span>
              </>
            ) : (
              <>
                <Sparkles className="w-3 h-3" />
                <span>{t.review}</span>
              </>
            )}
          </button>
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
