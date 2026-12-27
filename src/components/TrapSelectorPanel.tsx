import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Pin,
  Search,
  Zap,
} from 'lucide-react';
import { OPENING_PRESETS } from '../data/openings';
import { TRANSLATIONS, type AppLanguage, type Translations } from '../utils/i18n';
import type {
  OpeningPreset,
  TrapLevel,
  TrapRadarResult,
} from '../types/chess';

export function getTrapLevelMeta(level: TrapLevel | undefined, t: Translations) {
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

export interface TrapSelectorPanelProps {
  lang?: AppLanguage;
  playerSide: 'white' | 'black';
  bookmarkedIds: string[];
  targetOpeningId: string | null;
  trapRadar: TrapRadarResult | null;
  showTrapArrows: boolean;
  onToggleTrapArrows: () => void;
  onToggleBookmark: (openingId: string) => void;
  onSelectTargetOpening: (preset: OpeningPreset | null) => void;
  onLoadOpening: (preset: OpeningPreset) => void;
  onPlayUci: (uci: string) => void;
}

export const TrapSelectorPanel: React.FC<TrapSelectorPanelProps> = ({
  lang = 'en',
  playerSide,
  bookmarkedIds,
  targetOpeningId,
  trapRadar,
  showTrapArrows,
  onToggleTrapArrows,
  onToggleBookmark,
  onSelectTargetOpening,
  onLoadOpening,
  onPlayUci,
}) => {
  const t = TRANSLATIONS[lang];

  const [trapLevelFilter, setTrapLevelFilter] = useState<'all' | 'saved' | 1 | 2 | 3>('all');
  const [trapSideFilter, setTrapSideFilter] = useState<'all' | 'white' | 'black' | 'both'>('all');
  const [trapQuery, setTrapQuery] = useState('');

  const filteredTrapPresets = useMemo(() => {
    const q = trapQuery.trim().toLowerCase();
    const filtered = OPENING_PRESETS.filter((p) => {
      if (!p.isTrap) return false;
      if (trapSideFilter === 'both' && p.side !== 'both') return false;
      if (
        (trapSideFilter === 'white' || trapSideFilter === 'black') &&
        p.side !== trapSideFilter &&
        p.side !== 'both'
      ) {
        return false;
      }
      if (trapLevelFilter === 'saved' && !bookmarkedIds.includes(p.id)) return false;
      if (typeof trapLevelFilter === 'number' && p.trapLevel !== trapLevelFilter) {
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
    <div
      id="trap-selector-panel"
      className="@container mt-2 bg-[#262421] border border-[#383632] rounded-[4px] flex flex-col overflow-hidden"
    >
      {/* Live Automatic Trap Radar Card (when no trap is manually pinned) */}
      {!targetOpeningId && (
        <div className="px-3 py-2 border-b border-[#3d3422] bg-[#211d15] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#ffd67a] flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#f5b027] shrink-0" />
              <span>{t.trapRadarTitle}</span>
              {showTrapArrows && trapRadar && trapRadar.candidates.length > 0 && (
                <span className="text-[10px] font-mono text-[#d9b664]">
                  ({trapRadar.candidates.length})
                </span>
              )}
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
            <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-1.5">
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
      <div className="p-2.5 border-b border-[#34322e] space-y-2 bg-[#1f1e1b]">
        <div className="flex flex-col @[460px]:flex-row @[460px]:items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-[#87827b] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={trapQuery}
              onChange={(e) => setTrapQuery(e.target.value)}
              placeholder={t.searchOpeningPlaceholder}
              className="w-full bg-[#171614] border border-[#3a3733] rounded-[3px] pl-8 pr-2.5 py-1.5 text-xs text-[#e5e2dc] placeholder:text-[#706c65] focus:outline-none focus:border-[#e0a838]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-0.5 bg-[#171614] p-0.5 rounded-[3px] border border-[#32302b]">
              {(
                [
                  { id: 'all', label: t.sideFilterAll },
                  { id: 'white', label: t.white },
                  { id: 'black', label: t.black },
                  { id: 'both', label: t.sideFilterBoth },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTrapSideFilter(tab.id)}
                  className={`py-0.5 px-2 text-[10.5px] font-medium rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    trapSideFilter === tab.id
                      ? 'bg-[#3c3a36] text-white'
                      : 'text-[#969188] hover:text-[#d8d4cc]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-[10px] text-[#9b968e] whitespace-nowrap shrink-0">
              {t.bottomSideIndicator(playerSide === 'white' ? t.white : t.black)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 flex-wrap">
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
              className={`flex-1 py-1 text-[10px] font-medium rounded-[3px] transition-colors cursor-pointer whitespace-nowrap px-1.5 ${
                trapLevelFilter === tab.id
                  ? 'bg-[#453118] text-[#ffd67a] border border-[#8f6626]/60'
                  : 'text-[#969188] hover:text-[#d8d4cc] bg-[#1a1916] border border-[#32302b]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Trap Options Grid */}
      <div className="max-h-[260px] lg:max-h-[300px] min-[1440px]:max-h-[500px] overflow-y-auto p-2 bg-[#23211e]">
        {filteredTrapPresets.length > 0 ? (
          <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-1.5">
            {filteredTrapPresets.map((preset) => {
              const isBookmarked = bookmarkedIds.includes(preset.id);
              const isTarget = targetOpeningId === preset.id;
              const trapLevelMeta = getTrapLevelMeta(preset.trapLevel, t);

              return (
                <div
                  key={preset.id}
                  className={`px-2.5 py-2 rounded-[3px] border transition-colors ${
                    isTarget
                      ? 'bg-[#2c261b] border-[#8f6626]/70'
                      : 'bg-[#262421] border-[#34322e] hover:bg-[#2f2d29]'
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
                        <span
                          className={`text-[10px] font-mono shrink-0 ${
                            preset.side === 'both' ? 'text-[#a5d6ff]' : 'text-[#969188]'
                          }`}
                          title={preset.side === 'both' ? t.sideBothLabel : undefined}
                        >
                          {preset.eco} ·{' '}
                          {preset.side === 'both'
                            ? t.sideBothShort
                            : preset.side === 'white'
                            ? t.white
                            : t.black}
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
          </div>
        ) : (
          <div className="p-4 text-center text-xs text-[#87827b]">
            {trapLevelFilter === 'saved' ? t.emptySavedOpenings : t.emptyMatchingOpenings}
          </div>
        )}
      </div>
    </div>
  );
};
