export type BoardColorTheme = 'brown' | 'green' | 'slate' | 'wood';

export interface ThemePalette {
  id: BoardColorTheme;
  label: string;
  light: string;
  dark: string;
  highlightLight: string;
  highlightDark: string;
  coordOnLight: string;
  coordOnDark: string;
}

export const BOARD_THEMES: Record<BoardColorTheme, ThemePalette> = {
  brown: {
    id: 'brown',
    label: 'Cokelat Klasik',
    light: '#f0d9b5',
    dark: '#b58863',
    highlightLight: '#cdd26a',
    highlightDark: '#aaa23a',
    coordOnLight: '#b58863',
    coordOnDark: '#f0d9b5',
  },
  green: {
    id: 'green',
    label: 'Hijau Turnamen',
    light: '#eeeed2',
    dark: '#769656',
    highlightLight: '#f6f669',
    highlightDark: '#baca2b',
    coordOnLight: '#769656',
    coordOnDark: '#eeeed2',
  },
  slate: {
    id: 'slate',
    label: 'Biru Lichess',
    light: '#dee3e6',
    dark: '#8ca2ad',
    highlightLight: '#a9d0e8',
    highlightDark: '#73a6c6',
    coordOnLight: '#8ca2ad',
    coordOnDark: '#dee3e6',
  },
  wood: {
    id: 'wood',
    label: 'Kayu Maple',
    light: '#e8d0aa',
    dark: '#a87449',
    highlightLight: '#d8cf6e',
    highlightDark: '#b09a38',
    coordOnLight: '#a87449',
    coordOnDark: '#e8d0aa',
  },
};

export interface BoardArrow {
  from: string;
  to: string;
  color: string;
  opacity?: number;
  width?: number;
  dashed?: boolean;
  layer: 'book' | 'strategy' | 'engine' | 'vision' | 'threat' | 'user' | 'preview';
  /** Lower numbers (e.g. 1) render on top of higher numbers (e.g. 2, 3...) within the same layer */
  priority?: number;
  label?: string;
  /** When set, clicking this arrow toggles the dashed PV trail for this engine MultiPV line */
  gpsMultipv?: number;
  /** Strategic explanation displayed in the board footer when the user clicks the arrow shaft */
  goalTitle?: string;
  goalText?: string;
  /** Optional tip marker badge for Threat arrows */
  threatMarker?: ThreatKind;
}

export type ThreatSeverity = 'mate' | 'critical' | 'tactical' | 'positional';

export type ThreatKind = 'undefended' | 'mate' | 'tactical' | 'space';

export interface ThreatInfo {
  uci: string;
  san: string;
  from: string;
  to: string;
  severity: ThreatSeverity;
  severityLabel: string;
  color: string;
  description: string;
  /** Visual tip marker category for the Threat arrow */
  threatKind?: ThreatKind;
  /** Threatening side's mate count if mate threat */
  mateIn?: number;
  /** Evaluated centipawn swing or raw threat score from threatening side's perspective */
  scoreCp?: number;
  /** Extra arrows (e.g. double check attackers) */
  extraArrows?: Array<{ from: string; to: string }>;
}

export type HighlightColor = 'green' | 'red' | 'blue' | 'amber';

export interface SquareHighlight {
  square: string;
  color: HighlightColor;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  seldepth: number;
  scoreType: 'cp' | 'mate';
  /** Score normalized strictly to White's perspective */
  scoreValue: number;
  nodes: number;
  nps: number;
  time: number;
  /** Space-separated UCI moves */
  pvUci: string[];
  /** Formatted SAN moves */
  pvSan: string[];
  wdl?: [number, number, number];
}

export interface EngineState {
  ready: boolean;
  enabled: boolean;
  analyzing: boolean;
  error: string | null;
  engineName: string;
  depth: number;
  nps: number;
  nodes: number;
  lines: EngineLine[];
  bestMoveUci: string | null;
  evaluatedFen: string | null;
}

export interface CalibratedMovePick {
  uci: string;
  san: string;
  from: string;
  to: string;
  scoreType: 'cp' | 'mate';
  scoreValue: number;
  predictedMoveAcc: number;
  desiredMoveAcc: number;
  targetOverallAcc: number;
  currentSideAcc: number | null;
  isRefining: boolean;
}

export interface BookMoveCandidate {
  uci: string;
  san: string;
  from: string;
  to: string;
  eco: string;
  openingName: string;
  weight: number; // 1..100 popularity
  whiteWin: number;
  draw: number;
  blackWin: number;
  note: string;
}

export type GambitGoalMetric =
  | 'enemy_king_exposed'
  | 'development_lead'
  | 'open_attack_lines'
  | 'target_f7_pressure'
  | 'central_initiative'
  | 'material_compensation';

export interface GambitGoalTemplate {
  id: string;
  metric: GambitGoalMetric;
  titleId: string;
  titleEn: string;
  descId: string;
  descEn: string;
}

export interface EvaluatedGambitGoal {
  id: string;
  metric: GambitGoalMetric;
  title: string;
  description: string;
  progress: number; // 0..100
  status: 'achieved' | 'in-progress' | 'at-risk';
  detail: string;
}

export type TrapLevel = 1 | 2 | 3;

export type TrapCondition = 'setup' | 'bait-turn' | 'sprung' | 'dodged' | 'complete';

export type TrapGoalFocus =
  | 'target_squares'
  | 'king_exposed'
  | 'open_file_h'
  | 'open_center'
  | 'piece_trap'
  | 'tempo_bait';

export interface TrapGoalSpec {
  id: string;
  titleId: string;
  titleEn: string;
  targetSquares: string[];
  focus: TrapGoalFocus;
}

export interface EvaluatedTrapGoal {
  id: string;
  title: string;
  progress: number; // 0..100
  status: 'achieved' | 'active' | 'at-risk';
  detail: string;
}

export interface TrapGpsStep {
  step: number;
  from: string;
  to: string;
  uci: string;
  san: string;
  isTrapSide: boolean;
  isExpectedBait?: boolean;
}

export interface TrapAnalysisResult {
  condition: TrapCondition;
  conditionLabel: string;
  conditionSummary: string;
  primaryMove?: {
    from: string;
    to: string;
    uci: string;
    san: string;
    label: string;
    color: string;
    dashed: boolean;
  };
  gpsSteps: TrapGpsStep[];
  gpsSource: 'trap-line' | 'engine-punish' | 'engine-recovery';
  engineScoreText: string | null;
  trapMoveEvalText: string | null;
  deltaCpFromBest: number | null;
  engineWinLoss: number | null;
  engineQualityTag: 'best' | 'good' | 'inaccuracy' | 'mistake' | 'waiting';
  soundness: 'sound' | 'speculative' | 'risky' | 'winning' | 'waiting';
  soundnessLabel: string;
  allowInaccuracyActive: boolean;
  trapGoals: EvaluatedTrapGoal[];
  goalProgressPct: number;
  goalAlignedMultipv: number | null;
  goalAlignedReasonId: string | null;
  goalAlignedReasonEn: string | null;
  engineBestSan: string | null;
  engineBestUci: string | null;
  engineBestEvalText: string | null;
  expectedBaitSan: string | null;
  recommendedPlayUci: string | null;
  recommendedPlaySan: string | null;
}

export type TrapLikelihoodTier = 'ready' | 'high' | 'medium' | 'low';

export interface TrapRadarCandidate {
  preset: OpeningPreset;
  stepIndex: number;
  totalSteps: number;
  triggerPly: number;
  pliesToTrigger: number;
  nextMove?: {
    from: string;
    to: string;
    uci: string;
    san: string;
    moveNumberLabel: string;
  };
  likelihoodPct: number;
  likelihoodTier: TrapLikelihoodTier;
  likelihoodLabel: string;
  baitHint: string | null;
  analysis: TrapAnalysisResult;
}

export interface TrapRadarResult {
  candidates: TrapRadarCandidate[];
  bestCandidate: TrapRadarCandidate | null;
  candidateUcis: string[];
}

export interface OpeningPreset {
  id: string;
  eco: string;
  name: string;
  family: 'e4' | 'd4' | 'flank';
  side: 'white' | 'black' | 'both';
  isGambit?: boolean;
  isTrap?: boolean;
  trapLevel?: TrapLevel; // 1 = Beginner, 2 = Intermediate, 3 = Advanced
  trapTriggerPly?: number; // Ply index where opponent's bait/blunder completes and payoff begins
  trapPayoffId?: string;
  trapPayoffEn?: string;
  trapGoalSpecs?: TrapGoalSpec[];
  moves: string[]; // SAN moves
  description: string;
  descriptionEn?: string;
  planWhite: string;
  planWhiteEn?: string;
  planBlack: string;
  planBlackEn?: string;
  gambitGoals?: GambitGoalTemplate[];
}

export interface BookMoveEval {
  uci: string;
  scoreType: 'cp' | 'mate';
  /** Normalized strictly to White's perspective */
  scoreValue: number;
  depth: number;
  source: 'multipv' | 'searchmoves';
}

export type HybridDecisionStatus =
  | 'book-synced'
  | 'within-tolerance'
  | 'exceeds-tolerance'
  | 'dynamic-engine'
  | 'complete'
  | 'waiting-engine';

export interface StrategySuggestion {
  id: string;
  title: string;
  category: string;
  description: string;
  side: 'w' | 'b' | 'both';
  arrows: Array<{ from: string; to: string; label?: string }>;
  highlightSquares?: string[];
}

export interface PositionStrategyReport {
  analyzedSide: 'w' | 'b';
  isPreparation: boolean;
  phase: string;
  pawnStructure: string;
  kingSafety: string;
  materialDiff: number; // positive = White ahead
  whitePlan: string;
  blackPlan: string;
  suggestions: StrategySuggestion[];
}

export type MoveClassification =
  | 'brilliant'
  | 'book'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export interface MoveNode {
  id: string;
  fen: string;
  san: string | null;
  uci: string | null;
  ply: number;
  parentId: string | null;
  childrenIds: string[];
  /** Cached engine score (White perspective cp or mate) */
  evalCp?: number | null;
  evalMate?: number | null;
  evalDepth?: number;
  bestMoveUci?: string | null;
  isBookMove?: boolean;
  classification?: MoveClassification;
  missedBestSan?: string;
  nag?: '!!' | '!' | '!?' | '?!' | '?' | '??';
  comment?: string;
}

export type ActiveNavTab = 'analysis' | 'openings' | 'strategy' | 'import';
