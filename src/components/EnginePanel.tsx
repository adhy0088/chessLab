import React, { useRef } from 'react';
import { AlertTriangle, Crosshair, Play, RefreshCw, Sparkles, Square, Target } from 'lucide-react';
import type { CalibratedMovePick, EngineLine, EngineState, ThreatInfo } from '../types/chess';
import { TRANSLATIONS, type AppLanguage } from '../utils/i18n';

interface EnginePanelProps {
  engine: EngineState;
  multiPv: number;
  targetDepth: number;
  engineStepPct: number;
  showEngineArrows: boolean;
  showBookArrows: boolean;
  showStrategyArrows: boolean;
  showThreatArrows: boolean;
  threat: ThreatInfo | null;
  threatLoading: boolean;
  lang?: AppLanguage;
  onToggleEngine: () => void;
  onChangeMultiPv: (n: number) => void;
  onChangeDepth: (d: number) => void;
  onChangeEngineStepPct: (pct: number) => void;
  onToggleEngineArrows: () => void;
  onToggleBookArrows: () => void;
  onToggleStrategyArrows: () => void;
  onToggleThreatArrows: () => void;
  onHoverThreat: (active: boolean) => void;
  onPlayUci: (uci: string) => void;
  onHoverLine: (line: EngineLine | null) => void;
  onRestartEngine: () => void;
  activeGpsMultipv?: number | null;
  onToggleGpsLine?: (multipv: number) => void;
  objectiveLineMultipv?: number | null;
  objectiveLineReason?: string | null;
  playerSide?: 'white' | 'black';
  calibratedPick?: CalibratedMovePick | null;
  calibratingAccuracy?: boolean;
  onHoverCalibrated?: (active: boolean) => void;
}

export function formatScore(line: EngineLine): string {
  if (line.scoreType === 'mate') {
    if (line.pvSan[0] === 'Skakmat' || line.pvSan[0] === 'Checkmate') return '#';
    return `${line.scoreValue > 0 ? '+' : '-'}M${Math.abs(line.scoreValue)}`;
  }
  const pawns = line.scoreValue / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

function formatNps(nps: number, unit: string): string {
  if (nps >= 1_000_000) return `${(nps / 1_000_000).toFixed(1)} M${unit}`;
  if (nps >= 1_000) return `${Math.round(nps / 1_000)} k${unit}`;
  return `${nps} ${unit}`;
}

export const EnginePanel: React.FC<EnginePanelProps> = ({
  engine,
  multiPv,
  targetDepth,
  engineStepPct,
  showEngineArrows,
  showBookArrows,
  showStrategyArrows,
  showThreatArrows,
  threat,
  threatLoading,
  lang = 'en',
  onToggleEngine,
  onChangeMultiPv,
  onChangeDepth,
  onChangeEngineStepPct,
  onToggleEngineArrows,
  onToggleBookArrows,
  onToggleStrategyArrows,
  onToggleThreatArrows,
  onHoverThreat,
  onPlayUci,
  onHoverLine,
  onRestartEngine,
  activeGpsMultipv = null,
  onToggleGpsLine,
  objectiveLineMultipv = null,
  objectiveLineReason = null,
  playerSide = 'white',
  calibratedPick = null,
  calibratingAccuracy = false,
  onHoverCalibrated,
}) => {
  const t = TRANSLATIONS[lang];
  const lastLinesRef = useRef<EngineLine[]>([]);
  if (!engine.enabled) {
    lastLinesRef.current = [];
  } else if (engine.lines.length > 0) {
    lastLinesRef.current = engine.lines;
  } else if (!engine.analyzing) {
    lastLinesRef.current = [];
  }

  const isPendingRefresh = engine.enabled && engine.analyzing && engine.lines.length === 0;
  const visibleLines = engine.enabled
    ? engine.lines.length > 0
      ? engine.lines
      : isPendingRefresh
      ? lastLinesRef.current.slice(0, multiPv)
      : []
    : [];

  const lead = visibleLines[0];
  const scoreLabel = lead ? formatScore(lead) : engine.enabled ? '...' : '—';
  const isWhiteLead = lead ? lead.scoreValue >= 0 : true;
  const isBalanced = lead ? lead.scoreType === 'cp' && Math.abs(lead.scoreValue) < 15 : false;
  const isBottomLeading =
    !lead || isBalanced
      ? false
      : (playerSide === 'white' && isWhiteLead) || (playerSide === 'black' && !isWhiteLead);
  const advantageText = !lead
    ? null
    : isBalanced
    ? t.evalBalanced
    : t.evalAdvantage(isWhiteLead ? t.white : t.black);

  return (
    <div className="bg-[#262421] border border-[#383632] rounded-[4px] overflow-hidden shrink-0">
      {/* Header bar with toggle (fixed height prevents jump when Play button or stats update) */}
      <div className="flex items-center justify-between gap-2 px-3 h-[56px] border-b border-[#383632] bg-[#21201d]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            role="switch"
            aria-checked={engine.enabled}
            aria-label={t.enableStockfishAria}
            onClick={onToggleEngine}
            className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4d9e4a] ${
              engine.enabled ? 'bg-[#4d9e4a]' : 'bg-[#4a4742]'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                engine.enabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>

          <div className="min-w-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <span
                className={`text-base font-mono font-semibold tabular-nums leading-none shrink-0 ${
                  !engine.enabled
                    ? 'text-[#7c7872]'
                    : isBottomLeading || isWhiteLead
                    ? 'text-[#f2efe9]'
                    : 'text-[#b5b0a8]'
                }`}
              >
                {scoreLabel}
              </span>
              <span className="text-xs text-[#a5a098] truncate">
                {advantageText ? `${advantageText} · ${engine.engineName}` : engine.engineName}
              </span>
            </div>
            <div className="text-[11px] text-[#8d8880] tabular-nums mt-0.5 truncate">
              {engine.error ? (
                <span className="text-[#e06c60]">{engine.error}</span>
              ) : !engine.ready ? (
                t.loadingWasm
              ) : engine.enabled ? (
                <>
                  <span>
                    {t.depth} {engine.depth}
                  </span>
                  {engine.nps > 0 && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{formatNps(engine.nps, t.npsUnit)}</span>
                    </>
                  )}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{engine.analyzing ? t.analyzing : t.done}</span>
                </>
              ) : (
                t.engineOff
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 min-w-[68px] justify-end">
          {lead && lead.pvUci[0] && (() => {
            const useCalibrated = engineStepPct < 100 && calibratedPick !== null;
            const playUci = useCalibrated ? calibratedPick.uci : lead.pvUci[0];
            const playSan = useCalibrated ? calibratedPick.san : (lead.pvSan[0] || t.playBtn);
            const playTitle = useCalibrated
              ? t.playTargetTitle(calibratedPick.san, engineStepPct, calibratedPick.predictedMoveAcc)
              : t.playBestTitle(lead.pvSan[0] || lead.pvUci[0]);
            return (
              <button
                type="button"
                disabled={isPendingRefresh}
                onClick={() => !isPendingRefresh && onPlayUci(playUci)}
                className={`px-2 py-1 text-xs font-medium rounded-[3px] transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
                  useCalibrated
                    ? 'text-[#d7f7ec] bg-[#1b8a6b]/35 hover:bg-[#1b8a6b]/55 border border-[#28a884]/60'
                    : 'text-[#d8e8f5] bg-[#1b6ea8]/30 hover:bg-[#1b6ea8]/50 border border-[#2d7eb8]/50'
                } ${isPendingRefresh ? 'opacity-50 cursor-default' : 'cursor-pointer'}`}
                title={playTitle}
              >
                <Play className="w-3 h-3" />
                <span className="font-mono">{playSan}</span>
              </button>
            );
          })()}
          {engine.error && (
            <button
              type="button"
              onClick={onRestartEngine}
              className="p-1.5 text-[#a5a098] hover:text-white rounded-[3px] hover:bg-[#383632] transition-colors cursor-pointer"
              title={t.restartStockfish}
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* WDL Probability Bar (reserved height to prevent layout jump on move) */}
      <div
        className="flex h-1.5 w-full bg-[#1a1917] shrink-0"
        title={
          engine.enabled && lead?.wdl
            ? t.wdlTooltip(
                Math.round(lead.wdl[0] / 10),
                Math.round(lead.wdl[1] / 10),
                Math.round(lead.wdl[2] / 10)
              )
            : undefined
        }
      >
        {engine.enabled && lead?.wdl && (
          <>
            <div
              className="bg-[#e8e4dc] transition-all duration-200"
              style={{ width: `${lead.wdl[0] / 10}%` }}
            />
            <div
              className="bg-[#7c7974] transition-all duration-200"
              style={{ width: `${lead.wdl[1] / 10}%` }}
            />
            <div
              className="bg-[#2c2a27] transition-all duration-200"
              style={{ width: `${lead.wdl[2] / 10}%` }}
            />
          </>
        )}
      </div>

      {/* Target Accuracy Calibration Strip (shown when engine is on and target < 100%) */}
      {engine.enabled && engineStepPct < 100 && (
        <div
          className="h-8 px-2.5 border-b border-[#2e302c] bg-[#18221e] flex items-center justify-between gap-2 text-[11px] shrink-0"
          onMouseEnter={() => calibratedPick && onHoverCalibrated?.(true)}
          onMouseLeave={() => onHoverCalibrated?.(false)}
        >
          {calibratedPick ? (
            <button
              type="button"
              disabled={isPendingRefresh}
              onClick={() => !isPendingRefresh && onPlayUci(calibratedPick.uci)}
              className={`flex items-center gap-1.5 min-w-0 flex-1 text-left transition-colors ${
                isPendingRefresh ? 'opacity-50 cursor-default' : 'cursor-pointer hover:text-white'
              }`}
              title={t.playTargetTitle(calibratedPick.san, engineStepPct, calibratedPick.predictedMoveAcc)}
            >
              <Target className="w-3 h-3 text-[#2dd4a0] shrink-0" />
              <span className="text-[#8be6c8] font-medium shrink-0">
                {t.targetAccLabel(engineStepPct)}
              </span>
              <span className="text-[#4a6158]" aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-[#f2f7f5] shrink-0">
                {calibratedPick.san}
              </span>
              <span className="text-[#8ea89e] tabular-nums truncate">
                ({t.targetAccMovePred(calibratedPick.predictedMoveAcc)})
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 min-w-0 text-[#7ea194]">
              <Target className="w-3 h-3 text-[#2dd4a0]/70 shrink-0" />
              <span className="truncate">
                {calibratingAccuracy ? t.targetAccCalculating : t.targetAccLabel(engineStepPct)}
              </span>
            </div>
          )}
          {calibratedPick?.currentSideAcc !== null && calibratedPick?.currentSideAcc !== undefined && (
            <span className="font-mono text-[10px] text-[#9ec7b8] tabular-nums shrink-0 whitespace-nowrap">
              {t.targetAccCurrent(calibratedPick.currentSideAcc)}
            </span>
          )}
        </div>
      )}

      {/* MultiPV Lines (exact 34px per row matched to multiPv to avoid scrollbar flash & bounce) */}
      <div
        className="divide-y divide-[#312f2b] bg-[#1e1d1a] overflow-hidden shrink-0"
        style={{ height: `${Math.max(1, multiPv) * 34}px` }}
        onMouseLeave={() => onHoverLine(null)}
      >
        {engine.enabled && visibleLines.length > 0 ? (
          visibleLines.map((line, idx) => {
            const arrowColors = ['text-[#56a8e2]', 'text-[#7db4da]', 'text-[#9ab8cc]', 'text-[#9aa0a6]', 'text-[#9aa0a6]'];
            const isGpsActive = !isPendingRefresh && activeGpsMultipv === line.multipv;
            return (
              <div
                key={line.multipv}
                onMouseEnter={() => !isPendingRefresh && onHoverLine(line)}
                className={`w-full h-[34px] px-2.5 transition-colors flex items-center gap-2 group overflow-hidden ${
                  isPendingRefresh ? 'opacity-55 pointer-events-none' : ''
                } ${isGpsActive ? 'bg-[#1c2e3d]' : 'hover:bg-[#2a2824]'}`}
              >
                {onToggleGpsLine && (
                  <button
                    type="button"
                    disabled={isPendingRefresh}
                    onClick={() => onToggleGpsLine(line.multipv)}
                    className={`font-mono text-[10px] font-bold px-1 py-0.5 rounded-[3px] shrink-0 transition-colors cursor-pointer ${
                      isGpsActive
                        ? 'bg-[#2ea8f0]/25 text-[#7fd0ff] border border-[#2ea8f0]/60'
                        : 'text-[#87827b] hover:text-[#d8ebf8] hover:bg-[#35332f] border border-transparent'
                    }`}
                    title={isGpsActive ? t.gpsCloseTitle(line.multipv) : t.gpsOpenTitle(line.multipv)}
                    aria-label={t.gpsRouteAria(line.multipv)}
                  >
                    #{line.multipv}
                  </button>
                )}
                <button
                  type="button"
                  disabled={isPendingRefresh}
                  onClick={() => line.pvUci[0] && onPlayUci(line.pvUci[0])}
                  className="flex-1 min-w-0 text-left flex items-center gap-2.5 cursor-pointer"
                >
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums w-12 shrink-0 ${
                      idx === 0 ? arrowColors[0] : 'text-[#b5b0a8]'
                    }`}
                  >
                    {formatScore(line)}
                  </span>
                  <span className="font-mono text-[12px] text-[#c9c5be] group-hover:text-white truncate flex-1">
                    {line.pvSan.slice(0, 9).join(' ')}
                  </span>
                  {!isPendingRefresh && objectiveLineMultipv === line.multipv && (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] text-[10px] font-medium bg-[#e0a838]/20 border border-[#e0a838]/55 text-[#ffd67a] shrink-0 whitespace-nowrap"
                      title={objectiveLineReason ? `${t.objectiveBestBadge}: ${objectiveLineReason}` : t.objectiveBestBadge}
                    >
                      <Crosshair className="w-2.5 h-2.5 shrink-0" />
                      <span>{t.objectiveBestBadge}</span>
                    </span>
                  )}
                </button>
              </div>
            );
          })
        ) : (
          <div className="h-full flex items-center justify-center px-3 text-center text-xs text-[#7d7870]">
            {engine.enabled
              ? engine.ready
                ? t.calculatingLines
                : t.preparingWasm
              : t.engineOffHint}
          </div>
        )}
      </div>

      {/* Chessis-style Magenta Threat Classification Strip (fixed height to prevent layout jump) */}
      <div
        className="h-7 px-3 border-t border-[#2d2b27] bg-[#1a181a] flex items-center justify-between gap-2 text-[11px] shrink-0"
        onMouseEnter={() => threat && onHoverThreat(true)}
        onMouseLeave={() => onHoverThreat(false)}
      >
        {showThreatArrows && threat ? (
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="inline-flex items-center gap-1 font-semibold shrink-0"
              style={{ color: threat.color }}
            >
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>{threat.severityLabel}</span>
            </span>
            <span className="text-[#4b454b]" aria-hidden="true">·</span>
            <span className="text-[#d6ccd3] truncate">{threat.description}</span>
          </div>
        ) : showThreatArrows && threatLoading ? (
          <span className="text-[#8a7d86] truncate">{t.checkingThreats}</span>
        ) : showThreatArrows ? (
          <span className="text-[#7d7873] truncate">{t.noThreat}</span>
        ) : (
          <span className="text-[#6f6b64] truncate">{t.threatOff}</span>
        )}
      </div>

      {/* Compact Controls Row: fixed stacked 2-row layout to avoid wrap jitter across widths/languages */}
      <div className="px-3 py-2 border-t border-[#383632] bg-[#21201d] flex flex-col gap-2 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1 text-[#a5a098]">
            <span>{t.linesLabel}</span>
            <select
              value={multiPv}
              onChange={(e) => onChangeMultiPv(Number(e.target.value))}
              className="bg-[#181715] text-[#e5e2dc] border border-[#3d3a35] rounded-[3px] px-1.5 py-0.5 font-mono text-[11px] cursor-pointer focus:outline-none focus:border-[#56a8e2]"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1 text-[#a5a098]">
            <span>{t.depthShort}</span>
            <select
              value={targetDepth}
              onChange={(e) => onChangeDepth(Number(e.target.value))}
              className="bg-[#181715] text-[#e5e2dc] border border-[#3d3a35] rounded-[3px] px-1.5 py-0.5 font-mono text-[11px] cursor-pointer focus:outline-none focus:border-[#56a8e2]"
            >
              <option value={14}>14</option>
              <option value={18}>18</option>
              <option value={22}>22</option>
              <option value={28}>∞</option>
            </select>
          </label>
          <label className="flex items-center gap-1 text-[#a5a098]" title={t.stepTitle}>
            <span>{t.stepLabel}</span>
            <select
              value={engineStepPct}
              onChange={(e) => onChangeEngineStepPct(Number(e.target.value))}
              className="bg-[#181715] text-[#e5e2dc] border border-[#3d3a35] rounded-[3px] px-1.5 py-0.5 font-mono text-[11px] cursor-pointer focus:outline-none focus:border-[#56a8e2]"
            >
              {[10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((pct) => (
                <option key={pct} value={pct}>
                  {pct}%
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Arrow toggles */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleBookArrows}
            className={`px-2 py-1 rounded-[3px] border text-[11px] transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1 ${
              showBookArrows
                ? 'bg-[#8f949a]/20 border-[#9aa0a6]/60 text-[#e2e4e6]'
                : 'bg-transparent border-[#3a3733] text-[#7f7b74] hover:text-[#b8b3ab]'
            }`}
            title={t.toggleBookTitle}
          >
            <Square className="w-2.5 h-2.5 fill-[#9aa0a6] text-[#9aa0a6]" />
            <span>{t.toggleBook}</span>
          </button>
          <button
            type="button"
            onClick={onToggleEngineArrows}
            className={`px-2 py-1 rounded-[3px] border text-[11px] transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1 ${
              showEngineArrows
                ? 'bg-[#1b78b8]/25 border-[#3f93cc]/60 text-[#d8ebf8]'
                : 'bg-transparent border-[#3a3733] text-[#7f7b74] hover:text-[#b8b3ab]'
            }`}
            title={t.toggleEngineTitle}
          >
            <Square className="w-2.5 h-2.5 fill-[#2f8fd0] text-[#2f8fd0]" />
            <span>{t.toggleEngine}</span>
          </button>
          <button
            type="button"
            onClick={onToggleStrategyArrows}
            className={`px-2 py-1 rounded-[3px] border text-[11px] transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1 ${
              showStrategyArrows
                ? 'bg-[#6b6d72]/25 border-[#9ca3af]/50 text-[#e2e4e6]'
                : 'bg-transparent border-[#3a3733] text-[#7f7b74] hover:text-[#b8b3ab]'
            }`}
            title={t.toggleStrategyTitle}
          >
            <Sparkles className="w-2.5 h-2.5 text-[#a9aeb5]" />
            <span>{t.toggleStrategy}</span>
          </button>
          <button
            type="button"
            onClick={onToggleThreatArrows}
            className={`px-2 py-1 rounded-[3px] border text-[11px] transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1 ${
              showThreatArrows
                ? 'bg-[#e01b84]/20 border-[#e01b84]/65 text-[#ffd1ea]'
                : 'bg-transparent border-[#3a3733] text-[#7f7b74] hover:text-[#b8b3ab]'
            }`}
            title={t.toggleThreatTitle}
          >
            <Square className="w-2.5 h-2.5 fill-[#e01b84] text-[#e01b84]" />
            <span>{t.toggleThreat}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
