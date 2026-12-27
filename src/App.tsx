import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { FileText, Globe, Heart, MoreVertical, Volume2, VolumeX, X } from 'lucide-react';
import { ChessBoard } from './components/ChessBoard';
import { EnginePanel } from './components/EnginePanel';
import { OpeningPanel, type TargetOpeningStatus } from './components/OpeningPanel';
import { TrapSelectorPanel } from './components/TrapSelectorPanel';
import {
  AnalysisStatsBar,
  BoardArrowToggleBar,
  BoardNavBar,
  MoveListPanel,
  MoveStrip,
  type ActiveMoveSummary,
  type ParsedCoordMove,
} from './components/MoveListPanel';
import { DonateModal } from './components/DonateModal';
import { PgnFenModal } from './components/PgnFenModal';
import {
  createEmptyGrid,
  createKingsOnlyGrid,
  fenToEditorState,
  PositionEditorPanel,
  validateEditorState,
  type EditorBrush,
  type EditorCastling,
  type EditorState,
  type PieceColor,
} from './components/PositionEditorPanel';
import { lookupOpeningBook, normalizeFenKey, OPENING_PRESETS } from './data/openings';
import { analyzePositionStrategy } from './utils/bookStrategy';
import {
  CLASSIFICATION_META,
  classifyMoveNode,
  computeMainlineStats,
  winLossToAccuracy,
} from './utils/moveClassification';
import { useStockfish } from './hooks/useStockfish';
import { useThreatEngine } from './hooks/useThreatEngine';
import { useBookValidator } from './hooks/useBookValidator';
import { useAccuracyCalibrator } from './hooks/useAccuracyCalibrator';
import {
  computeHybridDecision,
  evaluateGambitGoals,
  formatCpDelta,
  formatScoreForDisplay,
  isPresetGambit,
  pickObjectiveAlignedEngineLine,
} from './utils/gambitEvaluator';
import {
  analyzeActiveTrap,
  getMatchedTrapCandidateUcis,
  scanTrapLibrary,
} from './utils/trapAnalyzer';
import { playChessSound } from './utils/audio';
import {
  CLASSIFICATION_LABELS,
  THEME_LABELS,
  TRANSLATIONS,
  type AppLanguage,
} from './utils/i18n';
import {
  BOARD_THEMES,
  BoardArrow,
  BoardColorTheme,
  BookMoveCandidate,
  BookMoveEval,
  EngineLine,
  HighlightColor,
  MoveNode,
  OpeningPreset,
  SquareHighlight,
  StrategySuggestion,
} from './types/chess';

const INITIAL_FEN = new Chess().fen();
const STORAGE_KEY = 'caturlab_prefs_v1';

interface StoredPrefs {
  language: AppLanguage;
  theme: BoardColorTheme;
  soundEnabled: boolean;
  evalBarPosition: 'left' | 'right';
  showBookArrows: boolean;
  showEngineArrows: boolean;
  showStrategyArrows: boolean;
  showThreatArrows: boolean;
  showTrapArrows: boolean;
  multiPv: number;
  targetDepth: number;
  engineStepPct: number;
  bookmarkedOpenings: string[];
  targetOpeningId: string | null;
  scoreToleranceCp: number;
  allowTrapInaccuracy: boolean;
}

function loadPrefs(): StoredPrefs {
  const defaults: StoredPrefs = {
    language: 'en',
    theme: 'brown',
    soundEnabled: true,
    evalBarPosition: 'right',
    showBookArrows: true,
    showEngineArrows: true,
    showStrategyArrows: false,
    showThreatArrows: true,
    showTrapArrows: true,
    multiPv: 3,
    targetDepth: 18,
    engineStepPct: 70,
    bookmarkedOpenings: [],
    targetOpeningId: null,
    scoreToleranceCp: 150,
    allowTrapInaccuracy: true,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...parsed,
      language: parsed.language === 'id' ? 'id' : 'en',
      evalBarPosition: parsed.evalBarPosition === 'left' ? 'left' : 'right',
      showTrapArrows:
        typeof parsed.showTrapArrows === 'boolean' ? parsed.showTrapArrows : true,
      engineStepPct:
        typeof parsed.engineStepPct === 'number' &&
        parsed.engineStepPct >= 10 &&
        parsed.engineStepPct <= 100
          ? parsed.engineStepPct
          : 70,
      bookmarkedOpenings: Array.isArray(parsed.bookmarkedOpenings)
        ? parsed.bookmarkedOpenings.filter((id: unknown): id is string => typeof id === 'string')
        : [],
      targetOpeningId:
        typeof parsed.targetOpeningId === 'string' ? parsed.targetOpeningId : null,
      scoreToleranceCp:
        typeof parsed.scoreToleranceCp === 'number' && parsed.scoreToleranceCp >= 50
          ? parsed.scoreToleranceCp
          : 150,
      allowTrapInaccuracy:
        typeof parsed.allowTrapInaccuracy === 'boolean' ? parsed.allowTrapInaccuracy : true,
    };
  } catch {
    return defaults;
  }
}

function createRootNode(fen = INITIAL_FEN): MoveNode {
  const parts = fen.trim().split(/\s+/);
  const turn = parts[1] === 'b' ? 'b' : 'w';
  const fullmove = Math.max(1, parseInt(parts[5] || '1', 10) || 1);
  const ply = (fullmove - 1) * 2 + (turn === 'b' ? 1 : 0);
  return {
    id: 'root',
    fen,
    san: null,
    uci: null,
    ply,
    parentId: null,
    childrenIds: [],
  };
}

const USER_ARROW_COLORS: Record<HighlightColor, string> = {
  green: '#15781b',
  red: '#9c2525',
  blue: '#1b6ea8',
  amber: '#d98a12',
};

const PIECE_NAMES: Record<AppLanguage, Record<string, string>> = {
  en: {
    p: 'pawn',
    n: 'knight',
    b: 'bishop',
    r: 'rook',
    q: 'queen',
    k: 'king',
  },
  id: {
    p: 'pion',
    n: 'kuda',
    b: 'gajah',
    r: 'benteng',
    q: 'menteri',
    k: 'raja',
  },
};

function describeEngineLineGoal(fen: string, line: EngineLine, lang: AppLanguage): string {
  const replay = new Chess(fen);
  const side = replay.turn() === 'w' ? 1 : -1;
  const firstSan = line.pvSan[0] || '';
  const previewMoves = line.pvSan.slice(0, 5).join(' → ');
  const pieceNames = PIECE_NAMES[lang];

  if (line.scoreType === 'mate') {
    const absM = Math.abs(line.scoreValue);
    const winning = (line.scoreValue > 0 ? 1 : -1) === side;
    if (line.pvSan[0] === 'Skakmat' || line.pvSan[0] === 'Checkmate' || absM === 0) {
      return lang === 'en' ? 'Immediate checkmate.' : 'Posisi skakmat langsung.';
    }
    if (lang === 'en') {
      return winning
        ? `Forces checkmate in ${absM} move${absM === 1 ? '' : 's'} (${previewMoves}).`
        : `Delays opponent checkmate threat (${absM} move${absM === 1 ? '' : 's'}).`;
    }
    return winning
      ? `Mengarahkan skakmat paksa dalam ${absM} langkah (${previewMoves}).`
      : `Bertahan memperlambat ancaman skakmat lawan (${absM} langkah).`;
  }

  let firstMv = null;
  try {
    const uci = line.pvUci[0];
    if (uci && uci.length >= 4) {
      firstMv = replay.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length === 5 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
      });
    }
  } catch {
    firstMv = null;
  }

  const goals: string[] = [];
  if (firstMv) {
    if (lang === 'en') {
      if (firstMv.flags.includes('k') || firstMv.flags.includes('q')) {
        goals.push('Secures the king by castling and activates the rook');
      } else if (firstMv.promotion) {
        goals.push(`Promotes pawn to a ${pieceNames[firstMv.promotion] || 'piece'}`);
      } else if (firstMv.captured) {
        goals.push(`Captures opponent ${pieceNames[firstMv.captured] || 'piece'} on ${firstMv.to}`);
      } else if (firstMv.piece === 'p' && ['d4', 'e4', 'd5', 'e5', 'c4', 'c5'].includes(firstMv.to)) {
        goals.push(`Claims central space via ${firstMv.to}`);
      } else if (['n', 'b'].includes(firstMv.piece)) {
        goals.push(`Develops the ${pieceNames[firstMv.piece]} to ${firstMv.to} to build pressure`);
      } else if (firstMv.piece === 'r' && ['d', 'e', 'c'].includes(firstMv.to[0])) {
        goals.push(`Activates the rook on the open ${firstMv.to[0]}-file`);
      } else if (firstMv.piece === 'q') {
        goals.push(`Moves the queen to ${firstMv.to} for active pressure`);
      } else {
        goals.push(`Improves the position with ${firstSan}`);
      }
      if (replay.inCheck()) {
        goals.push('with check');
      }
    } else {
      if (firstMv.flags.includes('k') || firstMv.flags.includes('q')) {
        goals.push('Mengamankan raja lewat rokade dan mengaktifkan benteng');
      } else if (firstMv.promotion) {
        goals.push(`Mempromosikan pion ke ${pieceNames[firstMv.promotion] || 'perwira'}`);
      } else if (firstMv.captured) {
        goals.push(`Memukul ${pieceNames[firstMv.captured] || 'bidak'} lawan di ${firstMv.to}`);
      } else if (firstMv.piece === 'p' && ['d4', 'e4', 'd5', 'e5', 'c4', 'c5'].includes(firstMv.to)) {
        goals.push(`Menguasai ruang pusat lewat ${firstMv.to}`);
      } else if (['n', 'b'].includes(firstMv.piece)) {
        goals.push(`Mengembangkan ${pieceNames[firstMv.piece]} ke ${firstMv.to} untuk menekan posisi`);
      } else if (firstMv.piece === 'r' && ['d', 'e', 'c'].includes(firstMv.to[0])) {
        goals.push(`Mengaktifkan benteng ke lajur terbuka ${firstMv.to[0]}`);
      } else if (firstMv.piece === 'q') {
        goals.push(`Menggeser menteri ke ${firstMv.to} untuk tekanan aktif`);
      } else {
        goals.push(`Memperbaiki posisi lewat ${firstSan}`);
      }
      if (replay.inCheck()) {
        goals.push('sambil memberi skak');
      }
    }
  } else if (firstSan) {
    goals.push(lang === 'en' ? `Engine recommendation ${firstSan}` : `Rekomendasi ${firstSan}`);
  }

  const cpFromSide = line.scoreValue * side;
  const evalSummary =
    lang === 'en'
      ? cpFromSide >= 200
        ? 'creating a decisive advantage'
        : cpFromSide >= 70
        ? 'building a positional edge'
        : cpFromSide <= -150
        ? 'blunting opponent pressure'
        : 'keeping active balance'
      : cpFromSide >= 200
      ? 'menciptakan keunggulan besar'
      : cpFromSide >= 70
      ? 'membangun keunggulan posisi'
      : cpFromSide <= -150
      ? 'meredam tekanan lawan'
      : 'menjaga keseimbangan aktif';

  const base = goals.join(' ');
  return `${base}, ${evalSummary}${previewMoves ? ` (${previewMoves})` : ''}.`;
}

export function App() {
  const initialPrefs = useMemo(() => loadPrefs(), []);

  // Move tree state (supports full branching variations)
  const [nodes, setNodes] = useState<Record<string, MoveNode>>(() => ({
    root: createRootNode(),
  }));
  const [currentNodeId, setCurrentNodeId] = useState<string>('root');
  const [nextIdCounter, setNextIdCounter] = useState<number>(1);

  // UI & workspace state
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [strategyFocusMode, setStrategyFocusMode] = useState<'bottom' | 'white' | 'black'>('bottom');
  const [leftMode, setLeftMode] = useState<'explorer' | 'strategy'>('explorer');
  const [language, setLanguage] = useState<AppLanguage>(initialPrefs.language);
  const t = TRANSLATIONS[language];
  const [theme, setTheme] = useState<BoardColorTheme>(initialPrefs.theme);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initialPrefs.soundEnabled);
  const [evalBarPosition, setEvalBarPosition] = useState<'left' | 'right'>(initialPrefs.evalBarPosition);
  const [engineEnabled, setEngineEnabled] = useState<boolean>(true);
  const [multiPv, setMultiPv] = useState<number>(initialPrefs.multiPv);
  const [targetDepth, setTargetDepth] = useState<number>(initialPrefs.targetDepth);
  const [engineStepPct, setEngineStepPct] = useState<number>(initialPrefs.engineStepPct);
  const [showBookArrows, setShowBookArrows] = useState<boolean>(initialPrefs.showBookArrows);
  const [showEngineArrows, setShowEngineArrows] = useState<boolean>(initialPrefs.showEngineArrows);
  const [showStrategyArrows, setShowStrategyArrows] = useState<boolean>(initialPrefs.showStrategyArrows);
  const [showThreatArrows, setShowThreatArrows] = useState<boolean>(initialPrefs.showThreatArrows);
  const [showTrapArrows, setShowTrapArrows] = useState<boolean>(initialPrefs.showTrapArrows);
  const [pgnModalOpen, setPgnModalOpen] = useState<boolean>(false);
  const [donateModalOpen, setDonateModalOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const settingsMenuRef = useRef<HTMLDivElement>(null);
  const coordInputRef = useRef<HTMLInputElement>(null);

  // Position editor state (edit pieces & set White/Black turn)
  const [editMode, setEditMode] = useState<boolean>(false);
  const [editorState, setEditorState] = useState<EditorState>(() => fenToEditorState(INITIAL_FEN));
  const [editorBrush, setEditorBrush] = useState<EditorBrush>('move');

  // Interactive hover, bookmark & permanent vision arrow state
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(initialPrefs.bookmarkedOpenings);
  const [targetOpeningId, setTargetOpeningId] = useState<string | null>(initialPrefs.targetOpeningId);
  const [latchedTrapId, setLatchedTrapId] = useState<string | null>(null);
  const [showTrapGps, setShowTrapGps] = useState<boolean>(true);
  const [scoreToleranceCp, setScoreToleranceCp] = useState<number>(initialPrefs.scoreToleranceCp);
  const [allowTrapInaccuracy, setAllowTrapInaccuracy] = useState<boolean>(initialPrefs.allowTrapInaccuracy);
  const [hoveredBookMove, setHoveredBookMove] = useState<BookMoveCandidate | null>(null);
  const [hoveredEngineLine, setHoveredEngineLine] = useState<EngineLine | null>(null);
  const [hoverCalibrated, setHoverCalibrated] = useState<boolean>(false);
  const [hoverThreat, setHoverThreat] = useState<boolean>(false);
  const [pinnedStrategy, setPinnedStrategy] = useState<StrategySuggestion | null>(null);
  const [hoveredStrategy, setHoveredStrategy] = useState<StrategySuggestion | null>(null);
  const [activeGpsMultipv, setActiveGpsMultipv] = useState<number | null>(null);
  const [selectedArrowGoal, setSelectedArrowGoal] = useState<{
    title: string;
    text: string;
    color: string;
  } | null>(null);
  const [userArrows, setUserArrows] = useState<Array<{ from: string; to: string; color: HighlightColor }>>([]);
  const [highlights, setHighlights] = useState<SquareHighlight[]>([]);
  const [reviewQueue, setReviewQueue] = useState<string[] | null>(null);
  const [reviewIndex, setReviewIndex] = useState<number>(0);
  const [reviewReturnNodeId, setReviewReturnNodeId] = useState<string>('root');

  // Keep <html lang> in sync with selected language
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // Save preferences to localStorage
  useEffect(() => {
    try {
      const prefs: StoredPrefs = {
        language,
        theme,
        soundEnabled,
        evalBarPosition,
        showBookArrows,
        showEngineArrows,
        showStrategyArrows,
        showThreatArrows,
        showTrapArrows,
        multiPv,
        targetDepth,
        engineStepPct,
        bookmarkedOpenings: bookmarkedIds,
        targetOpeningId,
        scoreToleranceCp,
        allowTrapInaccuracy,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota issues
    }
  }, [
    language,
    theme,
    soundEnabled,
    evalBarPosition,
    showBookArrows,
    showEngineArrows,
    showStrategyArrows,
    showThreatArrows,
    showTrapArrows,
    multiPv,
    targetDepth,
    engineStepPct,
    bookmarkedIds,
    targetOpeningId,
    scoreToleranceCp,
    allowTrapInaccuracy,
  ]);

  const currentNode = nodes[currentNodeId] || nodes.root;
  const currentFen = currentNode.fen;

  // Build current move history SAN list from root to current node
  const moveHistorySan = useMemo(() => {
    const history: string[] = [];
    let cursor: MoveNode | undefined = currentNode;
    while (cursor && cursor.parentId) {
      if (cursor.san) history.push(cursor.san);
      cursor = nodes[cursor.parentId];
    }
    return history.reverse();
  }, [currentNode, nodes]);

  const currentChess = useMemo(() => new Chess(currentFen), [currentFen]);

  // Real Stockfish WASM Web Worker engine (always full strength so EvalBar & Review stay objective)
  const { state: engineState, restart: restartEngine } = useStockfish({
    fen: currentFen,
    enabled: engineEnabled,
    multiPv,
    targetDepth,
    lang: language,
  });

  // Real null-move Threat Engine (magenta arrows with Chessis-style severity classification)
  const { threat: currentThreat, loading: threatLoading } = useThreatEngine({
    fen: currentFen,
    enabled: engineEnabled && showThreatArrows && !reviewQueue,
    mainEvalLine: engineState.evaluatedFen === currentFen ? engineState.lines[0] || null : null,
    lang: language,
  });

  // Transposition-aware Opening Book lookup (filtered to selected book when chosen)
  const bookInfo = useMemo(
    () => lookupOpeningBook(currentFen, moveHistorySan, targetOpeningId, language),
    [currentFen, language, moveHistorySan, targetOpeningId]
  );

  const strategyTargetSide: 'w' | 'b' =
    strategyFocusMode === 'white'
      ? 'w'
      : strategyFocusMode === 'black'
      ? 'b'
      : orientation === 'black'
      ? 'b'
      : 'w';

  useEffect(() => {
    setPinnedStrategy((prev) => {
      if (!prev) return null;
      if (prev.side !== 'both' && prev.side !== strategyTargetSide) return null;
      return prev;
    });
  }, [strategyTargetSide]);

  // Dynamic Book Strategy analysis adapting to exact board piece placement & target side
  const strategyReport = useMemo(
    () => analyzePositionStrategy(currentChess, bookInfo, language, strategyTargetSide),
    [bookInfo, currentChess, language, strategyTargetSide]
  );

  // Transposition-safe Target Opening progress & next guided Vision Arrow move
  const targetOpeningStatus = useMemo<TargetOpeningStatus | null>(() => {
    if (!targetOpeningId) return null;
    const preset = OPENING_PRESETS.find((p) => p.id === targetOpeningId);
    if (!preset) return null;

    const replay = new Chess();
    const stepMap = new Map<
      string,
      {
        stepIndex: number;
        nextMove?: {
          from: string;
          to: string;
          uci: string;
          san: string;
          moveNumberLabel: string;
        };
      }
    >();

    for (let i = 0; i < preset.moves.length; i++) {
      const fenKey = normalizeFenKey(replay.fen());
      let mv;
      try {
        mv = replay.move(preset.moves[i]);
      } catch {
        break;
      }
      if (!mv) break;
      const moveNumberLabel = `${Math.floor(i / 2) + 1}.${i % 2 === 0 ? '' : '..'}`;
      if (!stepMap.has(fenKey)) {
        stepMap.set(fenKey, {
          stepIndex: i,
          nextMove: {
            from: mv.from,
            to: mv.to,
            uci: mv.from + mv.to + (mv.promotion || ''),
            san: mv.san,
            moveNumberLabel,
          },
        });
      }
    }
    const finalKey = normalizeFenKey(replay.fen());
    if (!stepMap.has(finalKey)) {
      stepMap.set(finalKey, { stepIndex: preset.moves.length });
    }

    const currentKey = normalizeFenKey(currentFen);
    const match = stepMap.get(currentKey);
    if (!match) {
      return {
        preset,
        status: 'deviated',
        stepIndex: 0,
        totalSteps: preset.moves.length,
      };
    }
    if (!match.nextMove) {
      return {
        preset,
        status: 'complete',
        stepIndex: match.stepIndex,
        totalSteps: preset.moves.length,
      };
    }
    return {
      preset,
      status: 'on-track',
      stepIndex: match.stepIndex,
      totalSteps: preset.moves.length,
      nextMove: match.nextMove,
    };
  }, [currentFen, targetOpeningId]);

  const currentEngineLines = useMemo(
    () => (engineState.evaluatedFen === currentFen ? engineState.lines : []),
    [currentFen, engineState.evaluatedFen, engineState.lines]
  );

  // Keep EvalBar smoothly pinned to the last known score during the brief ms gap while Stockfish restarts on a new move
  const lastEvalLineRef = useRef<EngineLine | null>(null);
  if (!engineEnabled) {
    lastEvalLineRef.current = null;
  } else if (engineState.lines.length > 0) {
    lastEvalLineRef.current = engineState.lines[0];
  } else if (!engineState.analyzing) {
    lastEvalLineRef.current = null;
  }
  const stableEvalLine = engineEnabled
    ? engineState.lines[0] ?? (engineState.analyzing ? lastEvalLineRef.current : null)
    : null;

  // Validate target opening move + book candidates + matched trap moves via Stockfish searchmoves
  const validatorCandidates = useMemo(() => {
    const ucis: string[] = [];
    if (targetOpeningStatus?.status === 'on-track' && targetOpeningStatus.nextMove?.uci) {
      ucis.push(targetOpeningStatus.nextMove.uci);
    }
    if (showTrapArrows && !targetOpeningStatus) {
      const trapUcis = getMatchedTrapCandidateUcis(currentFen, orientation).slice(0, 4);
      ucis.push(...trapUcis);
    }
    for (const c of bookInfo.candidates.slice(0, 5)) {
      ucis.push(c.uci);
    }
    return Array.from(new Set(ucis));
  }, [bookInfo.candidates, currentFen, orientation, showTrapArrows, targetOpeningStatus]);

  const { evals: searchmovesEvals, validating: validatingBook } = useBookValidator({
    fen: currentFen,
    enabled: engineEnabled && !reviewQueue && validatorCandidates.length > 0,
    candidateUcis: validatorCandidates,
    mainLines: currentEngineLines,
  });

  // Closed-loop accuracy target for the side currently to move
  const { currentSideAcc, desiredMoveAcc } = useMemo(() => {
    const turnSide = currentChess.turn();
    const accs: number[] = [];
    let cursor: MoveNode | undefined = currentNode;
    while (cursor && cursor.parentId) {
      const activeNode: MoveNode = cursor;
      const parent: MoveNode | undefined = nodes[activeNode.parentId!];
      if (!parent) break;
      const moveSide: 'w' | 'b' = activeNode.ply % 2 === 1 ? 'w' : 'b';
      if (moveSide === turnSide) {
        const isBook =
          activeNode.isBookMove ??
          lookupOpeningBook(parent.fen).candidates.some((c) => c.uci === activeNode.uci);
        const res = classifyMoveNode(parent, activeNode, isBook);
        if (res) accs.push(winLossToAccuracy(res.winLoss));
      }
      cursor = parent;
    }

    const sideAcc =
      accs.length > 0
        ? Math.round((accs.reduce((sum, v) => sum + v, 0) / accs.length) * 10) / 10
        : null;

    if (engineStepPct >= 100) {
      return { currentSideAcc: sideAcc, desiredMoveAcc: 100 };
    }
    if (sideAcc === null) {
      return { currentSideAcc: null, desiredMoveAcc: engineStepPct };
    }
    const gap = engineStepPct - sideAcc;
    const comp = Math.min(accs.length, 4) * 0.7 * gap;
    const raw = engineStepPct + comp;
    const clamped = Math.max(
      Math.max(5, engineStepPct - 38),
      Math.min(Math.min(100, engineStepPct + 32), raw)
    );
    return { currentSideAcc: sideAcc, desiredMoveAcc: clamped };
  }, [currentChess, currentNode, engineStepPct, nodes]);

  const bookCandidateUcis = useMemo(
    () => bookInfo.candidates.map((c) => c.uci),
    [bookInfo.candidates]
  );

  const { pick: calibratedPick, calibrating: calibratingAccuracy } = useAccuracyCalibrator({
    fen: currentFen,
    enabled: engineEnabled && engineStepPct < 100 && !reviewQueue,
    targetOverallAcc: engineStepPct,
    desiredMoveAcc,
    currentSideAcc,
    mainLines: currentEngineLines,
    bookMoveUcis: bookCandidateUcis,
  });

  // Merged Stockfish scores for all book candidates (MultiPV hits first, then searchmoves)
  const bookMoveEvals = useMemo<Record<string, BookMoveEval>>(() => {
    const merged: Record<string, BookMoveEval> = { ...searchmovesEvals };
    for (const line of currentEngineLines) {
      const uci = line.pvUci[0];
      if (!uci || uci.length < 4) continue;
      merged[uci] = {
        uci,
        scoreType: line.scoreType,
        scoreValue: line.scoreValue,
        depth: line.depth,
        source: 'multipv',
      };
    }
    return merged;
  }, [currentEngineLines, searchmovesEvals]);

  // Hybrid Book + Stockfish tolerance decision for the pinned target opening
  const hybridDecision = useMemo(() => {
    if (!targetOpeningStatus) return null;
    return computeHybridDecision({
      targetStatus: targetOpeningStatus.status,
      targetNextUci: targetOpeningStatus.nextMove?.uci,
      fen: currentFen,
      engineLines: currentEngineLines,
      validatedEvals: bookMoveEvals,
      toleranceCp: scoreToleranceCp,
    });
  }, [bookMoveEvals, currentEngineLines, currentFen, scoreToleranceCp, targetOpeningStatus]);

  // Live gambit objective tracker (applies dynamically to ALL gambits, even after opponent deviates!)
  const gambitGoals = useMemo(() => {
    if (!targetOpeningStatus || !isPresetGambit(targetOpeningStatus.preset)) return [];
    return evaluateGambitGoals(
      currentChess,
      targetOpeningStatus.preset,
      currentEngineLines[0] || null,
      scoreToleranceCp,
      language
    );
  }, [currentChess, currentEngineLines, language, scoreToleranceCp, targetOpeningStatus]);

  // Pick the dynamic Stockfish line that best advances the active gambit's objectives within tolerance
  const objectiveEnginePick = useMemo(() => {
    if (!targetOpeningStatus || !isPresetGambit(targetOpeningStatus.preset)) return null;
    return pickObjectiveAlignedEngineLine(
      currentFen,
      currentEngineLines,
      targetOpeningStatus.preset,
      scoreToleranceCp
    );
  }, [currentEngineLines, currentFen, scoreToleranceCp, targetOpeningStatus]);

  // Live Trap Vision & Engine GPS Analysis when a Trap is active
  const trapAnalysis = useMemo(() => {
    if (!targetOpeningStatus || !targetOpeningStatus.preset.isTrap) return null;
    return analyzeActiveTrap({
      preset: targetOpeningStatus.preset,
      fen: currentFen,
      currentPly: currentNode.ply,
      targetStatus: targetOpeningStatus.status,
      stepIndex: targetOpeningStatus.stepIndex,
      nextMove: targetOpeningStatus.nextMove,
      engineLines: currentEngineLines,
      bookMoveEvals,
      toleranceCp: scoreToleranceCp,
      allowInaccuracy: allowTrapInaccuracy,
      orientation,
      lang: language,
    });
  }, [
    allowTrapInaccuracy,
    bookMoveEvals,
    currentEngineLines,
    currentFen,
    currentNode.ply,
    language,
    orientation,
    scoreToleranceCp,
    targetOpeningStatus,
  ]);

  // Auto Trap Radar scanning entire trap library against current position + Stockfish lines
  const trapRadar = useMemo(() => {
    if (!showTrapArrows || currentChess.isGameOver()) return null;
    return scanTrapLibrary({
      fen: currentFen,
      currentPly: currentNode.ply,
      orientation,
      engineLines: currentEngineLines,
      bookMoveEvals,
      toleranceCp: scoreToleranceCp,
      allowInaccuracy: allowTrapInaccuracy,
      lang: language,
    });
  }, [
    allowTrapInaccuracy,
    bookMoveEvals,
    currentChess,
    currentEngineLines,
    currentFen,
    currentNode.ply,
    language,
    orientation,
    scoreToleranceCp,
    showTrapArrows,
  ]);

  const latchedTrapPreset = useMemo(
    () =>
      latchedTrapId
        ? OPENING_PRESETS.find((p) => p.id === latchedTrapId && p.isTrap) || null
        : null,
    [latchedTrapId]
  );

  const latchedTrapAnalysis = useMemo(() => {
    if (
      !latchedTrapPreset ||
      targetOpeningStatus ||
      trapRadar?.bestCandidate ||
      !showTrapArrows ||
      currentChess.isGameOver()
    ) {
      return null;
    }
    return analyzeActiveTrap({
      preset: latchedTrapPreset,
      fen: currentFen,
      currentPly: currentNode.ply,
      targetStatus: 'complete',
      stepIndex: latchedTrapPreset.moves.length,
      engineLines: currentEngineLines,
      bookMoveEvals,
      toleranceCp: scoreToleranceCp,
      allowInaccuracy: allowTrapInaccuracy,
      orientation,
      lang: language,
    });
  }, [
    allowTrapInaccuracy,
    bookMoveEvals,
    currentChess,
    currentEngineLines,
    currentFen,
    currentNode.ply,
    language,
    latchedTrapPreset,
    orientation,
    scoreToleranceCp,
    showTrapArrows,
    targetOpeningStatus,
    trapRadar?.bestCandidate,
  ]);

  // Latch auto-detected sprung/ending traps until checkmate/game over or advantage vanishes
  useEffect(() => {
    if (!showTrapArrows || targetOpeningStatus || currentChess.isGameOver() || currentNodeId === 'root') {
      if (latchedTrapId) setLatchedTrapId(null);
      return;
    }
    const cand = trapRadar?.bestCandidate;
    if (cand) {
      const shouldLatch =
        cand.analysis.condition === 'sprung' ||
        cand.stepIndex >= cand.totalSteps ||
        cand.stepIndex >= Math.max(2, cand.triggerPly - 1);
      if (shouldLatch && latchedTrapId !== cand.preset.id) {
        setLatchedTrapId(cand.preset.id);
      }
      return;
    }
    if (
      latchedTrapPreset &&
      latchedTrapAnalysis &&
      engineState.evaluatedFen === currentFen &&
      latchedTrapAnalysis.soundness !== 'winning' &&
      latchedTrapAnalysis.condition !== 'sprung'
    ) {
      const lead = engineState.lines[0];
      if (lead) {
        const effectiveSide =
          latchedTrapPreset.side === 'both' ? orientation : latchedTrapPreset.side;
        const trapSign = effectiveSide === 'black' ? -1 : 1;
        const cpForTrap =
          lead.scoreType === 'mate'
            ? (lead.scoreValue > 0 ? 1 : -1) * trapSign * 10000
            : lead.scoreValue * trapSign;
        if (cpForTrap < 50) {
          setLatchedTrapId(null);
        }
      }
    }
  }, [
    currentChess,
    currentFen,
    currentNodeId,
    engineState.evaluatedFen,
    engineState.lines,
    latchedTrapAnalysis,
    latchedTrapId,
    latchedTrapPreset,
    orientation,
    showTrapArrows,
    targetOpeningStatus,
    trapRadar?.bestCandidate,
  ]);

  const handleToggleBookmark = useCallback((openingId: string) => {
    setBookmarkedIds((prev) =>
      prev.includes(openingId) ? prev.filter((id) => id !== openingId) : [openingId, ...prev]
    );
  }, []);

  const handleSelectTargetOpening = useCallback(
    (preset: OpeningPreset | null) => {
      setLatchedTrapId(null);
      if (!preset) {
        setTargetOpeningId(null);
        return;
      }
      setTargetOpeningId(preset.id);
      setBookmarkedIds((prev) => (prev.includes(preset.id) ? prev : [preset.id, ...prev]));
      if ((currentNodeId === 'root' || preset.isTrap) && preset.side !== 'both') {
        setOrientation(preset.side === 'black' ? 'black' : 'white');
      }
      if (preset.isTrap) {
        setShowTrapArrows(true);
        setShowTrapGps(true);
      }
    },
    [currentNodeId]
  );

  const handleToggleTrapArrows = useCallback(() => {
    setShowTrapArrows((prev) => {
      const next = !prev;
      if (next) setShowTrapGps(true);
      return next;
    });
  }, []);

  // Close top-right 3-dot settings menu on outside click or Escape
  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen]);

  // Reset temporary hover previews, GPS route & clicked arrow goal when board position changes (keep pinnedStrategy permanently!)
  useEffect(() => {
    setHoveredStrategy(null);
    setHoveredBookMove(null);
    setHoveredEngineLine(null);
    setHoverCalibrated(false);
    setActiveGpsMultipv(null);
    setSelectedArrowGoal(null);
  }, [currentNodeId]);

  useEffect(() => {
    if (!engineEnabled || !showEngineArrows) {
      setActiveGpsMultipv(null);
    }
  }, [engineEnabled, showEngineArrows]);

  // Auto-unpin a side-specific trap when the bottom board color no longer matches it
  useEffect(() => {
    if (
      targetOpeningStatus?.preset.isTrap &&
      targetOpeningStatus.preset.side !== 'both' &&
      targetOpeningStatus.preset.side !== orientation
    ) {
      setTargetOpeningId(null);
      setLatchedTrapId(null);
    }
  }, [orientation, targetOpeningStatus]);

  // Turn off Vision when a non-trap opening/gambit completes, or when any game finishes
  useEffect(() => {
    const openingOrGambitFinished =
      targetOpeningStatus?.status === 'complete' && !targetOpeningStatus.preset.isTrap;
    const gameFinished = currentChess.isGameOver();
    if (openingOrGambitFinished || ((targetOpeningId || pinnedStrategy) && gameFinished)) {
      if (targetOpeningId) setTargetOpeningId(null);
      if (pinnedStrategy) setPinnedStrategy(null);
    }
  }, [currentChess, pinnedStrategy, targetOpeningId, targetOpeningStatus]);

  const handleToggleGpsLine = useCallback(
    (multipv: number) => {
      setActiveGpsMultipv((prev) => {
        if (prev === multipv) {
          setSelectedArrowGoal(null);
          return null;
        }
        const matched = engineState.lines.find((l) => l.multipv === multipv);
        if (matched && engineState.evaluatedFen === currentFen) {
          setSelectedArrowGoal({
            title: `${t.toggleEngine} #${multipv}`,
            text: describeEngineLineGoal(currentFen, matched, language),
            color: '#2ea8f0',
          });
        }
        return multipv;
      });
    },
    [currentFen, engineState.evaluatedFen, engineState.lines, language, t.toggleEngine]
  );

  const handleArrowClick = useCallback(
    (arrow: BoardArrow) => {
      if (arrow.gpsMultipv !== undefined) {
        const nextActive = activeGpsMultipv === arrow.gpsMultipv ? null : arrow.gpsMultipv;
        setActiveGpsMultipv(nextActive);
        if (nextActive !== null && arrow.goalText) {
          setSelectedArrowGoal({
            title: arrow.goalTitle || `${t.toggleEngine} #${nextActive}`,
            text: arrow.goalText,
            color: arrow.color,
          });
        } else {
          setSelectedArrowGoal(null);
        }
        return;
      }
      if (arrow.goalText) {
        const title = arrow.goalTitle || t.strategicGoal;
        setSelectedArrowGoal((prev) =>
          prev && prev.title === title && prev.text === arrow.goalText
            ? null
            : { title, text: arrow.goalText!, color: arrow.color }
        );
      }
    },
    [activeGpsMultipv, t.strategicGoal, t.toggleEngine]
  );

  // Replay real Stockfish PV moves for the selected arrow so it displays a dashed GPS route
  const gpsRouteInfo = useMemo(() => {
    if (
      activeGpsMultipv === null ||
      !engineEnabled ||
      !showEngineArrows ||
      engineState.evaluatedFen !== currentFen
    ) {
      return null;
    }
    const line = engineState.lines.find((l) => l.multipv === activeGpsMultipv);
    if (!line || line.pvUci.length === 0) return null;

    const replay = new Chess(currentFen);
    const steps: Array<{
      step: number;
      from: string;
      to: string;
      san: string;
      isMoverSide: boolean;
    }> = [];

    const maxSteps = Math.min(line.pvUci.length, 14);
    for (let i = 0; i < maxSteps; i++) {
      const uci = line.pvUci[i];
      if (!uci || uci.length < 4) break;
      try {
        const mv = replay.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length === 5 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
        });
        if (!mv) break;
        steps.push({
          step: i + 1,
          from: mv.from,
          to: mv.to,
          san: mv.san,
          isMoverSide: i % 2 === 0,
        });
      } catch {
        break;
      }
    }
    if (steps.length === 0) return null;
    return {
      multipv: activeGpsMultipv,
      steps,
    };
  }, [activeGpsMultipv, currentFen, engineEnabled, engineState.evaluatedFen, engineState.lines, showEngineArrows]);

  // Cache real Stockfish evaluation & best move directly onto the matching node
  useEffect(() => {
    if (!engineEnabled) return;
    if (engineState.evaluatedFen !== currentFen) return;
    const lead = engineState.lines[0];
    const isCheckmateLine = Boolean(lead && (lead.pvSan[0] === 'Skakmat' || lead.pvSan[0] === 'Checkmate'));
    if (!lead || (lead.depth < 6 && !isCheckmateLine)) return;

    const evalCp = lead.scoreType === 'cp' ? lead.scoreValue : null;
    const evalMate = lead.scoreType === 'mate' ? lead.scoreValue : null;
    const bestMoveUci = lead.pvUci[0] || engineState.bestMoveUci || null;
    const depth = lead.depth;

    setNodes((prev) => {
      const target = prev[currentNodeId];
      if (!target || target.fen !== currentFen) return prev;
      if (
        target.evalDepth !== undefined &&
        target.evalDepth > depth &&
        !isCheckmateLine
      ) {
        return prev;
      }
      if (
        target.evalCp === evalCp &&
        target.evalMate === evalMate &&
        target.bestMoveUci === bestMoveUci &&
        target.evalDepth === depth
      ) {
        return prev;
      }
      return {
        ...prev,
        [currentNodeId]: {
          ...target,
          evalCp,
          evalMate,
          evalDepth: depth,
          bestMoveUci,
        },
      };
    });
  }, [
    currentFen,
    currentNodeId,
    engineEnabled,
    engineState.bestMoveUci,
    engineState.evaluatedFen,
    engineState.lines,
  ]);

  // Advance one-click Game Review ("Tinjau") smoothly once Stockfish reaches depth >= 9
  useEffect(() => {
    if (!reviewQueue) return;
    if (reviewIndex >= reviewQueue.length) {
      setReviewQueue(null);
      setCurrentNodeId(reviewReturnNodeId);
      return;
    }

    const targetId = reviewQueue[reviewIndex];
    const targetNode = nodes[targetId];
    if (!targetNode) {
      setReviewIndex((i) => i + 1);
      return;
    }

    if (currentNodeId !== targetId) {
      setCurrentNodeId(targetId);
      return;
    }

    const lead = engineState.lines[0];
    const isThisFen = engineState.evaluatedFen === targetNode.fen;
    const isCheckmateLine = Boolean(lead && (lead.pvSan[0] === 'Skakmat' || lead.pvSan[0] === 'Checkmate'));
    const doneAnalyzing =
      (isThisFen && lead && (lead.depth >= 9 || isCheckmateLine)) ||
      (isThisFen && !engineState.analyzing && engineState.depth > 0);

    if (doneAnalyzing || (targetNode.evalDepth !== undefined && targetNode.evalDepth >= 9)) {
      const timer = window.setTimeout(() => {
        setReviewIndex((i) => i + 1);
      }, 45);
      return () => window.clearTimeout(timer);
    }
  }, [
    currentNodeId,
    engineState.analyzing,
    engineState.depth,
    engineState.evaluatedFen,
    engineState.lines,
    nodes,
    reviewIndex,
    reviewQueue,
    reviewReturnNodeId,
  ]);

  // Compute live move classifications (Brilian, Buku, Terbaik, Sangat Baik, Baik, Kurang Akurat, Kesalahan, Blunder)
  const classifiedNodes = useMemo(() => {
    const out: Record<string, MoveNode> = {};
    for (const key of Object.keys(nodes)) {
      const node = nodes[key];
      if (!node.parentId || !node.uci) {
        out[key] = node;
        continue;
      }
      const parent = nodes[node.parentId];
      const bookFlag =
        node.isBookMove ??
        Boolean(parent && lookupOpeningBook(parent.fen).candidates.some((c) => c.uci === node.uci));
      const res = classifyMoveNode(parent, node, bookFlag);
      out[key] = res
        ? {
            ...node,
            isBookMove: bookFlag,
            classification: res.classification,
            missedBestSan: res.missedBestSan,
          }
        : { ...node, isBookMove: bookFlag };
    }
    return out;
  }, [nodes]);

  const mainlineStats = useMemo(
    () =>
      computeMainlineStats(nodes, 'root', (parent, move) =>
        lookupOpeningBook(parent.fen).candidates.some((c) => c.uci === move.uci)
      ),
    [nodes]
  );

  const currentMoveSummary = useMemo<ActiveMoveSummary | null>(() => {
    if (!currentNode.parentId || !currentNode.san) return null;
    const parent = nodes[currentNode.parentId];
    const bookFlag =
      currentNode.isBookMove ??
      Boolean(parent && lookupOpeningBook(parent.fen).candidates.some((c) => c.uci === currentNode.uci));
    const res = classifyMoveNode(parent, currentNode, bookFlag);
    if (!res) return null;
    return {
      san: currentNode.san,
      classification: res.classification,
      evalText: res.evalText,
      missedBestSan: res.missedBestSan,
      winLoss: res.winLoss,
    };
  }, [currentNode, nodes]);

  const lastMove = useMemo(() => {
    if (!currentNode.uci || currentNode.uci.length < 4) return null;
    return {
      from: currentNode.uci.slice(0, 2),
      to: currentNode.uci.slice(2, 4),
    };
  }, [currentNode]);

  const lastMoveBadge = useMemo(() => {
    if (!lastMove || !currentMoveSummary) return null;
    const meta = CLASSIFICATION_META[currentMoveSummary.classification];
    const classLabel = CLASSIFICATION_LABELS[language][currentMoveSummary.classification];
    return {
      square: lastMove.to,
      symbol: meta.shortLabel,
      bgColor: meta.bgColor,
      textColor: meta.textColor,
      label: `${currentMoveSummary.san} — ${classLabel}${
        currentMoveSummary.evalText ? ` (${currentMoveSummary.evalText})` : ''
      }${currentMoveSummary.missedBestSan ? ` · ${t.betterMovePrefix}: ${currentMoveSummary.missedBestSan}` : ''}`,
    };
  }, [currentMoveSummary, language, lastMove, t.betterMovePrefix]);

  // Game status text
  const gameStatus = useMemo(() => {
    if (currentChess.isCheckmate()) {
      const winner = currentChess.turn() === 'w' ? t.black : t.white;
      return { text: `${t.checkmate} — ${winner} ${t.wins}`, over: true };
    }
    if (currentChess.isStalemate()) return { text: t.stalemate, over: true };
    if (currentChess.isThreefoldRepetition()) return { text: t.threefold, over: true };
    if (currentChess.isInsufficientMaterial()) return { text: t.insufficient, over: true };
    if (currentChess.isDraw()) return { text: t.draw, over: true };
    if (currentChess.inCheck()) {
      return {
        text: `${t.check} ${t.turn}: ${currentChess.turn() === 'w' ? t.white : t.black}`,
        over: false,
      };
    }
    return {
      text: `${t.turn}: ${currentChess.turn() === 'w' ? t.white : t.black}`,
      over: false,
    };
  }, [currentChess, t]);

  // Build current PGN string for export
  const currentPgn = useMemo(() => {
    const chess = new Chess(nodes.root.fen);
    const seq: MoveNode[] = [];
    let cursor = nodes.root;
    while (cursor && cursor.childrenIds.length > 0) {
      const next = nodes[cursor.childrenIds[0]];
      if (!next) break;
      seq.push(next);
      cursor = next;
    }
    for (const n of seq) {
      if (n.san) {
        try {
          chess.move(n.san);
        } catch {
          break;
        }
      }
    }
    return chess.pgn();
  }, [nodes]);

  const playSoundForMove = useCallback(
    (chessAfter: Chess, flags: string, hasPromotion: boolean) => {
      if (chessAfter.isCheckmate() || chessAfter.isDraw()) {
        playChessSound('end', soundEnabled);
      } else if (chessAfter.inCheck()) {
        playChessSound('check', soundEnabled);
      } else if (hasPromotion) {
        playChessSound('promote', soundEnabled);
      } else if (flags.includes('k') || flags.includes('q')) {
        playChessSound('castle', soundEnabled);
      } else if (flags.includes('c') || flags.includes('e')) {
        playChessSound('capture', soundEnabled);
      } else {
        playChessSound('move', soundEnabled);
      }
    },
    [soundEnabled]
  );

  // Execute a legal move and insert into the branching move tree
  const handleMove = useCallback(
    (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n'): boolean => {
      const chess = new Chess(currentNode.fen);
      let result;
      try {
        result = chess.move({ from, to, promotion });
      } catch {
        return false;
      }
      if (!result) return false;

      const uci = result.from + result.to + (result.promotion || '');

      // Check if this move already exists as a child variation
      const existingChildId = currentNode.childrenIds.find((cid) => nodes[cid]?.uci === uci);
      if (existingChildId) {
        setCurrentNodeId(existingChildId);
        playSoundForMove(chess, result.flags, Boolean(result.promotion));
        return true;
      }

      const newId = `m${nextIdCounter}`;
      setNextIdCounter((c) => c + 1);

      const parentBook = lookupOpeningBook(currentNode.fen);
      const isBookMove = parentBook.candidates.some((c) => c.uci === uci);

      const newNode: MoveNode = {
        id: newId,
        fen: chess.fen(),
        san: result.san,
        uci,
        ply: currentNode.ply + 1,
        parentId: currentNode.id,
        childrenIds: [],
        isBookMove,
      };

      setNodes((prev) => ({
        ...prev,
        [currentNode.id]: {
          ...prev[currentNode.id],
          childrenIds: [...prev[currentNode.id].childrenIds, newId],
        },
        [newId]: newNode,
      }));
      setCurrentNodeId(newId);
      setUserArrows([]);
      setHighlights([]);
      playSoundForMove(chess, result.flags, Boolean(result.promotion));
      return true;
    },
    [currentNode, nextIdCounter, nodes, playSoundForMove]
  );

  const handlePlayUci = useCallback(
    (uci: string) => {
      if (uci.length < 4) return;
      const promo = uci.length === 5 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined;
      handleMove(uci.slice(0, 2), uci.slice(2, 4), promo);
    },
    [handleMove]
  );

  const handlePlayMoveSequence = useCallback(
    (moves: ParsedCoordMove[]): boolean => {
      if (moves.length === 0) return false;
      if (moves.length === 1) {
        return handleMove(moves[0].from, moves[0].to, moves[0].promotion);
      }

      const nextNodes: Record<string, MoveNode> = { ...nodes };
      let activeNode = nextNodes[currentNode.id];
      if (!activeNode) return false;
      let idCounter = nextIdCounter;
      let lastChess: Chess | null = null;
      let lastResult: ReturnType<Chess['move']> | null = null;

      for (const mv of moves) {
        const chess = new Chess(activeNode.fen);
        let result;
        try {
          result = chess.move({ from: mv.from, to: mv.to, promotion: mv.promotion });
        } catch {
          return false;
        }
        if (!result) return false;

        const uci = result.from + result.to + (result.promotion || '');
        const existingChildId = activeNode.childrenIds.find((cid) => nextNodes[cid]?.uci === uci);

        if (existingChildId && nextNodes[existingChildId]) {
          activeNode = nextNodes[existingChildId];
        } else {
          const newId = `m${idCounter++}`;
          const parentBook = lookupOpeningBook(activeNode.fen);
          const isBookMove = parentBook.candidates.some((c) => c.uci === uci);
          const newNode: MoveNode = {
            id: newId,
            fen: chess.fen(),
            san: result.san,
            uci,
            ply: activeNode.ply + 1,
            parentId: activeNode.id,
            childrenIds: [],
            isBookMove,
          };
          nextNodes[activeNode.id] = {
            ...activeNode,
            childrenIds: [...activeNode.childrenIds, newId],
          };
          nextNodes[newId] = newNode;
          activeNode = newNode;
        }
        lastChess = chess;
        lastResult = result;
      }

      setNodes(nextNodes);
      setNextIdCounter(idCounter);
      setCurrentNodeId(activeNode.id);
      setUserArrows([]);
      setHighlights([]);
      if (lastChess && lastResult) {
        playSoundForMove(lastChess, lastResult.flags, Boolean(lastResult.promotion));
      }
      return true;
    },
    [currentNode.id, handleMove, nextIdCounter, nodes, playSoundForMove]
  );

  const handleLoadOpening = useCallback(
    (preset: OpeningPreset) => {
      const chess = new Chess();
      const newNodes: Record<string, MoveNode> = {
        root: createRootNode(),
      };
      let parentId = 'root';
      let idCounter = 1;

      for (const san of preset.moves) {
        const parentFen = chess.fen();
        let m;
        try {
          m = chess.move(san);
        } catch {
          break;
        }
        if (!m) break;
        const uci = m.from + m.to + (m.promotion || '');
        const isBookMove = lookupOpeningBook(parentFen).candidates.some((c) => c.uci === uci);
        const nid = `m${idCounter++}`;
        newNodes[parentId] = {
          ...newNodes[parentId],
          childrenIds: [...newNodes[parentId].childrenIds, nid],
        };
        newNodes[nid] = {
          id: nid,
          fen: chess.fen(),
          san: m.san,
          uci,
          ply: newNodes[parentId].ply + 1,
          parentId,
          childrenIds: [],
          isBookMove,
        };
        parentId = nid;
      }

      setEditMode(false);
      setNodes(newNodes);
      setNextIdCounter(idCounter);
      setCurrentNodeId(parentId);
      setUserArrows([]);
      setHighlights([]);
      if (preset.side !== 'both') {
        setOrientation(preset.side === 'black' ? 'black' : 'white');
      }
      setTargetOpeningId(null);
      setLatchedTrapId(null);
      setPinnedStrategy(null);
      if (preset.isTrap) {
        setShowTrapArrows(true);
        setShowTrapGps(true);
      } else {
        setLeftMode('explorer');
      }
      playChessSound('move', soundEnabled);
    },
    [soundEnabled]
  );

  const handleResetBoard = useCallback(() => {
    setReviewQueue(null);
    setEditMode(false);
    setNodes({ root: createRootNode() });
    setCurrentNodeId('root');
    setNextIdCounter(1);
    setUserArrows([]);
    setHighlights([]);
    setLatchedTrapId(null);
    setPinnedStrategy(null);
    setHoveredStrategy(null);
    setActiveGpsMultipv(null);
    setSelectedArrowGoal(null);
  }, []);

  const handleStartReview = useCallback(() => {
    if (reviewQueue) {
      setReviewQueue(null);
      return;
    }
    const queue: string[] = [];
    let cursor: MoveNode | undefined = nodes.root;
    while (cursor) {
      queue.push(cursor.id);
      if (cursor.childrenIds.length === 0) break;
      cursor = nodes[cursor.childrenIds[0]];
    }
    if (queue.length <= 1) return;
    setEngineEnabled(true);
    setReviewReturnNodeId(currentNodeId);
    setReviewIndex(0);
    setReviewQueue(queue);
  }, [currentNodeId, nodes, reviewQueue]);

  const handleImportFen = useCallback(
    (fen: string): string | null => {
      try {
        const chess = new Chess(fen);
        setReviewQueue(null);
        setEditMode(false);
        setNodes({ root: createRootNode(chess.fen()) });
        setCurrentNodeId('root');
        setNextIdCounter(1);
        setUserArrows([]);
        setHighlights([]);
        setLatchedTrapId(null);
        setPinnedStrategy(null);
        setActiveGpsMultipv(null);
        setSelectedArrowGoal(null);
        return null;
      } catch {
        return t.invalidFen;
      }
    },
    [t.invalidFen]
  );

  // Position Editor handlers
  const handleToggleEditMode = useCallback(() => {
    setEditMode((prev) => {
      if (!prev) {
        setReviewQueue(null);
        setEditorState(fenToEditorState(currentFen));
        setEditorBrush('move');
        return true;
      }
      return false;
    });
  }, [currentFen]);

  const sqToCoords = (sq: string): { r: number; f: number } | null => {
    const f = 'abcdefgh'.indexOf(sq[0]);
    const r = '87654321'.indexOf(sq[1]);
    if (f < 0 || r < 0) return null;
    return { r, f };
  };

  const handleEditClickSquare = useCallback(
    (sq: string) => {
      const coords = sqToCoords(sq);
      if (!coords) return;
      setEditorState((prev) => {
        const nextGrid = prev.grid.map((row) => [...row]);
        if (editorBrush === 'erase') {
          nextGrid[coords.r][coords.f] = null;
        } else if (typeof editorBrush === 'object') {
          const existing = nextGrid[coords.r][coords.f];
          if (existing && existing.type === editorBrush.type && existing.color === editorBrush.color) {
            nextGrid[coords.r][coords.f] = null;
          } else {
            nextGrid[coords.r][coords.f] = { ...editorBrush };
          }
        }
        return { ...prev, grid: nextGrid };
      });
    },
    [editorBrush]
  );

  const handleEditRightClickSquare = useCallback((sq: string) => {
    const coords = sqToCoords(sq);
    if (!coords) return;
    setEditorState((prev) => {
      const nextGrid = prev.grid.map((row) => [...row]);
      nextGrid[coords.r][coords.f] = null;
      return { ...prev, grid: nextGrid };
    });
  }, []);

  const handleEditMovePiece = useCallback((from: string, to: string) => {
    const fromC = sqToCoords(from);
    const toC = sqToCoords(to);
    if (!fromC || !toC || (fromC.r === toC.r && fromC.f === toC.f)) return;
    setEditorState((prev) => {
      const moving = prev.grid[fromC.r][fromC.f];
      if (!moving) return prev;
      const nextGrid = prev.grid.map((row) => [...row]);
      nextGrid[toC.r][toC.f] = moving;
      nextGrid[fromC.r][fromC.f] = null;
      return { ...prev, grid: nextGrid };
    });
  }, []);

  const handleEditDeleteSquare = useCallback((sq: string) => {
    const coords = sqToCoords(sq);
    if (!coords) return;
    setEditorState((prev) => {
      const nextGrid = prev.grid.map((row) => [...row]);
      nextGrid[coords.r][coords.f] = null;
      return { ...prev, grid: nextGrid };
    });
  }, []);

  const handleEditChangeTurn = useCallback((turn: PieceColor) => {
    setEditorState((prev) => ({ ...prev, turn }));
  }, []);

  const handleEditToggleCastling = useCallback((key: keyof EditorCastling) => {
    setEditorState((prev) => ({
      ...prev,
      castling: { ...prev.castling, [key]: !prev.castling[key] },
    }));
  }, []);

  const handleEditSetStartPos = useCallback(() => {
    setEditorState(fenToEditorState(INITIAL_FEN));
  }, []);

  const handleEditSetKingsOnly = useCallback(() => {
    setEditorState((prev) => ({
      ...prev,
      grid: createKingsOnlyGrid(),
      castling: { K: false, Q: false, k: false, q: false },
    }));
  }, []);

  const handleEditClearBoard = useCallback(() => {
    setEditorState((prev) => ({
      ...prev,
      grid: createEmptyGrid(),
      castling: { K: false, Q: false, k: false, q: false },
    }));
  }, []);

  const handleEditLoadFenDraft = useCallback((fenStr: string): boolean => {
    try {
      const parsed = new Chess(fenStr.trim());
      setEditorState(fenToEditorState(parsed.fen()));
      return true;
    } catch {
      return false;
    }
  }, []);

  const handleEditApply = useCallback(() => {
    const res = validateEditorState(editorState, language);
    if (!res.valid) return;
    setTargetOpeningId(null);
    setLatchedTrapId(null);
    setPinnedStrategy(null);
    handleImportFen(res.fen);
    playChessSound('move', soundEnabled);
  }, [editorState, handleImportFen, language, soundEnabled]);

  const handleImportPgn = useCallback(
    (pgn: string): string | null => {
      try {
        const chess = new Chess();
        chess.loadPgn(pgn);
        const history = chess.history({ verbose: true });
        if (history.length === 0) return t.emptyPgn;

        const replay = new Chess();
        const newNodes: Record<string, MoveNode> = { root: createRootNode() };
        let parentId = 'root';
        let idCounter = 1;

        for (const h of history) {
          const parentFen = replay.fen();
          const m = replay.move(h.san);
          if (!m) break;
          const uci = m.from + m.to + (m.promotion || '');
          const isBookMove = lookupOpeningBook(parentFen).candidates.some((c) => c.uci === uci);
          const nid = `m${idCounter++}`;
          newNodes[parentId] = {
            ...newNodes[parentId],
            childrenIds: [...newNodes[parentId].childrenIds, nid],
          };
          newNodes[nid] = {
            id: nid,
            fen: replay.fen(),
            san: m.san,
            uci,
            ply: newNodes[parentId].ply + 1,
            parentId,
            childrenIds: [],
            isBookMove,
          };
          parentId = nid;
        }

        setEditMode(false);
        setNodes(newNodes);
        setNextIdCounter(idCounter);
        setCurrentNodeId(parentId);
        setUserArrows([]);
        setHighlights([]);
        setLatchedTrapId(null);
        return null;
      } catch {
        return t.invalidPgn;
      }
    },
    [t.emptyPgn, t.invalidPgn]
  );

  // Navigation handlers
  const handlePrev = useCallback(() => {
    if (currentNode.parentId) {
      setCurrentNodeId(currentNode.parentId);
      playChessSound('move', soundEnabled);
    }
  }, [currentNode.parentId, soundEnabled]);

  const handleNext = useCallback(() => {
    if (currentNode.childrenIds.length > 0) {
      setCurrentNodeId(currentNode.childrenIds[0]);
      playChessSound('move', soundEnabled);
    }
  }, [currentNode.childrenIds, soundEnabled]);

  const handleFirst = useCallback(() => {
    setCurrentNodeId('root');
  }, []);

  const handleLast = useCallback(() => {
    let cursor = currentNode;
    while (cursor.childrenIds.length > 0) {
      const next = nodes[cursor.childrenIds[0]];
      if (!next) break;
      cursor = next;
    }
    setCurrentNodeId(cursor.id);
  }, [currentNode, nodes]);

  // Keyboard shortcuts matching Lichess
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        pgnModalOpen ||
        donateModalOpen
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        if (editMode) return;
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        if (editMode) return;
        e.preventDefault();
        handleNext();
      } else if (e.key === 'Home') {
        if (editMode) return;
        e.preventDefault();
        handleFirst();
      } else if (e.key === 'End') {
        if (editMode) return;
        e.preventDefault();
        handleLast();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setOrientation((o) => (o === 'white' ? 'black' : 'white'));
      } else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (editMode || reviewQueue) return;
        e.preventDefault();
        coordInputRef.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [donateModalOpen, editMode, handleFirst, handleLast, handleNext, handlePrev, pgnModalOpen, reviewQueue]);

  // User right-click arrows & highlights
  const handleAddUserArrow = useCallback((from: string, to: string, color: HighlightColor) => {
    setUserArrows((prev) => {
      const existsIdx = prev.findIndex((a) => a.from === from && a.to === to && a.color === color);
      if (existsIdx >= 0) {
        return prev.filter((_, i) => i !== existsIdx);
      }
      return [...prev, { from, to, color }];
    });
  }, []);

  const handleToggleHighlight = useCallback((square: string, color: HighlightColor) => {
    setHighlights((prev) => {
      const existsIdx = prev.findIndex((h) => h.square === square && h.color === color);
      if (existsIdx >= 0) return prev.filter((_, i) => i !== existsIdx);
      return [...prev.filter((h) => h.square !== square), { square, color }];
    });
  }, []);

  const handleClearAnnotations = useCallback(() => {
    setUserArrows([]);
    setHighlights([]);
  }, []);

  const activeTrapContext = useMemo(() => {
    if (!showTrapArrows || currentChess.isGameOver()) return null;
    if (
      targetOpeningStatus?.preset.isTrap &&
      (targetOpeningStatus.preset.side === 'both' ||
        targetOpeningStatus.preset.side === orientation) &&
      trapAnalysis
    ) {
      return {
        analysis: trapAnalysis,
        preset: targetOpeningStatus.preset,
        radarCandidate: null,
      };
    }
    if (!targetOpeningStatus && trapRadar?.bestCandidate) {
      const cand = trapRadar.bestCandidate;
      if (cand.preset.side !== 'both' && cand.preset.side !== orientation) return null;
      return {
        analysis: cand.analysis,
        preset: cand.preset,
        radarCandidate: cand,
      };
    }
    if (
      !targetOpeningStatus &&
      !trapRadar?.bestCandidate &&
      latchedTrapPreset &&
      (latchedTrapPreset.side === 'both' || latchedTrapPreset.side === orientation) &&
      latchedTrapAnalysis
    ) {
      return {
        analysis: latchedTrapAnalysis,
        preset: latchedTrapPreset,
        radarCandidate: null,
      };
    }
    return null;
  }, [
    currentChess,
    latchedTrapAnalysis,
    latchedTrapPreset,
    orientation,
    showTrapArrows,
    targetOpeningStatus,
    trapAnalysis,
    trapRadar?.bestCandidate,
  ]);

  // Checkmate potential squares with color matched to each arrow source
  const mateSquareInfo = useMemo<{ squares: string[]; colors: Record<string, string> }>(() => {
    if (currentChess.isGameOver()) return { squares: [], colors: {} };
    const colorMap: Record<string, string> = {};
    const addSquare = (sq: string, color: string) => {
      if (!colorMap[sq]) colorMap[sq] = color;
    };

    // 1. Opponent checkmate threat destination (Threat magenta)
    if (showThreatArrows && currentThreat?.severity === 'mate' && currentThreat.to) {
      addSquare(currentThreat.to, currentThreat.color);
    }

    // 2. Active trap sequence checkmate target square (Trap gold)
    if (activeTrapContext) {
      for (const step of activeTrapContext.analysis.gpsSteps) {
        if (step.san.endsWith('#')) {
          addSquare(step.to, '#f5b027');
        }
      }
    }

    // 3. Immediate mate-in-1 legal moves (Engine best-move blue)
    for (const mv of currentChess.moves({ verbose: true })) {
      if (mv.san.endsWith('#')) {
        addSquare(mv.to, '#1687c9');
      }
    }

    // 4. Stockfish mate lines -> final checkmate square (Engine blue)
    if (engineEnabled) {
      for (const line of currentEngineLines) {
        if (line.scoreType !== 'mate' || line.pvUci.length === 0) continue;
        const replay = new Chess(currentFen);
        for (let i = 0; i < line.pvUci.length; i++) {
          const uci = line.pvUci[i];
          if (!uci || uci.length < 4) break;
          try {
            const mv = replay.move({
              from: uci.slice(0, 2),
              to: uci.slice(2, 4),
              promotion: uci.length === 5 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
            });
            if (!mv) break;
            if (replay.isCheckmate()) {
              addSquare(mv.to, '#1687c9');
              break;
            }
          } catch {
            break;
          }
        }
        if (line.pvUci.length === 1 && Math.abs(line.scoreValue) === 1 && line.pvUci[0].length >= 4) {
          addSquare(line.pvUci[0].slice(2, 4), '#1687c9');
        }
      }
    }

    return { squares: Object.keys(colorMap), colors: colorMap };
  }, [
    activeTrapContext,
    currentChess,
    currentEngineLines,
    currentFen,
    currentThreat,
    engineEnabled,
    showThreatArrows,
  ]);
  const mateSquares = mateSquareInfo.squares;
  const mateSquareColors = mateSquareInfo.colors;

  // Faded best-move potential star ("bintang buram")
  const bestMoveSquare = useMemo<string | null>(() => {
    if (currentChess.isGameOver() || !engineEnabled) return null;
    const topUci = currentEngineLines[0]?.pvUci[0];
    if (!topUci || topUci.length < 4) return null;
    return topUci.slice(2, 4);
  }, [currentChess, currentEngineLines, engineEnabled]);

  // Compose layered arrows cleanly:
  // 1. Background strategy arrows -> Dashed GRAY (putus-putus abu-abu)
  // 2. Opening book arrows -> GRAY (abu-abu)
  // 3. Engine analysis arrows -> Chessis blue #1..#5
  // 4. Permanent Vision arrows -> Gold/amber (#e0a838) for Target Opening & Pinned Strategy
  // 5. Threat arrows -> Magenta (Chessis severity)
  // 6. User right-click annotation arrows & hover previews
  const composedArrows = useMemo<BoardArrow[]>(() => {
    const list: BoardArrow[] = [];

    // 1. Background strategy arrows (when global toggle is ON and no pinned/hovered strategy)
    if (showStrategyArrows && !pinnedStrategy && !hoveredStrategy) {
      const strats = strategyReport.suggestions.slice(0, 2);
      for (let si = strats.length - 1; si >= 0; si--) {
        const strat = strats[si];
        for (let ai = strat.arrows.length - 1; ai >= 0; ai--) {
          const ar = strat.arrows[ai];
          list.push({
            from: ar.from,
            to: ar.to,
            color: '#a3a8b0',
            opacity: 0.52,
            width: 0.075,
            dashed: true,
            layer: 'strategy',
            priority: si * 10 + ai + 1,
            goalTitle: strat.title,
            goalText: strat.description,
          });
        }
      }
    }

    // 2. Opening Book Arrow: strictly 1 black dashed arrow (#171614) with number label
    if (showBookArrows && bookInfo.candidates.length > 0) {
      const topBook = bookInfo.candidates[0];
      const isHovered = hoveredBookMove?.uci === topBook.uci;
      list.push({
        from: topBook.from,
        to: topBook.to,
        color: '#171614',
        opacity: isHovered ? 0.96 : 0.88,
        width: isHovered ? 0.125 : 0.105,
        dashed: true,
        layer: isHovered ? 'preview' : 'book',
        priority: isHovered ? 0 : 1,
        label: '1',
        goalTitle: `${t.tabBook} · #1 ${topBook.san}`,
        goalText:
          topBook.note ||
          (language === 'en'
            ? `Theory move for ${topBook.openingName}.`
            : `Langkah teori ${topBook.openingName}.`),
      });
    }
    if (
      hoveredBookMove &&
      (!showBookArrows || hoveredBookMove.uci !== bookInfo.candidates[0]?.uci)
    ) {
      const hoverIdx = bookInfo.candidates.findIndex((c) => c.uci === hoveredBookMove.uci);
      const rankNum = hoverIdx >= 0 ? hoverIdx + 1 : 1;
      list.push({
        from: hoveredBookMove.from,
        to: hoveredBookMove.to,
        color: '#171614',
        opacity: 0.96,
        width: 0.125,
        dashed: true,
        layer: 'preview',
        priority: 0,
        label: String(rankNum),
        goalTitle: `${t.tabBook} · #${rankNum} ${hoveredBookMove.san}`,
        goalText:
          hoveredBookMove.note ||
          (language === 'en'
            ? `Theory move for ${hoveredBookMove.openingName}.`
            : `Langkah teori ${hoveredBookMove.openingName}.`),
      });
    }

    // 3. Engine Analysis Arrows (slim shafts, bare rank number at tip, clickable for GPS PV route)
    if (engineEnabled && showEngineArrows && engineState.lines.length > 0) {
      const hasCalibrated = engineStepPct < 100 && calibratedPick !== null;
      const enginePalette = [
        { color: '#1687c9', opacity: 0.86, width: 0.12 },
        { color: '#3d98cc', opacity: 0.68, width: 0.1 },
        { color: '#5fa1c4', opacity: 0.56, width: 0.085 },
        { color: '#759eb5', opacity: 0.48, width: 0.075 },
        { color: '#869fae', opacity: 0.42, width: 0.065 },
      ];
      // Push in reverse order so #1 renders cleanly ON TOP of lower-ranked arrows
      const rankedLines = engineState.lines.slice(0, 5);
      for (let i = rankedLines.length - 1; i >= 0; i--) {
        const line = rankedLines[i];
        const first = line.pvUci[0];
        if (!first || first.length < 4) continue;
        const rankNum = line.multipv || i + 1;
        // Skip duplicate base arrow if it's the active GPS route or calibrated target arrow
        if (gpsRouteInfo && gpsRouteInfo.multipv === rankNum) continue;
        if (hasCalibrated && first === calibratedPick.uci) continue;
        const style = enginePalette[i] || enginePalette[enginePalette.length - 1];
        const isHoveredEngine =
          hoveredEngineLine?.multipv === rankNum &&
          hoveredEngineLine.pvUci[0] === first;
        list.push({
          from: first.slice(0, 2),
          to: first.slice(2, 4),
          color: isHoveredEngine ? '#209ce6' : style.color,
          opacity: isHoveredEngine
            ? 0.98
            : gpsRouteInfo
            ? 0.24
            : hasCalibrated
            ? style.opacity * 0.5
            : style.opacity,
          width: isHoveredEngine ? 0.135 : style.width,
          layer: isHoveredEngine ? 'preview' : 'engine',
          priority: isHoveredEngine ? 0 : rankNum,
          label: isHoveredEngine
            ? `#${rankNum} ${line.pvSan[0] || ''}`.trim()
            : `#${rankNum}`,
          gpsMultipv: rankNum,
          goalTitle: `${t.toggleEngine} #${rankNum}`,
          goalText: describeEngineLineGoal(currentFen, line, language),
        });
      }

      if (hasCalibrated && !gpsRouteInfo) {
        list.push({
          from: calibratedPick.from,
          to: calibratedPick.to,
          color: '#1db98a',
          opacity: hoverCalibrated ? 0.98 : 0.92,
          width: hoverCalibrated ? 0.14 : 0.125,
          layer: hoverCalibrated ? 'preview' : 'engine',
          priority: 0,
          label: `${engineStepPct}%`,
          goalTitle: t.targetAccArrowTitle(engineStepPct, calibratedPick.san),
          goalText: t.targetAccArrowDesc(
            engineStepPct,
            calibratedPick.predictedMoveAcc,
            calibratedPick.currentSideAcc
          ),
        });
      }
    }

    // 3a. Active GPS Dashed Trail following full engine PV moves
    if (gpsRouteInfo) {
      const matchedLine = engineState.lines.find((l) => l.multipv === gpsRouteInfo.multipv);
      const gpsGoalText = matchedLine
        ? describeEngineLineGoal(currentFen, matchedLine, language)
        : language === 'en'
        ? `${gpsRouteInfo.steps.length}-move engine recommendation route.`
        : `Rute ${gpsRouteInfo.steps.length} langkah rekomendasi mesin.`;
      const total = gpsRouteInfo.steps.length;
      for (let i = total - 1; i >= 1; i--) {
        const s = gpsRouteInfo.steps[i];
        const progress = total > 2 ? (i - 1) / (total - 2) : 0;
        list.push({
          from: s.from,
          to: s.to,
          color: s.isMoverSide ? '#2ea8f0' : '#e09648',
          opacity: 0.9 - progress * 0.38,
          width: 0.1 - progress * 0.032,
          dashed: true,
          layer: 'preview',
          priority: s.step,
          label: `${s.step}`,
          goalTitle:
            language === 'en'
              ? `${t.toggleEngine} #${gpsRouteInfo.multipv} · Move ${s.step} (${s.san})`
              : `${t.toggleEngine} #${gpsRouteInfo.multipv} · Langkah ${s.step} (${s.san})`,
          goalText: gpsGoalText,
        });
      }
      const first = gpsRouteInfo.steps[0];
      list.push({
        from: first.from,
        to: first.to,
        color: '#1e96e0',
        opacity: 0.96,
        width: 0.13,
        layer: 'preview',
        priority: 1,
        label: `#${gpsRouteInfo.multipv}`,
        gpsMultipv: gpsRouteInfo.multipv,
        goalTitle: `${t.toggleEngine} #${gpsRouteInfo.multipv}`,
        goalText: gpsGoalText,
      });
    }

    // Hovered engine PV preview (only when not already rendered by ranked engine arrows or active PV route)
    if (
      hoveredEngineLine &&
      hoveredEngineLine.pvUci[0]?.length >= 4 &&
      gpsRouteInfo?.multipv !== hoveredEngineLine.multipv &&
      !(
        engineEnabled &&
        showEngineArrows &&
        engineState.lines.slice(0, 5).some(
          (l, idx) =>
            (l.multipv || idx + 1) === hoveredEngineLine.multipv &&
            l.pvUci[0] === hoveredEngineLine.pvUci[0]
        )
      )
    ) {
      const first = hoveredEngineLine.pvUci[0];
      list.push({
        from: first.slice(0, 2),
        to: first.slice(2, 4),
        color: '#209ce6',
        opacity: 0.96,
        width: 0.135,
        layer: 'preview',
        priority: 0,
        label: `#${hoveredEngineLine.multipv} ${hoveredEngineLine.pvSan[0] || ''}`.trim(),
        goalTitle: `${t.toggleEngine} #${hoveredEngineLine.multipv}`,
        goalText: describeEngineLineGoal(currentFen, hoveredEngineLine, language),
      });
    }

    // 3b. Permanent Vision Arrows: Pinned Trap / Auto Trap Radar / Bookmarked Opening & Gambit
    let nextVisionIdx = 1;
    const isMyTurn = currentChess.turn() === (orientation === 'white' ? 'w' : 'b');
    const visionActive =
      Boolean(targetOpeningStatus) &&
      targetOpeningStatus?.status !== 'complete' &&
      !currentChess.isGameOver() &&
      isMyTurn;

    if (activeTrapContext) {
      const { analysis: activeTrap, preset: trapPreset, radarCandidate } = activeTrapContext;
      const shortTrapName = trapPreset.name.split('(')[0].trim();
      const likelihoodTag = radarCandidate
        ? ` (${radarCandidate.likelihoodPct}% · ${radarCandidate.likelihoodLabel})`
        : '';
      const isOpponentTurnStep =
        activeTrap.condition === 'bait-turn' ||
        (activeTrap.gpsSteps.length > 0 && !activeTrap.gpsSteps[0].isTrapSide);
      // Only show Trap arrows for the bottom side's own pieces (never opponent/top pieces)
      const bottomSteps = activeTrap.gpsSteps.filter((s) => s.isTrapSide);

      if (isOpponentTurnStep) {
        if (!gpsRouteInfo && bottomSteps.length > 0) {
          const stepsToShow = showTrapGps ? bottomSteps : [bottomSteps[0]];
          for (let i = stepsToShow.length - 1; i >= 0; i--) {
            const s = stepsToShow[i];
            const displayStep = i + 1;
            const isFirst = i === 0;
            const progress =
              stepsToShow.length > 2 && !isFirst ? (i - 1) / (stepsToShow.length - 2) : 0;
            nextVisionIdx = Math.max(nextVisionIdx, displayStep + 1);
            list.push({
              from: s.from,
              to: s.to,
              color: '#e0a838',
              opacity: isFirst ? 0.88 : 0.74 - progress * 0.28,
              width: isFirst ? 0.145 : 0.068 - progress * 0.022,
              dashed: false,
              layer: 'vision',
              priority: displayStep,
              label: showTrapGps ? `T${displayStep}` : 'T',
              goalTitle: `${shortTrapName} · Trap ${displayStep} (${s.san})${likelihoodTag}`,
              goalText: activeTrap.conditionSummary,
            });
          }
        }
      } else {
        const followSteps =
          activeTrap.primaryMove && bottomSteps[0]?.uci === activeTrap.primaryMove.uci
            ? bottomSteps.slice(1)
            : bottomSteps.filter((s) => !activeTrap.primaryMove || s.uci !== activeTrap.primaryMove.uci);
        const hasMultiBottomSteps = showTrapGps && !gpsRouteInfo && followSteps.length > 0;
        const primaryIdx = activeTrap.primaryMove ? nextVisionIdx++ : null;

        if (hasMultiBottomSteps) {
          for (let i = followSteps.length - 1; i >= 0; i--) {
            const s = followSteps[i];
            const displayStep = i + 2;
            const progress = followSteps.length > 1 ? i / (followSteps.length - 1) : 0;
            const stepColor =
              activeTrap.condition === 'sprung' || activeTrap.gpsSource === 'engine-punish'
                ? '#f5b027'
                : '#e0a838';
            nextVisionIdx = Math.max(nextVisionIdx, displayStep + 1);
            list.push({
              from: s.from,
              to: s.to,
              color: stepColor,
              opacity: 0.76 - progress * 0.3,
              width: 0.068 - progress * 0.022,
              dashed: false,
              layer: 'vision',
              priority: displayStep,
              label: `T${displayStep}`,
              goalTitle: `${shortTrapName} · Trap ${displayStep} (${s.san})${likelihoodTag}`,
              goalText: activeTrap.conditionSummary,
            });
          }
        }

        if (activeTrap.primaryMove && primaryIdx !== null) {
          const primaryColor = activeTrap.condition === 'sprung' ? '#f5b027' : '#e0a838';
          const primaryLabel = hasMultiBottomSteps
            ? 'T1'
            : activeTrap.condition === 'sprung'
            ? 'T!'
            : 'T';
          list.push({
            from: activeTrap.primaryMove.from,
            to: activeTrap.primaryMove.to,
            color: primaryColor,
            opacity: 0.97,
            width: activeTrap.condition === 'sprung' ? 0.19 : 0.17,
            dashed: false,
            layer: 'vision',
            priority: primaryIdx,
            label: primaryLabel,
            goalTitle: `${shortTrapName} · ${activeTrap.conditionLabel}${likelihoodTag}`,
            goalText: activeTrap.conditionSummary,
          });
        }
      }
    } else if (
      visionActive &&
      !targetOpeningStatus?.preset.isTrap &&
      targetOpeningStatus?.status === 'on-track' &&
      targetOpeningStatus.nextMove
    ) {
      const targetPlan =
        targetOpeningStatus.preset.side === 'black'
          ? language === 'en' && targetOpeningStatus.preset.planBlackEn
            ? targetOpeningStatus.preset.planBlackEn
            : targetOpeningStatus.preset.planBlack
          : language === 'en' && targetOpeningStatus.preset.planWhiteEn
          ? targetOpeningStatus.preset.planWhiteEn
          : targetOpeningStatus.preset.planWhite;
      const exceedsTol = Boolean(hybridDecision?.exceedsTolerance);
      const evalTag = hybridDecision?.targetMoveEval
        ? ` · SF ${formatScoreForDisplay(hybridDecision.targetMoveEval.scoreType, hybridDecision.targetMoveEval.scoreValue)}`
        : '';
      const deltaTag =
        hybridDecision?.deltaCpFromBest !== undefined
          ? ` (${formatCpDelta(hybridDecision.deltaCpFromBest)} ${t.vsBestLabel})`
          : '';
      const visionIdx = nextVisionIdx++;
      list.push({
        from: targetOpeningStatus.nextMove.from,
        to: targetOpeningStatus.nextMove.to,
        color: exceedsTol ? '#e06e58' : '#e0a838',
        opacity: 0.92,
        width: 0.125,
        dashed: exceedsTol,
        layer: 'vision',
        priority: visionIdx,
        label: `v${visionIdx}`,
        goalTitle: `Target · ${targetOpeningStatus.nextMove.san}${evalTag}`,
        goalText: exceedsTol
          ? `${t.hybridExceedsTolerance}${deltaTag}. ${targetPlan}`
          : `${targetOpeningStatus.preset.name.split('—')[0].trim()}${deltaTag}: ${targetPlan}`,
      });
    } else if (
      visionActive &&
      !targetOpeningStatus?.preset.isTrap &&
      targetOpeningStatus?.status === 'deviated' &&
      objectiveEnginePick &&
      objectiveEnginePick.line.pvUci[0]?.length >= 4
    ) {
      const uci = objectiveEnginePick.line.pvUci[0];
      const visionIdx = nextVisionIdx++;
      list.push({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        color: '#e0a838',
        opacity: 0.85,
        width: 0.1,
        dashed: true,
        layer: 'vision',
        priority: visionIdx,
        label: `v${visionIdx}`,
        goalTitle: `${t.objectivePickPrefix} · ${objectiveEnginePick.line.pvSan[0]}`,
        goalText: `${language === 'en' ? objectiveEnginePick.reasonEn : objectiveEnginePick.reasonId} — ${describeEngineLineGoal(currentFen, objectiveEnginePick.line, language)}`,
      });
    }

    if (pinnedStrategy && !currentChess.isGameOver()) {
      const startIdx = nextVisionIdx;
      nextVisionIdx += pinnedStrategy.arrows.length;
      for (let i = pinnedStrategy.arrows.length - 1; i >= 0; i--) {
        const ar = pinnedStrategy.arrows[i];
        const idx = startIdx + i;
        list.push({
          from: ar.from,
          to: ar.to,
          color: '#e0a838',
          opacity: i === 0 ? 0.95 : Math.max(0.54, 0.78 - (i - 1) * 0.1),
          width: i === 0 ? 0.145 : Math.max(0.055, 0.078 - (i - 1) * 0.014),
          dashed: true,
          layer: 'vision',
          priority: idx,
          label: `v${idx}`,
          goalTitle: pinnedStrategy.title,
          goalText: pinnedStrategy.description,
        });
      }
    }

    // Temporary hovered strategy preview
    if (hoveredStrategy && hoveredStrategy.id !== pinnedStrategy?.id) {
      for (let i = hoveredStrategy.arrows.length - 1; i >= 0; i--) {
        const ar = hoveredStrategy.arrows[i];
        list.push({
          from: ar.from,
          to: ar.to,
          color: '#f0c45c',
          opacity: 0.85,
          width: 0.105,
          dashed: true,
          layer: 'preview',
          priority: i + 1,
          label: ar.label,
        });
      }
    }

    // 4. Magenta Threat Arrow(s) (Chessis-style severity classification)
    if (showThreatArrows && engineEnabled && currentThreat) {
      const threatWidth =
        currentThreat.severity === 'mate'
          ? 0.13
          : currentThreat.severity === 'critical'
          ? 0.115
          : currentThreat.severity === 'tactical'
          ? 0.1
          : 0.08;
      const threatOpacity = hoverThreat
        ? 0.98
        : currentThreat.severity === 'mate'
        ? 0.9
        : currentThreat.severity === 'critical'
        ? 0.82
        : currentThreat.severity === 'tactical'
        ? 0.72
        : 0.56;

      const threatTitle = `${t.toggleThreat} · ${currentThreat.severityLabel} (${currentThreat.san})`;

      if (currentThreat.extraArrows) {
        for (const ex of currentThreat.extraArrows) {
          list.push({
            from: ex.from,
            to: ex.to,
            color: currentThreat.color,
            opacity: threatOpacity,
            width: threatWidth,
            layer: 'threat',
            priority: 2,
            threatMarker: currentThreat.threatKind,
            goalTitle: threatTitle,
            goalText: currentThreat.description,
          });
        }
      }

      list.push({
        from: currentThreat.from,
        to: currentThreat.to,
        color: currentThreat.color,
        opacity: threatOpacity,
        width: hoverThreat ? Math.max(threatWidth, 0.13) : threatWidth,
        layer: hoverThreat ? 'preview' : 'threat',
        priority: 1,
        threatMarker: currentThreat.threatKind,
        label: hoverThreat ? currentThreat.severityLabel : undefined,
        goalTitle: threatTitle,
        goalText: currentThreat.description,
      });
    }

    // 5. User right-click annotation arrows
    for (const ua of userArrows) {
      list.push({
        from: ua.from,
        to: ua.to,
        color: USER_ARROW_COLORS[ua.color],
        opacity: 0.86,
        width: 0.115,
        layer: 'user',
      });
    }

    return list;
  }, [
    activeTrapContext,
    bookInfo.candidates,
    calibratedPick,
    currentChess,
    currentFen,
    currentThreat,
    engineEnabled,
    engineState.lines,
    engineStepPct,
    gpsRouteInfo,
    hoverCalibrated,
    hoverThreat,
    hoveredBookMove,
    hoveredEngineLine,
    hoveredStrategy,
    hybridDecision,
    language,
    objectiveEnginePick,
    orientation,
    pinnedStrategy,
    showBookArrows,
    showEngineArrows,
    showStrategyArrows,
    showThreatArrows,
    showTrapGps,
    strategyReport.suggestions,
    t,
    targetOpeningStatus,
    userArrows,
  ]);

  const combinedHighlights = useMemo<SquareHighlight[]>(() => {
    const res = [...highlights];
    if (gpsRouteInfo && gpsRouteInfo.steps.length > 0) {
      const dest = gpsRouteInfo.steps[gpsRouteInfo.steps.length - 1].to;
      if (!res.some((h) => h.square === dest)) {
        res.push({ square: dest, color: 'blue' });
      }
    }
    if (pinnedStrategy?.highlightSquares) {
      for (const sq of pinnedStrategy.highlightSquares) {
        if (!res.some((h) => h.square === sq)) {
          res.push({ square: sq, color: 'amber' });
        }
      }
    }
    if (hoveredStrategy?.highlightSquares && hoveredStrategy.id !== pinnedStrategy?.id) {
      for (const sq of hoveredStrategy.highlightSquares) {
        if (!res.some((h) => h.square === sq)) {
          res.push({ square: sq, color: 'blue' });
        }
      }
    }
    return res;
  }, [gpsRouteInfo, highlights, hoveredStrategy, pinnedStrategy]);

  return (
    <div className="min-h-screen flex flex-col bg-[#161512] text-[#e5e2dc]">
      {/* Top Bar Contract: strictly 1 row, 3 zones separated by gap-8 */}
      <header className="h-14 border-b border-[#2e2c28] bg-[#1a1916] px-4 lg:px-6 flex items-center justify-between gap-8 sticky top-0 z-40">
        {/* Zone 1: Single wordmark */}
        <button
          type="button"
          onClick={() => {
            setEditMode(false);
            setLeftMode('explorer');
          }}
          className="text-lg font-bold tracking-tight text-[#f4f1ea] whitespace-nowrap shrink-0 cursor-pointer"
        >
          CaturLab
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#b5b0a8]">
          <button
            type="button"
            onClick={() => {
              setEditMode(false);
              setTimeout(() => {
                document.getElementById('trap-selector-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }, 0);
            }}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.navOpenings}
          </button>
          <button
            type="button"
            onClick={() => {
              setEditMode(false);
              setLeftMode('explorer');
            }}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              !editMode && leftMode === 'explorer'
                ? 'text-white underline underline-offset-8 decoration-[#9aa0a6]'
                : ''
            }`}
          >
            {t.navAnalysis}
          </button>
          <button
            type="button"
            onClick={() => {
              setEditMode(false);
              setLeftMode('strategy');
            }}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              !editMode && leftMode === 'strategy'
                ? 'text-white underline underline-offset-8 decoration-[#9aa0a6]'
                : ''
            }`}
          >
            {t.navStrategy}
          </button>
          <button
            type="button"
            onClick={handleToggleEditMode}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              editMode ? 'text-[#f5cf76] underline underline-offset-8 decoration-[#e0a838]' : ''
            }`}
          >
            {t.navEditPosition}
          </button>
          <button
            type="button"
            onClick={() => setPgnModalOpen(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.navImportPgn}
          </button>
        </nav>

        {/* Zone 3: 1 primary action (Donate) + 3-dot settings menu */}
        <div className="flex items-center gap-2 shrink-0 relative" ref={settingsMenuRef}>
          <button
            type="button"
            onClick={() => setDonateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#f5cf76] bg-[#332b1c] hover:bg-[#413622] border border-[#6e5626] rounded-[4px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Heart className="w-3.5 h-3.5 text-[#e0a838] fill-[#e0a838]/25" />
            <span>{t.navDonate}</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            className={`p-1.5 rounded-[4px] border transition-colors cursor-pointer ${
              settingsOpen
                ? 'bg-[#32302b] border-[#6e6a62] text-white'
                : 'bg-[#23211e] border-[#3a3733] text-[#c9c5be] hover:text-white hover:bg-[#2d2b27]'
            }`}
            aria-label={t.settingsAria}
            aria-expanded={settingsOpen}
            title={t.settingsTitle}
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {settingsOpen && (
            <div className="absolute right-0 top-full mt-2 w-60 bg-[#21201d] border border-[#3a3733] rounded-[4px] shadow-[0_12px_32px_rgba(0,0,0,0.55)] p-3 z-50 space-y-3">
              {/* Language selector */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#9b968e]">
                  <Globe className="w-3.5 h-3.5" />
                  <span>{t.settingsLanguage}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    { id: 'en', label: 'English' },
                    { id: 'id', label: 'Indonesia' },
                  ] as const).map((opt) => {
                    const active = language === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLanguage(opt.id)}
                        className={`px-2 py-1.5 rounded-[3px] border text-[11px] transition-colors cursor-pointer text-center ${
                          active
                            ? 'bg-[#33312c] border-[#e0a838] text-white font-medium'
                            : 'bg-[#1a1917] border-[#32302b] text-[#b8b3ab] hover:border-[#63605a] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Board color theme picker */}
              <div className="pt-2 border-t border-[#32302b] space-y-1.5">
                <div className="text-[11px] font-medium text-[#9b968e]">{t.settingsBoardTheme}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {Object.values(BOARD_THEMES).map((boardTheme) => {
                    const active = theme === boardTheme.id;
                    return (
                      <button
                        key={boardTheme.id}
                        type="button"
                        onClick={() => setTheme(boardTheme.id)}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-[3px] border text-[11px] transition-colors cursor-pointer text-left ${
                          active
                            ? 'bg-[#33312c] border-[#e0a838] text-white font-medium'
                            : 'bg-[#1a1917] border-[#32302b] text-[#b8b3ab] hover:border-[#63605a] hover:text-white'
                        }`}
                      >
                        <span className="w-4 h-4 rounded-[2px] overflow-hidden grid grid-cols-2 grid-rows-2 shrink-0 border border-black/25">
                          <span style={{ backgroundColor: boardTheme.light }} />
                          <span style={{ backgroundColor: boardTheme.dark }} />
                          <span style={{ backgroundColor: boardTheme.dark }} />
                          <span style={{ backgroundColor: boardTheme.light }} />
                        </span>
                        <span className="truncate">{THEME_LABELS[language][boardTheme.id]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sound & Eval Bar Side toggles */}
              <div className="pt-2 border-t border-[#32302b] space-y-2">
                <button
                  type="button"
                  onClick={() => setSoundEnabled((s) => !s)}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-[3px] bg-[#1a1917] hover:bg-[#2d2b27] border border-[#32302b] text-xs text-[#dedad2] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    {soundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5 text-[#7eb84c]" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 text-[#87827b]" />
                    )}
                    <span>{t.settingsSound}</span>
                  </span>
                  <span className="text-[11px] font-mono text-[#9b968e]">
                    {soundEnabled ? t.soundOn : t.soundOff}
                  </span>
                </button>

                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-[#9b968e]">{t.settingsEvalBarSide}</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['left', 'right'] as const).map((side) => {
                      const active = evalBarPosition === side;
                      return (
                        <button
                          key={side}
                          type="button"
                          onClick={() => setEvalBarPosition(side)}
                          className={`px-2 py-1.5 rounded-[3px] border text-[11px] transition-colors cursor-pointer text-center ${
                            active
                              ? 'bg-[#33312c] border-[#e0a838] text-white font-medium'
                              : 'bg-[#1a1917] border-[#32302b] text-[#b8b3ab] hover:border-[#63605a] hover:text-white'
                          }`}
                        >
                          {side === 'left' ? t.evalSideLeft : t.evalSideRight}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* PGN / FEN Modal trigger */}
              <div className="pt-2 border-t border-[#32302b] space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    setPgnModalOpen(true);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-2 py-1.5 rounded-[3px] bg-[#2c2a26] hover:bg-[#3a3732] border border-[#423f39] text-xs font-medium text-[#ece9e2] transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{t.settingsPgnFen}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    setDonateModalOpen(true);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-2 py-1.5 rounded-[3px] bg-[#332b1c] hover:bg-[#413622] border border-[#6e5626] text-xs font-medium text-[#f5cf76] transition-colors cursor-pointer"
                >
                  <Heart className="w-3.5 h-3.5 text-[#e0a838] fill-[#e0a838]/25" />
                  <span>{t.navDonate} · SociaBuzz</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main Responsive Analysis Workspace: 3 columns (Board | Engine+Turn | Book) on lg/xl, 4 columns (Board | Turn | Book | Engine) on 1440px+ */}
      <main className="flex-1 w-full max-w-[1460px] min-[1440px]:max-w-[1860px] mx-auto px-3 sm:px-5 lg:px-6 py-4 lg:py-5">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_336px_272px] xl:grid-cols-[minmax(0,1fr)_368px_296px] lg:grid-rows-[auto_1fr] min-[1440px]:grid-rows-1 min-[1440px]:grid-cols-[minmax(480px,660px)_minmax(268px,1fr)_264px_312px] 2xl:grid-cols-[minmax(520px,660px)_minmax(280px,1fr)_280px_340px] gap-x-4 gap-y-3 lg:gap-x-5 lg:gap-y-3 min-[1440px]:gap-4 items-start">
          {/* BOOK COLUMN: Opening Explorer & Dynamic Book Strategy */}
          <aside className="order-3 lg:order-none lg:col-start-3 lg:row-start-1 lg:row-span-2 min-[1440px]:col-start-3 min-[1440px]:row-span-1 w-full">
            <OpeningPanel
              lang={language}
              mode={leftMode}
              onChangeMode={setLeftMode}
              bookInfo={bookInfo}
              strategy={strategyReport}
              showBookArrows={showBookArrows}
              bookmarkedIds={bookmarkedIds}
              targetOpeningStatus={targetOpeningStatus}
              scoreToleranceCp={scoreToleranceCp}
              onChangeScoreTolerance={setScoreToleranceCp}
              hybridDecision={hybridDecision}
              gambitGoals={gambitGoals}
              objectiveEnginePick={objectiveEnginePick}
              bookMoveEvals={bookMoveEvals}
              bestEngineLine={currentEngineLines[0] || null}
              currentTurn={currentChess.turn()}
              validatingBook={validatingBook}
              pinnedStrategy={pinnedStrategy}
              hoveredStrategyId={hoveredStrategy?.id || null}
              onToggleBookmark={handleToggleBookmark}
              onSelectTargetOpening={handleSelectTargetOpening}
              onPinStrategy={setPinnedStrategy}
              onHoverStrategy={setHoveredStrategy}
              onHoverBookMove={setHoveredBookMove}
              onPlayBookMove={(cand) => handlePlayUci(cand.uci)}
              onPlayUci={handlePlayUci}
              onLoadOpening={handleLoadOpening}
              onResetBoard={handleResetBoard}
              trapAnalysis={trapAnalysis}
              showTrapGps={showTrapGps}
              onToggleTrapGps={() => setShowTrapGps((v) => !v)}
              allowTrapInaccuracy={allowTrapInaccuracy}
              onToggleAllowTrapInaccuracy={() => setAllowTrapInaccuracy((v) => !v)}
              playerSide={orientation}
              strategyFocusMode={strategyFocusMode}
              onChangeStrategyFocus={setStrategyFocusMode}
            />
          </aside>

          {/* LEFT FOCAL ANCHOR: Interactive Chessboard + Eval Bar (+ Inline Position Editor) */}
          <section className="order-1 lg:order-none lg:col-start-1 lg:row-start-1 lg:row-span-2 min-[1440px]:row-span-1 flex flex-col items-center lg:items-start w-full">
            <div className="w-full max-w-[660px]">
              {/* Single-row horizontally scrollable move strip (appears right-to-left) */}
              <div className="mb-2">
                <MoveStrip
                  lang={language}
                  nodes={classifiedNodes}
                  rootId="root"
                  currentNodeId={currentNodeId}
                  onSelectNode={(id) => {
                    setReviewQueue(null);
                    setCurrentNodeId(id);
                    playChessSound('move', soundEnabled);
                  }}
                />
                <AnalysisStatsBar
                  lang={language}
                  stats={mainlineStats}
                  playerSide={orientation}
                  fen={currentFen}
                  disabled={editMode || Boolean(reviewQueue)}
                  inputRef={coordInputRef}
                  onPlayMoves={handlePlayMoveSequence}
                />
              </div>

              <ChessBoard
                lang={language}
                fen={currentFen}
                orientation={orientation}
                theme={theme}
                lastMove={lastMove}
                arrows={composedArrows}
                highlights={combinedHighlights}
                evalLine={stableEvalLine}
                showEvalBar={!editMode}
                evalBarPosition={evalBarPosition}
                lastMoveBadge={lastMoveBadge}
                mateSquares={mateSquares}
                mateSquareColors={mateSquareColors}
                bestMoveSquare={bestMoveSquare}
                onMove={handleMove}
                onAddUserArrow={handleAddUserArrow}
                onToggleHighlight={handleToggleHighlight}
                onClearAnnotations={handleClearAnnotations}
                onArrowClick={handleArrowClick}
                editMode={editMode}
                editBoard={editorState.grid}
                editBrush={editorBrush}
                onEditClickSquare={handleEditClickSquare}
                onEditRightClickSquare={handleEditRightClickSquare}
                onEditMovePiece={handleEditMovePiece}
                onEditDeleteSquare={handleEditDeleteSquare}
              />

              {editMode ? (
                <div className="mt-2.5">
                  <PositionEditorPanel
                    lang={language}
                    editorState={editorState}
                    brush={editorBrush}
                    onChangeBrush={setEditorBrush}
                    onChangeTurn={handleEditChangeTurn}
                    onToggleCastling={handleEditToggleCastling}
                    onSetStartPos={handleEditSetStartPos}
                    onSetKingsOnly={handleEditSetKingsOnly}
                    onClearBoard={handleEditClearBoard}
                    onFlipBoard={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
                    onLoadFenDraft={handleEditLoadFenDraft}
                    onApply={handleEditApply}
                    onCancel={() => setEditMode(false)}
                  />
                </div>
              ) : (
                /* Navigation Toolbar & Arrow On/Off Toggles directly below the chessboard */
                <div className="mt-2.5 space-y-1.5">
                  <BoardNavBar
                    lang={language}
                    editMode={editMode}
                    onFlipBoard={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
                    onResetBoard={handleResetBoard}
                    onToggleEditMode={handleToggleEditMode}
                    onPrev={handlePrev}
                    onNext={handleNext}
                    onFirst={handleFirst}
                    onLast={handleLast}
                  />
                  <BoardArrowToggleBar
                    lang={language}
                    showBookArrows={showBookArrows}
                    showEngineArrows={showEngineArrows}
                    showStrategyArrows={showStrategyArrows}
                    showThreatArrows={showThreatArrows}
                    showTrapArrows={showTrapArrows}
                    onToggleBookArrows={() => setShowBookArrows((v) => !v)}
                    onToggleEngineArrows={() => setShowEngineArrows((v) => !v)}
                    onToggleStrategyArrows={() => setShowStrategyArrows((v) => !v)}
                    onToggleThreatArrows={() => setShowThreatArrows((v) => !v)}
                    onToggleTrapArrows={handleToggleTrapArrows}
                  />
                </div>
              )}
            </div>
          </section>

          {!editMode && (
            <div className="order-2 lg:order-none lg:col-start-2 lg:row-start-2 min-[1440px]:col-start-2 min-[1440px]:row-start-1 w-full max-w-[660px] mx-auto lg:mx-0 lg:max-w-none">
              {/* Compact Board Footer: non-wrapping status row & fixed-height Goal box */}
              <div className="flex flex-col gap-1.5 text-xs text-[#9c978f]">
                {/* Row 1: Game status + optional GPS chip (fixed single-line height prevents wrap jump) */}
                <div className="h-5 flex items-center justify-between gap-2 overflow-hidden">
                  <span
                    className={`truncate ${
                      gameStatus.over ? 'text-[#f0c06c] font-semibold' : 'text-[#dcd8d0]'
                    }`}
                  >
                    {gameStatus.text}
                  </span>

                  <div className="flex items-center gap-2 shrink-0">
                    {gpsRouteInfo && (
                      <span className="inline-flex items-center gap-1.5 text-[#7fd0ff] font-medium whitespace-nowrap">
                        <span className="w-3 border-t-2 border-dashed border-[#2ea8f0] inline-block" />
                        <span className="tabular-nums">
                          {t.toggleEngine} #{gpsRouteInfo.multipv} · {gpsRouteInfo.steps.length} {t.movesUnit}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveGpsMultipv(null);
                            setSelectedArrowGoal(null);
                          }}
                          className="text-[#9ccbe8] hover:text-white cursor-pointer"
                          title={t.closeGps}
                          aria-label={t.closeGps}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                    {(() => {
                      const activeFooterTrap = activeTrapContext?.analysis ?? null;
                      const activeFooterPreset = activeTrapContext?.preset ?? null;
                      const bottomTrapSteps = activeFooterTrap
                        ? activeFooterTrap.gpsSteps.filter((s) => s.isTrapSide).length
                        : 0;
                      const hasTrapVisual =
                        Boolean(activeFooterTrap?.primaryMove) || bottomTrapSteps > 0;
                      if (
                        !showTrapArrows ||
                        !activeFooterTrap ||
                        !activeFooterPreset ||
                        !showTrapGps ||
                        gpsRouteInfo ||
                        !hasTrapVisual
                      ) {
                        return null;
                      }
                      const trapDisplayName = activeFooterPreset.name.split('(')[0].trim();
                      return (
                        <span className="inline-flex items-center gap-1.5 text-[#ffd67a] font-medium whitespace-nowrap">
                          <span className="w-3 border-t-2 border-solid border-[#e0a838] inline-block shrink-0" />
                          <span
                            className="truncate max-w-[220px]"
                            title={activeFooterPreset.name}
                          >
                            {trapDisplayName}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowTrapGps(false)}
                            className="text-[#d6b66f] hover:text-white cursor-pointer shrink-0"
                            title={t.closeGps}
                            aria-label={t.closeGps}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })()}
                  </div>
                </div>

                {/* Fixed-height slot: Strategic goal text shown when clicking any arrow shaft */}
                <div className="h-[40px] px-3 rounded-[4px] border border-[#32302b] bg-[#1e1d1a] flex items-center justify-between gap-2 overflow-hidden">
                  {selectedArrowGoal ? (
                    <>
                      <div className="flex items-center gap-2 min-w-0 text-[11px] leading-snug">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: selectedArrowGoal.color }}
                        />
                        <div className="min-w-0 line-clamp-2">
                          <span className="font-semibold text-[#f0ede7] mr-1.5">
                            {selectedArrowGoal.title}:
                          </span>
                          <span className="text-[#cfcbc3]">{selectedArrowGoal.text}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedArrowGoal(null);
                          if (activeGpsMultipv !== null) setActiveGpsMultipv(null);
                        }}
                        className="p-0.5 text-[#8f8a82] hover:text-white cursor-pointer shrink-0"
                        title={t.closeGoal}
                        aria-label={t.closeGoal}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] text-[#78746d] truncate">
                      {t.arrowGoalHint}
                    </span>
                  )}
                </div>
              </div>

              {/* Trap selection panel placed directly below the arrow description */}
              <TrapSelectorPanel
                lang={language}
                playerSide={orientation}
                bookmarkedIds={bookmarkedIds}
                targetOpeningId={targetOpeningStatus?.preset.id ?? null}
                trapRadar={trapRadar}
                showTrapArrows={showTrapArrows}
                onToggleTrapArrows={handleToggleTrapArrows}
                onToggleBookmark={handleToggleBookmark}
                onSelectTargetOpening={handleSelectTargetOpening}
                onLoadOpening={handleLoadOpening}
                onPlayUci={handlePlayUci}
              />
            </div>
          )}

          {/* ENGINE COLUMN: Stockfish Engine Panel & Branching Move List */}
          <aside className="order-4 lg:order-none lg:col-start-2 lg:row-start-1 min-[1440px]:col-start-4 min-[1440px]:row-start-1 flex flex-col gap-3.5 w-full">
            <EnginePanel
              lang={language}
              playerSide={orientation}
              engine={engineState}
              multiPv={multiPv}
              targetDepth={targetDepth}
              engineStepPct={engineStepPct}
              showThreatArrows={showThreatArrows}
              threat={currentThreat}
              threatLoading={threatLoading}
              onToggleEngine={() => setEngineEnabled((v) => !v)}
              onChangeMultiPv={setMultiPv}
              onChangeDepth={setTargetDepth}
              onChangeEngineStepPct={setEngineStepPct}
              onHoverThreat={setHoverThreat}
              onPlayUci={handlePlayUci}
              onHoverLine={setHoveredEngineLine}
              onRestartEngine={restartEngine}
              activeGpsMultipv={activeGpsMultipv}
              onToggleGpsLine={handleToggleGpsLine}
              objectiveLineMultipv={
                objectiveEnginePick?.line.multipv ?? trapAnalysis?.goalAlignedMultipv ?? null
              }
              objectiveLineReason={
                objectiveEnginePick
                  ? language === 'en'
                    ? objectiveEnginePick.reasonEn
                    : objectiveEnginePick.reasonId
                  : trapAnalysis?.goalAlignedMultipv
                  ? language === 'en'
                    ? trapAnalysis.goalAlignedReasonEn
                    : trapAnalysis.goalAlignedReasonId
                  : null
              }
              calibratedPick={calibratedPick}
              calibratingAccuracy={calibratingAccuracy}
              onHoverCalibrated={setHoverCalibrated}
            />

            <MoveListPanel
              lang={language}
              nodes={classifiedNodes}
              rootId="root"
              currentNodeId={currentNodeId}
              currentMoveSummary={currentMoveSummary}
              reviewing={Boolean(reviewQueue)}
              reviewProgress={reviewQueue ? { done: Math.min(reviewIndex + 1, reviewQueue.length), total: reviewQueue.length } : null}
              onStartReview={handleStartReview}
              onSelectNode={(id) => {
                setReviewQueue(null);
                setCurrentNodeId(id);
                playChessSound('move', soundEnabled);
              }}
            />
          </aside>
        </div>
      </main>

      <PgnFenModal
        lang={language}
        isOpen={pgnModalOpen}
        currentFen={currentFen}
        currentPgn={currentPgn}
        onClose={() => setPgnModalOpen(false)}
        onImportFen={handleImportFen}
        onImportPgn={handleImportPgn}
      />

      <DonateModal
        lang={language}
        isOpen={donateModalOpen}
        onClose={() => setDonateModalOpen(false)}
      />
    </div>
  );
}

export default App;
