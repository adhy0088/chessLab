import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Eye,
  Flame,
  Navigation,
  Pin,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
  Zap,
} from 'lucide-react';
import { OPENING_PRESETS, type BookLookupResult } from '../data/openings';
import {
  formatCpDelta,
  formatScoreForDisplay,
  isPresetGambit,
  scoreToSideCp,
  type HybridDecisionResult,
} from '../utils/gambitEvaluator';
import { TRANSLATIONS, type AppLanguage, type Translations } from '../utils/i18n';
import type {
  BookMoveCandidate,
  BookMoveEval,
  EngineLine,
  EvaluatedGambitGoal,
  OpeningPreset,
  PositionStrategyReport,
  StrategySuggestion,
  TrapAnalysisResult,
  TrapLevel,
  TrapRadarResult,
} from '../types/chess';

export interface TargetOpeningStatus {
  preset: OpeningPreset;
  status: 'on-track' | 'complete' | 'deviated';
  stepIndex: number;
  totalSteps: number;
  nextMove?: {
    from: string;
    to: string;
    uci: string;
    san: string;
    moveNumberLabel: string;
  };
}

const TOLERANCE_OPTIONS = [
  { value: 50, label: '±0.5' },
  { value: 100, label: '±1.0' },
  { value: 150, label: '±1.5' },
  { value: 250, label: '±2.5' },
  { value: 350, label: '±3.5' },
];

interface OpeningPanelProps {
  mode: 'explorer' | 'strategy' | 'repertoire';
  onChangeMode: (mode: 'explorer' | 'strategy' | 'repertoire') => void;
  bookInfo: BookLookupResult;
  strategy: PositionStrategyReport;
  showBookArrows: boolean;
  bookmarkedIds: string[];
  targetOpeningStatus: TargetOpeningStatus | null;
  scoreToleranceCp: number;
  onChangeScoreTolerance: (cp: number) => void;
  hybridDecision: HybridDecisionResult | null;
  gambitGoals: EvaluatedGambitGoal[];
  objectiveEnginePick: { line: EngineLine; reasonId: string; reasonEn: string } | null;
  bookMoveEvals: Record<string, BookMoveEval>;
  bestEngineLine: EngineLine | null;
  currentTurn: 'w' | 'b';
  validatingBook: boolean;
  pinnedStrategy: StrategySuggestion | null;
  hoveredStrategyId: string | null;
  lang?: AppLanguage;
  onToggleBookmark: (openingId: string) => void;
  onSelectTargetOpening: (preset: OpeningPreset | null) => void;
  onPinStrategy: (s: StrategySuggestion | null) => void;
  onHoverStrategy: (s: StrategySuggestion | null) => void;
  onHoverBookMove: (candidate: BookMoveCandidate | null) => void;
  onPlayBookMove: (candidate: BookMoveCandidate) => void;
  onPlayUci: (uci: string) => void;
  onLoadOpening: (preset: OpeningPreset) => void;
  onResetBoard: () => void;
  trapAnalysis: TrapAnalysisResult | null;
  trapRadar: TrapRadarResult | null;
  showTrapArrows: boolean;
  onToggleTrapArrows: () => void;
  showTrapGps: boolean;
  onToggleTrapGps: () => void;
  allowTrapInaccuracy: boolean;
  onToggleAllowTrapInaccuracy: () => void;
  playerSide: 'white' | 'black';
  strategyFocusMode: 'bottom' | 'white' | 'black';
  onChangeStrategyFocus: (mode: 'bottom' | 'white' | 'black') => void;
}

function getTrapLevelMeta(level: TrapLevel | undefined, t: Translations) {
  if (level === 1) {
    return {
      label: t.trapLevel1,
      badgeClass: 'bg-[#1b3622] text-[#80dc8f] border-[#2e633b]',
    };
  }
  if (level === 2) {
    return {
      label: t.trapLevel2,
      badgeClass: 'bg-[#3d2e17] text-[#f5c266] border-[#6e4f1f]',
    };
  }
  return {
    label: t.trapLevel3,
    badgeClass: 'bg-[#3c1e2e] text-[#f48fb1] border-[#6d2d4e]',
  };
}

export const OpeningPanel: React.FC<OpeningPanelProps> = ({
  mode,
  onChangeMode,
  bookInfo,
  strategy,
  bookmarkedIds,
  targetOpeningStatus,
  scoreToleranceCp,
  onChangeScoreTolerance,
  hybridDecision,
  gambitGoals,
  objectiveEnginePick,
  bookMoveEvals,
  bestEngineLine,
  currentTurn,
  validatingBook,
  pinnedStrategy,
  hoveredStrategyId,
  lang = 'en',
  onToggleBookmark,
  onSelectTargetOpening,
  onPinStrategy,
  onHoverStrategy,
  onHoverBookMove,
  onPlayBookMove,
  onPlayUci,
  onLoadOpening,
  onResetBoard,
  trapAnalysis,
  trapRadar,
  showTrapArrows,
  onToggleTrapArrows,
  showTrapGps,
  onToggleTrapGps,
  allowTrapInaccuracy,
  onToggleAllowTrapInaccuracy,
  playerSide,
  strategyFocusMode,
  onChangeStrategyFocus,
}) => {
  const t = TRANSLATIONS[lang];
  const isMyTurn = currentTurn === (playerSide === 'white' ? 'w' : 'b');

  // Book tab state (Opening & Gambit Library + Position Book Moves)
  const [bookSubTab, setBookSubTab] = useState<'library' | 'moves'>('library');
  const [familyFilter, setFamilyFilter] = useState<'all' | 'saved' | 'gambit' | 'e4' | 'd4' | 'flank'>('all');
  const [sideFilter, setSideFilter] = useState<'all' | 'white' | 'black'>('all');
  const [query, setQuery] = useState('');

  // Trap tab state (Trap Radar + Trap Library)
  const [trapLevelFilter, setTrapLevelFilter] = useState<'all' | 'saved' | 1 | 2 | 3>('all');
  const [trapSideFilter, setTrapSideFilter] = useState<'all' | 'white' | 'black'>('all');
  const [trapQuery, setTrapQuery] = useState('');

  const [goalsExpanded, setGoalsExpanded] = useState(true);
  const [trapGoalsExpanded, setTrapGoalsExpanded] = useState(true);

  // Quick book search picker inside the top header div
  const [bookPickerQuery, setBookPickerQuery] = useState('');
  const [bookPickerOpen, setBookPickerOpen] = useState(false);
  const bookPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!bookPickerOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (bookPickerRef.current && !bookPickerRef.current.contains(e.target as Node)) {
        setBookPickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBookPickerOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [bookPickerOpen]);

  const quickBookMatches = useMemo(() => {
    const q = bookPickerQuery.trim().toLowerCase();
    const list = OPENING_PRESETS.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.eco.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        Boolean(p.descriptionEn && p.descriptionEn.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      const idxA = bookmarkedIds.indexOf(a.id);
      const idxB = bookmarkedIds.indexOf(b.id);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return 0;
    });
  }, [bookPickerQuery, bookmarkedIds]);

  // All non-trap Openings & Gambits live in Tab Book
  const allOpeningAndGambitPresets = useMemo(
    () => OPENING_PRESETS.filter((p) => !p.isTrap),
    []
  );

  const filteredBookPresets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = allOpeningAndGambitPresets.filter((p) => {
      if (sideFilter !== 'all' && p.side !== sideFilter) return false;
      if (familyFilter === 'saved' && !bookmarkedIds.includes(p.id)) return false;
      if (familyFilter === 'gambit' && !isPresetGambit(p)) return false;
      if (
        familyFilter !== 'all' &&
        familyFilter !== 'saved' &&
        familyFilter !== 'gambit' &&
        p.family !== familyFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.eco.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        Boolean(p.descriptionEn && p.descriptionEn.toLowerCase().includes(q))
      );
    });

    return [...filtered].sort((a, b) => {
      const idxA = bookmarkedIds.indexOf(a.id);
      const idxB = bookmarkedIds.indexOf(b.id);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return 0;
    });
  }, [allOpeningAndGambitPresets, bookmarkedIds, familyFilter, query, sideFilter]);

  // All Traps live in Tab Trap
  const filteredTrapPresets = useMemo(() => {
    const q = trapQuery.trim().toLowerCase();
    const filtered = OPENING_PRESETS.filter((p) => {
      if (!p.isTrap) return false;
      if (trapSideFilter !== 'all' && p.side !== trapSideFilter) return false;
      if (trapLevelFilter === 'saved' && !bookmarkedIds.includes(p.id)) return false;
      if (
        typeof trapLevelFilter === 'number' &&
        p.trapLevel !== trapLevelFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.eco.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        Boolean(p.descriptionEn && p.descriptionEn.toLowerCase().includes(q))
      );
    });

    return [...filtered].sort((a, b) => (a.trapLevel ?? 9) - (b.trapLevel ?? 9));
  }, [bookmarkedIds, trapLevelFilter, trapQuery, trapSideFilter]);

  return (
    <div className="bg-[#262421] border border-[#383632] rounded-[4px] flex flex-col overflow-hidden h-[580px] lg:h-[680px]">
      {/* Current Opening Header & Searchable Book Selector */}
      <div
        ref={bookPickerRef}
        className="relative px-3.5 py-2.5 border-b border-[#383632] bg-[#21201d] space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#9b968e]">
          <span>
            {bookInfo.eco ? `${bookInfo.eco} · ` : ''}
            {strategy.phase}
          </span>
          <span className={bookInfo.inBook ? 'text-[#c2c7cc]' : 'text-[#847f78]'}>
            {bookInfo.inBook ? t.inBook : t.outOfBook}
          </span>
        </div>

        <div className="flex items-center justify-between gap-1.5">
          <h2 className="text-sm font-semibold text-[#f0ede7] leading-snug truncate">
            {targetOpeningStatus ? targetOpeningStatus.preset.name : bookInfo.openingName}
          </h2>
          {targetOpeningStatus && (
            <button
              type="button"
              onClick={() => {
                onSelectTargetOpening(null);
                setBookPickerQuery('');
              }}
              className="p-0.5 text-[#9b968e] hover:text-white rounded-[2px] hover:bg-[#35322d] transition-colors cursor-pointer shrink-0"
              title={t.allBooksOption}
              aria-label={t.allBooksOption}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Inline searchable Book selector */}
        <div className="relative">
          <Search className="w-3 h-3 text-[#87827b] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={bookPickerQuery}
            onFocus={() => setBookPickerOpen(true)}
            onChange={(e) => {
              setBookPickerQuery(e.target.value);
              setBookPickerOpen(true);
            }}
            placeholder={
              targetOpeningStatus
                ? `${t.selectedBookTag}: ${targetOpeningStatus.preset.name.split('—')[0].trim()}`
                : t.headerBookSearchPlaceholder
            }
            className="w-full bg-[#171614] border border-[#3a3733] rounded-[3px] pl-6 pr-6 py-1 text-[11px] text-[#e5e2dc] placeholder:text-[#7c776f] focus:outline-none focus:border-[#e0a838]"
          />
          {bookPickerQuery && (
            <button
              type="button"
              onClick={() => setBookPickerQuery('')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#87827b] hover:text-white cursor-pointer"
              aria-label={t.cancel}
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {bookPickerOpen && (
          <div className="absolute left-0 right-0 top-full z-30 bg-[#1c1b18] border-b border-x border-[#4a463e] shadow-[0_12px_28px_rgba(0,0,0,0.6)] max-h-60 overflow-y-auto divide-y divide-[#2c2a26]">
            {!bookPickerQuery.trim() && (
              <button
                type="button"
                onClick={() => {
                  onSelectTargetOpening(null);
                  setBookPickerOpen(false);
                }}
                className={`w-full px-3 py-1.5 text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  !targetOpeningStatus
                    ? 'bg-[#2a2824] text-[#ffd67a] font-medium'
                    : 'text-[#bdb8b0] hover:bg-[#282622] hover:text-white'
                }`}
              >
                <span>{t.allBooksOption}</span>
                {!targetOpeningStatus && <Check className="w-3 h-3 shrink-0" />}
              </button>
            )}
            {quickBookMatches.map((preset) => {
              const isActive = targetOpeningStatus?.preset.id === preset.id;
              const isSaved = bookmarkedIds.includes(preset.id);
              const lvl = preset.isTrap ? getTrapLevelMeta(preset.trapLevel, t) : null;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onSelectTargetOpening(preset);
                    setBookPickerQuery('');
                    setBookPickerOpen(false);
                  }}
                  className={`w-full px-3 py-1.5 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isActive
                      ? 'bg-[#332b1c] text-[#ffd67a]'
                      : 'text-[#dedad2] hover:bg-[#2a2824]'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-1.5">
                    {isSaved && <BookmarkCheck className="w-3 h-3 text-[#e8b84f] shrink-0" />}
                    {preset.isTrap ? (
                      <Zap className="w-3 h-3 text-[#f5b027] shrink-0" />
                    ) : isPresetGambit(preset) ? (
                      <Flame className="w-3 h-3 text-[#f29f46] shrink-0" />
                    ) : null}
                    <span className="text-[11px] font-medium truncate">{preset.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {lvl && (
                      <span className={`px-1 py-0.2 rounded-[2px] border text-[9px] font-medium ${lvl.badgeClass}`}>
                        {lvl.label}
                      </span>
                    )}
                    <span className="text-[10px] font-mono text-[#8e8981]">
                      {preset.eco} · {preset.side === 'white' ? t.white : t.black}
                    </span>
                    {isActive && <Check className="w-3 h-3 text-[#e8b84f]" />}
                  </div>
                </button>
              );
            })}
            {quickBookMatches.length === 0 && (
              <div className="px-3 py-2.5 text-[11px] text-[#87827b]">
                {t.emptyMatchingOpenings}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Active Target Trap Vision + Engine Analysis OR Standard Target Opening */}
      {targetOpeningStatus && targetOpeningStatus.preset.isTrap && trapAnalysis ? (
        <div
          className={`px-3 py-2 border-b space-y-2 shrink-0 max-h-[268px] overflow-y-auto ${
            trapAnalysis.condition === 'sprung'
              ? 'border-[#b58122] bg-[#302412]'
              : 'border-[#4a3e28] bg-[#262016]'
          }`}
        >
          {!isMyTurn && (
            <div className="px-2 py-1 rounded-[3px] bg-[#1e1c18] border border-[#3d3322] text-[10.5px] text-[#b8a57e] flex items-center gap-1.5 mb-1.5">
              <span className="w-2 h-2 rounded-full bg-[#8f826d] shrink-0" />
              <span>{t.opponentTurnNotice}</span>
            </div>
          )}
          {/* Header Row: Trap Name, Level Badge, Trap Path Toggle, Unpin */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-semibold">
                <Eye className="w-3.5 h-3.5 shrink-0 text-[#f5b027]" />
                <span className="text-[#ffe29a] truncate">
                  {targetOpeningStatus.preset.name.split('(')[0].trim()}
                </span>
                {(() => {
                  const lvl = getTrapLevelMeta(targetOpeningStatus.preset.trapLevel, t);
                  return (
                    <span className={`px-1 py-0.2 rounded-[2px] border text-[9px] font-medium ${lvl.badgeClass}`}>
                      {lvl.label}
                    </span>
                  );
                })()}
              </div>
              {(targetOpeningStatus.preset.trapPayoffId || targetOpeningStatus.preset.trapPayoffEn) && (
                <p className="text-[10px] text-[#baa98a] mt-0.5 truncate">
                  {t.trapPayoffLabel}:{' '}
                  {lang === 'en'
                    ? targetOpeningStatus.preset.trapPayoffEn
                    : targetOpeningStatus.preset.trapPayoffId}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onToggleTrapGps}
                className={`px-1.5 py-0.5 rounded-[3px] border text-[10px] font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                  showTrapGps
                    ? 'bg-[#e0a838]/20 border-[#e0a838]/70 text-[#ffd67a]'
                    : 'bg-[#1c1a16] border-[#3e3a33] text-[#8f8a82] hover:text-white'
                }`}
                title={t.trapGpsToggleTitle}
              >
                <Navigation className="w-2.5 h-2.5" />
                <span>{t.trapGpsToggle}</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectTargetOpening(null)}
                className="p-1 text-[#b5a382] hover:text-white rounded-[3px] hover:bg-[#3f3524] transition-colors cursor-pointer"
                title={t.unpinTargetTitle}
                aria-label={t.unpinTargetTitle}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Live Game Condition Status Box */}
          <div
            className={`px-2 py-1.5 rounded-[3px] border text-[10.5px] space-y-1 ${
              trapAnalysis.condition === 'sprung'
                ? 'bg-[#3d2a0f] border-[#e0a838]/70 text-[#ffe6a3]'
                : trapAnalysis.condition === 'bait-turn'
                ? 'bg-[#2b2016] border-[#9e662b]/60 text-[#f2cfa0]'
                : 'bg-[#1e1a14] border-[#423829] text-[#ded6c6]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold flex items-center gap-1 truncate">
                {trapAnalysis.condition === 'sprung' ? (
                  <Zap className="w-3 h-3 text-[#ffca4d] shrink-0" />
                ) : (
                  <Crosshair className="w-3 h-3 text-[#e0a838] shrink-0" />
                )}
                <span className="truncate">{trapAnalysis.conditionLabel}</span>
              </span>
              {trapAnalysis.engineScoreText && (
                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-[2px] bg-black/35 text-white shrink-0">
                  SF {trapAnalysis.engineScoreText}
                </span>
              )}
            </div>
            <p className="text-[10px] opacity-90 leading-snug">{trapAnalysis.conditionSummary}</p>
          </div>

          {/* Engine Trap Analysis */}
          <div className="px-2 py-1.5 rounded-[3px] bg-[#191713] border border-[#342f26] space-y-1.5 text-[10px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#cfcabf] flex items-center gap-1">
                <ShieldAlert className="w-3 h-3 text-[#e0a838]" />
                <span>{t.trapEngineAnalysis}</span>
              </span>
              <span
                className={`px-1.5 py-0.2 rounded-[2px] font-medium border ${
                  trapAnalysis.soundness === 'winning' || trapAnalysis.soundness === 'sound'
                    ? 'bg-[#1c3522] border-[#2e633b]/60 text-[#83dc8d]'
                    : trapAnalysis.engineQualityTag === 'inaccuracy'
                    ? 'bg-[#3a2f15] border-[#8f6d24]/70 text-[#ffd67a]'
                    : trapAnalysis.soundness === 'risky'
                    ? 'bg-[#3d211d] border-[#7a372f]/70 text-[#f29589]'
                    : 'bg-[#332a19] border-[#5c4926]/60 text-[#f5ca6e]'
                }`}
              >
                {trapAnalysis.soundnessLabel}
              </span>
            </div>

            {/* Opponent Bait vs Engine Defense comparison */}
            {(trapAnalysis.expectedBaitSan || (trapAnalysis.soundness === 'risky' && trapAnalysis.engineBestSan)) && (
              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5 text-[10px]">
                {trapAnalysis.expectedBaitSan && (
                  <span className="text-[#e6b87a]">
                    {t.trapBaitLabel}: <strong className="font-mono">{trapAnalysis.expectedBaitSan}</strong>
                  </span>
                )}
                {trapAnalysis.engineBestSan && (
                  <span className="text-[#9bc9eb]">
                    {t.trapDefenseLabel}:{' '}
                    <strong className="font-mono">{trapAnalysis.engineBestSan}</strong>
                    {trapAnalysis.engineBestEvalText ? ` (${trapAnalysis.engineBestEvalText})` : ''}
                  </span>
                )}
              </div>
            )}

            {/* Trap GPS Steps Preview */}
            <div className="pt-1 border-t border-[#2b2720] space-y-1">
              <div className="flex items-center justify-between gap-2 text-[9.5px] text-[#9b9488]">
                <span>
                  {trapAnalysis.gpsSource === 'engine-punish'
                    ? t.trapGpsRouteSourcePunish
                    : trapAnalysis.gpsSource === 'engine-recovery'
                    ? t.trapGpsRouteSourceRecovery
                    : t.trapGpsRouteSourceLine}
                </span>
                {trapAnalysis.recommendedPlayUci && trapAnalysis.recommendedPlaySan && (
                  <button
                    type="button"
                    onClick={() => onPlayUci(trapAnalysis.recommendedPlayUci!)}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-[#b87d14] hover:bg-[#d18f19] text-[#14120f] font-semibold cursor-pointer transition-colors"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" />
                    <span>
                      {t.trapPlayVisionBtn}: <span className="font-mono">{trapAnalysis.recommendedPlaySan}</span>
                    </span>
                  </button>
                )}
              </div>

              {trapAnalysis.gpsSteps.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {trapAnalysis.gpsSteps.map((s, idx) => (
                    <button
                      key={`${s.step}-${s.uci}`}
                      type="button"
                      disabled={idx !== 0}
                      onClick={() => idx === 0 && onPlayUci(s.uci)}
                      className={`px-1.5 py-0.5 rounded-[2px] font-mono text-[10px] border transition-colors ${
                        idx === 0
                          ? s.isTrapSide
                            ? 'bg-[#e0a838]/20 border-[#e0a838]/70 text-[#ffe08a] hover:bg-[#e0a838]/35 cursor-pointer font-semibold'
                            : 'bg-[#2ea8f0]/15 border-[#2ea8f0]/55 text-[#9fd8ff] hover:bg-[#2ea8f0]/25 cursor-pointer'
                          : s.isExpectedBait
                          ? 'bg-[#33211a] border-[#593524] text-[#e8a47b] cursor-default'
                          : 'bg-[#22201b] border-[#332f28] text-[#b5afa4] cursor-default'
                      }`}
                    >
                      {s.step}.{s.san}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[10px] text-[#7f796f]">{t.trapGpsEmpty}</p>
              )}
            </div>
          </div>

          {/* Live Goal Trap Focus Tracker */}
          {trapAnalysis.trapGoals.length > 0 && (
            <div className="px-2 py-1.5 rounded-[3px] bg-[#1b1812] border border-[#3d3320] space-y-1">
              <button
                type="button"
                onClick={() => setTrapGoalsExpanded((v) => !v)}
                className="w-full flex items-center justify-between text-[10px] font-semibold text-[#e6cf9c] hover:text-white cursor-pointer"
              >
                <span className="inline-flex items-center gap-1">
                  <Crosshair className="w-3 h-3 text-[#e0a838]" />
                  <span>{t.trapGoalsTitle}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[#b8a57e] font-mono tabular-nums">
                  {trapAnalysis.goalProgressPct}%
                  {trapGoalsExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </span>
              </button>

              {trapGoalsExpanded && (
                <div className="space-y-1 pt-0.5">
                  {trapAnalysis.trapGoals.map((goal) => {
                    const barColor =
                      goal.status === 'achieved'
                        ? 'bg-[#68b868]'
                        : goal.status === 'at-risk'
                        ? 'bg-[#d96255]'
                        : 'bg-[#e0a838]';
                    return (
                      <div key={goal.id} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2 text-[9.5px]">
                          <span className="text-[#e3dccf] truncate">{goal.title}</span>
                          <span className="text-[#9e9482] shrink-0 truncate max-w-[115px]">{goal.detail}</span>
                        </div>
                        <div className="h-1 w-full bg-[#13110d] rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${goal.progress}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Inaccuracy Allowance Toggle & Tolerance Selector */}
          <div className="flex items-center justify-between gap-1.5 pt-0.5 text-[10px] text-[#9e9482]">
            <button
              type="button"
              onClick={onToggleAllowTrapInaccuracy}
              title={t.trapAllowInaccuracyTitle}
              className={`px-1.5 py-0.5 rounded-[3px] border text-[10px] font-medium transition-colors cursor-pointer truncate ${
                allowTrapInaccuracy
                  ? 'bg-[#3a2f15] border-[#8f6d24] text-[#ffd67a]'
                  : 'bg-[#1b1813] border-[#3d372d] text-[#878074] hover:text-white'
              }`}
            >
              {t.trapAllowInaccuracy}
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <label className="flex items-center gap-1" title={t.toleranceTitle}>
                <span>{t.toleranceLabel}</span>
                <select
                  value={scoreToleranceCp}
                  onChange={(e) => onChangeScoreTolerance(Number(e.target.value))}
                  className="bg-[#1b1813] text-[#ffd67a] border border-[#4a3e28] rounded-[3px] px-1 py-0.5 font-mono text-[10px] cursor-pointer focus:outline-none focus:border-[#e0a838]"
                >
                  {TOLERANCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              {targetOpeningStatus.status === 'on-track' && (
                <span className="font-mono tabular-nums">
                  {targetOpeningStatus.stepIndex}/{targetOpeningStatus.totalSteps}
                </span>
              )}
            </div>
          </div>
        </div>
      ) : targetOpeningStatus ? (
        <div className="px-3 py-2 border-b border-[#4a3e28] bg-[#29231a] space-y-2 shrink-0 max-h-[268px] overflow-y-auto">
          {!isMyTurn && (
            <div className="px-2 py-1 rounded-[3px] bg-[#1e1c18] border border-[#3d3322] text-[10.5px] text-[#b8a57e] flex items-center gap-1.5 mb-1.5">
              <span className="w-2 h-2 rounded-full bg-[#8f826d] shrink-0" />
              <span>{t.opponentTurnNotice}</span>
            </div>
          )}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] text-[#e8b84f] font-medium">
                {isPresetGambit(targetOpeningStatus.preset) ? (
                  <Flame className="w-3.5 h-3.5 shrink-0 text-[#f29f46]" />
                ) : (
                  <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="truncate">
                  {t.targetPrefix}: {targetOpeningStatus.preset.name.split('—')[0].trim()}
                </span>
              </div>

              {/* Next move OR dynamic engine handoff */}
              <div className="text-[11px] text-[#c9b999] mt-0.5 tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                {targetOpeningStatus.status === 'on-track' && targetOpeningStatus.nextMove ? (
                  <>
                    <span>{t.nextStepLabel}:</span>
                    <button
                      type="button"
                      onClick={() =>
                        onPlayBookMove({
                          uci: targetOpeningStatus.nextMove!.uci,
                          san: targetOpeningStatus.nextMove!.san,
                          from: targetOpeningStatus.nextMove!.from,
                          to: targetOpeningStatus.nextMove!.to,
                          eco: targetOpeningStatus.preset.eco,
                          openingName: targetOpeningStatus.preset.name,
                          weight: 100,
                          whiteWin: 0,
                          draw: 0,
                          blackWin: 0,
                          note: '',
                        })
                      }
                      className={`font-mono font-semibold hover:underline cursor-pointer ${
                        hybridDecision?.exceedsTolerance ? 'text-[#f39b8f]' : 'text-[#ffd67a]'
                      }`}
                    >
                      {targetOpeningStatus.nextMove.moveNumberLabel} {targetOpeningStatus.nextMove.san}
                    </button>
                    <span className="text-[#8e826b]">
                      ({targetOpeningStatus.stepIndex}/{targetOpeningStatus.totalSteps})
                    </span>
                  </>
                ) : targetOpeningStatus.status === 'complete' ? (
                  <span className="text-[#9ecae8]">{t.hybridComplete}</span>
                ) : (
                  <span className="text-[#9ecae8]">{t.hybridDynamicEngine}</span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectTargetOpening(null)}
              className="p-1 text-[#b5a382] hover:text-white rounded-[3px] hover:bg-[#3f3524] transition-colors cursor-pointer shrink-0"
              title={t.unpinTargetTitle}
              aria-label={t.unpinTargetTitle}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Score Tolerance Control + Hybrid Engine Verdict */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#3b3325] text-[10px]">
            <label
              className="flex items-center gap-1.5 text-[#b5a68c] shrink-0"
              title={t.toleranceTitle}
            >
              <span>{t.toleranceLabel}</span>
              <select
                value={scoreToleranceCp}
                onChange={(e) => onChangeScoreTolerance(Number(e.target.value))}
                className="bg-[#1b1813] text-[#ffd67a] border border-[#4a3e28] rounded-[3px] px-1 py-0.5 font-mono text-[10px] cursor-pointer focus:outline-none focus:border-[#e0a838]"
              >
                {TOLERANCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {hybridDecision && (
              <div className="min-w-0 flex items-center gap-1 justify-end text-right">
                {hybridDecision.status === 'book-synced' && (
                  <span className="inline-flex items-center gap-1 text-[#7ed67e] truncate">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span className="truncate">{t.hybridSynced}</span>
                  </span>
                )}
                {hybridDecision.status === 'within-tolerance' && (
                  <span className="inline-flex items-center gap-1 text-[#ffd67a] font-mono truncate">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {hybridDecision.deltaCpFromBest !== undefined
                        ? `${formatCpDelta(hybridDecision.deltaCpFromBest)} · `
                        : ''}
                      {t.hybridWithinTolerance}
                    </span>
                  </span>
                )}
                {hybridDecision.status === 'exceeds-tolerance' && (
                  <span className="inline-flex items-center gap-1 text-[#f28779] truncate">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span className="truncate font-mono">
                      {hybridDecision.deltaCpFromBest !== undefined
                        ? `${formatCpDelta(hybridDecision.deltaCpFromBest)}!`
                        : t.hybridExceedsTolerance}
                    </span>
                  </span>
                )}
                {hybridDecision.status === 'waiting-engine' && (
                  <span className="text-[#9e9482] truncate">{t.hybridWaiting}</span>
                )}
              </div>
            )}
          </div>

          {/* Action shortcut when tolerance exceeded or dynamic Stockfish objective pick is available */}
          {hybridDecision?.exceedsTolerance && bestEngineLine?.pvUci[0] && (
            <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-[3px] bg-[#3a221f] border border-[#753932] text-[10px]">
              <span className="text-[#f5b4ab] truncate">{t.hybridExceedsTolerance}</span>
              <button
                type="button"
                onClick={() => onPlayUci(bestEngineLine.pvUci[0])}
                className="font-mono font-semibold text-white bg-[#b8463a] hover:bg-[#cf5345] px-1.5 py-0.5 rounded-[2px] cursor-pointer shrink-0 whitespace-nowrap"
              >
                {bestEngineLine.pvSan[0]} ({formatScoreForDisplay(bestEngineLine.scoreType, bestEngineLine.scoreValue)})
              </button>
            </div>
          )}

          {(targetOpeningStatus.status === 'deviated' || targetOpeningStatus.status === 'complete') &&
            objectiveEnginePick &&
            objectiveEnginePick.line.pvUci[0] && (
              <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-[3px] bg-[#1a2733] border border-[#2f516d] text-[10px]">
                <span className="inline-flex items-center gap-1 text-[#9fd2f5] truncate">
                  <Crosshair className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {t.objectivePickPrefix}:{' '}
                    <strong className="font-mono text-white">
                      {objectiveEnginePick.line.pvSan[0]}
                    </strong>{' '}
                    ({lang === 'en' ? objectiveEnginePick.reasonEn : objectiveEnginePick.reasonId})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => onPlayUci(objectiveEnginePick.line.pvUci[0])}
                  className="font-mono font-semibold text-[#d8ebf8] bg-[#1f6ea3] hover:bg-[#2985c2] px-1.5 py-0.5 rounded-[2px] cursor-pointer shrink-0"
                >
                  {t.playBtn}
                </button>
              </div>
            )}

          {/* Live Gambit Objectives Tracker (applies to ALL gambits!) */}
          {gambitGoals.length > 0 && (
            <div className="pt-1 border-t border-[#3b3325]">
              <button
                type="button"
                onClick={() => setGoalsExpanded((v) => !v)}
                className="w-full flex items-center justify-between text-[10px] font-semibold text-[#d9c7a3] hover:text-white cursor-pointer"
              >
                <span className="inline-flex items-center gap-1">
                  <Crosshair className="w-3 h-3 text-[#e0a838]" />
                  <span>{t.gambitGoalsTitle}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[#9c8e75] font-mono">
                  {gambitGoals.filter((g) => g.status === 'achieved').length}/{gambitGoals.length}
                  {goalsExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </span>
              </button>

              {goalsExpanded && (
                <div className="mt-1.5 space-y-1.5">
                  {gambitGoals.map((goal) => {
                    const barColor =
                      goal.status === 'achieved'
                        ? 'bg-[#68b868]'
                        : goal.status === 'at-risk'
                        ? 'bg-[#d96255]'
                        : 'bg-[#e0a838]';
                    const badgeText =
                      goal.status === 'achieved'
                        ? t.goalAchieved
                        : goal.status === 'at-risk'
                        ? t.goalAtRisk
                        : t.goalInProgress;
                    const badgeColor =
                      goal.status === 'achieved'
                        ? 'text-[#7fd47f]'
                        : goal.status === 'at-risk'
                        ? 'text-[#ef897d]'
                        : 'text-[#e8c16b]';
                    return (
                      <div key={goal.id} className="space-y-0.5" title={goal.description}>
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="text-[#e3dccf] truncate">{goal.title}</span>
                          <span className={`shrink-0 font-medium ${badgeColor}`}>{badgeText}</span>
                        </div>
                        <div className="h-1 w-full bg-[#1a1712] rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${goal.progress}%` }}
                          />
                        </div>
                        <p className="text-[9.5px] text-[#9e9482] truncate">{goal.detail}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}

      {/* Active Permanent Strategy Vision Arrow Banner */}
      {pinnedStrategy && (
        <div className="px-3 py-1.5 border-b border-[#4a3e28] bg-[#24201a] flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0 text-[#e8b84f]">
            <Pin className="w-3 h-3 shrink-0" />
            <span className="truncate font-medium">
              {t.activeVisionPrefix}: {pinnedStrategy.title}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onPinStrategy(null)}
            className="text-[#b5a382] hover:text-white cursor-pointer shrink-0"
            title={t.unpinVisionTitle}
            aria-label={t.unpinVisionTitle}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mode Switcher Tabs: Tab #1 = Trap, Tab #2 = Book (Library + Moves), Tab #3 = Strategy */}
      <div className="grid grid-cols-3 border-b border-[#383632] bg-[#1e1d1a] text-xs">
        <button
          type="button"
          onClick={() => onChangeMode('repertoire')}
          className={`py-2 font-medium transition-colors whitespace-nowrap cursor-pointer border-b-2 flex items-center justify-center gap-1 ${
            mode === 'repertoire'
              ? 'text-[#ffd67a] border-[#e0a838] bg-[#262421]'
              : 'text-[#8f8a82] border-transparent hover:text-[#d1cdc6]'
          }`}
        >
          <Zap className="w-3.5 h-3.5 shrink-0" />
          <span>
            {t.tabOpenings}
            {showTrapArrows && trapRadar && trapRadar.candidates.length > 0
              ? ` (${trapRadar.candidates.length})`
              : ''}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onChangeMode('explorer')}
          className={`py-2 font-medium transition-colors whitespace-nowrap cursor-pointer border-b-2 flex items-center justify-center gap-1 ${
            mode === 'explorer'
              ? 'text-[#f2efe9] border-[#9aa0a6] bg-[#262421]'
              : 'text-[#8f8a82] border-transparent hover:text-[#d1cdc6]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>{t.tabBook}</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeMode('strategy')}
          className={`py-2 font-medium transition-colors whitespace-nowrap cursor-pointer border-b-2 ${
            mode === 'strategy'
              ? 'text-[#f2efe9] border-[#9aa0a6] bg-[#262421]'
              : 'text-[#8f8a82] border-transparent hover:text-[#d1cdc6]'
          }`}
        >
          {t.tabStrategy}
        </button>
      </div>

      {/* TAB 2: Book (Opening & Gambit Library for Pinning + Live Position Book Moves) */}
      {mode === 'explorer' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Sub-tab switcher inside Book */}
          <div className="grid grid-cols-2 gap-1 p-1.5 bg-[#1b1a17] border-b border-[#34322e] shrink-0">
            <button
              type="button"
              onClick={() => setBookSubTab('library')}
              className={`py-1 px-2 rounded-[3px] text-[11px] font-medium transition-colors cursor-pointer truncate ${
                bookSubTab === 'library'
                  ? 'bg-[#332c1f] text-[#ffd67a] border border-[#7a5d26]/70'
                  : 'text-[#969188] hover:text-[#e5e2dc]'
              }`}
            >
              {t.bookSubTabLibrary} ({allOpeningAndGambitPresets.length})
            </button>
            <button
              type="button"
              onClick={() => setBookSubTab('moves')}
              className={`py-1 px-2 rounded-[3px] text-[11px] font-medium transition-colors cursor-pointer truncate ${
                bookSubTab === 'moves'
                  ? 'bg-[#35332f] text-white border border-[#545048]'
                  : 'text-[#969188] hover:text-[#e5e2dc]'
              }`}
            >
              {t.bookSubTabMoves} ({bookInfo.candidates.length})
            </button>
          </div>

          {bookSubTab === 'library' ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="p-2.5 border-b border-[#34322e] space-y-2 bg-[#1f1e1b] shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#87827b] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.searchOpeningPlaceholder}
                    className="w-full bg-[#171614] border border-[#3a3733] rounded-[3px] pl-8 pr-2.5 py-1.5 text-xs text-[#e5e2dc] placeholder:text-[#706c65] focus:outline-none focus:border-[#8c9198]"
                  />
                </div>

                <div className="flex items-center gap-1">
                  <div className="flex flex-1 items-center gap-0.5 bg-[#171614] p-0.5 rounded-[3px] border border-[#32302b]">
                    {(
                      [
                        { id: 'all', label: t.sideFilterAll },
                        { id: 'white', label: t.white },
                        { id: 'black', label: t.black },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSideFilter(tab.id)}
                        className={`flex-1 py-0.5 px-1.5 text-[10.5px] font-medium rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          sideFilter === tab.id
                            ? 'bg-[#3c3a36] text-white'
                            : 'text-[#969188] hover:text-[#d8d4cc]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <span className="text-[10px] text-[#9b968e] whitespace-nowrap shrink-0 px-1">
                    {t.bottomSideIndicator(playerSide === 'white' ? t.white : t.black)}
                  </span>
                </div>

                <div className="flex items-center gap-0.5 flex-wrap">
                  {(
                    [
                      { id: 'all', label: t.filterAll },
                      { id: 'saved', label: `${t.filterSaved}(${bookmarkedIds.length})` },
                      { id: 'gambit', label: t.filterGambit },
                      { id: 'e4', label: 'e4' },
                      { id: 'd4', label: 'd4' },
                      { id: 'flank', label: t.filterFlank },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFamilyFilter(tab.id)}
                      className={`flex-1 py-1 text-[10.5px] font-medium rounded-[3px] transition-colors cursor-pointer whitespace-nowrap px-1 ${
                        familyFilter === tab.id
                          ? tab.id === 'gambit'
                            ? 'bg-[#45311c] text-[#ffd08a]'
                            : 'bg-[#3c3a36] text-white'
                          : 'text-[#969188] hover:text-[#d8d4cc]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-[#2f2d29]">
                {filteredBookPresets.map((preset) => {
                  const isBookmarked = bookmarkedIds.includes(preset.id);
                  const isTarget = targetOpeningStatus?.preset.id === preset.id;
                  const isGambit = isPresetGambit(preset);

                  return (
                    <div
                      key={preset.id}
                      className={`px-3 py-2.5 transition-colors ${
                        isTarget ? 'bg-[#2c261b]' : 'hover:bg-[#2f2d29]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onLoadOpening(preset)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                            <span className="text-xs font-semibold text-[#ece9e2] truncate">
                              {preset.name}
                            </span>
                            {isGambit && (
                              <span className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded-[2px] text-[9px] font-semibold bg-[#4a3119] text-[#f5b462] border border-[#6e4621] shrink-0">
                                <Flame className="w-2.5 h-2.5" />
                                <span>{t.gambitBadge}</span>
                              </span>
                            )}
                            <span className="text-[10px] font-mono text-[#969188] shrink-0">
                              {preset.eco} · {preset.side === 'white' ? t.white : t.black}
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-[#8e9297] mt-0.5 truncate">
                            {preset.moves
                              .slice(0, 6)
                              .map((m, i) => (i % 2 === 0 ? `${Math.floor(i / 2) + 1}.${m}` : m))
                              .join(' ')}
                          </p>
                          <p className="text-[11px] text-[#9c978f] mt-1 leading-snug line-clamp-2">
                            {lang === 'en' && preset.descriptionEn ? preset.descriptionEn : preset.description}
                          </p>
                        </button>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleBookmark(preset.id)}
                            className={`p-1 rounded-[3px] transition-colors cursor-pointer ${
                              isBookmarked
                                ? 'text-[#e8b84f] hover:bg-[#3f3524]'
                                : 'text-[#7f7b74] hover:text-[#d8d4cc] hover:bg-[#3a3733]'
                            }`}
                            title={isBookmarked ? t.removeBookmark : t.addBookmark}
                            aria-label={isBookmarked ? t.removeBookmark : t.addBookmark}
                          >
                            {isBookmarked ? (
                              <BookmarkCheck className="w-4 h-4" />
                            ) : (
                              <Bookmark className="w-4 h-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onSelectTargetOpening(isTarget ? null : preset)}
                            className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-medium border transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                              isTarget
                                ? 'bg-[#e0a838]/25 border-[#e0a838]/80 text-[#ffd67a]'
                                : 'border-[#3e3b36] text-[#9c978f] hover:text-white hover:border-[#6e6a62]'
                            }`}
                            title={t.pinOpeningTitle}
                          >
                            <Pin className="w-2.5 h-2.5" />
                            <span>{isTarget ? t.pinnedBtn : t.pinBtn}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {filteredBookPresets.length === 0 && (
                  <div className="p-4 text-center text-xs text-[#87827b]">
                    {familyFilter === 'saved' ? t.emptySavedOpenings : t.emptyMatchingOpenings}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div
              className="flex-1 overflow-y-auto divide-y divide-[#302e2a]"
              onMouseLeave={() => onHoverBookMove(null)}
            >
              {bookInfo.candidates.length > 0 ? (
                <>
                  <div className="px-3 py-1.5 bg-[#1b1a18] text-[11px] text-[#8f8a82] flex items-center justify-between">
                    <span>{validatingBook ? t.validatingMoves : t.bookMovesHint}</span>
                    <span>{t.wdlHeader}</span>
                  </div>
                  {bookInfo.candidates.map((cand, candIdx) => {
                    const isTargetNext = targetOpeningStatus?.nextMove?.uci === cand.uci;
                    const candEval = bookMoveEvals[cand.uci];
                    let deltaFromBest: number | null = null;
                    let exceedsTol = false;
                    if (candEval && bestEngineLine) {
                      const bestCp = scoreToSideCp(bestEngineLine.scoreType, bestEngineLine.scoreValue, currentTurn);
                      const candCp = scoreToSideCp(candEval.scoreType, candEval.scoreValue, currentTurn);
                      deltaFromBest = candCp - bestCp;
                      exceedsTol = Math.abs(deltaFromBest) > scoreToleranceCp && deltaFromBest < -15;
                    }
                    return (
                      <button
                        key={cand.uci}
                        type="button"
                        onMouseEnter={() => onHoverBookMove(cand)}
                        onClick={() => onPlayBookMove(cand)}
                        className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer group ${
                          isTargetNext
                            ? 'bg-[#2f291c] hover:bg-[#3a3222]'
                            : 'hover:bg-[#2f2d29]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-baseline gap-2 min-w-0">
                            <span className="font-mono text-[10px] text-[#7c7872] shrink-0">
                              #{candIdx + 1}
                            </span>
                            <span
                              className={`font-mono text-sm font-semibold ${
                                isTargetNext ? 'text-[#ffd67a]' : 'text-[#ece9e2] group-hover:text-white'
                              }`}
                            >
                              {cand.san}
                            </span>
                            <span className="text-[11px] text-[#9b968e] truncate">
                              {isTargetNext
                                ? `Pin · ${cand.eco}`
                                : `${cand.eco} · ${cand.openingName.split('—')[0].trim()}`}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {candEval && (
                              <span
                                className={`text-[10px] font-mono tabular-nums px-1 py-0.5 rounded-[2px] border ${
                                  exceedsTol
                                    ? 'bg-[#3d2320] border-[#753932] text-[#f29589]'
                                    : deltaFromBest !== null && deltaFromBest >= -15
                                    ? 'bg-[#1d3220] border-[#335e39] text-[#83d483]'
                                    : 'bg-[#24231f] border-[#423f39] text-[#d6d1c8]'
                                }`}
                                title={
                                  deltaFromBest !== null
                                    ? `${formatCpDelta(deltaFromBest)} ${t.vsBestLabel} (d${candEval.depth})`
                                    : `d${candEval.depth}`
                                }
                              >
                                {formatScoreForDisplay(candEval.scoreType, candEval.scoreValue)}
                              </span>
                            )}
                            <span className="text-[11px] font-mono tabular-nums text-[#9aa0a6]">
                              {cand.weight}%
                            </span>
                          </div>
                        </div>

                        {/* Minimal W/D/L distribution bar */}
                        <div className="flex h-1.5 w-full rounded-[2px] overflow-hidden mt-1.5 bg-[#181715]">
                          <div
                            className="bg-[#e6e2da]"
                            style={{ width: `${cand.whiteWin}%` }}
                            title={t.whiteWinTooltip(cand.whiteWin)}
                          />
                          <div
                            className="bg-[#7b7e84]"
                            style={{ width: `${cand.draw}%` }}
                            title={t.drawTooltip(cand.draw)}
                          />
                          <div
                            className="bg-[#34322e]"
                            style={{ width: `${cand.blackWin}%` }}
                            title={t.blackWinTooltip(cand.blackWin)}
                          />
                        </div>

                        <p className="text-[11px] text-[#99948c] mt-1.5 leading-snug">
                          {cand.note}
                        </p>
                      </button>
                    );
                  })}
                </>
              ) : (
                <div className="p-4 space-y-3">
                  <div className="flex items-start gap-2.5 text-[#a5a098]">
                    <BookOpen className="w-4 h-4 mt-0.5 shrink-0 text-[#88837b]" />
                    <div>
                      <p className="text-xs font-medium text-[#d8d4cc]">
                        {t.outOfTheoryTitle}
                      </p>
                      <p className="text-[11px] text-[#918c84] mt-1 leading-relaxed">
                        {t.outOfTheoryDesc}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {targetOpeningStatus?.status === 'deviated' && (
                      <button
                        type="button"
                        onClick={onResetBoard}
                        className="w-full py-2 px-3 rounded-[3px] bg-[#332b1c] hover:bg-[#413622] border border-[#614e2a] text-xs font-medium text-[#ffd67a] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t.resetToBookStart}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onChangeMode('strategy')}
                      className="w-full py-2 px-3 rounded-[3px] bg-[#312f2b] hover:bg-[#3c3934] border border-[#44413b] text-xs font-medium text-[#e5e2dc] transition-colors cursor-pointer"
                    >
                      {t.viewDynamicStrategy}
                    </button>
                  </div>
                </div>
              )}

              {/* Always show a compact live strategic preview below book moves */}
              {strategy.suggestions.length > 0 && (
                <div className="p-3 bg-[#1e1d1a]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold text-[#c5c1b9] flex items-center gap-1.5 min-w-0 truncate">
                      <Compass className="w-3.5 h-3.5 text-[#9aa0a6] shrink-0" />
                      <span className="truncate">
                        {t.posStrategyHint} ({strategy.analyzedSide === 'w' ? t.white : t.black})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeMode('strategy')}
                      className="text-[11px] text-[#8ab4d8] hover:underline cursor-pointer"
                    >
                      {t.details}
                    </button>
                  </div>
                  <div className="space-y-1.5" onMouseLeave={() => onHoverStrategy(null)}>
                    {strategy.suggestions.slice(0, 2).map((s) => {
                      const isPinned = pinnedStrategy?.id === s.id;
                      const isHovered = hoveredStrategyId === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => onPinStrategy(isPinned ? null : s)}
                          onMouseEnter={() => onHoverStrategy(s)}
                          className={`w-full text-left px-2.5 py-2 rounded-[3px] border transition-colors cursor-pointer ${
                            isPinned
                              ? 'bg-[#332c1f] border-[#e0a838] text-[#fff2d1]'
                              : isHovered
                              ? 'bg-[#313235] border-[#8b9097] text-[#f2efe9]'
                              : 'bg-[#262421] border-[#35332f] text-[#cfcbc3] hover:border-[#63666b]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-medium leading-snug">{s.title}</span>
                            {isPinned && <Pin className="w-3 h-3 text-[#e0a838] shrink-0" />}
                          </div>
                          <div className="text-[11px] text-[#959088] mt-0.5 leading-snug">
                            {s.category} · {s.arrows.map((a) => a.label).filter(Boolean).join(', ')}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Dynamic Book Strategy Analyzer (click pins permanent Vision Arrow!) */}
      {mode === 'strategy' && (
        <div
          className="flex-1 overflow-y-auto p-3 space-y-3"
          onMouseLeave={() => onHoverStrategy(null)}
        >
          {/* Strategy Side Focus Switcher (tracks Bottom pieces by default) */}
          <div className="space-y-1.5 pb-2.5 border-b border-[#34322e]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-medium text-[#9b968e] shrink-0">
                {t.strategyFocusLabel}
              </span>
              <div className="flex items-center gap-1 bg-[#1b1a17] p-0.5 rounded-[3px] border border-[#32302b]">
                {(
                  [
                    {
                      id: 'bottom',
                      label: t.strategyFocusBottom(playerSide === 'white' ? t.white : t.black),
                    },
                    { id: 'white', label: t.white },
                    { id: 'black', label: t.black },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeStrategyFocus(opt.id)}
                    className={`px-2 py-0.5 rounded-[2px] text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      strategyFocusMode === opt.id
                        ? 'bg-[#3c3934] text-white'
                        : 'text-[#8e8981] hover:text-[#dad6ce]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {strategy.isPreparation && (
              <div className="px-2 py-1 rounded-[3px] bg-[#1e1d19] border border-[#3a362c] text-[10.5px] text-[#cbb686]">
                {t.strategyPrepNotice(
                  strategy.analyzedSide === 'w' ? t.white : t.black,
                  currentTurn === 'w' ? t.white : t.black
                )}
              </div>
            )}
          </div>

          {/* Positional Context Summary */}
          <div className="space-y-1.5 pb-2.5 border-b border-[#34322e]">
            <div className="text-[11px] text-[#9b968e]">
              {t.structure} · <span className="text-[#dedad2]">{strategy.pawnStructure}</span>
            </div>
            <div className="text-[11px] text-[#9b968e]">
              {t.king} · <span className="text-[#dedad2]">{strategy.kingSafety}</span>
            </div>
            {strategy.materialDiff !== 0 && (
              <div className="text-[11px] text-[#9b968e]">
                {t.material} ·{' '}
                <span className="font-mono tabular-nums text-[#dedad2]">
                  {strategy.materialDiff > 0
                    ? `${t.white} +${strategy.materialDiff}`
                    : `${t.black} +${Math.abs(strategy.materialDiff)}`}
                </span>
              </div>
            )}
          </div>

          {/* Clickable Book Strategy Choices */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-[#a5a098]">
                {t.strategyClickHint}
              </p>
              {pinnedStrategy && (
                <button
                  type="button"
                  onClick={() => onPinStrategy(null)}
                  className="text-[11px] text-[#e8b84f] hover:underline shrink-0 cursor-pointer"
                >
                  {t.unpin}
                </button>
              )}
            </div>
            {strategy.suggestions.map((s) => {
              const isPinned = pinnedStrategy?.id === s.id;
              const isHovered = hoveredStrategyId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onMouseEnter={() => onHoverStrategy(s)}
                  onClick={() => onPinStrategy(isPinned ? null : s)}
                  className={`w-full text-left p-2.5 rounded-[3px] border transition-colors cursor-pointer ${
                    isPinned
                      ? 'bg-[#332c1f] border-[#e0a838] text-[#fff2d1]'
                      : isHovered
                      ? 'bg-[#333438] border-[#9aa0a6] text-white'
                      : 'bg-[#1e1d1a] border-[#35332f] text-[#dad6ce] hover:border-[#6e7278]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold leading-snug">{s.title}</span>
                    <span className="inline-flex items-center gap-1 text-[10px] shrink-0 text-[#9a9ea4]">
                      {isPinned && <Pin className="w-3 h-3 text-[#e0a838]" />}
                      <span>{isPinned ? t.visionLabel : s.category}</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-[#a59f96] mt-1 leading-relaxed">
                    {s.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Dual-side strategic plans (bottom side shown first) */}
          <div className="pt-2 border-t border-[#34322e] space-y-2.5">
            {(playerSide === 'black'
              ? ([
                  { side: 'black', heading: `${t.blackPlan} · ${t.yourSideTag}`, text: strategy.blackPlan },
                  { side: 'white', heading: t.whitePlan, text: strategy.whitePlan },
                ] as const)
              : ([
                  { side: 'white', heading: `${t.whitePlan} · ${t.yourSideTag}`, text: strategy.whitePlan },
                  { side: 'black', heading: t.blackPlan, text: strategy.blackPlan },
                ] as const)
            ).map((plan) => (
              <div key={plan.side}>
                <h3
                  className={`text-[11px] font-semibold mb-0.5 ${
                    plan.side === playerSide ? 'text-[#edeae2]' : 'text-[#b8b3aa]'
                  }`}
                >
                  {plan.heading}
                </h3>
                <p className="text-[11px] text-[#a5a098] leading-relaxed">{plan.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 1: Live Trap Radar + Trap Library */}
      {mode === 'repertoire' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Live Automatic Trap Radar Card (when no trap is manually pinned) */}
          {!targetOpeningStatus && (
            <div className="px-3 py-2 border-b border-[#3d3422] bg-[#211d15] space-y-1.5 shrink-0 max-h-[210px] overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#ffd67a] flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[#f5b027] shrink-0" />
                  <span>{t.trapRadarTitle}</span>
                </span>
                <span className="text-[9.5px] font-mono px-1.5 py-0.2 rounded-[2px] bg-[#362c18] border border-[#6e5626] text-[#f5cf76]">
                  {t.trapRadarAutoTag} · {playerSide === 'white' ? t.white : t.black}
                </span>
              </div>

              {!showTrapArrows ? (
                <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[3px] bg-[#191713] border border-[#342f26] text-[10.5px] text-[#a59f96]">
                  <span className="leading-snug">{t.trapRadarOffNotice}</span>
                  <button
                    type="button"
                    onClick={onToggleTrapArrows}
                    className="px-2 py-0.5 rounded-[2px] bg-[#e0a838]/20 border border-[#e0a838]/70 text-[#ffd67a] text-[10px] font-semibold shrink-0 cursor-pointer hover:bg-[#e0a838]/30"
                  >
                    {t.toggleTrap} ON
                  </button>
                </div>
              ) : trapRadar && trapRadar.candidates.length > 0 ? (
                <div className="space-y-1.5">
                  {trapRadar.candidates.slice(0, 4).map((cand) => {
                    const tierBadge =
                      cand.likelihoodTier === 'ready'
                        ? 'bg-[#3d2a0f] border-[#f5b027] text-[#ffe29a]'
                        : cand.likelihoodTier === 'high'
                        ? 'bg-[#2e2715] border-[#b5872a] text-[#ffd67a]'
                        : cand.likelihoodTier === 'medium'
                        ? 'bg-[#262118] border-[#6b5530] text-[#e6c483]'
                        : 'bg-[#211d18] border-[#4d4234] text-[#b5aa99]';
                    const soundColor =
                      cand.analysis.soundness === 'winning' || cand.analysis.soundness === 'sound'
                        ? 'text-[#83dc8d]'
                        : cand.analysis.soundness === 'risky'
                        ? 'text-[#f29589]'
                        : 'text-[#ffd67a]';
                    return (
                      <div
                        key={cand.preset.id}
                        className="px-2 py-1.5 rounded-[3px] bg-[#181612] border border-[#362f22] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-semibold text-[#f2ece1] truncate">
                            {cand.preset.name.split('(')[0].trim()}
                          </span>
                          <span className={`px-1.5 py-0.2 rounded-[2px] border text-[9.5px] font-mono font-semibold shrink-0 ${tierBadge}`}>
                            {cand.likelihoodPct}% · {cand.likelihoodLabel}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <div className="flex items-center gap-1.5 min-w-0 truncate">
                            <span className={`font-medium ${soundColor}`}>
                              {cand.analysis.soundnessLabel}
                            </span>
                            {cand.baitHint && (
                              <>
                                <span className="text-[#595246]">·</span>
                                <span className="text-[#cbb58b] truncate">{cand.baitHint}</span>
                              </>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {cand.analysis.recommendedPlayUci && cand.analysis.recommendedPlaySan && (
                              <button
                                type="button"
                                onClick={() => onPlayUci(cand.analysis.recommendedPlayUci!)}
                                className="px-1.5 py-0.5 rounded-[2px] bg-[#b87d14] hover:bg-[#d18f19] text-[#14120f] font-mono font-semibold cursor-pointer"
                              >
                                {cand.analysis.recommendedPlaySan}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectTargetOpening(cand.preset)}
                              className="px-1.5 py-0.5 rounded-[2px] border border-[#594b30] text-[#ffd67a] hover:bg-[#332b1c] cursor-pointer"
                            >
                              {t.trapRadarPinBtn}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[10.5px] text-[#9b9384] leading-snug">{t.trapRadarEmpty}</p>
              )}
            </div>
          )}

          {/* Trap Library Search & Filters */}
          <div className="p-2.5 border-b border-[#34322e] space-y-2 bg-[#1f1e1b] shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#87827b] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={trapQuery}
                onChange={(e) => setTrapQuery(e.target.value)}
                placeholder={t.searchOpeningPlaceholder}
                className="w-full bg-[#171614] border border-[#3a3733] rounded-[3px] pl-8 pr-2.5 py-1.5 text-xs text-[#e5e2dc] placeholder:text-[#706c65] focus:outline-none focus:border-[#e0a838]"
              />
            </div>

            <div className="flex items-center gap-1">
              <div className="flex flex-1 items-center gap-0.5 bg-[#171614] p-0.5 rounded-[3px] border border-[#32302b]">
                {(
                  [
                    { id: 'all', label: t.sideFilterAll },
                    { id: 'white', label: t.white },
                    { id: 'black', label: t.black },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTrapSideFilter(tab.id)}
                    className={`flex-1 py-0.5 px-1.5 text-[10.5px] font-medium rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      trapSideFilter === tab.id
                        ? 'bg-[#3c3a36] text-white'
                        : 'text-[#969188] hover:text-[#d8d4cc]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-[#9b968e] whitespace-nowrap shrink-0 px-1">
                {t.bottomSideIndicator(playerSide === 'white' ? t.white : t.black)}
              </span>
            </div>

            <div className="flex items-center gap-0.5 flex-wrap">
              {(
                [
                  { id: 'all', label: t.filterAll },
                  { id: 'saved', label: `${t.filterSaved}(${bookmarkedIds.length})` },
                  { id: 1, label: t.trapLevel1 },
                  { id: 2, label: t.trapLevel2 },
                  { id: 3, label: t.trapLevel3 },
                ] as const
              ).map((tab) => (
                <button
                  key={String(tab.id)}
                  type="button"
                  onClick={() => setTrapLevelFilter(tab.id)}
                  className={`flex-1 py-1 text-[10px] font-medium rounded-[3px] transition-colors cursor-pointer whitespace-nowrap px-1 ${
                    trapLevelFilter === tab.id
                      ? 'bg-[#453118] text-[#ffd67a] border border-[#8f6626]/60'
                      : 'text-[#969188] hover:text-[#d8d4cc]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#2f2d29]">
            {filteredTrapPresets.map((preset) => {
              const isBookmarked = bookmarkedIds.includes(preset.id);
              const isTarget = targetOpeningStatus?.preset.id === preset.id;
              const trapLevelMeta = getTrapLevelMeta(preset.trapLevel, t);

              return (
                <div
                  key={preset.id}
                  className={`px-3 py-2.5 transition-colors ${
                    isTarget ? 'bg-[#2c261b]' : 'hover:bg-[#2f2d29]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onLoadOpening(preset)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                        <span className="text-xs font-semibold text-[#ece9e2] truncate">
                          {preset.name}
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 px-1 py-0.2 rounded-[2px] text-[9px] font-semibold border shrink-0 ${trapLevelMeta.badgeClass}`}
                        >
                          <Zap className="w-2.5 h-2.5" />
                          <span>{trapLevelMeta.label}</span>
                        </span>
                        <span className="text-[10px] font-mono text-[#969188] shrink-0">
                          {preset.eco} · {preset.side === 'white' ? t.white : t.black}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-[#8e9297] mt-0.5 truncate">
                        {preset.moves
                          .slice(0, 6)
                          .map((m, i) => (i % 2 === 0 ? `${Math.floor(i / 2) + 1}.${m}` : m))
                          .join(' ')}
                      </p>
                      <p className="text-[11px] text-[#9c978f] mt-1 leading-snug line-clamp-2">
                        {lang === 'en' && preset.descriptionEn ? preset.descriptionEn : preset.description}
                      </p>
                    </button>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleBookmark(preset.id)}
                        className={`p-1 rounded-[3px] transition-colors cursor-pointer ${
                          isBookmarked
                            ? 'text-[#e8b84f] hover:bg-[#3f3524]'
                            : 'text-[#7f7b74] hover:text-[#d8d4cc] hover:bg-[#3a3733]'
                        }`}
                        title={isBookmarked ? t.removeBookmark : t.addBookmark}
                        aria-label={isBookmarked ? t.removeBookmark : t.addBookmark}
                      >
                        {isBookmarked ? (
                          <BookmarkCheck className="w-4 h-4" />
                        ) : (
                          <Bookmark className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectTargetOpening(isTarget ? null : preset)}
                        className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-medium border transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                          isTarget
                            ? 'bg-[#e0a838]/25 border-[#e0a838]/80 text-[#ffd67a]'
                            : 'border-[#3e3b36] text-[#9c978f] hover:text-white hover:border-[#6e6a62]'
                        }`}
                        title={t.targetBtnTitle}
                      >
                        <Pin className="w-2.5 h-2.5" />
                        <span>{isTarget ? t.activeVisionBtn : t.activateVisionBtn}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            {filteredTrapPresets.length === 0 && (
              <div className="p-4 text-center text-xs text-[#87827b]">
                {trapLevelFilter === 'saved' ? t.emptySavedOpenings : t.emptyMatchingOpenings}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
