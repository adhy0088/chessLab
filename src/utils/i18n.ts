import type { BoardColorTheme, MoveClassification } from '../types/chess';

export type AppLanguage = 'en' | 'id';

export const THEME_LABELS: Record<AppLanguage, Record<BoardColorTheme, string>> = {
  en: {
    brown: 'Classic Brown',
    green: 'Tournament Green',
    slate: 'Lichess Blue',
    wood: 'Maple Wood',
  },
  id: {
    brown: 'Cokelat Klasik',
    green: 'Hijau Turnamen',
    slate: 'Biru Lichess',
    wood: 'Kayu Maple',
  },
};

export const CLASSIFICATION_LABELS: Record<AppLanguage, Record<MoveClassification, string>> = {
  en: {
    brilliant: 'Brilliant',
    book: 'Book',
    best: 'Best',
    excellent: 'Excellent',
    good: 'Good',
    inaccuracy: 'Inaccuracy',
    mistake: 'Mistake',
    blunder: 'Blunder',
  },
  id: {
    brilliant: 'Brilian',
    book: 'Buku',
    best: 'Terbaik',
    excellent: 'Sangat Baik',
    good: 'Baik',
    inaccuracy: 'Kurang Akurat',
    mistake: 'Kesalahan',
    blunder: 'Blunder',
  },
};

export interface Translations {
  // Header & Settings
  navAnalysis: string;
  navOpenings: string;
  navStrategy: string;
  navImportPgn: string;
  btnStartPos: string;
  settingsTitle: string;
  settingsAria: string;
  settingsLanguage: string;
  settingsBoardTheme: string;
  settingsSound: string;
  soundOn: string;
  soundOff: string;
  settingsEvalBarSide: string;
  evalSideLeft: string;
  evalSideRight: string;
  settingsPgnFen: string;
  navEditPosition: string;
  editPositionTitle: string;
  editTurnLabel: string;
  editTurnWhite: string;
  editTurnBlack: string;
  editToolMove: string;
  editToolErase: string;
  editClearBoard: string;
  editKingsOnly: string;
  editStartPos: string;
  editCastlingLabel: string;
  editApplyBtn: string;
  editCancelBtn: string;
  editFenLabel: string;
  editErrKings: string;
  editErrPawnRank: string;
  editErrOppInCheck: string;
  editErrInvalidFen: string;
  editHint: string;
  navDonate: string;
  donateModalTitle: string;
  donateModalDesc: string;
  donateMethodsHint: string;
  donateLinkLabel: string;
  donateOpenBtn: string;
  // Sides
  white: string;
  black: string;
  // Status
  checkmate: string;
  wins: string;
  stalemate: string;
  threefold: string;
  insufficient: string;
  draw: string;
  check: string;
  turn: string;
  // Footer legend & goal
  legendBook: string;
  legendEngine: string;
  legendThreat: string;
  legendVision: string;
  movesUnit: string;
  closeGps: string;
  closeGoal: string;
  arrowGoalHint: string;
  strategicGoal: string;
  betterMovePrefix: string;
  // Board & Nav
  evalTitle: string;
  choosePromotion: string;
  promoteTo: string;
  cancel: string;
  flipBoard: string;
  firstMove: string;
  prevMove: string;
  nextMove: string;
  lastMove: string;
  resetBoard: string;
  // Move strip & Stats
  moveStripEmpty: string;
  moveListAria: string;
  coordInputPlaceholder: string;
  coordInputAria: string;
  coordInputTitle: (turnLabel: string) => string;
  coordPromoHint: string;
  coordIllegalMove: string;
  coordWrongTurn: (turnLabel: string) => string;
  coordGameOver: string;
  altVariations: string;
  review: string;
  stop: string;
  reviewStopTitle: string;
  reviewStartTitle: string;
  statsSummaryAria: (side: string) => string;
  statsSideTooltip: (side: string, analyzed: number, total: number) => string;
  statsClassTooltip: (label: string, side: string, count: number) => string;
  // Engine Panel
  enableStockfishAria: string;
  loadingWasm: string;
  depth: string;
  npsUnit: string;
  analyzing: string;
  done: string;
  engineOff: string;
  playBestTitle: (move: string) => string;
  playBtn: string;
  restartStockfish: string;
  wdlTooltip: (w: number, d: number, b: number) => string;
  calculatingLines: string;
  preparingWasm: string;
  engineOffHint: string;
  checkingThreats: string;
  noThreat: string;
  threatOff: string;
  linesLabel: string;
  depthShort: string;
  stepLabel: string;
  stepTitle: string;
  targetAccLabel: (pct: number) => string;
  targetAccCurrent: (pct: number) => string;
  targetAccMovePred: (pct: number) => string;
  targetAccCalculating: string;
  playTargetTitle: (move: string, targetPct: number, movePct: number) => string;
  targetAccArrowTitle: (targetPct: number, move: string) => string;
  targetAccArrowDesc: (targetPct: number, movePct: number, currentAcc: number | null) => string;
  toggleBook: string;
  toggleEngine: string;
  toggleStrategy: string;
  toggleThreat: string;
  toggleTrap: string;
  toggleBookTitle: string;
  toggleEngineTitle: string;
  toggleStrategyTitle: string;
  toggleThreatTitle: string;
  toggleTrapTitle: string;
  gpsRouteAria: (n: number) => string;
  gpsCloseTitle: (n: number) => string;
  gpsOpenTitle: (n: number) => string;
  // Opening Panel
  inBook: string;
  outOfBook: string;
  targetPrefix: string;
  nextStepLabel: string;
  targetComplete: string;
  targetDeviated: string;
  unpinTargetTitle: string;
  activeVisionPrefix: string;
  unpinVisionTitle: string;
  tabBook: string;
  tabStrategy: string;
  tabOpenings: string;
  bookMovesHint: string;
  wdlHeader: string;
  outOfTheoryTitle: string;
  outOfTheoryDesc: string;
  viewDynamicStrategy: string;
  posStrategyHint: string;
  details: string;
  structure: string;
  king: string;
  material: string;
  strategyClickHint: string;
  unpin: string;
  visionLabel: string;
  whitePlan: string;
  blackPlan: string;
  searchOpeningPlaceholder: string;
  filterAll: string;
  filterSaved: string;
  filterGambit: string;
  filterTrap: string;
  filterFlank: string;
  gambitBadge: string;
  trapBadge: string;
  trapLevel1: string;
  trapLevel2: string;
  trapLevel3: string;
  activateVisionBtn: string;
  activeVisionBtn: string;
  trapGpsToggle: string;
  trapGpsToggleTitle: string;
  trapEngineAnalysis: string;
  trapPayoffLabel: string;
  trapDefenseLabel: string;
  trapBaitLabel: string;
  trapPlayVisionBtn: string;
  trapGpsRouteSourceLine: string;
  trapGpsRouteSourcePunish: string;
  trapGpsRouteSourceRecovery: string;
  trapGpsEmpty: string;
  trapGoalsTitle: string;
  trapAllowInaccuracy: string;
  trapAllowInaccuracyTitle: string;
  trapInaccuracyBadge: string;
  toleranceLabel: string;
  toleranceTitle: string;
  hybridSynced: string;
  hybridWithinTolerance: string;
  hybridExceedsTolerance: string;
  hybridDynamicEngine: string;
  hybridComplete: string;
  hybridWaiting: string;
  gambitGoalsTitle: string;
  objectiveBestBadge: string;
  objectivePickPrefix: string;
  goalAchieved: string;
  goalInProgress: string;
  goalAtRisk: string;
  vsBestLabel: string;
  validatingMoves: string;
  removeBookmark: string;
  addBookmark: string;
  targetBtnActive: string;
  targetBtn: string;
  targetBtnTitle: string;
  pinBtn: string;
  pinnedBtn: string;
  pinOpeningTitle: string;
  bookSubTabLibrary: string;
  bookSubTabMoves: string;
  trapRadarTitle: string;
  trapRadarAutoTag: string;
  trapRadarEmpty: string;
  trapRadarOffNotice: string;
  trapRadarPinBtn: string;
  trapRadarLikelihood: string;
  emptySavedOpenings: string;
  emptyMatchingOpenings: string;
  headerBookSearchPlaceholder: string;
  allBooksOption: string;
  selectedBookTag: string;
  resetToBookStart: string;
  whiteWinTooltip: (pct: number) => string;
  drawTooltip: (pct: number) => string;
  blackWinTooltip: (pct: number) => string;
  // PGN/FEN modal
  pgnModalTitle: string;
  closeDialog: string;
  currentFenLabel: string;
  currentPgnLabel: string;
  copy: string;
  copied: string;
  copyError: string;
  loadFromFen: string;
  loadFenBtn: string;
  loadFromPgn: string;
  importPgnBtn: string;
  invalidFen: string;
  emptyPgn: string;
  invalidPgn: string;
  opponentTurnNotice: string;
  sideFilterAll: string;
  sideFilterBoth: string;
  sideBothShort: string;
  sideBothLabel: string;
  strategyFocusLabel: string;
  strategyFocusBottom: (side: string) => string;
  strategyPrepNotice: (side: string, turnSide: string) => string;
  yourSideTag: string;
  evalBalanced: string;
  evalAdvantage: (side: string) => string;
  bottomSideIndicator: (side: string) => string;
}

export const TRANSLATIONS: Record<AppLanguage, Translations> = {
  en: {
    navAnalysis: 'Book',
    navOpenings: 'Trap',
    navStrategy: 'Strategy',
    navImportPgn: 'Import PGN',
    btnStartPos: 'Start Position',
    settingsTitle: 'Settings',
    settingsAria: 'Board, sound, language, and PGN/FEN settings',
    settingsLanguage: 'Language',
    settingsBoardTheme: 'Board Theme',
    settingsSound: 'Piece Sound',
    soundOn: 'On',
    soundOff: 'Off',
    settingsEvalBarSide: 'Eval Bar Side',
    evalSideLeft: 'Left',
    evalSideRight: 'Right',
    settingsPgnFen: 'Import / Export PGN & FEN',
    navEditPosition: 'Edit Position',
    editPositionTitle: 'Edit board position & turn',
    editTurnLabel: 'Side to move',
    editTurnWhite: 'White to move',
    editTurnBlack: 'Black to move',
    editToolMove: 'Move',
    editToolErase: 'Erase',
    editClearBoard: 'Clear',
    editKingsOnly: 'Kings Only',
    editStartPos: 'Start Pos',
    editCastlingLabel: 'Castling',
    editApplyBtn: 'Apply Position',
    editCancelBtn: 'Cancel',
    editFenLabel: 'FEN',
    editErrKings: 'Position must have exactly 1 White King and 1 Black King.',
    editErrPawnRank: 'Pawns cannot be placed on the 1st or 8th rank.',
    editErrOppInCheck: 'The non-moving king cannot already be in check.',
    editErrInvalidFen: 'Invalid chess position FEN.',
    editHint: 'Click or drag pieces to set up the board. Right-click any square to erase.',
    navDonate: 'Donate',
    donateModalTitle: 'Support CaturLab via SociaBuzz',
    donateModalDesc: 'If you enjoy analyzing openings, traps, and Stockfish lines on CaturLab, you can support ongoing development through SociaBuzz.',
    donateMethodsHint: 'Supports QRIS, GoPay, OVO, DANA, ShopeePay, and bank transfers.',
    donateLinkLabel: 'SociaBuzz Donation Link',
    donateOpenBtn: 'Donate on SociaBuzz',
    white: 'White',
    black: 'Black',
    checkmate: 'Checkmate',
    wins: 'wins',
    stalemate: 'Stalemate — Draw',
    threefold: 'Threefold repetition — Draw',
    insufficient: 'Insufficient material — Draw',
    draw: 'Game drawn',
    check: 'Check!',
    turn: 'Turn',
    legendBook: 'Book',
    legendEngine: 'Engine',
    legendThreat: 'Threat',
    legendVision: 'Vision',
    movesUnit: 'moves',
    closeGps: 'Close line route',
    closeGoal: 'Close strategic goal',
    arrowGoalHint: 'Click an arrow shaft on the board to see its strategic goal.',
    strategicGoal: 'Strategic Goal',
    betterMovePrefix: 'Better',
    evalTitle: 'Engine Eval',
    choosePromotion: 'Choose promotion',
    promoteTo: 'Promote to',
    cancel: 'Cancel',
    flipBoard: 'Flip board (F)',
    firstMove: 'First move (Home)',
    prevMove: 'Previous move (←)',
    nextMove: 'Next move (→)',
    lastMove: 'Last move (End)',
    resetBoard: 'Reset to start position',
    moveStripEmpty: 'Moves appear right-to-left here',
    moveListAria: 'Move list',
    coordInputPlaceholder: 'Type e2e4…',
    coordInputAria: 'Type coordinate move notation (auto-alternating turns)',
    coordInputTitle: (turnLabel) =>
      `Type coordinate notation (e.g. e2e4, e7e5, g1f3) — ${turnLabel}'s turn alternates automatically (press / to focus)`,
    coordPromoHint: '+q/r/b/n',
    coordIllegalMove: 'Illegal',
    coordWrongTurn: (turnLabel) => `${turnLabel}'s turn`,
    coordGameOver: 'Game over',
    altVariations: 'Alternative variations',
    review: 'Review',
    stop: 'Stop',
    reviewStopTitle: 'Stop automatic Stockfish review',
    reviewStartTitle: 'Analyze all moves with Stockfish to compute classifications & accuracy',
    statsSummaryAria: (side) => `${side} move classifications and Stockfish accuracy summary`,
    statsSideTooltip: (side, a, t) => `Showing ${side} classifications: ${a} of ${t} moves analyzed`,
    statsClassTooltip: (label, side, c) => `${label} (${side}): ${c} move${c === 1 ? '' : 's'}`,
    enableStockfishAria: 'Toggle Stockfish engine',
    loadingWasm: 'Loading WebAssembly…',
    depth: 'Depth',
    npsUnit: 'N/s',
    analyzing: 'Analyzing',
    done: 'Done',
    engineOff: 'Engine off',
    playBestTitle: (m) => `Play best move: ${m}`,
    playBtn: 'Play',
    restartStockfish: 'Reload Stockfish',
    wdlTooltip: (w, d, b) => `White win ${w}% · Draw ${d}% · Black win ${b}%`,
    calculatingLines: 'Calculating best lines…',
    preparingWasm: 'Preparing Stockfish WASM…',
    engineOffHint: 'Toggle on above to view evaluation and analysis arrows.',
    checkingThreats: 'Checking opponent threats…',
    noThreat: 'No major direct threat',
    threatOff: 'Magenta threat arrows off',
    linesLabel: 'Lines',
    depthShort: 'Depth',
    stepLabel: 'Accuracy',
    stepTitle: 'Target accuracy percentage — engine steers recommendations so your overall move accuracy approaches this number',
    targetAccLabel: (pct) => `Target ${pct}%`,
    targetAccCurrent: (pct) => `Now ${pct.toFixed(1)}%`,
    targetAccMovePred: (pct) => `move ~${Math.round(pct)}%`,
    targetAccCalculating: 'Calibrating target move…',
    playTargetTitle: (m, targetPct, movePct) =>
      `Play ${m} (aims for ${targetPct}% game accuracy · this move ~${Math.round(movePct)}%)`,
    targetAccArrowTitle: (targetPct, m) => `Target ${targetPct}% · ${m}`,
    targetAccArrowDesc: (targetPct, movePct, currentAcc) =>
      currentAcc !== null
        ? `Steers overall accuracy from ${currentAcc.toFixed(1)}% toward ${targetPct}% (this move ~${Math.round(movePct)}%).`
        : `Calibrated to start near ${targetPct}% accuracy (this move ~${Math.round(movePct)}%).`,
    toggleBook: 'Book',
    toggleEngine: 'Engine',
    toggleStrategy: 'Strategy',
    toggleThreat: 'Threat',
    toggleTrap: 'Trap',
    toggleBookTitle: 'Show/hide #1 black dashed book arrow',
    toggleEngineTitle: 'Show/hide Stockfish analysis arrows',
    toggleStrategyTitle: 'Show/hide positional strategy arrows',
    toggleThreatTitle: 'Show/hide magenta threat arrows',
    toggleTrapTitle: 'Show/hide live Trap Radar & Vision-colored trap arrows',
    gpsRouteAria: (n) => `Engine route for line ${n}`,
    gpsCloseTitle: (n) => `Close engine route #${n}`,
    gpsOpenTitle: (n) => `Show dashed engine route #${n}`,
    inBook: 'In book',
    outOfBook: 'Out of book',
    targetPrefix: 'Pinned',
    nextStepLabel: 'Next move',
    targetComplete: 'Target opening pattern complete',
    targetDeviated: 'Off target line — follow book strategy',
    unpinTargetTitle: 'Unpin active opening',
    activeVisionPrefix: 'Active vision',
    unpinVisionTitle: 'Unpin permanent vision arrow',
    tabBook: 'Book',
    tabStrategy: 'Strategy',
    tabOpenings: 'Trap',
    bookMovesHint: 'Book moves · #1 black dashed arrow',
    wdlHeader: 'W / D / B',
    outOfTheoryTitle: 'Position left main book theory',
    outOfTheoryDesc: 'Use dynamic Book Strategy below to pin a permanent vision arrow based on piece placement.',
    viewDynamicStrategy: 'View Dynamic Strategy',
    posStrategyHint: 'Position Strategy (click for Vision)',
    details: 'Details',
    structure: 'Structure',
    king: 'King',
    material: 'Material',
    strategyClickHint: 'Click a strategy to pin a permanent vision arrow',
    unpin: 'Unpin',
    visionLabel: 'Vision',
    whitePlan: 'White Plan',
    blackPlan: 'Black Plan',
    searchOpeningPlaceholder: 'Search opening, gambit, or ECO…',
    filterAll: 'All',
    filterSaved: 'Saved',
    filterGambit: 'Gambit',
    filterTrap: 'Trap',
    filterFlank: 'Flank',
    gambitBadge: 'Gambit',
    trapBadge: 'Trap',
    trapLevel1: 'Beginner',
    trapLevel2: 'Intermediate',
    trapLevel3: 'Advance',
    activateVisionBtn: 'Pin Trap',
    activeVisionBtn: 'Pinned',
    trapGpsToggle: 'Trap Path',
    trapGpsToggleTitle: 'Show/hide multi-step Trap path arrows on the board',
    trapEngineAnalysis: 'Engine Trap Analysis',
    trapPayoffLabel: 'Target',
    trapDefenseLabel: 'Engine Defense',
    trapBaitLabel: 'Trap Bait',
    trapPlayVisionBtn: 'Play Trap',
    trapGpsRouteSourceLine: 'Trap Sequence',
    trapGpsRouteSourcePunish: 'Stockfish Strike Line',
    trapGpsRouteSourceRecovery: 'Engine Trap Plan',
    trapGpsEmpty: 'Waiting for Stockfish evaluation…',
    trapGoalsTitle: 'Trap Goals',
    trapAllowInaccuracy: 'Allow Inaccuracy (?!)',
    trapAllowInaccuracyTitle: 'Allow engine inaccuracies (?! within tolerance) when steering toward the trap goal',
    trapInaccuracyBadge: '?! Inaccuracy OK',
    toleranceLabel: 'Tolerance',
    toleranceTitle: 'Maximum eval gap vs Stockfish #1 before switching from book to dynamic engine',
    hybridSynced: 'Matches Stockfish #1',
    hybridWithinTolerance: 'Within score tolerance',
    hybridExceedsTolerance: 'Exceeds tolerance — switch to Stockfish',
    hybridDynamicEngine: 'Dynamic Stockfish Mode — goal active',
    hybridComplete: 'Book done — Stockfish drives objective',
    hybridWaiting: 'Checking with Stockfish…',
    gambitGoalsTitle: 'Gambit Objectives',
    objectiveBestBadge: 'Best for Goal',
    objectivePickPrefix: 'Goal pick',
    goalAchieved: 'On target',
    goalInProgress: 'Active',
    goalAtRisk: 'At risk',
    vsBestLabel: 'vs best',
    validatingMoves: 'Scoring book…',
    removeBookmark: 'Remove opening bookmark',
    addBookmark: 'Bookmark this opening',
    targetBtnActive: 'Pinned',
    targetBtn: 'Pin',
    targetBtnTitle: 'Pin as active pattern so Vision arrows guide this opening',
    pinBtn: 'Pin',
    pinnedBtn: 'Pinned',
    pinOpeningTitle: 'Pin this opening or gambit so Vision arrows guide your moves',
    bookSubTabLibrary: 'Openings & Gambits',
    bookSubTabMoves: 'Position Moves',
    trapRadarTitle: 'Live Trap Radar',
    trapRadarAutoTag: 'Auto Scan',
    trapRadarEmpty: 'No library trap sequence matches this exact position yet. Play an opening setup or pin a trap below.',
    trapRadarOffNotice: 'Trap Radar is turned off. Enable "Trap" in the arrow bar below to auto-detect traps.',
    trapRadarPinBtn: 'Focus',
    trapRadarLikelihood: 'Execution',
    emptySavedOpenings: 'No bookmarked openings yet. Click the bookmark icon on any opening.',
    emptyMatchingOpenings: 'No matching openings.',
    headerBookSearchPlaceholder: 'Search & pin book (e.g. Grob Gambit)…',
    allBooksOption: 'All Books (General)',
    selectedBookTag: 'Pinned book',
    resetToBookStart: 'Start from this book',
    whiteWinTooltip: (pct) => `White wins ${pct}%`,
    drawTooltip: (pct) => `Draw ${pct}%`,
    blackWinTooltip: (pct) => `Black wins ${pct}%`,
    pgnModalTitle: 'Import & Export FEN / PGN',
    closeDialog: 'Close dialog',
    currentFenLabel: 'Current Position FEN',
    currentPgnLabel: 'Current Game PGN',
    copy: 'Copy',
    copied: 'Copied',
    copyError: 'Failed to copy to clipboard.',
    loadFromFen: 'Load from FEN',
    loadFenBtn: 'Load FEN',
    loadFromPgn: 'Load from PGN',
    importPgnBtn: 'Import PGN Notation',
    invalidFen: 'Invalid FEN format. Please check your piece placement.',
    emptyPgn: 'PGN does not contain any valid moves.',
    invalidPgn: 'Could not parse PGN. Ensure notation follows standard SAN.',
    opponentTurnNotice: "Opponent's turn — waiting for opponent move",
    sideFilterAll: 'All Sides',
    sideFilterBoth: 'Both',
    sideBothShort: 'W/B',
    sideBothLabel: 'White & Black',
    strategyFocusLabel: 'Strategy for',
    strategyFocusBottom: (side) => `Bottom (${side})`,
    strategyPrepNotice: (side, turnSide) =>
      `Preparing ${side}'s plan while waiting for ${turnSide}'s move.`,
    yourSideTag: 'Bottom',
    evalBalanced: 'Balanced',
    evalAdvantage: (side) => `${side} ahead`,
    bottomSideIndicator: (side) => `Bottom: ${side}`,
  },
  id: {
    navAnalysis: 'Book',
    navOpenings: 'Trap',
    navStrategy: 'Strategi',
    navImportPgn: 'Impor PGN',
    btnStartPos: 'Posisi Awal',
    settingsTitle: 'Pengaturan',
    settingsAria: 'Pengaturan bahasa, papan, suara, dan PGN/FEN',
    settingsLanguage: 'Bahasa',
    settingsBoardTheme: 'Warna Papan',
    settingsSound: 'Suara Bidak',
    soundOn: 'Aktif',
    soundOff: 'Mati',
    settingsEvalBarSide: 'Posisi Bar Evaluasi',
    evalSideLeft: 'Kiri',
    evalSideRight: 'Kanan',
    settingsPgnFen: 'Impor / Ekspor PGN & FEN',
    navEditPosition: 'Edit Posisi',
    editPositionTitle: 'Edit posisi bidak & tentukan giliran jalan',
    editTurnLabel: 'Tentukan Turn',
    editTurnWhite: 'Giliran Putih',
    editTurnBlack: 'Giliran Hitam',
    editToolMove: 'Geser',
    editToolErase: 'Hapus',
    editClearBoard: 'Kosongkan',
    editKingsOnly: 'Hanya Raja',
    editStartPos: 'Posisi Awal',
    editCastlingLabel: 'Rokade',
    editApplyBtn: 'Terapkan Posisi',
    editCancelBtn: 'Batal',
    editFenLabel: 'FEN',
    editErrKings: 'Posisi harus memiliki tepat 1 Raja Putih dan 1 Raja Hitam.',
    editErrPawnRank: 'Pion tidak boleh berada di baris 1 atau baris 8.',
    editErrOppInCheck: 'Raja lawan tidak boleh dalam posisi skak saat bukan gilirannya.',
    editErrInvalidFen: 'Format FEN posisi catur tidak valid.',
    editHint: 'Klik atau geser bidak di papan. Klik kanan petak untuk menghapus bidak.',
    navDonate: 'Donasi',
    donateModalTitle: 'Dukung CaturLab via SociaBuzz',
    donateModalDesc: 'Jika CaturLab membantu latihan pembukaan, trap, dan analisis Stockfish Anda, Anda dapat mendukung pengembangan aplikasi ini melalui SociaBuzz.',
    donateMethodsHint: 'Mendukung QRIS, GoPay, OVO, DANA, ShopeePay, dan transfer bank.',
    donateLinkLabel: 'Link Donasi SociaBuzz',
    donateOpenBtn: 'Donasi di SociaBuzz',
    white: 'Putih',
    black: 'Hitam',
    checkmate: 'Skakmat',
    wins: 'menang',
    stalemate: 'Pat (Stalemate) — Seri',
    threefold: 'Pengulangan tiga kali — Seri',
    insufficient: 'Material tidak cukup — Seri',
    draw: 'Permainan seri',
    check: 'Skak!',
    turn: 'Giliran',
    legendBook: 'Panah Book',
    legendEngine: 'Panah Mesin',
    legendThreat: 'Ancaman',
    legendVision: 'Visi',
    movesUnit: 'langkah',
    closeGps: 'Tutup jalur variasi',
    closeGoal: 'Tutup tujuan strategi',
    arrowGoalHint: 'Klik batang panah di papan untuk melihat tujuan strategi langkah tersebut.',
    strategicGoal: 'Tujuan Strategi',
    betterMovePrefix: 'Lebih baik',
    evalTitle: 'Evaluasi Mesin',
    choosePromotion: 'Pilih promosi pion',
    promoteTo: 'Promosi ke',
    cancel: 'Batal',
    flipBoard: 'Putar papan (F)',
    firstMove: 'Ke awal (Home)',
    prevMove: 'Langkah sebelumnya (←)',
    nextMove: 'Langkah berikutnya (→)',
    lastMove: 'Langkah terakhir (End)',
    resetBoard: 'Ulang dari posisi awal',
    moveStripEmpty: 'Langkah akan muncul dari kanan ke kiri di sini',
    moveListAria: 'Daftar langkah',
    coordInputPlaceholder: 'Ketik e2e4…',
    coordInputAria: 'Ketik notasi koordinat langkah (giliran bergantian otomatis)',
    coordInputTitle: (turnLabel) =>
      `Ketik notasi koordinat (mis. e2e4, e7e5, g1f3) — giliran ${turnLabel} bergantian otomatis (tekan / untuk fokus)`,
    coordPromoHint: '+q/r/b/n',
    coordIllegalMove: 'Tidak sah',
    coordWrongTurn: (turnLabel) => `Giliran ${turnLabel}`,
    coordGameOver: 'Selesai',
    altVariations: 'Variasi alternatif',
    review: 'Tinjau',
    stop: 'Henti',
    reviewStopTitle: 'Hentikan tinjauan otomatis Stockfish',
    reviewStartTitle: 'Analisis semua langkah dengan Stockfish untuk menghitung klasifikasi & akurasi',
    statsSummaryAria: (side) => `Ringkasan klasifikasi ${side} dan akurasi analisis Stockfish`,
    statsSideTooltip: (side, a, t) => `Klasifikasi ditampilkan untuk ${side}: ${a} dari ${t} langkah sudah dianalisis`,
    statsClassTooltip: (label, side, c) => `${label} (${side}): ${c} langkah`,
    enableStockfishAria: 'Aktifkan mesin Stockfish',
    loadingWasm: 'Memuat WebAssembly…',
    depth: 'Kedalaman',
    npsUnit: 'N/d',
    analyzing: 'Menganalisis',
    done: 'Selesai',
    engineOff: 'Mesin nonaktif',
    playBestTitle: (m) => `Mainkan langkah terbaik: ${m}`,
    playBtn: 'Main',
    restartStockfish: 'Muat ulang Stockfish',
    wdlTooltip: (w, d, b) => `Menang Putih ${w}% · Seri ${d}% · Menang Hitam ${b}%`,
    calculatingLines: 'Menghitung variasi terbaik…',
    preparingWasm: 'Menyiapkan Stockfish WASM…',
    engineOffHint: 'Nyalakan sakelar di atas untuk melihat evaluasi dan panah analisis.',
    checkingThreats: 'Memeriksa ancaman lawan…',
    noThreat: 'Tidak ada ancaman langsung yang besar',
    threatOff: 'Panah ancaman magenta nonaktif',
    linesLabel: 'Jalur',
    depthShort: 'Dalam',
    stepLabel: 'Akurasi',
    stepTitle: 'Target persentase akurasi — mesin menyesuaikan saran langkah agar total akurasi langkah Anda mendekati angka ini',
    targetAccLabel: (pct) => `Target ${pct}%`,
    targetAccCurrent: (pct) => `Kini ${pct.toFixed(1)}%`,
    targetAccMovePred: (pct) => `langkah ~${Math.round(pct)}%`,
    targetAccCalculating: 'Menyesuaikan langkah target…',
    playTargetTitle: (m, targetPct, movePct) =>
      `Mainkan ${m} (mengarahkan akurasi ke ${targetPct}% · langkah ini ~${Math.round(movePct)}%)`,
    targetAccArrowTitle: (targetPct, m) => `Target ${targetPct}% · ${m}`,
    targetAccArrowDesc: (targetPct, movePct, currentAcc) =>
      currentAcc !== null
        ? `Mengarahkan rata-rata akurasi dari ${currentAcc.toFixed(1)}% menuju ${targetPct}% (langkah ini ~${Math.round(movePct)}%).`
        : `Dikalibrasi untuk akurasi sekitar ${targetPct}% (langkah ini ~${Math.round(movePct)}%).`,
    toggleBook: 'Book',
    toggleEngine: 'Mesin',
    toggleStrategy: 'Strategi',
    toggleThreat: 'Ancaman',
    toggleTrap: 'Trap',
    toggleBookTitle: 'Tampilkan/sembunyikan 1 panah book hitam putus-putus bernomor',
    toggleEngineTitle: 'Tampilkan/sembunyikan panah analisis Stockfish',
    toggleStrategyTitle: 'Tampilkan/sembunyikan panah strategi posisi',
    toggleThreatTitle: 'Tampilkan/sembunyikan panah ancaman lawan (magenta)',
    toggleTrapTitle: 'Tampilkan/sembunyikan Radar Trap otomatis & panah Trap warna Vision',
    gpsRouteAria: (n) => `Rute variasi ${n}`,
    gpsCloseTitle: (n) => `Tutup rute variasi #${n}`,
    gpsOpenTitle: (n) => `Tampilkan rute variasi putus-putus #${n}`,
    inBook: 'Dalam buku',
    outOfBook: 'Di luar buku',
    targetPrefix: 'Dipin',
    nextStepLabel: 'Langkah berikut',
    targetComplete: 'Pola target pembukaan selesai',
    targetDeviated: 'Di luar jalur target — ikuti strategi buku',
    unpinTargetTitle: 'Lepas pin pembukaan',
    activeVisionPrefix: 'Visi aktif',
    unpinVisionTitle: 'Lepas panah visi permanen',
    tabBook: 'Buku',
    tabStrategy: 'Strategi',
    tabOpenings: 'Trap',
    bookMovesHint: 'Langkah buku · 1 panah hitam putus-putus',
    wdlHeader: 'P / S / H',
    outOfTheoryTitle: 'Posisi telah keluar dari jalur buku utama',
    outOfTheoryDesc: 'Gunakan Strategi Buku dinamis di bawah untuk menyematkan panah visi permanen sesuai lokasi bidak saat ini.',
    viewDynamicStrategy: 'Lihat Strategi Buku Dinamis',
    posStrategyHint: 'Strategi Posisi (klik untuk Visi)',
    details: 'Detail',
    structure: 'Struktur',
    king: 'Raja',
    material: 'Material',
    strategyClickHint: 'Klik strategi untuk mengunci panah visi permanen',
    unpin: 'Lepas',
    visionLabel: 'Visi',
    whitePlan: 'Rencana Putih',
    blackPlan: 'Rencana Hitam',
    searchOpeningPlaceholder: 'Cari pembukaan, gambit, atau ECO…',
    filterAll: 'Semua',
    filterSaved: 'Simpan',
    filterGambit: 'Gambit',
    filterTrap: 'Trap',
    filterFlank: 'Sayap',
    gambitBadge: 'Gambit',
    trapBadge: 'Trap',
    trapLevel1: 'Pemula',
    trapLevel2: 'Menengah',
    trapLevel3: 'Advance',
    activateVisionBtn: 'Pin Trap',
    activeVisionBtn: 'Dipin',
    trapGpsToggle: 'Jalur Trap',
    trapGpsToggleTitle: 'Tampilkan/sembunyikan jalur multi-langkah Trap di papan',
    trapEngineAnalysis: 'Analisis Engine Trap',
    trapPayoffLabel: 'Target',
    trapDefenseLabel: 'Antisipasi Engine',
    trapBaitLabel: 'Umpan Trap',
    trapPlayVisionBtn: 'Main Trap',
    trapGpsRouteSourceLine: 'Jalur Urutan Trap',
    trapGpsRouteSourcePunish: 'Eksekusi Trap Stockfish',
    trapGpsRouteSourceRecovery: 'Rencana Trap Engine',
    trapGpsEmpty: 'Menunggu analisis Stockfish…',
    trapGoalsTitle: 'Goal Trap',
    trapAllowInaccuracy: 'Izinkan Inakurasi (?!)',
    trapAllowInaccuracyTitle: 'Izinkan langkah kurang akurat di engine (?!) selama masih dalam toleransi dan mengejar goal trap',
    trapInaccuracyBadge: '?! Inakurasi OK',
    toleranceLabel: 'Toleransi',
    toleranceTitle: 'Batas selisih evaluasi dari #1 Stockfish sebelum beralih ke langkah dinamis mesin',
    hybridSynced: 'Cocok dengan #1 Stockfish',
    hybridWithinTolerance: 'Dalam toleransi skor',
    hybridExceedsTolerance: 'Lewati toleransi — beralih ke Stockfish',
    hybridDynamicEngine: 'Mode Dinamis Stockfish — tujuan aktif',
    hybridComplete: 'Buku selesai — Stockfish kawal tujuan',
    hybridWaiting: 'Menilai dengan Stockfish…',
    gambitGoalsTitle: 'Tujuan Gambit',
    objectiveBestBadge: 'Terbaik Tujuan',
    objectivePickPrefix: 'Rekomendasi tujuan',
    goalAchieved: 'Tercapai',
    goalInProgress: 'Berjalan',
    goalAtRisk: 'Perhatian',
    vsBestLabel: 'vs terbaik',
    validatingMoves: 'Menilai buku…',
    removeBookmark: 'Hapus bookmark pembukaan',
    addBookmark: 'Bookmark pembukaan ini',
    targetBtnActive: 'Dipin',
    targetBtn: 'Pin',
    targetBtnTitle: 'Pin sebagai target agar panah Vision memandu pembukaan ini',
    pinBtn: 'Pin',
    pinnedBtn: 'Dipin',
    pinOpeningTitle: 'Pin pembukaan atau gambit ini agar panah Vision memandu langkah Anda',
    bookSubTabLibrary: 'Opening & Gambit',
    bookSubTabMoves: 'Langkah Posisi',
    trapRadarTitle: 'Radar Trap Otomatis',
    trapRadarAutoTag: 'Scan Otomatis',
    trapRadarEmpty: 'Belum ada pola trap library yang cocok pada posisi ini. Mulai dari jalur pembukaan atau pin trap di bawah.',
    trapRadarOffNotice: 'Radar Trap nonaktif. Nyalakan tombol "Trap" di baris panah bawah untuk analisis trap otomatis.',
    trapRadarPinBtn: 'Fokus',
    trapRadarLikelihood: 'Peluang',
    emptySavedOpenings: 'Belum ada pembukaan yang di-bookmark. Klik ikon bookmark pada daftar pembukaan.',
    emptyMatchingOpenings: 'Tidak ada pembukaan yang cocok.',
    headerBookSearchPlaceholder: 'Cari & pin book (mis. Grob Gambit)…',
    allBooksOption: 'Semua Book (Umum)',
    selectedBookTag: 'Book dipin',
    resetToBookStart: 'Mulai dari book ini',
    whiteWinTooltip: (pct) => `Putih menang ${pct}%`,
    drawTooltip: (pct) => `Seri ${pct}%`,
    blackWinTooltip: (pct) => `Hitam menang ${pct}%`,
    pgnModalTitle: 'Impor & Ekspor FEN / PGN',
    closeDialog: 'Tutup dialog',
    currentFenLabel: 'FEN Posisi Saat Ini',
    currentPgnLabel: 'PGN Permainan Saat Ini',
    copy: 'Salin',
    copied: 'Disalin',
    copyError: 'Gagal menyalin ke papan klip.',
    loadFromFen: 'Muat dari FEN',
    loadFenBtn: 'Muat FEN',
    loadFromPgn: 'Muat dari PGN',
    importPgnBtn: 'Impor Notasi PGN',
    invalidFen: 'Format FEN tidak valid. Periksa kembali posisi bidak Anda.',
    emptyPgn: 'PGN tidak mengandung langkah yang valid.',
    invalidPgn: 'Format PGN tidak dapat dibaca. Pastikan notasi sesuai standar SAN.',
    opponentTurnNotice: 'Giliran lawan — menunggu langkah lawan',
    sideFilterAll: 'Semua Sisi',
    sideFilterBoth: 'Keduanya',
    sideBothShort: 'P/H',
    sideBothLabel: 'Putih & Hitam',
    strategyFocusLabel: 'Strategi untuk',
    strategyFocusBottom: (side) => `Bawah (${side})`,
    strategyPrepNotice: (side, turnSide) =>
      `Menampilkan rencana ${side} sambil menunggu langkah ${turnSide}.`,
    yourSideTag: 'Bidak Bawah',
    evalBalanced: 'Seimbang',
    evalAdvantage: (side) => `${side} unggul`,
    bottomSideIndicator: (side) => `Bawah: ${side}`,
  },
};
