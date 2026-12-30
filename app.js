/* ═══════════════════════════════════════════════════════
   DotWav Sheets — Studio Chord Sheet App v3
   PDF/Text Importer · Intro Chord Lines · Guitar/Piano Hubs
   Dark/Light Mode · Setlist Search · Stage Performance Mode
   ═══════════════════════════════════════════════════════ */
(() => {
  'use strict';

  const SHARP_NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const FLAT_NOTES  = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
  const STORAGE_KEY = 'dotwav-sheets-v2';
  const THEME_KEY   = 'dotwav-theme';
  const CUSTOM_RAGAM_KEY = 'dotwav-custom-ragams';
  const NAADAN_API  = 'https://api.naadanchords.com/posts';

  const firebaseConfig = {
    apiKey: "AIzaSyC1RmOtKT1B3h8w3xGFmrUmhH27WaTZ-n4",
    authDomain: "dotwav-sheets.firebaseapp.com",
    projectId: "dotwav-sheets",
    storageBucket: "dotwav-sheets.firebasestorage.app",
    messagingSenderId: "882261057983",
    appId: "1:882261057983:web:ff92b29a6863ac29ae410a",
    measurementId: "G-D5LNQ5PLSM"
  };

  // Permanent Owner Admins (Google Sign-In + Email/Password Admin)
  const OWNER_ADMIN_EMAIL = 'aadityarakesh@gmail.com';
  const OWNER_ADMIN_EMAILS = ['aadityarakesh@gmail.com', 'admin@dotwavsheet.com'];
  let approvedAdmins = new Set();
  let pendingAdminRequests = [];
  let adminsUnsub = null;
  let adminReqUnsub = null;
  let myRequestStatus = '';

  let db = null;
  let auth = null;
  if (typeof firebase !== 'undefined') {
    try {
      firebase.initializeApp(firebaseConfig);
      db = firebase.firestore();
      try {
        db.settings({ cacheSizeBytes: firebase.firestore.CACHE_SIZE_UNLIMITED });
      } catch (_) {}
      db.enablePersistence({ synchronizeTabs: true }).catch(() => {});
      if (firebase.auth) auth = firebase.auth();
      if (firebase.analytics) firebase.analytics();
      db.collection('_health').doc('status').get().catch(e => {
        if (e.code === 'permission-denied') {
          console.warn('Firestore operating in offline/local mode:', e.message);
        }
      });
    } catch (e) {
      console.error('Firebase initialization failed:', e);
    }
  }

  // ─── State ───
  let song = {
    title: '', artist: '', key: 'C', keyMode: 'major', tempo: 120, timeSignature: '', capo: 0, raga: '',
    transposeAmount: 0, preferSharps: false, lines: []
  };
  let currentSongId = null;
  let activeTab = 'edit'; // 'edit' | 'raw' | 'preview'
  let sidebarOpen = true;
  let currentScreen = 'home';
  let activeHomeTab = 'songs'; // 'songs' | 'setlists' | 'guitar' | 'piano' | 'violin'
  let allSongs = [];
  let allSetlists = [];
  let currentSetlistId = null;
  let currentSetlist = null;
  let editingSetlistId = null;
  let selectedSongIds = new Set();
  let selectedLines = new Set();
  let lastSelectedIdx = null;
  let cursorIdx = null;
  let insertPositionMode = 'below';
  const PREF_SHARPS_KEY = 'dotwav-prefer-sharps';
  const PREF_SIMPLE_CHORDS_KEY = 'dotwav-simple-chords';
  let localPreferSharps = (() => {
    try {
      const v = localStorage.getItem(PREF_SHARPS_KEY);
      return v === null ? true : v === 'true';
    } catch (_) {
      return true;
    }
  })();
  let localSimpleChords = (() => {
    try {
      return localStorage.getItem(PREF_SIMPLE_CHORDS_KEY) === 'true';
    } catch (_) {
      return false;
    }
  })();
  let dragIdx = null;
  let isDragging = false;
  let setlistArrangeMode = false;
  let arrangeSelectedIdx = null;
  let arrangeUndoStack = [];
  let homeScrollPos = 0;
  let charWidthCache = null;
  let lastSyncedAt = 0;
  let autoScrollInterval = null;
  let deferredPrompt = null;

  // Undo / Redo
  const MAX_HISTORY = 40;
  let undoStack = [];
  let redoStack = [];

  // Chord strips state
  let chordsStripMode = 'guitar';
  let editorChordsOpen = false;
  let previewChordsOpen = false;
  let perfChordsOpen = false;

  // Performance state
  let perfSongIdx = 0;
  let perfFontSize = 15;
  let perfTwoCol = false;
  let perfScrollActive = false;
  let perfScrollTimer = null;
  let lastPerfScrollTime = 0;
  let metronomeTimer = null;
  let metronomeOn = false;

  // Importer state
  let importMode = 'home'; // 'home' | 'editor'
  let importActiveTab = 'pdf'; // 'pdf' | 'text'
  let pendingPdfParsed = null;

  // Ragam state
  let customRagams = [];
  let editingNoteIdx = -1;
  let popupState = null; // { lineIdx, chordIdx|null, pos, isChordOnly }

  // Unsaved changes guard state
  let lastSavedSnapshot = '';
  let isDirty = false;
  let rawTextDirty = false;
  let pendingLeaveAction = null;
  let pendingEditTab = null; // editing view asked for before the admin sign-in had loaded
  let restoredDirty = false;// the draft in localStorage had unsaved edits when the page closed

  // Admin auth state
  let currentUser = null;

  const $ = s => document.querySelector(s);
  const el = {};

  function safeBind(sel, ev, fn) {
    const node = $(sel);
    if (node) node.addEventListener(ev, fn);
    return node;
  }

  function esc(s) {
    const d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  }

  const isSetlistNote = (item) => {
    if (!item) return false;
    if (item.type === 'note') return true;
    if (typeof item.text === 'string' && item.text.trim() !== '' && !item.id) return true;
    if (!item.id && item.text != null) return true;
    return false;
  };

  function cacheDom() {
    el.homeScreen = $('#home-screen');
    el.editorScreen = $('#editor-screen');
    el.setlistScreen = $('#setlist-screen');
    el.performanceScreen = $('#performance-screen');
    el.homeMain = $('#home-content-area');
    el.homeSearch = $('#home-search');
    el.btnHomeSearchClear = $('#btn-home-search-clear');
    el.songsKeyFilter = $('#songs-key-filter');
    el.songsSort = $('#songs-sort');
    el.songsShowingCount = $('#songs-showing-count');
    el.songGrid = $('#song-grid');
    el.setlistGrid = $('#setlist-grid');
    el.cardCreate = $('#card-create');
    el.cardCreateSetlist = $('#card-create-setlist');
    el.guitarHubRoot = $('#guitar-hub-root');
    el.pianoHubRoot = $('#piano-hub-root');
    el.metronomeHubRoot = $('#metronome-hub-root');
    el.ptrIndicator = $('#ptr-indicator');
    el.btnInstallHeader = $('#btn-install-header');
    el.btnInstallMobile = $('#btn-install-mobile');
    el.bentoStatSongs = $('#bento-stat-songs');
    el.bentoStatSetlists = $('#bento-stat-setlists');
    el.bentoStatKeys = $('#bento-stat-keys');
    el.bentoStatArtists = $('#bento-stat-artists');
    el.bentoStatRuntime = $('#bento-stat-runtime');
    el.bentoTopArtist = $('#bento-top-artist');
    el.bentoTempoZones = $('#bento-tempo-zones');
    el.bentoAnalyticsSetlist = $('#bento-analytics-setlist');
    el.bentoSetlistProgress = $('#bento-setlist-progress');
    el.bentoGigsDone = $('#bento-gigs-done');
    el.bentoCompletedBar = $('#bento-completed-bar');
    el.bentoCompletedSummary = $('#bento-completed-summary');
    el.bentoDonutChart = $('#bento-donut-chart');
    el.bentoKeyBars = $('#bento-key-bars');
    el.bentoUpcomingCard = $('#bento-upcoming-card');
    el.bentoShowTimers = $('#bento-show-timers');
    el.bentoShowNotify = $('#bento-show-notify');
    el.violinToneSelect = $('#violin-tone-select');
    el.btnViolinDrone = $('#btn-violin-drone');
    el.violinRagamsPane = $('#violin-ragams-pane');
    el.violinTunerPane = $('#violin-tuner-pane');
    el.violinProTuner = $('#violin-pro-tuner');
    el.themeSegDark = $('#theme-seg-dark');
    el.themeSegLight = $('#theme-seg-light');

    // Setlist
    el.setlistScreen = $('#setlist-screen');
    el.setlistTitleDisplay = $('#setlist-title-display');
    el.setlistProgressText = $('#setlist-progress-text');
    el.setlistSongList = $('#setlist-song-list');
    el.setlistSearch = $('#setlist-search');
    el.btnSetlistSearchClear = $('#btn-setlist-search-clear');
    el.btnSetlistArrangeToggle = $('#btn-setlist-arrange-toggle');
    el.setlistArrangeBar = $('#setlist-arrange-bar');
    el.setlistArrangeHint = $('#setlist-arrange-hint');
    el.btnArrangeCancelPick = $('#btn-arrange-cancel-pick');
    el.btnArrangeUndo = $('#btn-arrange-undo');
    el.btnArrangeSortKey = $('#btn-arrange-sort-key');
    el.btnArrangeSortBpm = $('#btn-arrange-sort-bpm');
    el.btnArrangeReverse = $('#btn-arrange-reverse');
    el.btnArrangeDone = $('#btn-arrange-done');
    el.addSongModal = $('#add-song-modal');
    el.addSongModalCard = $('#add-song-modal-card');
    el.addSongTabPick = $('#add-song-tab-pick');
    el.addSongTabBulk = $('#add-song-tab-bulk');
    el.addSongPanePick = $('#add-song-pane-pick');
    el.addSongPaneBulk = $('#add-song-pane-bulk');
    el.addSongSearch = $('#add-song-search');
    el.addSongResults = $('#add-song-results');
    el.bulkSongInput = $('#bulk-song-input');
    el.bulkMatchSummary = $('#bulk-match-summary');
    el.bulkMatchResults = $('#bulk-match-results');
    el.bulkAddUnmatchedNotes = $('#bulk-add-unmatched-notes');
    el.btnBulkUploadList = $('#btn-bulk-upload-list');
    el.bulkListFileInput = $('#bulk-list-file-input');
    el.btnAddSongConfirm = $('#btn-add-song-confirm');
    el.modalCreateSetlist = $('#modal-create-setlist');
    el.modalSetlistTitle = $('#modal-setlist-title');
    el.modalSetlistSubtitle = $('#modal-setlist-subtitle');
    el.btnConfirmCreateSetlist = $('#btn-confirm-create-setlist');
    el.inputSetlistName = $('#input-setlist-name');
    el.inputSetlistDate = $('#input-setlist-date');
    el.inputSetlistTime = $('#input-setlist-time');
    el.inputSetlistEndTime = $('#input-setlist-end-time');
    el.inputSetlistDuration = $('#input-setlist-duration');
    el.inputSetlistScDate = $('#input-setlist-sc-date');
    el.inputSetlistCallTime = $('#input-setlist-calltime');
    el.inputSetlistScEndTime = $('#input-setlist-sc-end-time');
    el.inputSetlistScDuration = $('#input-setlist-sc-duration');
    el.inputSetlistVenue = $('#input-setlist-venue');
    el.inputSetlistLocation = $('#input-setlist-location');
    el.inputSetlistMapUrl = $('#input-setlist-mapurl');
    el.inputSetlistNotifyMode = $('#input-setlist-notify-mode');
    el.inputSetlistNotifyLead = $('#input-setlist-notify-lead');
    el.inputSetlistNotes = $('#input-setlist-notes');
    el.setlistGigStrip = $('#setlist-gig-strip');
    el.modalAddNote = $('#modal-add-note');
    el.inputSetlistNote = $('#input-setlist-note');

    // Cue Modal
    el.cueModal = $('#cue-modal');
    el.cueModalTitle = $('#cue-modal-title');
    el.inputCueLabel = $('#input-cue-label');
    el.inputCueNote = $('#input-cue-note');
    el.btnCueDelete = $('#btn-cue-delete');
    el.insertIndicatorHint = $('#insert-indicator-hint');
    el.btnInsertAbove = $('#btn-insert-above');
    el.btnInsertBelow = $('#btn-insert-below');
    el.appMain = $('#app-main');
    el.tabSplit = $('#tab-split');
    el.btnPreviewCol1 = $('#btn-preview-col-1');
    el.btnPreviewCol2 = $('#btn-preview-col-2');

    // Bento Analytics + Upcoming Show
    el.bentoStatBpm = $('#bento-stat-bpm');
    el.bentoMajBar = $('#bento-maj-bar');
    el.bentoMajLbl = $('#bento-maj-lbl');
    el.bentoMinLbl = $('#bento-min-lbl');
    el.bentoShowCountdown = $('#bento-show-countdown');
    el.bentoShowTitle = $('#bento-show-title');
    el.bentoShowMeta = $('#bento-show-meta');
    el.bentoShowProgressWrap = $('#bento-show-progress-wrap');
    el.bentoShowPfill = $('#bento-show-pfill');
    el.bentoShowReady = $('#bento-show-ready');
    el.bentoShowOpen = $('#bento-show-open');
    el.bentoShowAction = $('#bento-show-action');
    el.ragamDetailStage = $('#ragam-detail-stage');
    el.ragamExplorer = $('#ragam-explorer');

    // Editor
    el.editorPanel = $('#editor-panel');
    el.rawPanel = $('#raw-panel');
    el.previewPanel = $('#preview-panel');
    el.editorScroll = $('#editor-scroll');
    el.editorContent = $('#editor-content');
    el.rawTextarea = $('#raw-editor-textarea');
    el.previewContent = $('#preview-content');
    el.editorChordsStrip = $('#editor-chords-strip');
    el.previewChordsStrip = $('#preview-chords-strip');
    el.tabEdit = $('#tab-edit');
    el.tabRaw = $('#tab-raw');
    el.tabPreview = $('#tab-preview');
    el.btnUndo = $('#btn-undo');
    el.btnRedo = $('#btn-redo');
    el.btnSaveNow = $('#btn-save-now');
    el.sidebar = $('#sidebar');
    el.sidebarOverlay = $('#sidebar-overlay');
    el.selectionBar = $('#selection-bar');
    el.selCount = $('#sel-count');
    el.saveStatus = $('#save-status');

    // Metadata (sidebar + quickbar)
    el.title = $('#input-title');
    el.artist = $('#input-artist');
    el.key = $('#key-select');
    el.keyMode = $('#key-mode');
    el.tempo = $('#input-tempo');
    el.timeSig = $('#input-time-sig');
    el.capo = $('#input-capo');
    el.raga = $('#input-raga');
    el.quickTitle = $('#quick-title');
    el.quickArtist = $('#quick-artist');
    el.quickKey = $('#quick-key');
    el.quickMode = $('#quick-mode');
    el.quickTempo = $('#quick-tempo');
    el.quickTimeSig = $('#quick-time-sig');
    el.quickCapo = $('#quick-capo');
    el.quickRaga = $('#quick-raga');
    el.transposeVal = $('#transpose-value');
    el.toggleSharps = $('#toggle-sharps');
    el.toggleSimpleChords = $('#toggle-simple-chords');

    // Chord Popup
    el.chordPopup = $('#chord-popup');
    el.chordPopupTitle = $('#chord-popup-title');
    el.chordInput = $('#chord-popup-input');
    el.chordPaletteKey = $('#chord-palette-key');
    el.chordPaletteKeyLabel = $('#chord-palette-key-label');
    el.chordPaletteRecent = $('#chord-palette-recent');
    el.chordPaletteRecentWrap = $('#chord-palette-recent-wrap');
    el.btnChordDel = $('#btn-chord-del');

    // Performance
    el.perfMain = $('#perf-main');
    el.perfContent = $('#perf-content');
    el.perfChordsStrip = $('#perf-chords-strip');
    el.perfSongTitle = $('#perf-song-title');
    el.perfSongArtist = $('#perf-song-artist');
    el.perfKeyBadge = $('#perf-key-badge');
    el.perfRagaBadge = $('#perf-raga-badge');
    el.perfTransposeVal = $('#perf-transpose-val');
    el.perfTempoVal = $('#perf-tempo-val');
    el.perfProgress = $('#perf-progress');
    el.perfPlayedToggle = $('#perf-played-toggle');
    el.perfScrollToggle = $('#perf-scroll-toggle');
    el.perfScrollSpeed = $('#perf-scroll-speed');
    el.btnPerfCol1 = $('#btn-perf-col-1');
    el.btnPerfCol2 = $('#btn-perf-col-2');
    el.btnPerfChords = $('#btn-perf-chords');
    el.btnPerfMetronome = $('#btn-perf-metronome');
    el.btnPerfDrone = $('#btn-perf-drone');
    el.btnPerfSharps = $('#btn-perf-sharps');
    el.perfSharpsSym = $('#perf-sharps-sym');
    el.perfSharpsLbl = $('#perf-sharps-lbl');
    el.btnPerfSimple = $('#btn-perf-simple');

    // Import modal
    el.importModal = $('#import-modal');
    el.importTabPdf = $('#import-tab-pdf');
    el.importTabText = $('#import-tab-text');
    el.importPanePdf = $('#import-pane-pdf');
    el.importPaneText = $('#import-pane-text');
    el.importTextarea = $('#import-textarea');
    el.importDetectHint = $('#import-detect-hint');
    el.importReplaceWrap = $('#import-replace-wrap');
    el.importReplace = $('#import-replace');
    el.btnImportConfirm = $('#btn-import-confirm');
    el.pdfDropzone = $('#pdf-dropzone');
    el.pdfFileInput = $('#pdf-file-input');
    el.pdfParseStatus = $('#pdf-parse-status');
    el.pdfPreviewBox = $('#pdf-preview-box');
    el.pdfMetaTitle = $('#pdf-meta-title');
    el.pdfMetaArtist = $('#pdf-meta-artist');
    el.pdfMetaKey = $('#pdf-meta-key');
    el.pdfMetaMode = $('#pdf-meta-mode');
    el.pdfMetaTempo = $('#pdf-meta-tempo');
    el.pdfMetaTimeSig = $('#pdf-meta-time-sig');
    el.pdfMetaRaga = $('#pdf-meta-raga');
    el.textMetaRaga = $('#text-meta-raga');
    el.textImportPreview = $('#text-import-preview');
    el.pdfStatsBar = $('#pdf-stats-bar');
    el.pdfLinesPreview = $('#pdf-lines-preview');

    // Naadan & Ragam
    el.naadanModal = $('#naadan-modal');
    el.naadanSearch = $('#naadan-search');
    el.naadanResults = $('#naadan-results');
    el.modalAddRagam = $('#modal-add-ragam');
    el.unsavedModal = $('#unsaved-modal');
    el.appDialogModal = $('#app-dialog-modal');
    el.appDialogCard = $('#app-dialog-card');
    el.appDialogIcon = $('#app-dialog-icon');
    el.appDialogTitle = $('#app-dialog-title');
    el.appDialogSubtitle = $('#app-dialog-subtitle');
    el.appDialogMsg = $('#app-dialog-msg');
    el.appDialogInputWrap = $('#app-dialog-input-wrap');
    el.appDialogInputLabel = $('#app-dialog-input-label');
    el.appDialogInput = $('#app-dialog-input');
    el.btnAppDialogClose = $('#btn-app-dialog-close');
    el.btnAppDialogCancel = $('#btn-app-dialog-cancel');
    el.btnAppDialogConfirm = $('#btn-app-dialog-confirm');
    el.adminAuthModal = $('#admin-auth-modal');
    el.btnAdminAuth = $('#btn-admin-auth');
    el.btnAdminAuthLabel = $('#btn-admin-auth-label');
    el.btnAdminAuthMobile = $('#btn-admin-auth-mobile');
    el.adminSignedOutView = $('#admin-signed-out-view');
    el.adminSignedInView = $('#admin-signed-in-view');
    el.adminEmailForm = $('#admin-email-form');
    el.adminEmail = $('#admin-email');
    el.adminPassword = $('#admin-password');
    el.adminAuthError = $('#admin-auth-error');
    el.adminStatusBadge = $('#admin-status-badge');
    el.adminUserEmail = $('#admin-user-email');
    el.adminAuthWarning = $('#admin-auth-warning');
    el.adminRequestBox = $('#admin-request-box');
    el.btnRequestAdminAccess = $('#btn-request-admin-access');
    el.adminRequestStatus = $('#admin-request-status');
    el.adminOwnerPanel = $('#admin-owner-panel');
    el.adminRequestsList = $('#admin-requests-list');
    el.adminApprovedList = $('#admin-approved-list');
    el.adminAddForm = $('#admin-add-form');
    el.adminAddEmail = $('#admin-add-email');
    el.toasts = $('#toast-container');
  }

  // ═══════════════════════════════════════════════════════
  // THEME MANAGER (Dark & Light Mode)
  // ═══════════════════════════════════════════════════════
  function applyTheme(theme) {
    const t = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (_) {}
    const meta = document.getElementById('meta-theme-color');
    if (meta) meta.setAttribute('content', t === 'light' ? '#f4f2ed' : '#0a0a0c');
    document.querySelectorAll('.theme-label-text').forEach(node => {
      node.textContent = t === 'light' ? 'Dark Mode' : 'Light Mode';
    });
    document.getElementById('theme-seg-dark')?.classList.toggle('active', t === 'dark');
    document.getElementById('theme-seg-light')?.classList.toggle('active', t === 'light');
  }

  function initTheme() {
    let saved = 'dark';
    try { saved = localStorage.getItem(THEME_KEY) || 'dark'; } catch (_) {}
    applyTheme(saved);
  }

  function toggleTheme() {
    const curr = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    applyTheme(curr === 'light' ? 'dark' : 'light');
  }

  // ═══════════════════════════════════════════════════════
  // TOAST & HELPERS
  // ═══════════════════════════════════════════════════════
  const TOAST_ICONS = {
    success: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8.5 12.5l2.5 2.5 5-5.5"/></svg>',
    error: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    warning: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    info: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
  };

  function toast(msg, type = 'info') {
    if (!el.toasts) return;
    const t = document.createElement('div');
    const kind = TOAST_ICONS[type] ? type : 'info';
    t.className = `toast toast-${kind}`;
    t.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    t.innerHTML = `<span class="toast-icon" aria-hidden="true">${TOAST_ICONS[kind]}</span><span class="toast-msg">${esc(msg)}</span><button type="button" class="toast-close" aria-label="Dismiss">&times;</button>`;
    let timer;
    const dismiss = () => {
      if (t.classList.contains('toast-exit')) return;
      clearTimeout(timer);
      t.classList.add('toast-exit');
      setTimeout(() => t.remove(), 220);
    };
    t.querySelector('.toast-close')?.addEventListener('click', dismiss);
    el.toasts.appendChild(t);
    timer = setTimeout(dismiss, kind === 'error' ? 3800 : 2800);
  }

  const DIALOG_ICONS = {
    danger: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    warning: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    success: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8.5 12.5l2.5 2.5 5-5.5"/></svg>',
    info: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>'
  };

  let appDialogResolver = null;
  let appDialogMode = 'confirm';

  function closeAppDialog(result) {
    el.appDialogModal?.classList.remove('open');
    const resolve = appDialogResolver;
    appDialogResolver = null;
    if (resolve) resolve(result);
  }

  function openAppDialog(opts = {}) {
    if (appDialogResolver) {
      closeAppDialog(appDialogMode === 'confirm' ? false : null);
    }
    if (!el.appDialogModal) {
      return Promise.resolve(opts.mode === 'confirm' ? false : (opts.mode === 'prompt' ? null : undefined));
    }
    const mode = opts.mode || 'confirm';
    const variant = DIALOG_ICONS[opts.variant] ? opts.variant : 'info';
    appDialogMode = mode;

    el.appDialogCard?.setAttribute('data-variant', variant);
    if (el.appDialogIcon) {
      el.appDialogIcon.className = `alert-dialog-icon is-${variant}`;
      el.appDialogIcon.innerHTML = opts.iconHtml || DIALOG_ICONS[variant];
    }
    if (el.appDialogTitle) el.appDialogTitle.textContent = opts.title || 'Confirm';
    if (el.appDialogSubtitle) {
      el.appDialogSubtitle.textContent = opts.subtitle || '';
      el.appDialogSubtitle.classList.toggle('hidden', !opts.subtitle);
    }
    if (el.appDialogMsg) {
      if (opts.messageHtml) {
        el.appDialogMsg.innerHTML = opts.messageHtml;
      } else {
        el.appDialogMsg.textContent = opts.message || '';
      }
      el.appDialogMsg.classList.toggle('hidden', !opts.message && !opts.messageHtml);
    }

    const isPrompt = mode === 'prompt';
    el.appDialogInputWrap?.classList.toggle('hidden', !isPrompt);
    if (isPrompt && el.appDialogInput) {
      if (el.appDialogInputLabel) {
        el.appDialogInputLabel.textContent = opts.inputLabel || '';
        el.appDialogInputLabel.classList.toggle('hidden', !opts.inputLabel);
      }
      el.appDialogInput.value = opts.defaultValue != null ? String(opts.defaultValue) : '';
      el.appDialogInput.placeholder = opts.placeholder || '';
      el.appDialogInput.readOnly = Boolean(opts.readOnly);
    }

    if (el.btnAppDialogCancel) {
      el.btnAppDialogCancel.textContent = opts.cancelText || 'Cancel';
      el.btnAppDialogCancel.classList.toggle('hidden', mode === 'alert');
    }
    if (el.btnAppDialogConfirm) {
      el.btnAppDialogConfirm.textContent = opts.confirmText || (mode === 'alert' ? 'OK' : 'Confirm');
      el.btnAppDialogConfirm.className = variant === 'danger' ? 'btn btn-danger-solid' : 'btn btn-primary';
    }

    el.appDialogModal.classList.add('open');

    setTimeout(() => {
      if (isPrompt && el.appDialogInput) {
        el.appDialogInput.focus();
        if (opts.selectAll) el.appDialogInput.select();
      } else if (variant === 'danger' && mode === 'confirm' && el.btnAppDialogCancel) {
        el.btnAppDialogCancel.focus();
      } else {
        el.btnAppDialogConfirm?.focus();
      }
    }, 30);

    return new Promise(resolve => {
      appDialogResolver = resolve;
    });
  }

  function showConfirm(opts = {}) {
    return openAppDialog({ ...opts, mode: 'confirm' }).then(Boolean);
  }

  function showPrompt(opts = {}) {
    return openAppDialog({ ...opts, mode: 'prompt' });
  }

  function showAlert(opts = {}) {
    return openAppDialog({ ...opts, mode: 'alert', confirmText: opts.okText || 'OK' }).then(() => undefined);
  }

  function debounce(fn, ms) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), ms);
    };
  }

  function getCharWidth() {
    if (charWidthCache) return charWidthCache;
    const m = document.createElement('span');
    m.style.cssText = "font-family:'IBM Plex Mono',monospace;font-size:0.98rem;position:absolute;visibility:hidden;white-space:pre";
    m.textContent = 'MMMMMMMMMM';
    document.body.appendChild(m);
    charWidthCache = m.getBoundingClientRect().width / 10 || 9.0;
    m.remove();
    return charWidthCache;
  }

  function pushUndo() {
    undoStack.push(JSON.stringify(song.lines || []));
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack = [];
    updateUndoButtons();
  }

  function updateUndoButtons() {
    if (el.btnUndo) el.btnUndo.disabled = undoStack.length === 0;
    if (el.btnRedo) el.btnRedo.disabled = redoStack.length === 0;
  }

  function undo() {
    if (undoStack.length === 0) return;
    redoStack.push(JSON.stringify(song.lines || []));
    song.lines = JSON.parse(undoStack.pop());
    updateUndoButtons();
    renderEditor();
    if (activeTab === 'preview') renderPreview();
    if (activeTab === 'raw') el.rawTextarea.value = serializeSongToText(song);
    save();
    toast('Undone', 'info');
  }

  function redo() {
    if (redoStack.length === 0) return;
    undoStack.push(JSON.stringify(song.lines || []));
    song.lines = JSON.parse(redoStack.pop());
    updateUndoButtons();
    renderEditor();
    if (activeTab === 'preview') renderPreview();
    if (activeTab === 'raw') el.rawTextarea.value = serializeSongToText(song);
    save();
    toast('Redone', 'info');
  }

  function extractUniqueChords(targetSong, opts = {}) {
    const out = [];
    const seen = new Set();
    const s = targetSong || song;
    const lines = (s && s.lines) || [];
    for (const l of lines) {
      if (l.type === 'cue' || l.type === 'section' || l.type === 'empty') continue;
      for (const c of (l.chords || [])) {
        const rawName = (c.name || '').trim();
        if (!rawName || /^n\.?c\.?$/i.test(rawName)) continue;
        // Strict validation: never allow cues like "No Instruments" or "1 Beat Pause" as chord cards
        if (window.DotWavImporter && !window.DotWavImporter.isChordToken(rawName)) continue;
        if (window.DotWavTheory && !window.DotWavTheory.parseChordName(rawName)) continue;
        const name = formatDisplayChord(rawName, s, { simplify: !!opts.simplify });
        if (!seen.has(name)) { seen.add(name); out.push(name); }
      }
    }
    return out;
  }

  function refreshChordsStrip(container, targetSong, isOpen, opts = {}) {
    if (!container) return;
    container.classList.toggle('hidden', !isOpen);
    if (!isOpen || !window.DotWavTheory) return;
    const unique = extractUniqueChords(targetSong || song, opts);
    container._onModeChange = (mode) => { chordsStripMode = mode; };
    window.DotWavTheory.renderSongChordsStrip(container, unique, chordsStripMode);
  }

  // ═══════════════════════════════════════════════════════
  // CHORD SPACING & SERIALIZATION (NEVER COLLAPSES!)
  // ═══════════════════════════════════════════════════════
  function buildSegments(line) {
    const rawChords = [...(line.chords || [])].sort((a, b) => a.pos - b.pos);
    const rawText = line.text || '';
    if (rawChords.length === 0) return [{ chord: '', text: rawText }];

    // Enforce non-overlapping virtual chord positions so adjacent chords NEVER smash together
    const spaced = [];
    for (const c of rawChords) {
      const name = (c.name || '').trim();
      if (!name) continue;
      let pos = Math.max(0, Math.round(c.pos || 0));
      if (spaced.length > 0) {
        const prev = spaced[spaced.length - 1];
        const minPos = prev.pos + prev.name.length + 1;
        if (pos < minPos) pos = minPos;
      }
      spaced.push({ pos, name });
    }
    if (spaced.length === 0) return [{ chord: '', text: rawText }];

    const lastChord = spaced[spaced.length - 1];
    const neededLen = Math.max(rawText.length, lastChord.pos + lastChord.name.length + 1);
    const text = rawText.padEnd(neededLen, ' ');

    const segs = [];
    if (spaced[0].pos > 0) {
      segs.push({ chord: '', text: text.substring(0, spaced[0].pos) });
    }
    for (let i = 0; i < spaced.length; i++) {
      const start = spaced[i].pos;
      const end = (i + 1 < spaced.length) ? spaced[i + 1].pos : text.length;
      let segText = text.substring(start, Math.max(start, end));
      // Guarantee segment width >= chord width + 1 space
      const minW = spaced[i].name.length + 1;
      if (segText.length < minW) segText = segText.padEnd(minW, ' ');
      segs.push({ chord: spaced[i].name, text: segText });
    }
    return segs;
  }

  function serializeSongToText(s) {
    const out = [];
    for (const line of (s.lines || [])) {
      if (line.type === 'empty') { out.push(''); continue; }
      if (line.type === 'section') { out.push(line.text); continue; }
      if (line.type === 'cue') {
        const detail = line.note ? ` · ${line.note}` : '';
        out.push(`--- ${line.text || 'Break'}${detail} ---`);
        continue;
      }
      if (line.type === 'chords') {
        const ch = (line.chords || []).map(c => c.name).join('   ');
        const rep = line.repeat ? `   ${line.repeat}` : '';
        out.push((ch + rep).trim());
        continue;
      }
      const chords = [...(line.chords || [])].sort((a, b) => a.pos - b.pos);
      if (chords.length > 0) {
        let chordLine = '';
        for (const c of chords) {
          const target = Math.max(chordLine.length ? chordLine.length + 1 : 0, c.pos || 0);
          chordLine = chordLine.padEnd(target, ' ') + c.name;
        }
        out.push(chordLine);
      }
      out.push(line.text || '');
    }
    return out.join('\n');
  }

  // ═══════════════════════════════════════════════════════
  // VISUAL EDITOR RENDERING
  // ═══════════════════════════════════════════════════════
  function renderEditor() {
    hideChordPopup(false);
    const lines = song.lines || [];
    if (lines.length === 0) {
      el.editorContent.innerHTML = `
        <div style="text-align:center;padding:64px 20px;color:var(--text-muted)">
          <p style="font-size:1.05rem;font-weight:700;color:var(--text-primary);margin-bottom:8px;">Start building your chord sheet</p>
          <p style="font-size:0.84rem;margin-bottom:18px;">Add lyric lines, chord-only intro progressions, or import a PDF / pasted sheet.</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="empty-btn-import">Import PDF / Text</button>
            <button type="button" class="btn btn-accent-soft btn-sm" id="empty-btn-chords">+ Chords / Intro</button>
            <button type="button" class="btn btn-secondary btn-sm" id="empty-btn-line">+ Lyric Line</button>
          </div>
        </div>`;
      safeBind('#empty-btn-import', 'click', () => openImportModal('editor', 'pdf'));
      safeBind('#empty-btn-chords', 'click', addChordOnlyLine);
      safeBind('#empty-btn-line', 'click', addLine);
      refreshChordsStrip(el.editorChordsStrip, song, editorChordsOpen);
      return;
    }

    let html = '';
    const editorCapo = parseInt(song.capo, 10) || 0;
    if (editorCapo > 0) {
      const playKey = getCapoPlayKey(song);
      const modeSuffix = song.keyMode === 'minor' ? 'm' : '';
      html += `<div class="editor-capo-banner"><strong>Capo ${editorCapo}</strong> active · Playing <span>${esc(playKey + modeSuffix)}</span> shapes <em>(stored in concert ${esc((song.key || 'C') + modeSuffix)})</em></div>`;
    }
    const activeCursor = (cursorIdx !== null && cursorIdx >= 0 && cursorIdx < lines.length) ? cursorIdx : lines.length - 1;
    lines.forEach((line, i) => {
      const selClass = selectedLines.has(i) ? ' selected' : '';
      const curClass = i === activeCursor ? ' cursor-target' : '';
      const grip = `<span class="line-grip" data-idx="${i}" title="Click to select, drag to reorder">⋮⋮</span>`;
      const actions = `<div class="line-actions">
        <button type="button" class="line-action-btn line-insert-above" data-idx="${i}" title="Insert blank line above this row"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/><path d="M4 3h16"/></svg></button>
        ${line.type === 'lyric' ? `<button type="button" class="line-action-btn line-to-chords" data-idx="${i}" title="Convert to chord-only line"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></button>` : ''}
        ${line.type === 'chords' ? `<button type="button" class="line-action-btn line-to-lyric" data-idx="${i}" title="Convert to lyric line"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h10"/></svg></button>` : ''}
        <button type="button" class="line-delete" data-idx="${i}" title="Delete line"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
      </div>`;

      if (line.type === 'empty') {
        html += `<div class="editor-line empty-line${selClass}${curClass}" data-idx="${i}" draggable="true">${grip}${actions}</div>`;
      } else if (line.type === 'section') {
        html += `<div class="editor-line${selClass}${curClass}" data-idx="${i}" draggable="true">${grip}
          <div class="section-label" data-idx="${i}">${esc(line.text)}</div>
          ${actions}
        </div>`;
      } else if (line.type === 'cue') {
        html += `<div class="editor-line cue-row${selClass}${curClass}" data-idx="${i}" draggable="true">${grip}
          <div class="cue-divider" data-idx="${i}" title="Click to edit break / cue">
            <span class="cue-dash"></span>
            <span class="cue-pill"><strong>${esc(line.text || 'Break')}</strong>${line.note ? ` <span>· ${esc(line.note)}</span>` : ''}</span>
            <span class="cue-dash"></span>
          </div>
          ${actions}
        </div>`;
      } else if (line.type === 'chords') {
        const chips = (line.chords || []).map((c, ci) => {
          const disp = toPlayableChord(c.name, song);
          const tip = editorCapo > 0 && disp !== c.name ? `Concert: ${c.name} · Click to edit` : 'Click to edit chord';
          return `<button type="button" class="chord-chip-pill" data-line="${i}" data-ci="${ci}" title="${esc(tip)}">${esc(disp)}</button>`;
        }).join('');
        const rep = line.repeat || '';
        const repOpts = ['', '×2', '×3', '×4', '×6', '×8'].map(v =>
          `<option value="${v}" ${rep === v ? 'selected' : ''}>${v || '1×'}</option>`
        ).join('');
        html += `<div class="editor-line chord-only-row${selClass}${curClass}" data-idx="${i}" draggable="true">${grip}
          <div class="chord-only-wrap">
            <span class="prog-row-tag">PROGRESSION</span>
            <div class="chord-only-chips">
              ${chips}
              <button type="button" class="btn-chip btn-add-prog-chord" data-idx="${i}" title="Add chord to progression">+ Chord</button>
            </div>
            <div class="chord-only-controls">
              <label class="prog-ctrl-label">Repeat</label>
              <select class="select-ctrl compact repeat-select" data-idx="${i}" title="Repeat count">${repOpts}</select>
              <input type="text" class="chord-note-input" data-idx="${i}" value="${esc(line.note || '')}" placeholder="Cue (e.g. Intro Riff)">
            </div>
          </div>
          ${actions}
        </div>`;
      } else {
        const chordHtml = (line.chords || []).map((c, ci) => {
          const disp = toPlayableChord(c.name, song);
          const tip = editorCapo > 0 && disp !== c.name ? `Concert: ${c.name} · Click to edit · Drag to slide` : 'Click to edit · Drag to slide';
          return `<span class="chord-badge" data-line="${i}" data-ci="${ci}" style="left:${c.pos}ch" title="${esc(tip)}">${esc(disp)}</span>`;
        }).join('');
        const minLen = (line.chords || []).reduce((mx, c) => Math.max(mx, (c.pos || 0) + toPlayableChord(c.name || '', song).length + 4), 0);
        const laneStyle = minLen > (line.text || '').length ? `min-width:${minLen}ch;` : '';
        html += `<div class="editor-line${selClass}${curClass}" data-idx="${i}" draggable="true">${grip}
          <div class="chord-lane" data-idx="${i}" style="${laneStyle}">${chordHtml}</div>
          <div class="lyric-text" data-idx="${i}">${esc(line.text)}</div>
          ${actions}
        </div>`;
      }
    });

    el.editorContent.innerHTML = html;
    updateInsertIndicator();
    updateSelectionBar();
    refreshChordsStrip(el.editorChordsStrip, song, editorChordsOpen);
    if (activeTab === 'split') renderPreview();
  }

  function setInsertPositionMode(mode) {
    insertPositionMode = mode === 'above' ? 'above' : 'below';
    el.editorContent?.classList.toggle('insert-above', insertPositionMode === 'above');
    if (el.btnInsertAbove) {
      el.btnInsertAbove.classList.toggle('active', insertPositionMode === 'above');
      el.btnInsertAbove.setAttribute('aria-pressed', insertPositionMode === 'above' ? 'true' : 'false');
    }
    if (el.btnInsertBelow) {
      el.btnInsertBelow.classList.toggle('active', insertPositionMode === 'below');
      el.btnInsertBelow.setAttribute('aria-pressed', insertPositionMode === 'below' ? 'true' : 'false');
    }
    updateInsertIndicator();
  }

  function updateInsertIndicator() {
    el.editorContent?.classList.toggle('insert-above', insertPositionMode === 'above');
    if (!el.insertIndicatorHint) return;
    const len = (song.lines || []).length;
    if (!len) { el.insertIndicatorHint.textContent = 'Insert: top of sheet'; return; }
    const pos = getInsertPosition();
    const dirArrow = insertPositionMode === 'above' ? '↑ Above' : '↓ Below';
    el.insertIndicatorHint.textContent = `${dirArrow} · row ${pos + 1}`;
  }

  // ═══════════════════════════════════════════════════════
  // RICH CHORD PICKER POPOVER + DRAG-TO-SLIDE
  // ═══════════════════════════════════════════════════════
  function buildChordPopupPalettes() {
    // Diatonic key chords (use playable capo key when Capo > 0)
    if (el.chordPaletteKey && window.DotWavTheory) {
      const capoN = parseInt(song.capo, 10) || 0;
      const k = capoN > 0 ? getCapoPlayKey(song) : (song.key || 'C');
      const scaleId = song.keyMode === 'minor' ? 'minor' : 'major';
      const diatonic = window.DotWavTheory.getDiatonicChords(k, scaleId);
      if (el.chordPaletteKeyLabel) el.chordPaletteKeyLabel.textContent = capoN > 0
        ? `Capo ${capoN} · Key of ${k} ${scaleId === 'minor' ? 'Minor' : 'Major'}`
        : `Key of ${k} ${scaleId === 'minor' ? 'Minor' : 'Major'}`;
      el.chordPaletteKey.innerHTML = (diatonic.triads || []).map(d =>
        `<button type="button" class="palette-chord-btn" data-pchord="${esc(d.name)}">${esc(d.name)}</button>`
      ).join('');
      el.chordPaletteKey.querySelectorAll('.palette-chord-btn').forEach(b => {
        b.addEventListener('click', () => {
          el.chordInput.value = b.dataset.pchord;
          commitChordPopup();
        });
      });
    }
    // Recent / song chords
    const unique = extractUniqueChords(song).slice(0, 12);
    if (el.chordPaletteRecentWrap && el.chordPaletteRecent) {
      el.chordPaletteRecentWrap.classList.toggle('hidden', unique.length === 0);
      el.chordPaletteRecent.innerHTML = unique.map(ch =>
        `<button type="button" class="palette-chord-btn" data-pchord="${esc(ch)}">${esc(ch)}</button>`
      ).join('');
      el.chordPaletteRecent.querySelectorAll('.palette-chord-btn').forEach(b => {
        b.addEventListener('click', () => {
          el.chordInput.value = b.dataset.pchord;
          commitChordPopup();
        });
      });
    }
  }

  function showChordPopup(lineIdx, charPos, chordIdx, isChordOnly = false, anchorEl = null) {
    popupState = { lineIdx, charPos, chordIdx, isChordOnly };
    const line = song.lines[lineIdx];
    const currentRaw = chordIdx !== null && line && line.chords[chordIdx] ? line.chords[chordIdx].name : '';
    const current = currentRaw ? toPlayableChord(currentRaw, song) : '';

    if (el.chordPopupTitle) el.chordPopupTitle.textContent = chordIdx !== null ? 'Edit Chord' : 'Add Chord';
    if (el.btnChordDel) el.btnChordDel.style.display = chordIdx !== null ? 'inline-flex' : 'none';
    el.chordInput.value = current;
    buildChordPopupPalettes();
    el.chordPopup.classList.add('open');

    // Desktop absolute positioning relative to editor-scroll
    if (window.innerWidth > 768) {
      const scrollRect = el.editorScroll.getBoundingClientRect();
      let leftPx = 40;
      let topPx = 40;
      if (anchorEl) {
        const aRect = anchorEl.getBoundingClientRect();
        leftPx = aRect.left - scrollRect.left + el.editorScroll.scrollLeft;
        topPx = aRect.bottom - scrollRect.top + el.editorScroll.scrollTop + 6;
      } else {
        const lane = document.querySelector(`.chord-lane[data-idx="${lineIdx}"]`);
        if (lane) {
          const lRect = lane.getBoundingClientRect();
          leftPx = lRect.left - scrollRect.left + el.editorScroll.scrollLeft + charPos * getCharWidth();
          topPx = lRect.bottom - scrollRect.top + el.editorScroll.scrollTop + 6;
        }
      }
      const maxLeft = Math.max(12, el.editorScroll.clientWidth - 324);
      el.chordPopup.style.left = Math.min(Math.max(12, leftPx), maxLeft) + 'px';
      el.chordPopup.style.top = Math.max(8, topPx) + 'px';
    }

    requestAnimationFrame(() => {
      el.chordInput.focus();
      if (chordIdx !== null) el.chordInput.select();
    });
  }

  let pendingDraftChordIdx = -1;
  function hideChordPopup(savePending = false) {
    if (savePending && popupState) {
      const val = el.chordInput.value.trim();
      if (val) { pendingDraftChordIdx = -1; commitChordPopup(); return; }
    }
    if (el.chordPopup) el.chordPopup.classList.remove('open');
    popupState = null;
    // Remove empty draft chord-only row if closed without adding anything
    if (pendingDraftChordIdx !== -1) {
      const idx = pendingDraftChordIdx;
      pendingDraftChordIdx = -1;
      const line = song.lines[idx];
      if (line && line.type === 'chords' && (!line.chords || line.chords.length === 0) && !line.note) {
        song.lines.splice(idx, 1);
        cursorIdx = Math.max(0, idx - 1);
        renderEditor();
        save();
      }
    }
  }

  function commitChordPopup() {
    if (!popupState) return;
    const { lineIdx, charPos, chordIdx, isChordOnly } = popupState;
    const val = el.chordInput.value.trim();
    const line = song.lines[lineIdx];
    if (!line) { hideChordPopup(false); return; }
    if (!line.chords) line.chords = [];

    pushUndo();
    if (val) {
      const storedVal = fromPlayableChord(val, song);
      if (chordIdx !== null && line.chords[chordIdx]) {
        line.chords[chordIdx].name = storedVal;
        if (!isChordOnly) line.chords[chordIdx].pos = charPos;
      } else {
        const pos = isChordOnly ? (line.chords.length > 0 ? line.chords[line.chords.length - 1].pos + line.chords[line.chords.length - 1].name.length + 2 : 0) : charPos;
        line.chords.push({ pos, name: storedVal });
      }
      if (!isChordOnly) line.chords.sort((a, b) => a.pos - b.pos);
    } else if (chordIdx !== null) {
      line.chords.splice(chordIdx, 1);
    }

    el.chordPopup.classList.remove('open');
    popupState = null;
    pendingDraftChordIdx = -1;
    renderEditor();
    save();
  }

  function deleteActiveChord() {
    if (!popupState || popupState.chordIdx === null) return;
    const line = song.lines[popupState.lineIdx];
    if (!line || !line.chords) return;
    pushUndo();
    line.chords.splice(popupState.chordIdx, 1);
    el.chordPopup.classList.remove('open');
    popupState = null;
    pendingDraftChordIdx = -1;
    renderEditor();
    save();
  }

  function nudgeActiveChord(delta) {
    if (!popupState) return;
    const line = song.lines[popupState.lineIdx];
    if (!line || !line.chords) return;
    if (popupState.isChordOnly && popupState.chordIdx !== null) {
      const target = popupState.chordIdx + delta;
      if (target < 0 || target >= line.chords.length) return;
      pushUndo();
      const [moved] = line.chords.splice(popupState.chordIdx, 1);
      line.chords.splice(target, 0, moved);
      popupState.chordIdx = target;
      renderEditor();
      save();
      showChordPopup(popupState.lineIdx, moved.pos, target, true);
      return;
    }
    popupState.charPos = Math.max(0, popupState.charPos + delta);
    if (popupState.chordIdx !== null && line.chords[popupState.chordIdx]) {
      line.chords[popupState.chordIdx].pos = popupState.charPos;
      line.chords.sort((a, b) => a.pos - b.pos);
      const badge = document.querySelector(`.chord-badge[data-line="${popupState.lineIdx}"][data-ci="${popupState.chordIdx}"]`);
      if (badge) badge.style.left = popupState.charPos + 'ch';
      save();
    }
  }

  // Pointer drag-to-slide chord badges horizontally
  let slideState = null;
  function onChordPointerDown(e) {
    const badge = e.target.closest('.chord-badge');
    if (!badge) return;
    e.stopPropagation();
    const lineIdx = parseInt(badge.dataset.line, 10);
    const ci = parseInt(badge.dataset.ci, 10);
    const startPos = song.lines[lineIdx].chords[ci].pos || 0;
    // A finger never drags a chord (that is how scrolling moved them); the popup arrows move it instead
    const touch = e.pointerType === 'touch';
    slideState = { lineIdx, ci, startX: e.clientX, startY: e.clientY, startPos, moved: false, badge, touch, scrolled: false };
    if (!touch) badge.setPointerCapture?.(e.pointerId);
  }
  function onChordPointerMove(e) {
    if (!slideState) return;
    const dx = e.clientX - slideState.startX;
    if (slideState.touch) {
      if (Math.abs(dx) > 8 || Math.abs(e.clientY - slideState.startY) > 8) slideState.scrolled = true;
      return;
    }
    if (Math.abs(dx) > 4) {
      slideState.moved = true;
      slideState.badge.classList.add('sliding');
      const newPos = Math.max(0, Math.round(slideState.startPos + dx / getCharWidth()));
      slideState.badge.style.left = newPos + 'ch';
      slideState.newPos = newPos;
    }
  }
  function onChordPointerUp() {
    if (!slideState) return;
    const { lineIdx, ci, moved, newPos, badge } = slideState;
    badge.classList.remove('sliding');
    const scrolled = slideState.scrolled;
    slideState = null;
    if (scrolled) return;
    if (moved && newPos !== undefined) {
      pushUndo();
      song.lines[lineIdx].chords[ci].pos = newPos;
      song.lines[lineIdx].chords.sort((a, b) => a.pos - b.pos);
      renderEditor();
      save();
    } else {
      const ch = song.lines[lineIdx].chords[ci];
      showChordPopup(lineIdx, ch.pos, ci, false, badge);
    }
  }

  function onChordLaneClick(e) {
    const addProgBtn = e.target.closest('.btn-add-prog-chord');
    if (addProgBtn) {
      const idx = parseInt(addProgBtn.dataset.idx, 10);
      showChordPopup(idx, 0, null, true, addProgBtn);
      return;
    }
    const chip = e.target.closest('.chord-chip-pill');
    if (chip) {
      const lineIdx = parseInt(chip.dataset.line, 10);
      const ci = parseInt(chip.dataset.ci, 10);
      showChordPopup(lineIdx, song.lines[lineIdx].chords[ci].pos || 0, ci, true, chip);
      return;
    }
    if (e.target.closest('.chord-badge')) return; // handled by pointerup
    const lane = e.target.closest('.chord-lane');
    if (!lane) return;
    const lineIdx = parseInt(lane.dataset.idx, 10);
    cursorIdx = lineIdx;
    const rect = lane.getBoundingClientRect();
    const charPos = Math.max(0, Math.round((e.clientX - rect.left) / getCharWidth()));
    showChordPopup(lineIdx, charPos, null, false);
  }

  // ═══════════════════════════════════════════════════════
  // INLINE LYRIC / SECTION / LINE ACTIONS
  // ═══════════════════════════════════════════════════════
  function onLyricClick(e) {
    const lyricEl = e.target.closest('.lyric-text');
    if (!lyricEl || lyricEl.querySelector('.lyric-edit-input')) return;
    const idx = parseInt(lyricEl.dataset.idx, 10);
    cursorIdx = idx;
    const line = song.lines[idx];
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'lyric-edit-input';
    input.value = line.text || '';
    lyricEl.textContent = '';
    lyricEl.appendChild(input);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);

    let done = false;
    const finish = (saveIt) => {
      if (done) return;
      done = true;
      if (saveIt && input.value !== line.text) { pushUndo(); line.text = input.value; save(); }
      renderEditor();
    };
    input._cancelEdit = () => finish(false);
    input.addEventListener('blur', () => finish(true));
    input.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        done = true;
        pushUndo();
        line.text = input.value;
        song.lines.splice(idx + 1, 0, { type: 'lyric', text: '', chords: [] });
        cursorIdx = idx + 1;
        save();
        renderEditor();
        requestAnimationFrame(() => document.querySelector(`.lyric-text[data-idx="${idx + 1}"]`)?.click());
      } else if (ev.key === 'Backspace' && input.value === '') {
        ev.preventDefault();
        done = true;
        pushUndo();
        song.lines.splice(idx, 1);
        cursorIdx = Math.max(0, idx - 1);
        save();
        renderEditor();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        finish(false);
      }
    });
  }

  function onSectionClick(e) {
    const secEl = e.target.closest('.section-label');
    if (!secEl || secEl.querySelector('.section-edit-input')) return;
    const idx = parseInt(secEl.dataset.idx, 10);
    cursorIdx = idx;
    const line = song.lines[idx];
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'section-edit-input';
    input.value = line.text;
    secEl.textContent = '';
    secEl.appendChild(input);
    input.focus();
    input.select();

    let done = false;
    const finish = (saveIt) => {
      if (done) return;
      done = true;
      if (saveIt) {
        pushUndo();
        if (input.value.trim()) line.text = input.value.trim();
        else song.lines.splice(idx, 1);
        save();
      }
      renderEditor();
    };
    input.addEventListener('blur', () => finish(true));
    input.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === 'Tab') { ev.preventDefault(); finish(true); }
      if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
    });
  }

  function getInsertPosition() {
    if (insertPositionMode === 'above') {
      if (selectedLines.size > 0) return Math.min(...selectedLines);
      if (cursorIdx !== null && cursorIdx >= 0 && cursorIdx < song.lines.length) return cursorIdx;
      return 0;
    }
    if (selectedLines.size > 0) return Math.max(...selectedLines) + 1;
    if (cursorIdx !== null && cursorIdx >= 0 && cursorIdx < song.lines.length) return cursorIdx + 1;
    return song.lines.length;
  }

  function addLine() {
    pushUndo();
    const pos = getInsertPosition();
    song.lines.splice(pos, 0, { type: 'lyric', text: '', chords: [] });
    cursorIdx = pos;
    renderEditor();
    save();
    requestAnimationFrame(() => document.querySelector(`.lyric-text[data-idx="${pos}"]`)?.click());
  }

  function addChordOnlyLine() {
    hideChordPopup(false);
    pushUndo();
    const pos = getInsertPosition();
    // Insert empty draft row, render FIRST, THEN mark as draft so renderEditor() doesn't delete it!
    song.lines.splice(pos, 0, { type: 'chords', text: '', chords: [], repeat: '', note: '' });
    cursorIdx = pos;
    renderEditor();
    pendingDraftChordIdx = pos;
    requestAnimationFrame(() => {
      const btn = document.querySelector(`.btn-add-prog-chord[data-idx="${pos}"]`);
      btn?.closest('.editor-line')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      if (btn) showChordPopup(pos, 0, null, true, btn);
    });
  }

  let editingCueIdx = -1;
  function openCueModal(editIdx = -1) {
    editingCueIdx = editIdx;
    const isEdit = editIdx >= 0 && song.lines[editIdx]?.type === 'cue';
    if (el.cueModalTitle) el.cueModalTitle.textContent = isEdit ? 'Edit Break / Cue' : 'Add Break / Instrumental Cue';
    el.btnCueDelete?.classList.toggle('hidden', !isEdit);
    el.inputCueLabel.value = isEdit ? (song.lines[editIdx].text || '') : '';
    el.inputCueNote.value = isEdit ? (song.lines[editIdx].note || '') : '';
    el.cueModal.classList.add('open');
    requestAnimationFrame(() => el.inputCueLabel.focus());
  }
  function saveCueFromModal() {
    const label = el.inputCueLabel.value.trim();
    const note = el.inputCueNote.value.trim();
    if (!label) return toast('Enter a cue label (e.g. Break, Interlude)', 'info');
    pushUndo();
    if (editingCueIdx >= 0 && song.lines[editingCueIdx]?.type === 'cue') {
      song.lines[editingCueIdx].text = label;
      song.lines[editingCueIdx].note = note;
    } else {
      const pos = getInsertPosition();
      song.lines.splice(pos, 0, { type: 'cue', text: label, note, chords: [] });
      cursorIdx = pos;
    }
    el.cueModal.classList.remove('open');
    renderEditor();
    save();
  }

  function addSection() {
    pushUndo();
    const pos = getInsertPosition();
    song.lines.splice(pos, 0, { type: 'section', text: 'INTRO', chords: [] });
    cursorIdx = pos;
    renderEditor();
    save();
    requestAnimationFrame(() => document.querySelector(`.section-label[data-idx="${pos}"]`)?.click());
  }

  function onLineActionClick(e) {
    const insAbove = e.target.closest('.line-insert-above');
    if (insAbove) {
      const idx = parseInt(insAbove.dataset.idx, 10);
      pushUndo();
      song.lines.splice(idx, 0, { type: 'lyric', text: '', chords: [] });
      cursorIdx = idx;
      selectedLines.clear();
      renderEditor();
      save();
      requestAnimationFrame(() => document.querySelector(`.lyric-text[data-idx="${idx}"]`)?.click());
      return;
    }
    const delBtn = e.target.closest('.line-delete');
    if (delBtn) {
      pushUndo();
      song.lines.splice(parseInt(delBtn.dataset.idx, 10), 1);
      selectedLines.clear();
      renderEditor(); save();
      return;
    }
    const toChords = e.target.closest('.line-to-chords');
    if (toChords) {
      const idx = parseInt(toChords.dataset.idx, 10);
      pushUndo();
      song.lines[idx] = { type: 'chords', text: '', chords: song.lines[idx].chords || [], repeat: '', note: '' };
      renderEditor(); save();
      return;
    }
    const toLyric = e.target.closest('.line-to-lyric');
    if (toLyric) {
      const idx = parseInt(toLyric.dataset.idx, 10);
      pushUndo();
      song.lines[idx] = { type: 'lyric', text: '', chords: song.lines[idx].chords || [] };
      renderEditor(); save();
    }
  }

  // Drag & drop lines
  function onDragStart(e) {
    const line = e.target.closest('.editor-line');
    if (!e.target.closest('.line-grip') || !line) { e.preventDefault(); return; }
    dragIdx = parseInt(line.dataset.idx, 10);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(dragIdx));
    requestAnimationFrame(() => line.classList.add('dragging'));
  }
  function onDragOver(e) {
    e.preventDefault();
    document.querySelectorAll('.drag-over-top,.drag-over-bottom').forEach(n => n.classList.remove('drag-over-top', 'drag-over-bottom'));
    const line = e.target.closest('.editor-line');
    if (!line || parseInt(line.dataset.idx, 10) === dragIdx) return;
    const rect = line.getBoundingClientRect();
    line.classList.add(e.clientY < rect.top + rect.height / 2 ? 'drag-over-top' : 'drag-over-bottom');
  }
  function onDrop(e) {
    e.preventDefault();
    const target = e.target.closest('.editor-line');
    document.querySelectorAll('.drag-over-top,.drag-over-bottom,.dragging').forEach(n => n.classList.remove('drag-over-top', 'drag-over-bottom', 'dragging'));
    if (!target || dragIdx === null) return;
    const targetIdx = parseInt(target.dataset.idx, 10);
    if (targetIdx === dragIdx) { dragIdx = null; return; }
    const rect = target.getBoundingClientRect();
    const dropAfter = e.clientY >= rect.top + rect.height / 2;
    pushUndo();
    const [moved] = song.lines.splice(dragIdx, 1);
    let insertAt = targetIdx + (dragIdx < targetIdx ? -1 : 0) + (dropAfter ? 1 : 0);
    insertAt = Math.max(0, Math.min(song.lines.length, insertAt));
    song.lines.splice(insertAt, 0, moved);
    dragIdx = null;
    selectedLines.clear();
    renderEditor(); save();
  }

  function onGripClick(e) {
    const grip = e.target.closest('.line-grip');
    if (!grip) return;
    e.stopPropagation();
    const idx = parseInt(grip.dataset.idx, 10);
    cursorIdx = idx;
    if (e.shiftKey && lastSelectedIdx !== null) {
      for (let i = Math.min(lastSelectedIdx, idx); i <= Math.max(lastSelectedIdx, idx); i++) selectedLines.add(i);
    } else if (e.ctrlKey || e.metaKey) {
      selectedLines.has(idx) ? selectedLines.delete(idx) : selectedLines.add(idx);
    } else {
      if (selectedLines.has(idx) && selectedLines.size === 1) selectedLines.clear();
      else { selectedLines.clear(); selectedLines.add(idx); }
    }
    lastSelectedIdx = idx;
    renderEditor();
  }

  function updateSelectionBar() {
    const n = selectedLines.size;
    el.selectionBar.classList.toggle('visible', n > 0);
    if (n > 0) el.selCount.textContent = `${n} line${n > 1 ? 's' : ''} selected`;
  }

  function moveSelectedUp() {
    const idx = [...selectedLines].sort((a, b) => a - b);
    if (!idx.length || idx[0] === 0) return;
    pushUndo();
    const ns = new Set();
    idx.forEach(i => { [song.lines[i - 1], song.lines[i]] = [song.lines[i], song.lines[i - 1]]; ns.add(i - 1); });
    selectedLines = ns; renderEditor(); save();
  }
  function moveSelectedDown() {
    const idx = [...selectedLines].sort((a, b) => b - a);
    if (!idx.length || idx[0] >= song.lines.length - 1) return;
    pushUndo();
    const ns = new Set();
    idx.forEach(i => { [song.lines[i], song.lines[i + 1]] = [song.lines[i + 1], song.lines[i]]; ns.add(i + 1); });
    selectedLines = ns; renderEditor(); save();
  }
  function duplicateSelected() {
    if (!selectedLines.size) return;
    pushUndo();
    const idx = [...selectedLines].sort((a, b) => a - b);
    const copies = idx.map(i => JSON.parse(JSON.stringify(song.lines[i])));
    const at = idx[idx.length - 1] + 1;
    song.lines.splice(at, 0, ...copies);
    selectedLines = new Set(copies.map((_, k) => at + k));
    renderEditor(); save();
  }
  function deleteSelected() {
    if (!selectedLines.size) return;
    pushUndo();
    [...selectedLines].sort((a, b) => b - a).forEach(i => song.lines.splice(i, 1));
    selectedLines.clear();
    renderEditor(); save();
  }

  // ═══════════════════════════════════════════════════════
  // PREVIEW RENDERING (Shared by Preview & Performance Mode)
  // ═══════════════════════════════════════════════════════
  function renderPreviewInto(container, targetSong) {
    if (!container) return;
    const lines = (targetSong && targetSong.lines) || [];
    if (lines.length === 0) {
      container.innerHTML = '<div style="text-align:center;padding:60px;color:var(--text-muted)">No content to preview yet.</div>';
      return;
    }
    const keyDisplay = `${formatDisplayNote(targetSong.key || 'C')} ${targetSong.keyMode === 'minor' ? 'Minor' : 'Major'}`;
    let headerHtml = `<div class="cs-header-block"><div class="cs-title">${esc(targetSong.title || 'Untitled')}</div>`;
    if (targetSong.artist) headerHtml += `<div class="cs-artist">${esc(targetSong.artist)}</div>`;
    const ragaInfo = resolveSongRaga(targetSong);
    const meta = [
      `<span class="cs-meta-item cs-meta-key"><strong>Key:</strong> ${esc(keyDisplay)}</span>`
    ];
    if (ragaInfo) meta.push(`<span class="cs-meta-item cs-meta-raga"><strong>Raga:</strong> ${esc(ragaInfo.name)}</span>`);
    meta.push(`<span class="cs-meta-item cs-meta-tempo"><strong>Tempo:</strong> ${targetSong.tempo || 120} BPM</span>`);
    const capoN = parseInt(targetSong.capo, 10) || 0;
    const playKey = getCapoPlayKey(targetSong);
    const modeSuffix = targetSong.keyMode === 'minor' ? 'm' : '';
    meta.push(`<span class="cs-meta-item cs-meta-time"><strong>Time:</strong> ${esc(targetSong.timeSignature || '4/4')}</span>`);
    if (capoN > 0) meta.push(`<span class="cs-meta-item cs-meta-capo"><strong>Capo ${capoN}:</strong> Play in ${esc(playKey + modeSuffix)}</span>`);
    if (localSimpleChords) meta.push(`<span class="cs-meta-item cs-meta-simple" title="Local simplified chords active">Simple Chords</span>`);
    headerHtml += `<div class="cs-meta">${meta.join('')}</div>`;
    if (ragaInfo && (ragaInfo.aroh || ragaInfo.avaroh)) {
      headerHtml += buildSongRagaCardHtml(ragaInfo, targetSong.key || 'C', targetSong.title || '', targetSong.artist || '', targetSong.id || currentSongId || '', targetSong.raga || '');
    }
    headerHtml += `</div>`;

    const renderLineHtml = (line) => {
      if (line.type === 'empty') return '<div class="cs-empty-line"></div>';
      if (line.type === 'section') return `<div class="cs-section">${esc(line.text)}</div>`;
      if (line.type === 'cue') {
        return `<div class="cs-cue-divider"><span class="cue-dash"></span><span class="cue-pill"><strong>${esc(line.text || 'Break')}</strong>${line.note ? ` <span>· ${esc(line.note)}</span>` : ''}</span><span class="cue-dash"></span></div>`;
      }
      if (line.type === 'chords') {
        const toks = (line.chords || []).map(c => `<span class="cs-chord-tok">${esc(formatDisplayChord(c.name, targetSong, { simplify: localSimpleChords }))}</span>`).join('');
        const rep = line.repeat ? `<span class="cs-repeat-badge">${esc(line.repeat)}</span>` : '';
        const note = line.note ? `<span class="cs-cue-note">${esc(line.note)}</span>` : '';
        return `<div class="cs-chord-only-line"><div class="cs-chord-only-seq">${toks}</div>${rep}${note}</div>`;
      }
      const mappedLine = (line.chords && line.chords.length)
        ? { ...line, chords: line.chords.map(c => ({ ...c, name: formatDisplayChord(c.name, targetSong, { simplify: localSimpleChords }) })) }
        : line;
      const segs = buildSegments(mappedLine);
      const hasChords = segs.some(s => s.chord);
      let out = '<div class="cs-line">';
      for (const s of segs) {
        out += `<span class="cs-segment"><span class="cs-chord">${s.chord ? esc(s.chord) : (hasChords ? ' ' : '')}</span><span class="cs-text">${esc(s.text || ' ')}</span></span>`;
      }
      return out + '</div>';
    };

    // Group lines by section so headers are never orphaned or cut off across columns
    const chunks = [];
    let current = null;
    for (const line of lines) {
      if (line.type === 'section') {
        if (current) chunks.push(current);
        current = { hasSection: true, header: line, body: [] };
      } else {
        if (!current) current = { hasSection: false, header: null, body: [] };
        current.body.push(line);
      }
    }
    if (current) chunks.push(current);

    let bodyHtml = '';
    for (const chunk of chunks) {
      if (!chunk.hasSection) {
        bodyHtml += chunk.body.map(renderLineHtml).join('');
        continue;
      }
      const contentCount = chunk.body.filter(l => l.type !== 'empty').length;
      if (contentCount <= 8) {
        bodyHtml += `<div class="cs-section-block">${renderLineHtml(chunk.header)}${chunk.body.map(renderLineHtml).join('')}</div>`;
      } else {
        // Long section: glue header + first 2 content lines inside an unbreakable lead block
        const leadLines = [];
        const restLines = [];
        let leadContent = 0;
        let inLead = true;
        for (const l of chunk.body) {
          if (inLead) {
            leadLines.push(l);
            if (l.type !== 'empty') {
              leadContent++;
              if (leadContent >= 2) inLead = false;
            }
          } else {
            restLines.push(l);
          }
        }
        bodyHtml += `<div class="cs-section-block allow-split"><div class="cs-section-lead">${renderLineHtml(chunk.header)}${leadLines.map(renderLineHtml).join('')}</div>${restLines.map(renderLineHtml).join('')}</div>`;
      }
    }

    container.innerHTML = `${headerHtml}<div class="cs-sheet-body">${bodyHtml}</div>`;
    const ragaCard = container.querySelector('.cs-raga-card');
    if (ragaCard) {
      window.DotWavStudio?.preloadViolinSampler?.();
      ragaCard.querySelectorAll('.cs-raga-trad-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const next = btn.dataset.ragaTrad;
          if (next) setPreferredRagaStyle(next);
        });
      });
      ragaCard.querySelector('.btn-cs-raga-toggle')?.addEventListener('click', () => {
        ragaCard.classList.toggle('is-collapsed');
      });
      const ragaEditor = ragaCard.querySelector('.cs-raga-editor');
      const ragaEditInput = ragaCard.querySelector('.cs-raga-edit-input');
      const ragaDropdown = ragaCard.querySelector('.cs-raga-dropdown');
      const ragaArohInput = ragaCard.querySelector('.cs-raga-edit-aroh');
      const ragaAvarohInput = ragaCard.querySelector('.cs-raga-edit-avaroh');
      const ragaEditNotesBtn = ragaCard.querySelector('.btn-cs-raga-edit-notes');
      const ragaPicker = ragaCard.querySelector('.cs-swara-picker-popover');

      const origAroh = ragaCard.dataset.aroh || '';
      const origAvaroh = ragaCard.dataset.avaroh || '';
      const origName = ragaCard.dataset.ragaName || '';
      const songKey = ragaCard.dataset.key || 'C';
      const songIdVal = ragaCard.dataset.songId || '';
      const songTitleVal = ragaCard.dataset.songTitle || '';

      let isEditingSwaras = false;
      let draftAroh = normalizeSwaraString(origAroh || 'S R2 G3 M1 P D2 N3 S').split(' ').filter(Boolean);
      let draftAvaroh = normalizeSwaraString(origAvaroh || 'S N3 D2 P M1 G3 R2 S').split(' ').filter(Boolean);
      let ddMatches = [];
      let ddActiveIdx = -1;
      let pickerTarget = null; // { dir: 'aroh'|'avaroh', mode: 'swap'|'insert', index }

      const bindPlayableChips = () => {
        ragaCard.querySelectorAll('.cs-swara-chip:not(.is-editable)').forEach(chip => {
          let holdTimer = null;
          let sustaining = false;
          let downActive = false;

          chip.addEventListener('contextmenu', (e) => e.preventDefault());
          chip.addEventListener('pointerdown', (e) => {
            if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
            const midi = parseInt(chip.dataset.midi || '', 10);
            if (!Number.isFinite(midi)) return;
            stopSongRagaPlayback(ragaCard);
            downActive = true;
            sustaining = false;
            try { chip.setPointerCapture?.(e.pointerId); } catch (_) {}
            holdTimer = setTimeout(() => {
              if (!downActive) return;
              sustaining = true;
              chip.classList.add('is-playing', 'is-sustaining');
              window.DotWavStudio?.startSustainedViolinNote?.(midi);
            }, 165);
          });

          const endHold = async (isRelease) => {
            if (!downActive) return;
            downActive = false;
            if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
            if (sustaining) {
              sustaining = false;
              window.DotWavStudio?.stopSustainedViolinNote?.();
              chip.classList.remove('is-playing', 'is-sustaining');
            } else if (isRelease) {
              const midi = parseInt(chip.dataset.midi || '', 10);
              if (!Number.isFinite(midi)) return;
              chip.classList.add('is-playing');
              if (window.DotWavStudio) {
                await window.DotWavStudio.waitForViolinSampler?.();
                window.DotWavStudio.playViolinNote(midi, 0.48);
              } else if (await initTone()) {
                toneSynth?.triggerAttackRelease(Tone.Frequency(midi, 'midi').toFrequency(), 0.46);
              }
              const t = setTimeout(() => chip.classList.remove('is-playing'), 460);
              activeSongRagaTimers.push(t);
            }
          };

          chip.addEventListener('pointerup', () => endHold(true));
          chip.addEventListener('pointercancel', () => endHold(false));
          chip.addEventListener('pointerleave', () => endHold(false));
        });
      };

      const closeSwaraPicker = () => {
        pickerTarget = null;
        if (ragaPicker) { ragaPicker.classList.add('hidden'); ragaPicker.innerHTML = ''; }
        ragaCard.querySelectorAll('.is-picker-target').forEach(el => el.classList.remove('is-picker-target'));
      };

      const openSwaraPicker = (dir, mode, index, anchorEl) => {
        if (!ragaPicker) return;
        const arr = dir === 'avaroh' ? draftAvaroh : draftAroh;
        const currentTok = mode === 'swap' ? (arr[index] || 'S') : '';
        pickerTarget = { dir, mode, index };
        ragaCard.querySelectorAll('.is-picker-target').forEach(el => el.classList.remove('is-picker-target'));
        anchorEl?.classList.add('is-picker-target');

        const rootPc = getSongKeyRootIndex(songKey);
        const notesList = localPreferSharps ? SHARP_NOTES : FLAT_NOTES;
        const fam = currentTok ? currentTok.charAt(0) : '';
        const famMap = {
          R: ['R1', 'R2', 'R3'],
          G: ['G1', 'G2', 'G3'],
          M: ['M1', 'M2'],
          D: ['D1', 'D2', 'D3'],
          N: ['N1', 'N2', 'N3']
        };
        const variants = mode === 'swap' ? (famMap[fam] || []) : [];
        const allPalette = ['S','R1','R2','R3','G1','G2','G3','M1','M2','P','D1','D2','D3','N1','N2','N3',"S'"];

        const renderOptBtn = (tok) => {
          const clean = tok === "S'" ? 'S' : tok;
          const off = SWARA_OFFSETS[clean] ?? 0;
          const west = notesList[(rootPc + off) % 12];
          const cls = /[1]$/.test(clean) ? 'sw-v1' : (/[3]$/.test(clean) ? 'sw-v3' : (/[2]$/.test(clean) ? 'sw-v2' : 'sw-nat'));
          const isCur = mode === 'swap' && clean === currentTok && tok !== "S'";
          return `<button type="button" class="cs-swara-opt ${cls}${isCur ? ' is-current' : ''}" data-pick-swara="${tok}" title="${esc(SWARA_NAMES[clean] || clean)} (${esc(west)})"><strong>${tok}</strong><em>${esc(west)}</em></button>`;
        };

        const titleTxt = mode === 'swap'
          ? `Swap ${currentTok} (${dir === 'avaroh' ? 'Avarohana' : 'Arohana'} #${index + 1})`
          : `Insert note in ${dir === 'avaroh' ? 'Avarohana' : 'Arohana'} at #${index + 1}`;

        ragaPicker.innerHTML = `
          <div class="cs-swara-picker-head">
            <span class="cs-swara-picker-title">${esc(titleTxt)}</span>
            <button type="button" class="cs-swara-picker-close" aria-label="Close picker">&times;</button>
          </div>
          ${variants.length ? `<div class="cs-swara-picker-label">Quick Variants</div><div class="cs-swara-picker-grid">${variants.map(renderOptBtn).join('')}</div>` : ''}
          <div class="cs-swara-picker-label">All Swaras (Sa = ${esc(notesList[rootPc])})</div>
          <div class="cs-swara-picker-grid">${allPalette.map(renderOptBtn).join('')}</div>`;
        ragaPicker.classList.remove('hidden');

        ragaPicker.querySelector('.cs-swara-picker-close')?.addEventListener('click', closeSwaraPicker);
        ragaPicker.querySelectorAll('.cs-swara-opt').forEach(opt => {
          opt.addEventListener('click', () => {
            const rawVal = opt.dataset.pickSwara || 'S';
            const clean = rawVal === "S'" ? 'S' : rawVal;
            const list = pickerTarget.dir === 'avaroh' ? draftAvaroh : draftAroh;
            if (pickerTarget.mode === 'swap') list[pickerTarget.index] = clean;
            else list.splice(pickerTarget.index, 0, clean);

            // Preview pitch
            const base = 60 + getSongKeyRootIndex(songKey);
            const off = SWARA_OFFSETS[clean] ?? 0;
            const midi = base + off + (rawVal === "S'" ? 12 : 0);
            if (window.DotWavStudio) {
              window.DotWavStudio.waitForViolinSampler?.().then(() => window.DotWavStudio.playViolinNote(midi, 0.35));
            }
            if (ragaArohInput) ragaArohInput.value = draftAroh.join(' ');
            if (ragaAvarohInput) ragaAvarohInput.value = draftAvaroh.join(' ');
            closeSwaraPicker();
            renderCardSwaraRows(draftAroh.join(' '), draftAvaroh.join(' '), true);
          });
        });
      };

      const renderCardSwaraRows = (arohStr, avarohStr, editMode) => {
        const cleanAroh = normalizeSwaraString(arohStr);
        const cleanAvaroh = normalizeSwaraString(avarohStr);
        ragaCard.dataset.aroh = cleanAroh;
        ragaCard.dataset.avaroh = cleanAvaroh;
        ragaCard.classList.toggle('is-editing-swaras', !!editMode);
        ragaEditNotesBtn?.classList.toggle('active', !!editMode);

        const rootPc = getSongKeyRootIndex(songKey);
        const notesList = localPreferSharps ? SHARP_NOTES : FLAT_NOTES;

        ['aroh', 'avaroh'].forEach(dirKey => {
          const isAsc = dirKey === 'aroh';
          const wrap = ragaCard.querySelector(`.cs-raga-swaras[data-swara-dir="${dirKey}"]`);
          if (!wrap) return;
          const str = isAsc ? cleanAroh : cleanAvaroh;
          const seq = getScaleMidiSequence(str, songKey, isAsc);
          wrap.style.setProperty('--swara-cols', String(Math.min(seq.length || 1, 8)));

          if (!editMode) {
            wrap.innerHTML = seq.map((item, idx) => {
              const n = item.token;
              const west = notesList[(rootPc + item.off) % 12];
              const label = item.isHighS ? "S'" : n;
              const cls = /[1]$/.test(n) ? 'sw-v1' : (/[3]$/.test(n) ? 'sw-v3' : (/[2]$/.test(n) ? 'sw-v2' : 'sw-nat'));
              return `<button type="button" class="cs-swara-chip ${cls}" data-midi="${item.midi}" data-dir="${dirKey}" data-seq-idx="${idx}" title="Play ${esc(SWARA_NAMES[n] || n)} (${esc(west)})"><strong>${label}</strong><em>${esc(west)}</em></button>`;
            }).join('');
          } else {
            const arr = isAsc ? draftAroh : draftAvaroh;
            let html = `<button type="button" class="cs-swara-insert-btn" data-dir="${dirKey}" data-insert-idx="0" title="Insert note at start">+</button>`;
            seq.forEach((item, idx) => {
              const n = item.token;
              const west = notesList[(rootPc + item.off) % 12];
              const label = item.isHighS ? "S'" : n;
              const cls = /[1]$/.test(n) ? 'sw-v1' : (/[3]$/.test(n) ? 'sw-v3' : (/[2]$/.test(n) ? 'sw-v2' : 'sw-nat'));
              const delBtn = arr.length > 1 ? `<button type="button" class="cs-swara-del" data-dir="${dirKey}" data-del-idx="${idx}" title="Remove ${esc(label)}" aria-label="Remove ${esc(label)}">&times;</button>` : '';
              html += `<div class="cs-swara-chip is-editable ${cls}" role="button" tabindex="0" data-dir="${dirKey}" data-edit-idx="${idx}" title="Tap to swap ${esc(SWARA_NAMES[n] || n)}">${delBtn}<strong>${label}</strong><em>${esc(west)}</em></div>`;
              html += `<button type="button" class="cs-swara-insert-btn" data-dir="${dirKey}" data-insert-idx="${idx + 1}" title="Insert note after ${esc(label)}">+</button>`;
            });
            wrap.innerHTML = html;

            wrap.querySelectorAll('.cs-swara-chip.is-editable').forEach(chip => {
              const onPick = (e) => {
                if (e.target.closest('.cs-swara-del')) return;
                openSwaraPicker(chip.dataset.dir, 'swap', parseInt(chip.dataset.editIdx, 10), chip);
              };
              chip.addEventListener('click', onPick);
              chip.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(e); } });
            });
            wrap.querySelectorAll('.cs-swara-del').forEach(db => {
              db.addEventListener('click', (e) => {
                e.stopPropagation();
                const list = db.dataset.dir === 'avaroh' ? draftAvaroh : draftAroh;
                if (list.length <= 1) return;
                list.splice(parseInt(db.dataset.delIdx, 10), 1);
                if (ragaArohInput) ragaArohInput.value = draftAroh.join(' ');
                if (ragaAvarohInput) ragaAvarohInput.value = draftAvaroh.join(' ');
                closeSwaraPicker();
                renderCardSwaraRows(draftAroh.join(' '), draftAvaroh.join(' '), true);
              });
            });
            wrap.querySelectorAll('.cs-swara-insert-btn').forEach(ib => {
              ib.addEventListener('click', () => {
                openSwaraPicker(ib.dataset.dir, 'insert', parseInt(ib.dataset.insertIdx, 10), ib);
              });
            });
          }
        });

        if (!editMode) bindPlayableChips();
      };

      const closeDropdown = () => {
        if (ragaDropdown) ragaDropdown.classList.add('hidden');
        ddActiveIdx = -1;
      };

      const selectRagaFromDropdown = (r) => {
        if (!r) return;
        if (ragaEditInput) ragaEditInput.value = r.name;
        const nAroh = normalizeSwaraString(r.aroh || '');
        const nAvaroh = normalizeSwaraString(r.avaroh || r.aroh || '');
        draftAroh = nAroh ? nAroh.split(' ') : ['S'];
        draftAvaroh = nAvaroh ? nAvaroh.split(' ') : ['S'];
        if (ragaArohInput) ragaArohInput.value = draftAroh.join(' ');
        if (ragaAvarohInput) ragaAvarohInput.value = draftAvaroh.join(' ');
        closeDropdown();
        closeSwaraPicker();
        renderCardSwaraRows(draftAroh.join(' '), draftAvaroh.join(' '), true);
      };

      const renderRagaDropdown = (query) => {
        if (!ragaDropdown) return;
        const q = String(query || '').trim().toLowerCase();
        const all = getAllRagasSorted();
        ddMatches = all.filter(r => {
          if (!q) return true;
          return (r.name || '').toLowerCase().includes(q) ||
                 (r.tradition || '').toLowerCase().includes(q) ||
                 (r.aroh || '').toLowerCase().includes(q);
        }).slice(0, 40);
        if (!ddMatches.length) {
          ragaDropdown.innerHTML = `<div class="cs-raga-dd-empty">No preset matches "${esc(query)}" — save to create a custom raga</div>`;
          ragaDropdown.classList.remove('hidden');
          return;
        }
        ragaDropdown.innerHTML = ddMatches.map((r, idx) => {
          const isCustom = r.isCustom || (r.notes === 'Custom');
          const tradLbl = isCustom ? 'Custom' : (r.tradition || '');
          return `<button type="button" class="cs-raga-dd-item${idx === ddActiveIdx ? ' is-active' : ''}" data-dd-idx="${idx}">
            <div class="cs-raga-dd-top">
              <span class="cs-raga-dd-name">${esc(r.name)}</span>
              ${tradLbl ? `<span class="cs-raga-dd-trad${isCustom ? ' is-custom' : ''}">${esc(tradLbl)}</span>` : ''}
            </div>
            ${r.aroh ? `<div class="cs-raga-dd-notes">↑ ${esc(r.aroh)}</div>` : ''}
          </button>`;
        }).join('');
        ragaDropdown.classList.remove('hidden');
        ragaDropdown.querySelectorAll('.cs-raga-dd-item').forEach(btn => {
          btn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            selectRagaFromDropdown(ddMatches[parseInt(btn.dataset.ddIdx, 10)]);
          });
        });
      };

      const openRagaEditor = (focusName = true) => {
        if (!ragaEditor) return;
        ragaCard.classList.remove('is-collapsed');
        ragaEditor.classList.remove('hidden');
        isEditingSwaras = true;
        draftAroh = normalizeSwaraString(ragaCard.dataset.aroh || 'S R2 G3 M1 P D2 N3 S').split(' ').filter(Boolean);
        draftAvaroh = normalizeSwaraString(ragaCard.dataset.avaroh || 'S N3 D2 P M1 G3 R2 S').split(' ').filter(Boolean);
        if (ragaEditInput && !ragaEditInput.value.trim()) ragaEditInput.value = origName;
        if (ragaArohInput) ragaArohInput.value = draftAroh.join(' ');
        if (ragaAvarohInput) ragaAvarohInput.value = draftAvaroh.join(' ');
        renderCardSwaraRows(draftAroh.join(' '), draftAvaroh.join(' '), true);
        if (focusName) {
          setTimeout(() => { ragaEditInput?.focus(); ragaEditInput?.select(); }, 25);
        }
      };

      const cancelRagaEdit = () => {
        isEditingSwaras = false;
        closeDropdown();
        closeSwaraPicker();
        ragaEditor?.classList.add('hidden');
        if (ragaEditInput) ragaEditInput.value = origName;
        draftAroh = normalizeSwaraString(origAroh).split(' ').filter(Boolean);
        draftAvaroh = normalizeSwaraString(origAvaroh).split(' ').filter(Boolean);
        renderCardSwaraRows(origAroh, origAvaroh, false);
      };

      const commitRagaEdit = () => {
        const val = (ragaEditInput?.value || '').trim();
        const arohVal = (ragaArohInput?.value || '').trim() || draftAroh.join(' ');
        const avarohVal = (ragaAvarohInput?.value || '').trim() || draftAvaroh.join(' ');
        closeDropdown();
        closeSwaraPicker();
        saveSongRagaOverride(songIdVal, val, arohVal, avarohVal, songTitleVal);
      };

      ragaCard.querySelector('.btn-cs-raga-edit')?.addEventListener('click', () => {
        if (ragaEditor?.classList.contains('hidden')) openRagaEditor(true);
        else cancelRagaEdit();
      });
      ragaEditNotesBtn?.addEventListener('click', () => {
        if (ragaEditor?.classList.contains('hidden')) openRagaEditor(false);
        else cancelRagaEdit();
      });
      ragaCard.querySelectorAll('.btn-cs-dir-edit').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          openRagaEditor(false);
          const dir = btn.dataset.editDir === 'avaroh' ? 'avaroh' : 'aroh';
          const inp = dir === 'avaroh' ? ragaAvarohInput : ragaArohInput;
          setTimeout(() => { inp?.focus(); inp?.select(); }, 25);
        });
      });

      ragaEditInput?.addEventListener('focus', () => renderRagaDropdown(ragaEditInput.value));
      ragaEditInput?.addEventListener('input', () => {
        ddActiveIdx = -1;
        renderRagaDropdown(ragaEditInput.value);
        const exact = findRagamByName(ragaEditInput.value);
        if (exact && (exact.aroh || exact.avaroh)) {
          const nA = normalizeSwaraString(exact.aroh || '');
          const nV = normalizeSwaraString(exact.avaroh || exact.aroh || '');
          draftAroh = nA ? nA.split(' ') : ['S'];
          draftAvaroh = nV ? nV.split(' ') : ['S'];
          if (ragaArohInput) ragaArohInput.value = draftAroh.join(' ');
          if (ragaAvarohInput) ragaAvarohInput.value = draftAvaroh.join(' ');
          renderCardSwaraRows(draftAroh.join(' '), draftAvaroh.join(' '), true);
        }
      });
      ragaEditInput?.addEventListener('blur', () => { setTimeout(closeDropdown, 140); });
      ragaEditInput?.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' && ddMatches.length) {
          e.preventDefault();
          ddActiveIdx = (ddActiveIdx + 1) % ddMatches.length;
          renderRagaDropdown(ragaEditInput.value);
          ragaDropdown?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'ArrowUp' && ddMatches.length) {
          e.preventDefault();
          ddActiveIdx = (ddActiveIdx - 1 + ddMatches.length) % ddMatches.length;
          renderRagaDropdown(ragaEditInput.value);
          ragaDropdown?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (ddActiveIdx >= 0 && ddMatches[ddActiveIdx] && !ragaDropdown?.classList.contains('hidden')) {
            selectRagaFromDropdown(ddMatches[ddActiveIdx]);
          } else {
            commitRagaEdit();
          }
        } else if (e.key === 'Escape') {
          if (!ragaDropdown?.classList.contains('hidden')) closeDropdown();
          else cancelRagaEdit();
        }
      });

      ragaArohInput?.addEventListener('input', () => {
        const norm = normalizeSwaraString(ragaArohInput.value);
        if (norm) {
          draftAroh = norm.split(' ');
          renderCardSwaraRows(draftAroh.join(' '), draftAvaroh.join(' '), true);
        }
      });
      ragaAvarohInput?.addEventListener('input', () => {
        const norm = normalizeSwaraString(ragaAvarohInput.value);
        if (norm) {
          draftAvaroh = norm.split(' ');
          renderCardSwaraRows(draftAroh.join(' '), draftAvaroh.join(' '), true);
        }
      });

      ragaCard.querySelector('.btn-cs-raga-edit-save')?.addEventListener('click', commitRagaEdit);
      ragaCard.querySelector('.btn-cs-raga-edit-auto')?.addEventListener('click', () => {
        closeDropdown();
        closeSwaraPicker();
        saveSongRagaOverride(songIdVal, '', '', '', songTitleVal);
      });
      ragaCard.querySelector('.btn-cs-raga-edit-cancel')?.addEventListener('click', cancelRagaEdit);

      ragaCard.querySelector('.btn-cs-raga-play')?.addEventListener('click', () => {
        playSongRagaScale(ragaCard.dataset.aroh || '', ragaCard.dataset.avaroh || '', songKey, ragaCard, 'both');
      });
      ragaCard.querySelectorAll('.cs-raga-dir-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const dir = btn.dataset.playDir === 'avaroh' ? 'avaroh' : 'aroh';
          playSongRagaScale(ragaCard.dataset.aroh || '', ragaCard.dataset.avaroh || '', songKey, ragaCard, dir);
        });
      });

      bindPlayableChips();
    }
  }

  function renderPreview() {
    renderPreviewInto(el.previewContent, song);
    refreshChordsStrip(el.previewChordsStrip, song, previewChordsOpen, { simplify: localSimpleChords });
  }

  // ═══════════════════════════════════════════════════════
  // TRANSPOSE
  // ═══════════════════════════════════════════════════════
  function noteIndex(n) {
    const clean = String(n || '').replace(/♯/g, '#').replace(/♭/g, 'b');
    const i = SHARP_NOTES.indexOf(clean);
    return i !== -1 ? i : FLAT_NOTES.indexOf(clean);
  }
  function useFlatsForKey(key, preferSharps = false) {
    if (preferSharps) return false;
    return ['F','Bb','Eb','Ab','Db','Gb','Dm','Gm','Cm','Fm','Bbm','Ebm'].includes(key);
  }
  function useFlats() {
    return !localPreferSharps;
  }
  function formatDisplayNote(noteStr) {
    return noteStr ? transposeNote(noteStr, 0, !localPreferSharps) : noteStr;
  }
  function simplifyChord(chordName) {
    const raw = String(chordName || '').trim();
    if (!raw || /^n\.?c\.?$/i.test(raw)) return raw;
    const clean = raw.replace(/♯/g, '#').replace(/♭/g, 'b').split('/')[0].trim();
    const m = clean.match(/^([A-G][#b]?)(.*)$/);
    if (!m) return raw;
    const root = m[1];
    const qual = m[2] || '';
    if (/^(?:dim|DIM|°|o(?=$|7))/.test(qual)) return `${root}dim`;
    if (/^(?:m(?!aj)|min|Min|-)/.test(qual)) return `${root}m`;
    return root;
  }
  function formatDisplayChord(chordName, targetSong, opts = {}) {
    if (!chordName) return chordName;
    const s = targetSong || song;
    const capoN = parseInt(s?.capo, 10) || 0;
    let out = transposeChord(chordName, capoN > 0 ? -capoN : 0, !localPreferSharps);
    if (opts.simplify) out = simplifyChord(out);
    return out;
  }
  function syncChordPrefControls() {
    if (el.toggleSharps) el.toggleSharps.checked = !!localPreferSharps;
    if (el.toggleSimpleChords) el.toggleSimpleChords.checked = !!localSimpleChords;
    if (el.btnPerfSharps) {
      el.btnPerfSharps.classList.toggle('active', !!localPreferSharps);
      el.btnPerfSharps.setAttribute('aria-pressed', localPreferSharps ? 'true' : 'false');
      el.btnPerfSharps.title = localPreferSharps
        ? 'Local only: Showing Sharps (#) — tap to switch to Flats (♭)'
        : 'Local only: Showing Flats (♭) — tap to switch to Sharps (#)';
    }
    if (el.perfSharpsSym) el.perfSharpsSym.textContent = localPreferSharps ? '♯' : '♭';
    if (el.perfSharpsLbl) el.perfSharpsLbl.textContent = localPreferSharps ? 'Sharps' : 'Flats';
    if (el.btnPerfSimple) {
      el.btnPerfSimple.classList.toggle('active', !!localSimpleChords);
      el.btnPerfSimple.setAttribute('aria-pressed', localSimpleChords ? 'true' : 'false');
    }
  }
  function rerenderForLocalChordPrefs() {
    if (currentScreen === 'editor') {
      renderEditor();
      if (activeTab === 'preview' || activeTab === 'split') renderPreview();
      refreshChordsStrip(el.editorChordsStrip, song, editorChordsOpen, { simplify: false });
      refreshChordsStrip(el.previewChordsStrip, song, previewChordsOpen, { simplify: localSimpleChords });
    } else if (currentScreen === 'performance') {
      renderPerformanceSong();
    } else if (currentScreen === 'setlist') {
      renderSetlistSongs();
    } else if (currentScreen === 'home') {
      renderSongGrid(allSongs);
    }
  }
  function setLocalPreferSharps(val) {
    localPreferSharps = !!val;
    try { localStorage.setItem(PREF_SHARPS_KEY, String(localPreferSharps)); } catch (_) {}
    syncChordPrefControls();
    rerenderForLocalChordPrefs();
    toast(localPreferSharps ? 'Showing Sharps (#) · local only' : 'Showing Flats (♭) · local only', 'info');
  }
  function setLocalSimpleChords(val) {
    localSimpleChords = !!val;
    try { localStorage.setItem(PREF_SIMPLE_CHORDS_KEY, String(localSimpleChords)); } catch (_) {}
    syncChordPrefControls();
    rerenderForLocalChordPrefs();
    toast(localSimpleChords ? 'Simple Chords ON · local only' : 'Full Chords restored · local only', 'info');
  }
  function normalizeKeyAndMode(rawScale, fallbackKey = 'C', fallbackMode = 'major') {
    const s = String(rawScale || '').trim().replace(/♯/g, '#').replace(/♭/g, 'b');
    if (!s) return { key: fallbackKey, keyMode: fallbackMode };
    const m = s.match(/^([A-Ga-g][#b]?)(?:\s*(major|minor|maj|min|m))?(?:\s|$)/i);
    if (!m) return { key: fallbackKey, keyMode: fallbackMode };
    const rootRaw = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
    const pc = noteIndex(rootRaw);
    const key = pc !== -1 ? SHARP_NOTES[pc] : fallbackKey;
    const mod = (m[2] || '').toLowerCase();
    const keyMode = mod === 'm' || mod === 'min' || mod === 'minor' ? 'minor' : (mod === 'maj' || mod === 'major' ? 'major' : fallbackMode);
    return { key, keyMode };
  }
  function transposeNote(n, s, flat) {
    const i = noteIndex(n);
    return i === -1 ? n : (flat ? FLAT_NOTES : SHARP_NOTES)[((i + s) % 12 + 12) % 12];
  }
  function transposeChord(ch, s, flat) {
    const m = String(ch || '').replace(/♯/g, '#').replace(/♭/g, 'b').match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?)(.*))?$/);
    if (!m) return ch;
    let r = transposeNote(m[1], s, flat) + m[2];
    if (m[3]) r += '/' + transposeNote(m[3], s, flat) + (m[4] || '');
    return r;
  }
  function getCapoPlayKey(targetSong) {
    const s = targetSong || song;
    const capoN = parseInt(s?.capo, 10) || 0;
    const concertKey = s?.key || 'C';
    if (capoN <= 0) return formatDisplayNote(concertKey);
    return transposeNote(concertKey, -capoN, !localPreferSharps);
  }
  function toPlayableChord(chordName, targetSong) {
    return formatDisplayChord(chordName, targetSong, { simplify: false });
  }
  function fromPlayableChord(chordName, targetSong) {
    const s = targetSong || song;
    const capoN = parseInt(s?.capo, 10) || 0;
    if (capoN <= 0 || !chordName) return chordName;
    const concertKey = s?.key || 'C';
    const flat = concertKey.includes('#') ? false : !localPreferSharps;
    return transposeChord(chordName, capoN, flat);
  }
  function convertImportedCapoToConcert(lines, key, keyMode, importedCapo, hasExplicitKey = true) {
    const capoN = parseInt(importedCapo, 10) || 0;
    if (capoN <= 0 || !Array.isArray(lines) || !lines.length) {
      return { lines, key, converted: false };
    }
    const concertPc = noteIndex(key || 'C');
    const capoPc = ((concertPc - capoN) % 12 + 12) % 12;
    const relMajorScale = keyMode === 'minor' ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
    let capoHits = 0;
    let concertHits = 0;
    let totalChords = 0;
    const rootCounts = new Array(12).fill(0);
    for (const line of lines) {
      for (const c of (line.chords || [])) {
        const m = String(c.name || '').replace(/♯/g, '#').replace(/♭/g, 'b').match(/^([A-G][#b]?)(.*)$/);
        if (!m) continue;
        const pc = noteIndex(m[1]);
        if (pc === -1) continue;
        totalChords++;
        rootCounts[pc]++;
        const isMin = /^(?:m|min)(?!aj)/i.test(m[2] || '');
        const weight = (pc === capoPc ? 3 : 0);
        const weightC = (pc === concertPc ? 3 : 0);
        if (weight) capoHits += weight;
        if (weightC) concertHits += weightC;
        const relCapo = (pc - capoPc + 12) % 12;
        const relConc = (pc - concertPc + 12) % 12;
        if (relMajorScale.includes(relCapo)) capoHits += (isMin && [2, 4, 9].includes(relCapo)) || (!isMin && [0, 5, 7].includes(relCapo)) ? 1.5 : 0.7;
        if (relMajorScale.includes(relConc)) concertHits += (isMin && [2, 4, 9].includes(relConc)) || (!isMin && [0, 5, 7].includes(relConc)) ? 1.5 : 0.7;
      }
    }
    if (totalChords === 0) return { lines, key, converted: false };
    const shouldConvert = !hasExplicitKey || capoHits >= concertHits;
    if (!shouldConvert) return { lines, key, converted: false };

    let finalKey = key;
    if (!hasExplicitKey) {
      let bestPc = 0, bestCount = -1;
      for (let p = 0; p < 12; p++) { if (rootCounts[p] > bestCount) { bestCount = rootCounts[p]; bestPc = p; } }
      finalKey = SHARP_NOTES[(bestPc + capoN) % 12];
    }
    const useFlatConcert = finalKey.includes('#') ? false : useFlatsForKey(finalKey, false);
    const outLines = lines.map(l => {
      if (!l.chords || !l.chords.length) return l;
      return {
        ...l,
        chords: l.chords.map(c => ({ ...c, name: transposeChord(c.name, capoN, useFlatConcert) }))
      };
    });
    return { lines: outLines, key: finalKey, converted: true };
  }

  function transposeAll(semitones) {
    if (semitones !== 0) pushUndo();
    const flat = useFlats(song.key);
    for (const line of song.lines) {
      if (line.chords) line.chords.forEach(c => { c.name = transposeChord(c.name, semitones, flat); });
    }
    if (semitones !== 0) {
      song.key = transposeNote(song.key, semitones, flat);
      song.transposeAmount = (song.transposeAmount || 0) + semitones;
      syncMetaInputs();
      updateTransposeDisplay();
    }
    renderEditor();
    if (activeTab === 'preview') renderPreview();
    if (activeTab === 'raw') el.rawTextarea.value = serializeSongToText(song);
    save();
  }

  function updateTransposeDisplay() {
    const v = song.transposeAmount || 0;
    el.transposeVal.textContent = v > 0 ? `+${v}` : String(v);
    el.transposeVal.className = 'transpose-value' + (v > 0 ? ' positive' : v < 0 ? ' negative' : '');
  }

  // ═══════════════════════════════════════════════════════
  // PDF EXPORT (Styled Editorial Header + .WAV Watermark)
  // ═══════════════════════════════════════════════════════
  let pdfBrandCache = null;
  // The site's header logo, recoloured dark for white paper (stays a transparent PNG)
  function getPdfHeaderLogo() {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = 352; // the artwork inside the 380x120 file, without its empty margin
          c.height = 92;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 14, 14, 352, 92, 0, 0, 352, 92);
          ctx.globalCompositeOperation = 'source-in';
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, c.width, c.height);
          resolve(c.toDataURL('image/png'));
        } catch (_) { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = 'logo-wordmark.png';
    });
  }

  async function getPdfBrandAssets() {
    if (pdfBrandCache) return pdfBrandCache;
    const header = await getPdfHeaderLogo();
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          // 1. Low-opacity centered watermark (5.5% opacity)
          const wmCanvas = document.createElement('canvas');
          wmCanvas.width = img.naturalWidth || 1200;
          wmCanvas.height = img.naturalHeight || 1200;
          const wctx = wmCanvas.getContext('2d');
          wctx.clearRect(0, 0, wmCanvas.width, wmCanvas.height);
          wctx.globalAlpha = 0.055;
          wctx.drawImage(img, 0, 0, wmCanvas.width, wmCanvas.height);

          pdfBrandCache = {
            watermark: wmCanvas.toDataURL('image/png'),
            header
          };
          resolve(pdfBrandCache);
        } catch (_) {
          resolve({ watermark: null, header });
        }
      };
      img.onerror = () => resolve({ watermark: null, header });
      img.src = 'LOGO BLACK.png';
    });
  }

  function drawPageWatermark(doc, wmUrl, pageW, pageH) {
    if (!wmUrl) return;
    try {
      const size = 122;
      doc.addImage(wmUrl, 'PNG', (pageW - size) / 2, (pageH - size) / 2, size, size, undefined, 'FAST');
    } catch (_) {}
  }

  async function exportPdf() {
    if (!window.jspdf) { toast('PDF library loading...', 'info'); return; }
    if (!song.lines || song.lines.length === 0) { toast('Nothing to export!', 'info'); return; }
    const btn = $('#btn-export-pdf');
    btn?.classList.add('exporting');
    try {
      const brand = await getPdfBrandAssets();
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const mL = 16, mR = 16, mT = 16, mB = 18;

      const startNewPage = () => {
        doc.addPage();
        drawPageWatermark(doc, brand.watermark, pageW, pageH);
        // Subtle top rule on continuation pages
        doc.setFillColor(15, 23, 42);
        doc.rect(mL, 10, pageW - mL - mR, 0.7, 'F');
        return mT;
      };

      // Watermark behind Page 1
      drawPageWatermark(doc, brand.watermark, pageW, pageH);

      // Modern top accent bar
      doc.setFillColor(15, 23, 42);
      doc.rect(mL, 12, pageW - mL - mR, 1.5, 'F');

      // Right-aligned brand emblem
      if (brand.header) {
        try {
          doc.addImage(brand.header, 'PNG', pageW - mR - 32, 18, 32, 8.36, undefined, 'FAST');
        } catch (_) {}
      }

      // Title & Artist
      let y = 23;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.setTextColor(15, 23, 42);
      const titleMaxW = pageW - mL - mR - 34;
      const titleLines = doc.splitTextToSize(song.title || 'Untitled', titleMaxW);
      doc.text(titleLines, mL, y);
      y += titleLines.length * 7.8;

      if (song.artist) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        doc.setTextColor(71, 85, 105);
        doc.text(song.artist, mL, y);
        y += 6.2;
      }

      // Rounded metadata pill chips
      const keyStr = `${formatDisplayNote(song.key || 'C')} ${song.keyMode === 'minor' ? 'Minor' : 'Major'}`;
      const pdfRaga = resolveSongRaga(song);
      const pills = [`KEY: ${keyStr}`, `${song.tempo || 120} BPM`];
      if (pdfRaga) pills.push(`RAGA: ${pdfRaga.name}`);
      if (song.timeSignature) pills.push(`TIME: ${song.timeSignature}`);
      const pdfCapo = parseInt(song.capo, 10) || 0;
      if (pdfCapo > 0) pills.push(`CAPO ${pdfCapo} (PLAY IN ${getCapoPlayKey(song)}${song.keyMode === 'minor' ? 'm' : ''})`);
      let px = mL;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      for (const pillTxt of pills) {
        const pw = doc.getTextWidth(pillTxt) + 7;
        doc.setFillColor(241, 245, 249);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.25);
        doc.roundedRect(px, y - 3.6, pw, 5.6, 1.4, 1.4, 'FD');
        doc.setTextColor(30, 41, 59);
        doc.text(pillTxt, px + 3.5, y + 0.15);
        px += pw + 2.6;
      }
      y += 6.5;

      if (pdfRaga && (pdfRaga.aroh || pdfRaga.avaroh)) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(71, 85, 105);
        const lineParts = [];
        if (pdfRaga.aroh) lineParts.push(`Arohana: ${pdfRaga.aroh}`);
        if (pdfRaga.avaroh) lineParts.push(`Avarohana: ${pdfRaga.avaroh}`);
        doc.text(lineParts.join('    |    '), mL, y - 1.2);
        y += 3.8;
      }

      // Clean divider under header
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.35);
      doc.line(mL, y, pageW - mR, y);
      y += 8;

      const charW = 2.22;

      for (let i = 0; i < song.lines.length; i++) {
        const line = song.lines[i];
        const needH = line.type === 'section' ? 12 : (line.type === 'chords' ? 10 : (line.type === 'cue' ? 9 : (line.chords?.length ? 11.5 : 6.2)));
        let nextH = 0;
        if (line.type === 'section') {
          for (let j = i + 1; j < song.lines.length; j++) {
            const nl = song.lines[j];
            if (nl.type !== 'empty') {
              nextH = nl.type === 'chords' ? 10 : (nl.chords?.length ? 11.5 : 6.2);
              break;
            }
          }
        }
        if (y + needH + nextH > pageH - mB) { y = startNewPage(); }

        if (line.type === 'empty') { y += 3.8; continue; }
        if (line.type === 'cue') {
          y += 2;
          const lbl = `${(line.text || 'BREAK').toUpperCase()}${line.note ? '  ·  ' + line.note : ''}`;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.6);
          const lw = doc.getTextWidth(lbl) + 9;
          const cx = (pageW - lw) / 2;
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.3);
          doc.setLineDashPattern([1.2, 1.2], 0);
          doc.line(mL, y - 0.8, cx - 2.5, y - 0.8);
          doc.line(cx + lw + 2.5, y - 0.8, pageW - mR, y - 0.8);
          doc.setLineDashPattern([], 0);
          doc.setFillColor(248, 250, 252);
          doc.roundedRect(cx, y - 3.9, lw, 5.8, 2.8, 2.8, 'FD');
          doc.setTextColor(71, 85, 105);
          doc.text(lbl, pageW / 2, y - 0.1, { align: 'center' });
          y += 6.2;
          continue;
        }
        if (line.type === 'section') {
          y += 3.5;
          const secLabel = (line.text || '').toUpperCase();
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.4);
          const sw = Math.min(pageW - mL - mR, doc.getTextWidth(secLabel) + 9);
          doc.setFillColor(255, 247, 237);
          doc.roundedRect(mL, y - 4.1, sw, 6.0, 1.1, 1.1, 'F');
          doc.setFillColor(234, 88, 12);
          doc.rect(mL, y - 4.1, 1.2, 6.0, 'F');
          doc.setTextColor(194, 65, 12);
          doc.text(secLabel, mL + 3.8, y - 0.1);
          y += 6.5;
          continue;
        }
        if (line.type === 'chords') {
          const seqChords = (line.chords || []).map(c => formatDisplayChord(c.name, song, { simplify: localSimpleChords })).join('    ');
          const boxH = 7.4;
          doc.setFillColor(248, 250, 252);
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.25);
          doc.roundedRect(mL, y - 4.5, pageW - mL - mR, boxH, 1.3, 1.3, 'FD');
          doc.setFillColor(13, 148, 136);
          doc.rect(mL, y - 4.5, 1.2, boxH, 'F');

          doc.setFont('courier', 'bold');
          doc.setFontSize(10.5);
          doc.setTextColor(15, 118, 110);
          doc.text(seqChords, mL + 4, y + 0.35);

          let rx = mL + 4 + doc.getTextWidth(seqChords) + 5;
          if (line.repeat) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            const rw = doc.getTextWidth(line.repeat) + 5.5;
            if (rx + rw < pageW - mR - 2) {
              doc.setFillColor(255, 237, 213);
              doc.roundedRect(rx, y - 2.9, rw, 4.4, 2, 2, 'F');
              doc.setTextColor(194, 65, 12);
              doc.text(line.repeat, rx + 2.75, y + 0.15);
            }
          }
          if (line.note) {
            doc.setFont('helvetica', 'italic');
            doc.setFontSize(8);
            doc.setTextColor(100, 116, 139);
            doc.text(line.note, pageW - mR - 3, y + 0.2, { align: 'right' });
          }
          y += 7.8;
          continue;
        }

        const mappedPdfLine = (line.chords && line.chords.length)
          ? { ...line, chords: line.chords.map(c => ({ ...c, name: formatDisplayChord(c.name, song, { simplify: localSimpleChords }) })) }
          : line;
        const segs = buildSegments(mappedPdfLine);
        const hasChords = segs.some(s => s.chord);
        if (hasChords) {
          doc.setFont('courier', 'bold');
          doc.setFontSize(10);
          doc.setTextColor(15, 118, 110);
          let col = 0;
          for (const s of segs) {
            if (s.chord) {
              const cx = Math.min(mL + col * charW, pageW - mR - doc.getTextWidth(s.chord) - 1);
              doc.text(s.chord, cx, y);
            }
            col += (s.text || '').length;
          }
          y += 4.8;
        }
        const lyricTxt = segs.map(s => s.text || '').join('').trimEnd();
        if (lyricTxt) {
          const isDotsOnly = /^[\s.\u2026_\-]+$/.test(lyricTxt);
          doc.setFont('courier', 'normal');
          doc.setFontSize(10.5);
          if (isDotsOnly) doc.setTextColor(148, 163, 184);
          else doc.setTextColor(17, 24, 39);
          doc.text(lyricTxt, mL, y);
        }
        y += 6.0;
      }

      // Clean footer across all pages
      const totalPages = doc.internal.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.25);
        doc.line(mL, pageH - 12.5, pageW - mR, pageH - 12.5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        doc.text('DotWav Sheets · dotwavprojekt', mL, pageH - 8);
        doc.text(`Page ${p} of ${totalPages}`, pageW - mR, pageH - 8, { align: 'right' });
      }

      const fn = (song.title || 'chord-sheet').replace(/[^a-zA-Z0-9\s-]/g, '').replace(/\s+/g, '-').toLowerCase();
      doc.save(`${fn || 'chord-sheet'}.pdf`);
      toast('PDF exported!', 'success');
    } catch (e) {
      console.error(e);
      toast('Export failed: ' + e.message, 'error');
    } finally {
      btn?.classList.remove('exporting');
    }
  }

  function shareSong() {
    if (!song.lines || song.lines.length === 0) { toast('Nothing to share!', 'info'); return; }
    try {
      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(song))));
      const url = window.location.origin + window.location.pathname + '#song=' + encoded;
      navigator.clipboard.writeText(url)
        .then(() => toast('Share link copied!', 'success'))
        .catch(() => showPrompt({
          title: 'Share Chord Sheet',
          subtitle: 'Copy this link to share the song',
          message: 'Your browser blocked automatic copying. Copy the link below:',
          defaultValue: url,
          confirmText: 'Done',
          cancelText: 'Close',
          variant: 'info',
          readOnly: true,
          selectAll: true
        }));
    } catch (e) { toast('Could not generate share link', 'error'); }
  }

  function loadFromUrl() {
    const hash = window.location.hash;
    if (!hash.startsWith('#song=')) return false;
    try {
      const parsed = JSON.parse(decodeURIComponent(escape(atob(hash.substring(6)))));
      song = { ...song, ...parsed };
      currentSongId = null; // a shared song is a new sheet, never an overwrite of the last one opened
      history.replaceState(null, '', window.location.pathname);
      toast('Song loaded from shared link!', 'success');
      return true;
    } catch (_) { return false; }
  }

  // ═══════════════════════════════════════════════════════
  // UNIFIED IMPORT MODAL (PDF UPLOAD + SMART TEXT PASTE)
  // ═══════════════════════════════════════════════════════
  function openImportModal(mode = 'editor', initialTab = 'pdf') {
    if (!requireAdmin('add or edit songs')) return;
    importMode = mode;
    pendingPdfParsed = null;
    if (el.pdfPreviewBox) el.pdfPreviewBox.classList.add('hidden');
    if (el.pdfParseStatus) { el.pdfParseStatus.classList.add('hidden'); el.pdfParseStatus.textContent = ''; }
    if (el.pdfFileInput) el.pdfFileInput.value = '';
    if (el.importTextarea) el.importTextarea.value = '';
    if (el.textMetaRaga) el.textMetaRaga.value = '';
    if (el.pdfMetaRaga) el.pdfMetaRaga.value = '';
    if (el.importDetectHint) el.importDetectHint.textContent = '';
    if (el.textImportPreview) el.textImportPreview.innerHTML = '<div class="import-preview-empty">Start typing or paste chords to see the parsed sheet here.</div>';
    if (el.importReplaceWrap) el.importReplaceWrap.classList.toggle('hidden', mode === 'home');
    el.importModal.classList.add('open');
    switchImportTab(initialTab);
  }

  function closeImportModal() {
    el.importModal.classList.remove('open');
    pendingPdfParsed = null;
  }

  function switchImportTab(tab) {
    importActiveTab = tab;
    el.importTabPdf.classList.toggle('active', tab === 'pdf');
    el.importTabText.classList.toggle('active', tab === 'text');
    el.importPanePdf.classList.toggle('hidden', tab !== 'pdf');
    el.importPaneText.classList.toggle('hidden', tab !== 'text');
    el.btnImportConfirm.textContent = importMode === 'home' ? 'Add to Portal & Open' : 'Import into Sheet';
  }

  function renderImportPreviewHtml(parsed) {
    return (parsed?.lines || []).map(l => {
      if (l.type === 'empty') return '<div class="pdf-prev-empty"></div>';
      if (l.type === 'section') return `<div class="pdf-prev-section">${esc(l.text)}</div>`;
      if (l.type === 'chords') {
        const seq = (l.chords || []).map(c => c.name).join('   ') + (l.repeat ? `   ${l.repeat}` : '');
        return `<div class="pdf-prev-chords-only">${esc(seq)}</div>`;
      }
      const chords = [...(l.chords || [])].sort((a, b) => a.pos - b.pos);
      let cLine = '';
      for (const c of chords) {
        const target = Math.max(cLine.length ? cLine.length + 1 : 0, c.pos || 0);
        cLine = cLine.padEnd(target, ' ') + c.name;
      }
      return `${cLine ? `<div class="pdf-prev-chord">${esc(cLine)}</div>` : ''}<div class="pdf-prev-lyric">${esc(l.text || '')}</div>`;
    }).join('');
  }

  function updateTextImportLivePreview() {
    if (!el.importTextarea) return;
    const val = el.importTextarea.value;
    if (!val.trim()) {
      if (el.importDetectHint) el.importDetectHint.textContent = '';
      if (el.textImportPreview) el.textImportPreview.innerHTML = '<div class="import-preview-empty">Start typing or paste chords to see the parsed sheet here.</div>';
      return;
    }
    const p = window.DotWavImporter.parseChordSheetText(val);
    const metaBits = [];
    if (p.key) metaBits.push(`Key: ${p.key}${p.keyMode === 'minor' ? 'm' : ''}`);
    if (p.timeSignature) metaBits.push(`Time: ${p.timeSignature}`);
    if (p.tempo) metaBits.push(`${p.tempo} BPM`);
    if (el.importDetectHint) {
      el.importDetectHint.textContent = `Detected: ${p.format} · ${p.stats.chordCount} chords · ${p.stats.chordOnlyCount} intro/chord lines · ${p.stats.sectionCount} sections${metaBits.length ? ' · ' + metaBits.join(' · ') : ''}`;
    }
    if (el.textImportPreview) {
      el.textImportPreview.innerHTML = renderImportPreviewHtml(p) || '<div class="import-preview-empty">No lines detected yet.</div>';
    }
  }

  async function handlePdfSelected(file) {
    if (!file) return;
    el.pdfParseStatus.className = 'pdf-status';
    el.pdfParseStatus.textContent = `Parsing "${file.name}"...`;
    el.pdfParseStatus.classList.remove('hidden');
    el.pdfPreviewBox.classList.add('hidden');

    try {
      const parsed = await window.DotWavImporter.parseUploadedFile(file);
      pendingPdfParsed = parsed;
      el.pdfMetaTitle.value = parsed.title || '';
      el.pdfMetaArtist.value = parsed.artist || '';
      const normPdf = normalizeKeyAndMode(parsed.key || 'C', 'C', parsed.keyMode || 'major');
      el.pdfMetaKey.value = normPdf.key;
      el.pdfMetaMode.value = normPdf.keyMode;
      el.pdfMetaTempo.value = parsed.tempo || 120;
      if (el.pdfMetaTimeSig) el.pdfMetaTimeSig.value = parsed.timeSignature || '';
      if (el.pdfMetaRaga) el.pdfMetaRaga.value = parsed.raga || '';

      const st = parsed.stats || {};
      el.pdfStatsBar.innerHTML = [
        `<span class="pdf-stat-pill">${esc(parsed.format || 'file')}</span>`,
        `<span class="pdf-stat-pill">${st.chordCount || 0} chords</span>`,
        `<span class="pdf-stat-pill">${st.sectionCount || 0} sections</span>`,
        `<span class="pdf-stat-pill">${st.chordOnlyCount || 0} intro/progression lines</span>`,
        `<span class="pdf-stat-pill">${st.lyricCount || 0} lyric lines</span>`
      ].join('');
      el.pdfLinesPreview.innerHTML = renderImportPreviewHtml(parsed);
      el.pdfPreviewBox.classList.remove('hidden');
      el.pdfParseStatus.className = 'pdf-status ok';
      el.pdfParseStatus.textContent = `Ready! Parsed "${parsed.title || file.name}" successfully.`;
    } catch (err) {
      pendingPdfParsed = null;
      el.pdfParseStatus.className = 'pdf-status error';
      el.pdfParseStatus.textContent = err.message || 'Could not parse file.';
    }
  }

  function confirmImport() {
    if (importActiveTab === 'pdf') {
      if (!pendingPdfParsed) { toast('Please upload a PDF file first', 'info'); return; }
      const title = el.pdfMetaTitle.value.trim() || pendingPdfParsed.title || 'Imported Song';
      const artist = el.pdfMetaArtist.value.trim();
      const normPdf = normalizeKeyAndMode(el.pdfMetaKey.value || 'C', 'C', el.pdfMetaMode.value || 'major');
      const key = normPdf.key;
      const keyMode = normPdf.keyMode;
      const tempo = parseInt(el.pdfMetaTempo.value, 10) || 120;
      const timeSignature = (el.pdfMetaTimeSig?.value || '').trim();
      const raga = (el.pdfMetaRaga?.value || '').trim();
      const pdfCapoConv = convertImportedCapoToConcert(pendingPdfParsed.lines, key, keyMode, pendingPdfParsed.capo || 0, !!pendingPdfParsed.key);

      if (importMode === 'home') {
        currentSongId = null;
        song = { title, artist, key: pdfCapoConv.key, keyMode, tempo, timeSignature, raga, capo: 0, transposeAmount: 0, preferSharps: false, lines: pdfCapoConv.lines };
        undoStack = []; redoStack = []; updateUndoButtons();
        syncMetaInputs();
        closeImportModal();
        showScreen('editor');
        renderEditor();
        save();
        syncToCloud();
        setCleanSnapshot('Saved to Cloud');
        toast(pdfCapoConv.converted ? `"${title}" imported (Capo ${pendingPdfParsed.capo} → concert ${pdfCapoConv.key})` : `"${title}" added to portal!`, 'success');
      } else {
        pushUndo();
        if (el.importReplace.checked) {
          song.lines = pdfCapoConv.lines;
          if (!song.title) song.title = title;
          if (!song.artist && artist) song.artist = artist;
          song.key = pdfCapoConv.key; song.keyMode = keyMode; song.tempo = tempo;
          if (pdfCapoConv.converted) song.capo = 0;
          if (timeSignature) song.timeSignature = timeSignature;
          if (raga) song.raga = raga;
        } else {
          if (song.lines.length) song.lines.push({ type: 'empty', text: '', chords: [] });
          song.lines.push(...pdfCapoConv.lines);
        }
        syncMetaInputs();
        closeImportModal();
        renderEditor();
        if (activeTab === 'raw') el.rawTextarea.value = serializeSongToText(song);
        save();
        toast('File imported into sheet!', 'success');
      }
      return;
    }

    // Text paste tab
    const raw = el.importTextarea.value;
    if (!raw.trim()) { toast('Paste chords or lyrics first', 'info'); return; }
    const parsed = window.DotWavImporter.parseChordSheetText(raw);
    const textRaga = (el.textMetaRaga?.value || '').trim();
    const normTxt = normalizeKeyAndMode(parsed.key || 'C', 'C', parsed.keyMode || 'major');
    const txtCapoConv = convertImportedCapoToConcert(parsed.lines, normTxt.key, normTxt.keyMode, parsed.capo || 0, !!parsed.key);

    if (importMode === 'home') {
      currentSongId = null;
      song = {
        title: parsed.title || 'Untitled Song',
        artist: parsed.artist || '',
        key: txtCapoConv.key,
        keyMode: normTxt.keyMode,
        tempo: parsed.tempo || 120,
        timeSignature: parsed.timeSignature || '',
        raga: textRaga || parsed.raga || '',
        capo: 0,
        transposeAmount: 0,
        preferSharps: false,
        lines: txtCapoConv.lines
      };
      undoStack = []; redoStack = []; updateUndoButtons();
      syncMetaInputs();
      closeImportModal();
      showScreen('editor');
      renderEditor();
      save();
      syncToCloud();
      setCleanSnapshot('Saved to Cloud');
      toast(txtCapoConv.converted ? `"${song.title}" imported (Capo ${parsed.capo} → concert ${txtCapoConv.key})` : `"${song.title}" imported!`, 'success');
    } else {
      pushUndo();
      if (el.importReplace.checked) {
        song.lines = txtCapoConv.lines;
        if (parsed.title && !song.title) song.title = parsed.title;
        if (parsed.artist && !song.artist) song.artist = parsed.artist;
        if (parsed.key || txtCapoConv.converted) song.key = txtCapoConv.key;
        if (parsed.keyMode) song.keyMode = normTxt.keyMode;
        if (parsed.tempo) song.tempo = parsed.tempo;
        if (parsed.timeSignature) song.timeSignature = parsed.timeSignature;
        if (txtCapoConv.converted) song.capo = 0;
        if (textRaga || parsed.raga) song.raga = textRaga || parsed.raga;
      } else {
        if (song.lines.length) song.lines.push({ type: 'empty', text: '', chords: [] });
        song.lines.push(...txtCapoConv.lines);
      }
      syncMetaInputs();
      closeImportModal();
      renderEditor();
      if (activeTab === 'raw') el.rawTextarea.value = serializeSongToText(song);
      save();
      toast(`Imported ${parsed.lines.length} lines (${parsed.format})!`, 'success');
    }
  }

  // ═══════════════════════════════════════════════════════
  // TABS, METADATA SYNC & ROUTING
  // ═══════════════════════════════════════════════════════
  let previewTwoCol = false;
  function switchTab(tabId) {
    // If leaving raw tab, parse edits back into song.lines
    if (activeTab === 'raw' && tabId !== 'raw' && window.DotWavImporter) {
      const parsed = window.DotWavImporter.parseChordSheetText(el.rawTextarea.value);
      if (rawTextDirty) {
        pushUndo();
        song.lines = parsed.lines;
        rawTextDirty = false;
        save();
      }
    }
    if (tabId === 'split' && window.innerWidth < 1024) tabId = 'edit';
    // Everyone can read a sheet; only admins get the editing views
    pendingEditTab = null;
    if (tabId !== 'preview' && !isAdminUser()) { pendingEditTab = tabId; tabId = 'preview'; }
    activeTab = tabId;
    const isSplit = tabId === 'split';
    el.appMain?.classList.toggle('split-mode', isSplit);
    el.editorPanel.classList.toggle('hidden', tabId !== 'edit' && !isSplit);
    el.rawPanel.classList.toggle('hidden', tabId !== 'raw');
    el.previewPanel.classList.toggle('hidden', tabId !== 'preview' && !isSplit);
    el.tabEdit.classList.toggle('active', tabId === 'edit');
    el.tabSplit?.classList.toggle('active', isSplit);
    el.tabRaw.classList.toggle('active', tabId === 'raw');
    el.tabPreview.classList.toggle('active', tabId === 'preview');
    if (tabId === 'edit' || isSplit) renderEditor();
    if (tabId === 'raw') el.rawTextarea.value = serializeSongToText(song);
    if (tabId === 'preview' || isSplit) {
      if (tabId === 'preview' && window.innerWidth >= 1280) previewTwoCol = true;
      if (isSplit) previewTwoCol = false;
      el.previewContent.classList.toggle('two-col', previewTwoCol);
      syncPreviewColButtons();
      renderPreview();
    }
    save();
  }

  function syncMetaInputs() {
    const normSync = normalizeKeyAndMode(song.key || 'C', 'C', song.keyMode || 'major');
    const k = normSync.key;
    const km = song.keyMode || normSync.keyMode || 'major';
    const t = song.tempo || 120;
    const ts = song.timeSignature || '';
    const c = song.capo || 0;
    const rg = song.raga || '';
    if (el.title) el.title.value = song.title || '';
    if (el.artist) el.artist.value = song.artist || '';
    if (el.key) el.key.value = k;
    if (el.keyMode) el.keyMode.value = km;
    if (el.tempo) el.tempo.value = t;
    if (el.timeSig) el.timeSig.value = ts;
    if (el.capo) el.capo.value = c;
    if (el.raga) el.raga.value = rg;
    if (el.quickTitle) el.quickTitle.value = song.title || '';
    if (el.quickArtist) el.quickArtist.value = song.artist || '';
    if (el.quickKey) el.quickKey.value = k;
    if (el.quickMode) el.quickMode.value = km;
    if (el.quickTempo) el.quickTempo.value = t;
    if (el.quickTimeSig) el.quickTimeSig.value = ts;
    if (el.quickCapo) el.quickCapo.value = c;
    if (el.quickRaga) el.quickRaga.value = rg;
    syncChordPrefControls();
  }

  function toggleSidebar() {
    sidebarOpen = !sidebarOpen;
    el.sidebar.classList.toggle('collapsed', !sidebarOpen);
    if (window.innerWidth <= 960) el.sidebarOverlay?.classList.toggle('active', sidebarOpen);
  }
  function closeSidebar() {
    if (window.innerWidth <= 960) {
      sidebarOpen = false;
      el.sidebar.classList.add('collapsed');
      el.sidebarOverlay?.classList.remove('active');
    }
  }

  // Every page has its own URL, so refresh and the phone's back button land in the right place:
  //   (none) = Songs · #setlists, #guitar… = tabs · #editor/<song> · #setlist/<id> · #perform/<id>/<index>
  const HOME_TABS = ['songs', 'setlists', 'guitar', 'piano', 'violin', 'metronome'];
  let routeToken = 0; // bumped on every navigation so a slow page restore can't override a newer one
  let skipLeaveGuard = false;

  function buildRoute() {
    if (currentScreen === 'editor') return currentSongId ? `#editor/${encodeURIComponent(currentSongId)}` : '#editor';
    if (currentScreen === 'setlist') return currentSetlistId ? `#setlist/${encodeURIComponent(currentSetlistId)}` : '#setlists';
    if (currentScreen === 'performance') return `#perform/${encodeURIComponent(currentSetlistId || '')}/${perfSongIdx}`;
    return activeHomeTab === 'songs' ? '' : `#${activeHomeTab}`;
  }

  function commitRoute(replace = false) {
    const route = buildRoute();
    if (route === window.location.hash) return;
    const url = window.location.pathname + window.location.search + route;
    if (replace) history.replaceState(history.state, '', url);
    else history.pushState({ from: window.location.hash }, '', url);
  }

  // In-app back buttons: step back through real history, or go to the parent page if there is none
  function navBack(fallbackRoute) {
    if (typeof history.state?.from === 'string') {
      skipLeaveGuard = true;
      history.back();
      return;
    }
    applyRoute(fallbackRoute);
    commitRoute(true);
  }

  function applyRoute(hash, boot = false) {
    const [name, id, idx] = (hash || '').replace(/^#\/?/, '').split('/').map(part => {
      try { return decodeURIComponent(part); } catch (_) { return part; }
    });
    if (name === 'editor') { restoreEditor(id, boot); return; }
    if ((name === 'setlist' || name === 'perform') && id) {
      if (boot) switchHomeTab('setlists', false);
      restoreSetlist(id, name === 'perform' ? (parseInt(idx, 10) || 0) : -1);
      return;
    }
    const tab = HOME_TABS.includes(name) ? name : (['setlist', 'perform', 'performance'].includes(name) ? 'setlists' : 'songs');
    if (boot || tab !== activeHomeTab) switchHomeTab(tab, false);
    showScreen('home', false);
  }

  async function restoreEditor(id, boot) {
    if (boot) switchHomeTab('songs', false);
    const sameSong = (id || null) === currentSongId || (!id && !!currentSongId);
    // Unsaved drafts and never-uploaded sheets live only on this device: reopen them as they were
    if (sameSong && (!boot || restoredDirty || !currentSongId)) {
      showScreen('editor', false);
      switchTab(activeTab);
      if (boot && restoredDirty) { lastSavedSnapshot = 'restored-draft'; updateDirtyState(); persistLocal(); }
      commitRoute(true);
      return;
    }
    const songId = id || currentSongId;
    const tab = boot ? activeTab : null;
    showScreen('editor', false);
    const token = routeToken;
    let data = allSongs.find(s => s.id === songId);
    if ((!data || !Array.isArray(data.lines)) && db) {
      try { const d = await db.collection('songs').doc(songId).get(); if (d.exists) data = { id: songId, ...d.data() }; } catch (_) {}
    }
    if (token !== routeToken) return;
    if (!data) {
      toast('Could not reopen that song', 'error');
      showScreen('home', false);
      commitRoute(true);
      return;
    }
    await loadSong(songId, data, false);
    if (tab && tab !== activeTab) switchTab(tab);
    commitRoute(true);
  }

  async function restoreSetlist(id, perfIdx) {
    if (currentSetlistId === id && currentSetlist) {
      if (perfIdx < 0) { updateSetlistDateUI(); renderSetlistSongs(); showScreen('setlist', false); }
    } else {
      let data = allSetlists.find(s => s.id === id);
      if (!data) {
        currentSetlistId = null;
        currentSetlist = null;
        el.setlistTitleDisplay.textContent = 'Loading…';
        if (el.setlistProgressText) el.setlistProgressText.textContent = '';
        if (el.setlistGigStrip) el.setlistGigStrip.innerHTML = '';
        el.setlistSongList.innerHTML = '<div class="empty-illus"><span>Loading setlist…</span></div>';
        showScreen('setlist', false);
        const token = routeToken;
        if (db) {
          try { const d = await db.collection('setlists').doc(id).get(); if (d.exists) data = d.data(); } catch (_) {}
        }
        if (token !== routeToken) return;
      }
      if (!data) {
        toast('Could not reopen that setlist', 'error');
        switchHomeTab('setlists', false);
        showScreen('home', false);
        commitRoute(true);
        return;
      }
      loadSetlist(id, data, false);
    }
    if (perfIdx >= 0) {
      const count = (currentSetlist.songs || []).length;
      if (count) startPerformance(Math.min(perfIdx, count - 1), false);
      else showScreen('setlist', false);
      commitRoute(true);
    }
  }

  function showScreen(screen, pushState = true) {
    const sameScreen = screen === currentScreen;
    routeToken++;
    if (currentScreen === 'home' && !sameScreen && el.homeMain) homeScrollPos = el.homeMain.scrollTop;
    currentScreen = screen;
    el.homeScreen.classList.toggle('hidden', screen !== 'home');
    el.editorScreen.classList.toggle('hidden', screen !== 'editor');
    el.setlistScreen.classList.toggle('hidden', screen !== 'setlist');
    el.performanceScreen.classList.toggle('hidden', screen !== 'performance');

    const footer = document.getElementById('app-footer');
    if (footer) footer.classList.toggle('hidden', screen === 'performance');
    if (el.saveStatus) el.saveStatus.classList.toggle('hidden', screen !== 'editor');

    if (screen !== 'performance') { stopMetronome(); stopAutoScroll(); }
    if (db) { subscribeSongs(); subscribeSetlists(); }
    if (screen === 'home') {
      if (el.homeMain) setTimeout(() => { el.homeMain.scrollTop = homeScrollPos; }, 0);
    }
    if (pushState) commitRoute(sameScreen);
  }

  // Keep stage controls clear of the phone's own navigation bar, whatever the browser reports
  function syncViewport() {
    const root = document.documentElement;
    const vv = window.visualViewport;
    if (!vv || Math.abs(vv.scale - 1) < 0.01) {
      root.style.setProperty('--app-h', `${Math.round(vv ? vv.height : window.innerHeight)}px`);
    }
    // Some Android versions draw the app under the system bar but report a zero safe area
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;width:0;height:env(safe-area-inset-bottom,0px)';
    document.body.appendChild(probe);
    const inset = probe.offsetHeight;
    probe.remove();
    const underSystemBar = /Android/i.test(navigator.userAgent) && !document.fullscreenElement
      && inset === 0 && window.innerHeight > window.innerWidth && window.screen.height - window.innerHeight < 8;
    root.style.setProperty('--nav-overlap', underSystemBar ? '48px' : '0px');
  }

  function newSheet() {
    if (!requireAdmin('add songs')) return;
    currentSongId = null;
    song = { title: '', artist: '', key: 'C', keyMode: 'major', tempo: 120, timeSignature: '', capo: 0, raga: '', transposeAmount: 0, preferSharps: false, lines: [] };
    undoStack = []; redoStack = []; updateUndoButtons();
    selectedLines.clear();
    syncMetaInputs();
    updateTransposeDisplay();
    switchTab('edit');
    setCleanSnapshot('New sheet');
    showScreen('editor');
    toast('New chord sheet ready', 'success');
  }

  // ═══════════════════════════════════════════════════════
  // UNSAVED CHANGES GUARD
  // ═══════════════════════════════════════════════════════
  function getSongSnapshot() {
    return JSON.stringify({
      title: song.title || '',
      artist: song.artist || '',
      key: song.key || 'C',
      keyMode: song.keyMode || 'major',
      tempo: parseInt(song.tempo, 10) || 120,
      timeSignature: (song.timeSignature || '').trim(),
      capo: parseInt(song.capo, 10) || 0,
      raga: (song.raga || '').trim(),
      ragaAroh: (song.ragaAroh || '').trim(),
      ragaAvaroh: (song.ragaAvaroh || '').trim(),
      lines: song.lines || []
    });
  }

  function updateDirtyState() {
    isDirty = rawTextDirty || (lastSavedSnapshot !== '' && getSongSnapshot() !== lastSavedSnapshot);
    el.btnSaveNow?.classList.toggle('has-unsaved', isDirty);
    if (el.saveStatus && currentScreen === 'editor') {
      if (isDirty) el.saveStatus.textContent = 'Unsaved changes';
      else if (el.saveStatus.textContent === 'Unsaved changes') {
        el.saveStatus.textContent = currentSongId ? 'Saved to Cloud' : 'Saved';
      }
    }
  }

  function markDirty() {
    updateDirtyState();
  }

  function setCleanSnapshot(statusText) {
    rawTextDirty = false;
    lastSavedSnapshot = getSongSnapshot();
    isDirty = false;
    persistLocal();
    el.btnSaveNow?.classList.remove('has-unsaved');
    if (el.saveStatus && statusText) el.saveStatus.textContent = statusText;
  }

  function guardUnsavedExit(proceedFn) {
    if (currentScreen === 'editor' && isAdminUser() && (isDirty || rawTextDirty)) {
      pendingLeaveAction = proceedFn;
      el.unsavedModal?.classList.add('open');
      return;
    }
    proceedFn();
  }

  function closeUnsavedModal() {
    el.unsavedModal?.classList.remove('open');
    pendingLeaveAction = null;
  }

  function flushRawEditorIfNeeded() {
    if (activeTab === 'raw' && rawTextDirty && window.DotWavImporter && el.rawTextarea) {
      const parsed = window.DotWavImporter.parseChordSheetText(el.rawTextarea.value);
      pushUndo();
      song.lines = parsed.lines;
      rawTextDirty = false;
    }
  }

  async function explicitSave(showToast = true) {
    flushRawEditorIfNeeded();
    save();
    const synced = await syncToCloud();
    setCleanSnapshot(synced ? 'Saved to Cloud' : (hasContent() ? 'Saved Locally' : 'Saved'));
    if (showToast) toast(synced ? 'Saved to Cloud!' : 'Saved locally!', 'success');
    return true;
  }

  // ═══════════════════════════════════════════════════════
  // SAVED ARTISTS AUTOCOMPLETE (Dropdown + Tab Completion)
  // ═══════════════════════════════════════════════════════
  function getSavedArtists() {
    const counts = new Map();
    const addName = (raw) => {
      const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
      if (!cleaned || cleaned.length < 2) return;
      const key = cleaned.toLowerCase();
      const prev = counts.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        counts.set(key, { name: cleaned, count: 1 });
      }
    };
    (allSongs || []).forEach(s => {
      const a = (s.artist || '').trim();
      if (!a) return;
      addName(a);
      if (/[,;]|\s+(?:feat\.?|ft\.?)\s+/i.test(a)) {
        a.split(/[,;]|\s+(?:feat\.?|ft\.?)\s+/i).forEach(part => addName(part));
      }
    });
    return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }

  function attachArtistAutocomplete(inputEl, onPick) {
    if (!inputEl || inputEl.dataset.artistAcAttached === '1') return;
    inputEl.dataset.artistAcAttached = '1';
    inputEl.setAttribute('autocomplete', 'off');

    const wrap = document.createElement('div');
    wrap.className = 'artist-suggest-wrap' + (inputEl.id === 'quick-artist' ? ' for-quick-artist' : '');
    inputEl.parentNode.insertBefore(wrap, inputEl);
    wrap.appendChild(inputEl);

    const menu = document.createElement('div');
    menu.className = 'artist-suggest-menu hidden';
    menu.setAttribute('role', 'listbox');
    wrap.appendChild(menu);

    let matches = [];
    let activeIdx = 0;
    let isOpen = false;

    const closeMenu = () => {
      isOpen = false;
      menu.classList.add('hidden');
      menu.innerHTML = '';
    };

    const pickItem = (val) => {
      inputEl.value = val;
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      if (typeof onPick === 'function') onPick(val);
      closeMenu();
    };

    const paintMenu = () => {
      if (!matches.length) { closeMenu(); return; }
      isOpen = true;
      menu.classList.remove('hidden');
      menu.innerHTML = matches.map((m, idx) => `
        <button type="button" class="artist-suggest-item ${idx === activeIdx ? 'active' : ''}" data-idx="${idx}" role="option" aria-selected="${idx === activeIdx}">
          <span class="artist-suggest-name">${esc(m.name)}</span>
          <span class="artist-suggest-meta">
            ${m.count > 1 ? `<span class="artist-suggest-count">${m.count}</span>` : ''}
            <kbd class="artist-tab-hint">Tab</kbd>
          </span>
        </button>`).join('');
    };

    const refresh = () => {
      const q = (inputEl.value || '').trim().toLowerCase();
      const all = getSavedArtists();
      if (!all.length) { closeMenu(); return; }
      let ranked;
      if (!q) {
        ranked = all.slice(0, 7);
      } else {
        const exactMatch = all.length === 1 && all[0].name.toLowerCase() === q;
        if (exactMatch) { closeMenu(); return; }
        const prefix = all.filter(a => a.name.toLowerCase().startsWith(q) && a.name.toLowerCase() !== q);
        const partial = all.filter(a => !a.name.toLowerCase().startsWith(q) && a.name.toLowerCase().includes(q));
        ranked = [...prefix, ...partial].slice(0, 7);
      }
      matches = ranked;
      activeIdx = 0;
      paintMenu();
    };

    inputEl.addEventListener('focus', refresh);
    inputEl.addEventListener('input', refresh);
    inputEl.addEventListener('keydown', e => {
      if (!isOpen || !matches.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % matches.length;
        paintMenu();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + matches.length) % matches.length;
        paintMenu();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        pickItem(matches[activeIdx].name);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        pickItem(matches[activeIdx].name);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu();
      }
    });
    menu.addEventListener('mousedown', e => {
      const btn = e.target.closest('.artist-suggest-item');
      if (!btn) return;
      e.preventDefault();
      const item = matches[parseInt(btn.dataset.idx, 10)];
      if (item) pickItem(item.name);
    });
    inputEl.addEventListener('blur', () => {
      setTimeout(() => {
        if (!wrap.contains(document.activeElement)) closeMenu();
      }, 120);
    });
  }

  // ═══════════════════════════════════════════════════════
  // ADMIN AUTH LOCK (Protects Delete Actions)
  // ═══════════════════════════════════════════════════════
  function isOwnerUser() {
    const email = (currentUser?.email || '').toLowerCase();
    return OWNER_ADMIN_EMAILS.includes(email);
  }

  function isAdminUser() {
    if (!currentUser) return false;
    if (isOwnerUser()) return true;
    const email = (currentUser.email || '').toLowerCase();
    return approvedAdmins.has(email);
  }

  function detachAdminListeners() {
    if (adminsUnsub) { adminsUnsub(); adminsUnsub = null; }
    if (adminReqUnsub) { adminReqUnsub(); adminReqUnsub = null; }
    approvedAdmins = new Set();
    pendingAdminRequests = [];
    myRequestStatus = '';
  }

  function attachAdminListeners(user) {
    detachAdminListeners();
    if (!user || !db) { updateAdminAuthUI(); return; }
    const email = (user.email || '').toLowerCase();

    adminsUnsub = db.collection('admins').onSnapshot(snap => {
      const next = new Set();
      snap.forEach(doc => next.add(doc.id.toLowerCase()));
      approvedAdmins = next;
      updateAdminAuthUI();
    }, () => {});

    if (OWNER_ADMIN_EMAILS.includes(email)) {
      adminReqUnsub = db.collection('adminRequests').onSnapshot(snap => {
        const list = [];
        snap.forEach(doc => list.push({ id: doc.id, ...doc.data() }));
        pendingAdminRequests = list;
        updateAdminAuthUI();
      }, () => {});
    } else if (email) {
      db.collection('adminRequests').doc(email).get().then(doc => {
        if (doc.exists) { myRequestStatus = 'pending'; updateAdminAuthUI(); }
      }).catch(() => {});
    }
  }

  function renderOwnerPanel() {
    if (!isOwnerUser()) return;
    if (el.adminRequestsList) {
      if (!pendingAdminRequests.length) {
        el.adminRequestsList.innerHTML = '<p class="aop-empty">No pending requests.</p>';
      } else {
        el.adminRequestsList.innerHTML = pendingAdminRequests.map(r => `
          <div class="aop-item">
            <div class="aop-item-info">
              <strong>${esc(r.displayName || r.email || r.id)}</strong>
              <span>${esc(r.email || r.id)}</span>
            </div>
            <div class="aop-item-actions">
              <button type="button" class="btn btn-primary btn-sm" data-approve-email="${esc(r.email || r.id)}">Approve</button>
              <button type="button" class="btn btn-ghost btn-sm" data-deny-email="${esc(r.email || r.id)}">Deny</button>
            </div>
          </div>`).join('');
        el.adminRequestsList.querySelectorAll('[data-approve-email]').forEach(btn => {
          btn.addEventListener('click', () => approveAdminEmail(btn.dataset.approveEmail));
        });
        el.adminRequestsList.querySelectorAll('[data-deny-email]').forEach(btn => {
          btn.addEventListener('click', () => denyAdminRequest(btn.dataset.denyEmail));
        });
      }
    }

    if (el.adminApprovedList) {
      const others = Array.from(approvedAdmins).filter(e => !OWNER_ADMIN_EMAILS.includes(e)).sort();
      const ownerRows = OWNER_ADMIN_EMAILS.map(e => `<div class="aop-item"><div class="aop-item-info"><strong>${esc(e)}</strong><span>Owner (permanent)</span></div></div>`).join('');
      const otherRows = others.map(e => `
        <div class="aop-item">
          <div class="aop-item-info"><strong>${esc(e)}</strong><span>Approved admin</span></div>
          <button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" data-revoke-email="${esc(e)}">Revoke</button>
        </div>`).join('');
      el.adminApprovedList.innerHTML = ownerRows + otherRows;
      el.adminApprovedList.querySelectorAll('[data-revoke-email]').forEach(btn => {
        btn.addEventListener('click', () => revokeAdminEmail(btn.dataset.revokeEmail));
      });
    }
  }

  async function approveAdminEmail(rawEmail) {
    const email = (rawEmail || '').trim().toLowerCase();
    if (!email || !db || !isOwnerUser()) return;
    try {
      await db.collection('admins').doc(email).set({
        email,
        approvedBy: OWNER_ADMIN_EMAIL,
        approvedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      await db.collection('adminRequests').doc(email).delete().catch(() => {});
      toast(`Approved ${email}`, 'success');
    } catch (_) {
      toast('Could not approve email', 'error');
    }
  }

  async function denyAdminRequest(rawEmail) {
    const email = (rawEmail || '').trim().toLowerCase();
    if (!email || !db || !isOwnerUser()) return;
    try {
      await db.collection('adminRequests').doc(email).delete();
      toast(`Denied request from ${email}`, 'info');
    } catch (_) {
      toast('Could not deny request', 'error');
    }
  }

  async function revokeAdminEmail(rawEmail) {
    const email = (rawEmail || '').trim().toLowerCase();
    if (!email || !db || !isOwnerUser()) return;
    const ok = await showConfirm({
      title: 'Revoke Delete Access',
      subtitle: 'Admin permissions',
      messageHtml: `Remove delete access for <strong>${esc(email)}</strong>? They will no longer be able to delete songs or setlists.`,
      confirmText: 'Revoke Access',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await db.collection('admins').doc(email).delete();
      toast(`Revoked access for ${email}`, 'info');
    } catch (_) {
      toast('Could not revoke access', 'error');
    }
  }

  async function submitAdminAccessRequest() {
    if (!currentUser || !db) return;
    const email = (currentUser.email || '').toLowerCase();
    const displayName = currentUser.displayName || '';
    if (!email) return;
    if (el.btnRequestAdminAccess) el.btnRequestAdminAccess.disabled = true;
    try {
      await db.collection('adminRequests').doc(email).set({
        email,
        displayName,
        status: 'pending',
        requestedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      myRequestStatus = 'pending';
      updateAdminAuthUI();

      // Send email alert directly to Owner (aadityarakesh@gmail.com)
      try {
        await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(OWNER_ADMIN_EMAIL)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({
            _subject: 'DotWav Sheets — Admin Access Request',
            requester_email: email,
            requester_name: displayName || 'User',
            message: `${displayName ? displayName + ' (' + email + ')' : email} requested delete/admin access on DotWav Sheets. Sign in as ${OWNER_ADMIN_EMAIL} in Admin Access to approve or deny.`
          })
        });
        toast('Request sent! Owner has been notified by email.', 'success');
      } catch (_) {
        const mailto = `mailto:${OWNER_ADMIN_EMAIL}?subject=${encodeURIComponent('DotWav Sheets Admin Access Request')}&body=${encodeURIComponent(`Hi, please approve admin access for ${email} on DotWav Sheets.`)}`;
        if (el.adminRequestStatus) {
          el.adminRequestStatus.innerHTML = `Request saved! <a href="${mailto}">Email owner directly</a> if needed.`;
          el.adminRequestStatus.classList.remove('hidden');
        }
        toast('Request saved for owner approval', 'success');
      }
    } catch (_) {
      toast('Could not send request — please try again.', 'error');
    } finally {
      if (el.btnRequestAdminAccess) el.btnRequestAdminAccess.disabled = false;
    }
  }

  function updateAdminAuthUI() {
    const owner = isOwnerUser();
    const unlocked = isAdminUser();
    document.body.classList.toggle('admin-unlocked', unlocked);
    if (currentScreen === 'editor') {
      if (unlocked && pendingEditTab) switchTab(pendingEditTab);
      else if (!unlocked && activeTab !== 'preview') switchTab('preview');
    }

    [el.btnAdminAuth, el.btnAdminAuthMobile].forEach(btn => {
      if (!btn) return;
      btn.classList.toggle('unlocked', unlocked);
      btn.querySelector('.admin-icon-locked')?.classList.toggle('hidden', unlocked);
      btn.querySelector('.admin-icon-unlocked')?.classList.toggle('hidden', !unlocked);
      btn.title = unlocked
        ? `Admin unlocked (${currentUser?.email || 'signed in'}) — click to manage`
        : 'Editing locked — click to sign in';
    });
    if (el.btnAdminAuthLabel) {
      if (owner && pendingAdminRequests.length > 0) {
        el.btnAdminAuthLabel.textContent = `Admin (${pendingAdminRequests.length})`;
      } else {
        el.btnAdminAuthLabel.textContent = unlocked
          ? (owner ? 'Owner Admin' : (currentUser?.email ? currentUser.email.split('@')[0].slice(0, 14) : 'Admin'))
          : 'Admin Lock';
      }
    }

    const signedIn = !!currentUser;
    el.adminSignedOutView?.classList.toggle('hidden', signedIn);
    el.adminSignedInView?.classList.toggle('hidden', !signedIn);
    if (el.adminUserEmail) el.adminUserEmail.textContent = currentUser?.email || 'Signed in';
    if (el.adminStatusBadge) {
      el.adminStatusBadge.textContent = owner ? 'Owner · Full Admin' : (unlocked ? 'Approved Admin' : 'Awaiting approval');
      el.adminStatusBadge.classList.toggle('restricted', !unlocked);
    }
    el.adminAuthWarning?.classList.toggle('hidden', !signedIn || unlocked);
    el.adminRequestBox?.classList.toggle('hidden', !signedIn || unlocked);
    if (el.adminRequestStatus) {
      if (myRequestStatus === 'pending' && !unlocked) {
        el.adminRequestStatus.textContent = `Request pending approval from ${OWNER_ADMIN_EMAIL}.`;
        el.adminRequestStatus.classList.remove('hidden');
      } else {
        el.adminRequestStatus.classList.add('hidden');
      }
    }
    el.adminOwnerPanel?.classList.toggle('hidden', !owner);
    if (owner) renderOwnerPanel();
  }

  function setAdminError(msg) {
    if (!el.adminAuthError) return;
    if (!msg) {
      el.adminAuthError.textContent = '';
      el.adminAuthError.classList.add('hidden');
      return;
    }
    el.adminAuthError.textContent = msg;
    el.adminAuthError.classList.remove('hidden');
  }

  function formatAuthError(err) {
    const code = err?.code || '';
    if (code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Incorrect email or password.';
    }
    if (code === 'auth/too-many-requests') return 'Too many attempts. Please wait a moment and try again.';
    if (code === 'auth/invalid-email') return 'Please enter a valid email address.';
    if (code === 'auth/operation-not-allowed') return 'This sign-in option is currently unavailable.';
    if (code === 'auth/unauthorized-domain') return 'Sign-in is not allowed from this address.';
    if (code === 'auth/popup-closed-by-user') return '';
    if (code === 'auth/network-request-failed') return 'Network error — check your connection.';
    return 'Sign-in failed. Please check your credentials and try again.';
  }

  function openAdminAuthModal() {
    setAdminError('');
    updateAdminAuthUI();
    el.adminAuthModal?.classList.add('open');
  }

  function closeAdminAuthModal() {
    el.adminAuthModal?.classList.remove('open');
    setAdminError('');
  }

  function requireAdmin(actionLabel = 'delete') {
    if (isAdminUser()) return true;
    toast(`Sign in as Admin to ${actionLabel}`, 'info');
    openAdminAuthModal();
    return false;
  }

  // ═══════════════════════════════════════════════════════
  // PERSISTENCE (localStorage + Firestore)
  // ═══════════════════════════════════════════════════════
  function hasContent() {
    return !!(song.title?.trim() || song.artist?.trim() || (song.lines || []).some(l => l.type !== 'empty'));
  }

  function persistLocal() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ song, activeTab, sidebarOpen, currentSongId, dirty: isDirty })); } catch (_) {}
  }

  function save() {
    updateDirtyState();
    persistLocal();
    debouncedSync();
  }

  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (d) {
        song = { ...song, ...d.song };
        activeTab = d.activeTab || 'edit';
        sidebarOpen = d.sidebarOpen !== false;
        currentSongId = d.currentSongId || null;
        restoredDirty = !!d.dirty;
      }
    } catch (_) {}
    try {
      customRagams = JSON.parse(localStorage.getItem(CUSTOM_RAGAM_KEY) || '[]');
    } catch (_) { customRagams = []; }
  }

  async function syncToCloud() {
    if (!db || !hasContent() || !isAdminUser()) return false;
    if (el.saveStatus && !isDirty && !rawTextDirty) el.saveStatus.textContent = 'Syncing...';
    try {
      const payload = { ...song, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
      if (currentSongId) {
        await db.collection('songs').doc(currentSongId).set(payload, { merge: true });
      } else {
        const ref = await db.collection('songs').add(payload);
        currentSongId = ref.id;
        persistLocal();
        if (currentScreen === 'editor') commitRoute(true);
      }
      lastSyncedAt = Date.now();
      if (el.saveStatus && !isDirty && !rawTextDirty) el.saveStatus.textContent = 'Saved to Cloud';
      return true;
    } catch (e) {
      if (el.saveStatus && !isDirty && !rawTextDirty) el.saveStatus.textContent = 'Saved Locally';
      return false;
    }
  }
  const debouncedSync = debounce(syncToCloud, 3500);

  const SONGS_CACHE_KEY = 'dotwav-cache-songs-v1';
  const SETLISTS_CACHE_KEY = 'dotwav-cache-setlists-v1';
  let songsUnsub = null;
  let songsLoaded = false;
  let songsRenderedOnce = false;
  let songsCachedCompact = false;
  let lastSongsRenderSig = '';
  let setlistsUnsub = null;
  let setlistsRenderedOnce = false;
  let lastSetlistsRenderSig = '';

  function normalizeTimestampForCache(ts) {
    if (!ts) return null;
    if (typeof ts.seconds === 'number') return { seconds: ts.seconds };
    if (typeof ts.toMillis === 'function') return { seconds: Math.floor(ts.toMillis() / 1000) };
    if (typeof ts._seconds === 'number') return { seconds: ts._seconds };
    return null;
  }

  function serializeDocForCache(doc, compact = false) {
    if (!doc) return null;
    const out = {
      id: doc.id || '',
      title: doc.title || '',
      artist: doc.artist || '',
      key: doc.key || 'C',
      keyMode: doc.keyMode || 'major',
      tempo: doc.tempo || 120,
      timeSignature: doc.timeSignature || '',
      capo: parseInt(doc.capo, 10) || 0,
      raga: doc.raga || '',
      ragaAroh: doc.ragaAroh || '',
      ragaAvaroh: doc.ragaAvaroh || '',
      updatedAt: normalizeTimestampForCache(doc.updatedAt)
    };
    if (!compact && Array.isArray(doc.lines)) out.lines = doc.lines;
    return out;
  }

  function serializeSetlistForCache(sl) {
    if (!sl) return null;
    return {
      ...sl,
      updatedAt: normalizeTimestampForCache(sl.updatedAt)
    };
  }

  function computeSongSig(s) {
    if (!s) return '';
    const ts = normalizeTimestampForCache(s.updatedAt)?.seconds ?? '';
    return [
      s.id || '', ts, s.title || '', s.artist || '', s.key || '', s.keyMode || '',
      s.tempo || '', s.timeSignature || '', s.capo || 0, s.raga || '',
      s.ragaAroh || '', s.ragaAvaroh || '', Array.isArray(s.lines) ? s.lines.length : 'c'
    ].join('|');
  }

  function computeSongsSig(list) {
    return `${(list || []).length}::${(list || []).map(computeSongSig).join('||')}`;
  }

  function computeSetlistsSig(list) {
    return `${(list || []).length}::${(list || []).map(sl => {
      const ts = normalizeTimestampForCache(sl.updatedAt)?.seconds ?? '';
      return [sl.id || '', ts, sl.title || '', (sl.songs || []).length, sl.showDate || '', sl.callTime || '', sl.venue || ''].join('|');
    }).join('||')}`;
  }

  function persistSongsCache(list) {
    try {
      const full = (list || []).map(d => serializeDocForCache(d, false));
      localStorage.setItem(SONGS_CACHE_KEY, JSON.stringify({ compact: false, items: full }));
      songsCachedCompact = false;
    } catch (_) {
      try {
        const compact = (list || []).map(d => serializeDocForCache(d, true));
        localStorage.setItem(SONGS_CACHE_KEY, JSON.stringify({ compact: true, items: compact }));
        songsCachedCompact = true;
      } catch (__) {}
    }
  }

  function persistSetlistsCache(list) {
    try {
      const serialized = (list || []).map(serializeSetlistForCache);
      localStorage.setItem(SETLISTS_CACHE_KEY, JSON.stringify(serialized));
    } catch (_) {}
  }

  function hydrateCloudCaches() {
    try {
      const rawSongs = localStorage.getItem(SONGS_CACHE_KEY);
      if (rawSongs) {
        const parsed = JSON.parse(rawSongs);
        const items = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.items) ? parsed.items : []);
        if (items.length) {
          allSongs = items;
          songsLoaded = true;
          songsCachedCompact = !!(parsed && parsed.compact);
          lastSongsRenderSig = computeSongsSig(allSongs);
          renderSongGrid(allSongs);
          songsRenderedOnce = true;
        }
      }
    } catch (_) {}
    try {
      const rawSetlists = localStorage.getItem(SETLISTS_CACHE_KEY);
      if (rawSetlists) {
        const items = JSON.parse(rawSetlists);
        if (Array.isArray(items) && items.length) {
          allSetlists = items;
          lastSetlistsRenderSig = computeSetlistsSig(allSetlists);
          renderSetlistGrid(allSetlists);
          setlistsRenderedOnce = true;
        }
      }
    } catch (_) {}
    updateHomeCounts();
  }

  function subscribeSongs() {
    if (!db || songsUnsub) return;
    songsUnsub = db.collection('songs').orderBy('updatedAt', 'desc').onSnapshot(snap => {
      const prevPerfSong = (currentScreen === 'performance' && currentSetlist) ? getActivePerfSongData() : null;
      const prevPerfSig = prevPerfSong ? computeSongSig(prevPerfSong) : '';
      const nextSongs = [];
      snap.forEach(doc => nextSongs.push({ id: doc.id, ...doc.data() }));
      const nextSig = computeSongsSig(nextSongs);
      const changed = !songsRenderedOnce || nextSig !== lastSongsRenderSig;
      const firstLoad = !songsLoaded;

      allSongs = nextSongs;
      songsLoaded = true;

      if (changed || songsCachedCompact) {
        persistSongsCache(allSongs);
      }
      if (changed) {
        lastSongsRenderSig = nextSig;
        songsRenderedOnce = true;
        renderSongGrid(allSongs);
        updateHomeCounts();
        if (currentSetlist && currentScreen === 'setlist' && !isDragging) {
          renderSetlistSongs();
        }
        if (currentSetlist && currentScreen === 'performance') {
          const nextPerfSong = getActivePerfSongData();
          const nextPerfSig = nextPerfSong ? computeSongSig(nextPerfSong) : '';
          if (firstLoad || nextPerfSig !== prevPerfSig) {
            renderPerformanceSong();
          }
        }
      }
    }, () => {});
  }

  function subscribeSetlists() {
    if (!db || setlistsUnsub) return;
    setlistsUnsub = db.collection('setlists').orderBy('updatedAt', 'desc').onSnapshot(snap => {
      const nextSetlists = [];
      snap.forEach(doc => nextSetlists.push({ id: doc.id, ...doc.data() }));
      const nextSig = computeSetlistsSig(nextSetlists);
      const changed = !setlistsRenderedOnce || nextSig !== lastSetlistsRenderSig;

      allSetlists = nextSetlists;
      if (changed) {
        lastSetlistsRenderSig = nextSig;
        setlistsRenderedOnce = true;
        persistSetlistsCache(allSetlists);
        renderSetlistGrid(allSetlists);
        updateHomeCounts();
      }
    }, () => {});
  }

  // ═══════════════════════════════════════════════════════
  // HOME PORTAL (6 Tabs: Songs, Setlists, Guitar, Piano, Violin, Metronome)
  // ═══════════════════════════════════════════════════════
  let violinSubtab = 'ragams';

  function switchHomeTab(tab, pushState = true) {
    activeHomeTab = tab;
    if (window.DotWavTheory && tab !== 'guitar') window.DotWavTheory.stopGuitarTuner();
    if (window.DotWavTheory && tab !== 'piano') window.DotWavTheory.detachVirtualPianoKeys();
    if (window.DotWavStudio) {
      if (tab !== 'metronome') window.DotWavStudio.stopStudioMetronome();
      if (tab !== 'guitar' && tab !== 'piano' && tab !== 'violin') window.DotWavStudio.stopAllTuners();
      if (tab !== 'violin') window.DotWavStudio.stopViolinDrone();
    }
    ['songs', 'setlists', 'guitar', 'piano', 'violin', 'metronome'].forEach(t => {
      document.querySelectorAll(`[data-tab="${t}"]`).forEach(btn => btn.classList.toggle('active', t === tab));
      const view = document.getElementById(`${t}-view`);
      if (view) view.classList.toggle('hidden', t !== tab);
    });
    el.homeScreen.setAttribute('data-active-tab', tab);

    const lbl = document.getElementById('btn-home-new-label');
    const title = document.getElementById('home-page-title');
    if (tab === 'songs') { title.textContent = 'Your Songs'; lbl.textContent = 'New Song'; el.homeSearch.placeholder = 'Search songs or artists...'; }
    else if (tab === 'setlists') { title.textContent = 'Setlists'; lbl.textContent = 'New Setlist'; el.homeSearch.placeholder = 'Search setlists...'; }
    else if (tab === 'guitar') { title.textContent = 'Guitar Hub'; lbl.textContent = 'New Song'; el.homeSearch.placeholder = 'Filter guitar chords (e.g. m7, sus)...'; }
    else if (tab === 'piano') { title.textContent = 'Piano Hub'; lbl.textContent = 'New Song'; el.homeSearch.placeholder = 'Filter piano chords (e.g. maj7, dim)...'; }
    else if (tab === 'violin') { title.textContent = 'Violin & Ragam'; lbl.textContent = 'Add Ragam'; el.homeSearch.placeholder = 'Search ragams or scales...'; }
    else if (tab === 'metronome') { title.textContent = 'Metronome & Tala'; lbl.textContent = 'New Song'; el.homeSearch.placeholder = 'Search songs...'; }

    const btnNew = document.getElementById('btn-home-new');
    if (btnNew) btnNew.classList.toggle('hidden', tab === 'guitar' || tab === 'piano' || tab === 'metronome');

    refreshActiveHomeTab();
    updateHomeCounts();
    if (pushState && currentScreen === 'home') commitRoute();
  }

  function refreshActiveHomeTab() {
    const q = el.homeSearch ? el.homeSearch.value : '';
    if (activeHomeTab === 'songs') renderSongGrid(allSongs);
    else if (activeHomeTab === 'setlists') renderSetlistGrid(allSetlists);
    else if (activeHomeTab === 'guitar' && window.DotWavTheory) window.DotWavTheory.mountGuitarHub(el.guitarHubRoot, q);
    else if (activeHomeTab === 'piano' && window.DotWavTheory) window.DotWavTheory.mountPianoHub(el.pianoHubRoot, q);
    else if (activeHomeTab === 'violin') {
      if (violinSubtab === 'tuner') window.DotWavStudio?.mountInstrumentTuner(el.violinProTuner, 'violin');
      else renderRagamList(q);
    }
    else if (activeHomeTab === 'metronome' && window.DotWavStudio) window.DotWavStudio.mountMetronomeHub(el.metronomeHubRoot);
  }

  // ═══════════════════════════════════════════════════════
  // GIG TIMERS, SOUNDCHECK COUNTDOWN & PUSH NOTIFICATIONS
  // ═══════════════════════════════════════════════════════
  const NOTIFY_LOG_KEY = 'dotwav-gig-notified-v1';

  function getGigDateTime(dateStr, timeStr) {
    if (!dateStr) return null;
    const t = timeStr && /^\d{1,2}:\d{2}$/.test(timeStr) ? timeStr : '00:00';
    const d = new Date(`${dateStr}T${t}:00`);
    return isNaN(d.getTime()) ? null : d;
  }

  function formatLiveCountdown(targetDate) {
    if (!targetDate) return '';
    const diffMs = targetDate.getTime() - Date.now();
    if (diffMs <= 0) {
      return diffMs > -3600000 * 3 ? 'Now / Started' : 'Passed';
    }
    const totalMins = Math.floor(diffMs / 60000);
    const days = Math.floor(totalMins / 1440);
    const hrs = Math.floor((totalMins % 1440) / 60);
    const mins = totalMins % 60;
    if (days > 0) return `in ${days}d ${hrs}h`;
    if (hrs > 0) return `in ${hrs}h ${mins}m`;
    if (mins > 0) return `in ${mins}m`;
    return 'in <1m';
  }

  function getNotifiedMap() {
    try { return JSON.parse(localStorage.getItem(NOTIFY_LOG_KEY) || '{}'); } catch (_) { return {}; }
  }
  function markNotified(key) {
    try {
      const m = getNotifiedMap();
      m[key] = Date.now();
      localStorage.setItem(NOTIFY_LOG_KEY, JSON.stringify(m));
    } catch (_) {}
  }

  async function requestNotificationPermission() {
    if (!('Notification' in window)) {
      toast('Browser push notifications are not supported here', 'info');
      return false;
    }
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') {
      toast('Notifications blocked in browser settings — using in-app alert', 'info');
      return false;
    }
    const res = await Notification.requestPermission();
    return res === 'granted';
  }

  function formatGigCallSheetText(sl) {
    const items = (sl.songs || []).filter(it => !isSetlistNote(it) && it.id);
    const lines = [
      `Gig Reminder: ${sl.title || 'Upcoming Show'}`,
      sl.showDate ? `Date: ${formatNiceDate(sl.showDate)}` : '',
      sl.callTime ? `Soundcheck / Call: ${formatTime12h(sl.callTime)}` : '',
      sl.showTime ? `Show Time: ${formatTime12h(sl.showTime)}` : '',
      [sl.venue, sl.location].filter(Boolean).join(', ') ? `Venue: ${[sl.venue, sl.location].filter(Boolean).join(', ')}` : '',
      `Songs: ${items.length}`,
      getSetlistMapsHref(sl) ? `Maps: ${getSetlistMapsHref(sl)}` : '',
      sl.gigNotes ? `Notes: ${sl.gigNotes}` : ''
    ].filter(Boolean);
    return lines.join('\n');
  }

  async function copyGigCallSheet(sl) {
    const txt = formatGigCallSheetText(sl);
    try {
      await navigator.clipboard.writeText(txt);
      toast('Band call sheet copied to clipboard!', 'success');
    } catch (_) {
      toast('Call sheet ready', 'info');
    }
  }

  async function sendGigNotification(sl, kind = 'soundcheck', isManual = false) {
    if (!sl) return;
    const isSc = kind === 'soundcheck' && sl.callTime;
    const label = isSc ? 'Soundcheck' : 'Show';
    const target = getGigDateTime(sl.showDate, isSc ? sl.callTime : sl.showTime);
    const when = target ? formatLiveCountdown(target) : (sl.showDate ? formatNiceDate(sl.showDate) : 'soon');
    const place = [sl.venue, sl.location].filter(Boolean).join(', ');
    const title = `${label} Reminder: ${sl.title || 'Gig'}`;
    const body = `${label} ${when}${place ? ' · ' + place : ''}`;

    const granted = await requestNotificationPermission();
    if (granted) {
      try {
        const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
        if (reg && reg.showNotification) {
          await reg.showNotification(title, {
            body,
            icon: './logo.png',
            badge: './logo.png',
            tag: `dotwav-gig-${sl.id || sl.title}-${kind}`
          });
        } else {
          new Notification(title, { body, icon: './logo.png' });
        }
        toast(isManual ? 'Push notification sent!' : title, 'success');
      } catch (_) {
        toast(`${title} — ${body}`, 'info');
      }
    } else {
      toast(`${title} — ${body}`, 'info');
    }
    if (isManual) copyGigCallSheet(sl);
  }

  function downloadGigIcs(sl) {
    if (!sl || !sl.showDate) { toast('Add a show date first', 'info'); return; }
    const startDt = getGigDateTime(sl.showDate, sl.callTime || sl.showTime || '18:00');
    if (!startDt) return;
    const endDt = new Date(startDt.getTime() + 2 * 3600000);
    const fmt = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const lead = parseInt(sl.notifyLeadMins, 10) || 30;
    const summary = `${sl.callTime ? 'Soundcheck: ' : ''}${sl.title || 'DotWav Gig'}`;
    const loc = [sl.venue, sl.location].filter(Boolean).join(', ');
    const desc = formatGigCallSheetText(sl).replace(/\n/g, '\\n');
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//DotWav Sheets//Gig Reminder//EN',
      'BEGIN:VEVENT',
      `UID:dotwav-${sl.id || Date.now()}@dotwavsheets`,
      `DTSTAMP:${fmt(new Date())}`,
      `DTSTART:${fmt(startDt)}`,
      `DTEND:${fmt(endDt)}`,
      `SUMMARY:${summary}`,
      loc ? `LOCATION:${loc}` : '',
      `DESCRIPTION:${desc}`,
      'BEGIN:VALARM',
      `TRIGGER:-PT${lead}M`,
      'ACTION:DISPLAY',
      `DESCRIPTION:${summary} starts in ${lead} minutes`,
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ].filter(Boolean).join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(sl.title || 'gig').replace(/[^a-zA-Z0-9-]+/g, '-').toLowerCase()}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    toast(`Calendar alarm (.ics) downloaded — reminds ${lead}m early`, 'success');
  }

  function checkAutoGigNotifications() {
    if (!allSetlists || !allSetlists.length) return;
    const notified = getNotifiedMap();
    const now = Date.now();
    allSetlists.forEach(sl => {
      if ((sl.notifyMode || 'auto') !== 'auto' || !sl.showDate) return;
      const leadMs = (parseInt(sl.notifyLeadMins, 10) || 30) * 60000;
      const targetTime = sl.callTime || sl.showTime;
      if (!targetTime) return;
      const dt = getGigDateTime(sl.showDate, targetTime);
      if (!dt) return;
      const diff = dt.getTime() - now;
      const kind = sl.callTime ? 'soundcheck' : 'show';
      const dedupKey = `${sl.id}-${sl.showDate}-${targetTime}-${leadMs}`;
      if (diff > 0 && diff <= leadMs && !notified[dedupKey]) {
        markNotified(dedupKey);
        sendGigNotification(sl, kind, false);
      }
    });
  }

  function getDaysUntilDate(dateStr) {
    if (!dateStr) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(dateStr + 'T00:00:00');
    if (isNaN(target.getTime())) return null;
    return Math.round((target - today) / 86400000);
  }

  function formatCountdownBadge(dateStr) {
    const days = getDaysUntilDate(dateStr);
    if (days === null) return { text: 'No date', cls: 'muted' };
    if (days < 0) return { text: `${Math.abs(days)}d ago`, cls: 'past' };
    if (days === 0) return { text: 'Today!', cls: 'today' };
    if (days === 1) return { text: 'Tomorrow', cls: 'soon' };
    return { text: `In ${days} days`, cls: days <= 7 ? 'soon' : 'upcoming' };
  }

  function formatNiceDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function updateBentoOverview() {
    if (el.bentoStatSongs) el.bentoStatSongs.textContent = allSongs.length;
    if (el.bentoStatSetlists) el.bentoStatSetlists.textContent = allSetlists.length;

    const keyCounts = {};
    const artistCounts = {};
    let bpmSum = 0, bpmCnt = 0, majCnt = 0, minCnt = 0;
    let slowCnt = 0, midCnt = 0, fastCnt = 0;
    allSongs.forEach(s => {
      const k = (s.key || 'C').trim();
      keyCounts[k] = (keyCounts[k] || 0) + 1;
      const b = parseInt(s.tempo, 10);
      if (b > 0) {
        bpmSum += b; bpmCnt++;
        if (b < 90) slowCnt++;
        else if (b <= 125) midCnt++;
        else fastCnt++;
      }
      if (s.keyMode === 'minor') minCnt++; else majCnt++;
      const a = (s.artist || '').trim();
      if (a) {
        a.split(/[,;]/).forEach(part => {
          const clean = part.trim();
          if (clean) artistCounts[clean] = (artistCounts[clean] || 0) + 1;
        });
      }
    });
    const keys = Object.keys(keyCounts);
    const artistEntries = Object.entries(artistCounts).sort((a, b) => b[1] - a[1]);
    if (el.bentoStatKeys) el.bentoStatKeys.textContent = keys.length;
    if (el.bentoStatBpm) el.bentoStatBpm.textContent = bpmCnt ? Math.round(bpmSum / bpmCnt) : '—';
    if (el.bentoStatArtists) el.bentoStatArtists.textContent = artistEntries.length;
    const totalMins = allSongs.length * 4;
    if (el.bentoStatRuntime) {
      el.bentoStatRuntime.textContent = totalMins >= 60 ? `~${Math.floor(totalMins / 60)}h ${totalMins % 60}m` : `~${totalMins}m`;
    }
    if (el.bentoTopArtist) {
      el.bentoTopArtist.textContent = artistEntries.length ? `Top: ${artistEntries[0][0]} (${artistEntries[0][1]})` : '';
    }

    const totalModes = majCnt + minCnt;
    const majPct = totalModes ? Math.round((majCnt / totalModes) * 100) : 50;
    const minPct = totalModes ? (100 - majPct) : 50;
    if (el.bentoMajBar) el.bentoMajBar.style.width = majPct + '%';
    if (el.bentoMajLbl) el.bentoMajLbl.textContent = `Major ${majPct}%`;
    if (el.bentoMinLbl) el.bentoMinLbl.textContent = `Minor ${minPct}%`;

    if (el.bentoTempoZones) {
      el.bentoTempoZones.innerHTML = bpmCnt
        ? `<span class="tz-chip slow">Slow &lt;90: <strong>${slowCnt}</strong></span><span class="tz-chip mid">Mid 90–125: <strong>${midCnt}</strong></span><span class="tz-chip fast">Upbeat 125+: <strong>${fastCnt}</strong></span>`
        : '';
    }

    // Setlist & Completed Gigs Analytics
    if (el.bentoAnalyticsSetlist) {
      const prevVal = el.bentoAnalyticsSetlist.value || '__all__';
      const isDoneSl = (s) => {
        const its = (s.songs || []).filter(it => it && !isSetlistNote(it) && it.id);
        return its.length > 0 && its.every(it => it.played);
      };
      const activeSetlists = allSetlists.filter(s => !isDoneSl(s));
      el.bentoSetlistProgress?.classList.toggle('hidden', activeSetlists.length === 0);
      const opts = [`<option value="__all__">Active Setlists (${activeSetlists.length})</option>`]
        .concat(activeSetlists.map(sl => `<option value="${esc(sl.id)}">${esc(sl.title || 'Untitled')}</option>`));
      el.bentoAnalyticsSetlist.innerHTML = opts.join('');
      const hasPrev = prevVal === '__all__' || activeSetlists.some(sl => sl.id === prevVal);
      el.bentoAnalyticsSetlist.value = hasPrev ? prevVal : '__all__';

      const selectedId = el.bentoAnalyticsSetlist.value;
      if (el.bentoGigsDone) {
        el.bentoGigsDone.textContent = selectedId === '__all__'
          ? `${activeSetlists.length} active \u00b7 View all \u2197`
          : 'Open setlist \u2197';
      }

      let scopePlayed = 0, scopeTotal = 0, stageMins = 0;
      let scopeRangeLabel = '';
      if (selectedId === '__all__') {
        activeSetlists.forEach(sl => {
          const its = (sl.songs || []).filter(it => it && !isSetlistNote(it) && it.id);
          scopeTotal += its.length;
          scopePlayed += its.filter(it => it.played).length;
          stageMins += getSetlistDurationInfo(sl, its.length).mins;
        });
      } else {
        const sl = activeSetlists.find(x => x.id === selectedId);
        const its = (sl?.songs || []).filter(it => it && !isSetlistNote(it) && it.id);
        scopeTotal = its.length;
        scopePlayed = its.filter(it => it.played).length;
        const dInfo = getSetlistDurationInfo(sl, its.length);
        stageMins = dInfo.mins;
        if (sl?.showTime && sl?.showEndTime) {
          scopeRangeLabel = `${formatTime12h(sl.showTime)} – ${formatTime12h(sl.showEndTime)}`;
        }
      }
      const cPct = scopeTotal ? Math.round((scopePlayed / scopeTotal) * 100) : 0;
      if (el.bentoCompletedBar) {
        el.bentoCompletedBar.style.width = cPct + '%';
        el.bentoCompletedBar.classList.toggle('done', scopeTotal > 0 && cPct === 100);
      }
      if (el.bentoStatRuntime && selectedId !== '__all__') {
        el.bentoStatRuntime.textContent = formatDurationMins(stageMins);
      }
      const stagePart = stageMins > 0 ? ` · Stage: ${formatDurationMins(stageMins)}${scopeRangeLabel ? ` (${scopeRangeLabel})` : ''}` : '';
      if (el.bentoCompletedSummary) {
        el.bentoCompletedSummary.textContent = scopeTotal === 0
          ? (stageMins > 0 ? `Scheduled stage time: ${formatDurationMins(stageMins)}${scopeRangeLabel ? ` (${scopeRangeLabel})` : ''}` : 'No songs added to setlists yet')
          : (cPct === 100 ? `Completed! ${scopePlayed} / ${scopeTotal} played${stagePart}` : `${scopePlayed} / ${scopeTotal} played · ${cPct}%${stagePart}`);
      }
    }

    if (el.bentoDonutChart) {
      const total = slowCnt + midCnt + fastCnt;
      const r = 36, circ = 2 * Math.PI * r;
      const segs = [
        { cnt: slowCnt, color: '#2dd4bf', label: 'Slow' },
        { cnt: midCnt,  color: '#ff5a26', label: 'Mid' },
        { cnt: fastCnt, color: '#f59e0b', label: 'Upbeat' }
      ];
      let offset = 0;
      const arcs = total > 0 ? segs.filter(s => s.cnt > 0).map(s => {
        const len = (s.cnt / total) * circ;
        const arc = `<circle cx="48" cy="48" r="${r}" fill="none" stroke="${s.color}" stroke-width="10" stroke-dasharray="${len.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" stroke-linecap="butt" />`;
        offset += len;
        return arc;
      }).join('') : `<circle cx="48" cy="48" r="${r}" fill="none" stroke="var(--border-strong)" stroke-width="10" />`;
      const avgTxt = bpmCnt ? Math.round(bpmSum / bpmCnt) : '—';
      el.bentoDonutChart.innerHTML = `
        <svg viewBox="0 0 96 96" class="bento-donut-svg" aria-hidden="true">
          <g transform="rotate(-90 48 48)">
            <circle cx="48" cy="48" r="${r}" fill="none" stroke="var(--bg-input)" stroke-width="10" />
            ${arcs}
          </g>
          <text x="48" y="46" text-anchor="middle" class="donut-center-num">${avgTxt}</text>
          <text x="48" y="59" text-anchor="middle" class="donut-center-lbl">AVG BPM</text>
        </svg>`;
    }

    if (el.bentoKeyBars) {
      const top = Object.entries(keyCounts).sort((a, b) => b[1] - a[1]).slice(0, 6);
      const maxC = top.length ? top[0][1] : 1;
      const activeKeyFilter = el.songsKeyFilter?.value || '';
      el.bentoKeyBars.innerHTML = top.length
        ? top.map(([k, cnt]) => `<button type="button" class="bento-bar-col ${activeKeyFilter === k ? 'active' : ''}" data-filter-key="${esc(k)}" title="Filter songs in ${esc(k)} (${cnt})"><em class="bento-bar-cnt">${cnt}</em><div class="bento-bar-track"><div class="bento-bar-fill" style="height:${Math.max(14, Math.round((cnt / maxC) * 100))}%"></div></div><span>${esc(k)}</span></button>`).join('')
        : '<span class="bento-bars-empty">Key distribution appears as you add songs</span>';
      el.bentoKeyBars.querySelectorAll('[data-filter-key]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (!el.songsKeyFilter) return;
          const k = btn.dataset.filterKey;
          el.songsKeyFilter.value = el.songsKeyFilter.value === k ? '' : k;
          renderSongGrid(allSongs);
          updateBentoOverview();
        });
      });
    }

    // Upcoming Show (nearest setlist with showDate >= today)
    const upcoming = allSetlists
      .map(sl => ({ sl, days: getDaysUntilDate(sl.showDate) }))
      .filter(x => x.days !== null && x.days >= 0)
      .sort((a, b) => a.days - b.days)[0];

    if (upcoming) {
      const { sl } = upcoming;
      const badge = formatCountdownBadge(sl.showDate);
      const items = (sl.songs || []).filter(it => it && !isSetlistNote(it) && it.id);
      const ready = items.filter(it => it.played).length;
      const pct = items.length ? Math.round((ready / items.length) * 100) : 0;
      if (el.bentoShowCountdown) el.bentoShowCountdown.textContent = badge.text;
      if (el.bentoShowTitle) el.bentoShowTitle.textContent = sl.title || 'Upcoming Show';
      const showTimeRange = [formatTime12h(sl.showTime), formatTime12h(sl.showEndTime)].filter(Boolean).join(' – ');
      const showWhen = [formatNiceDate(sl.showDate), showTimeRange].filter(Boolean).join(' · ');
      const showWhere = [sl.venue, sl.location].filter(Boolean).join(', ');
      if (el.bentoShowMeta) el.bentoShowMeta.textContent = [showWhen, showWhere, `${items.length} songs`].filter(Boolean).join(' · ');

      if (el.bentoShowTimers) {
        const scDt = getSoundcheckDateTime(sl);
        const shDt = sl.showTime ? getGigDateTime(sl.showDate, sl.showTime) : null;
        const durInfo = getSetlistDurationInfo(sl, items.length);
        const pills = [];
        if (scDt) pills.push(`<span class="upcoming-timer-pill sc">Soundcheck <strong data-sc-target="${scDt.getTime()}">${esc(formatClockCountdown(scDt))}</strong></span>`);
        if (shDt) pills.push(`<span class="upcoming-timer-pill">Show <strong data-sc-target="${shDt.getTime()}">${esc(formatClockCountdown(shDt))}</strong></span>`);
        pills.push(`<span class="upcoming-timer-pill dur">${esc(durInfo.text)}</span>`);
        el.bentoShowTimers.innerHTML = pills.join('');
        el.bentoShowTimers.classList.toggle('hidden', !pills.length);
      }

      el.bentoShowProgressWrap?.classList.remove('hidden');
      if (el.bentoShowPfill) el.bentoShowPfill.style.width = pct + '%';
      if (el.bentoShowReady) el.bentoShowReady.textContent = `${ready} / ${items.length} songs ready`;
      el.bentoShowOpen?.classList.remove('hidden');
      el.bentoShowNotify?.classList.remove('hidden');
      if (el.bentoUpcomingCard) {
        el.bentoUpcomingCard.classList.add('is-clickable');
        el.bentoUpcomingCard.onclick = (e) => {
          if (e.target.closest('button, a, select, .bento-setlist-progress')) return;
          loadSetlist(sl.id, sl);
        };
      }
      if (el.bentoShowOpen) el.bentoShowOpen.onclick = (e) => { e.stopPropagation(); loadSetlist(sl.id, sl); };
      if (el.bentoShowNotify) el.bentoShowNotify.onclick = (e) => { e.stopPropagation(); sendGigNotification(sl, sl.callTime ? 'soundcheck' : 'show', true); };
      if (el.bentoShowAction) {
        el.bentoShowAction.innerHTML = PLAY_SVG;
        el.bentoShowAction.classList.add('is-play');
        el.bentoUpcomingCard?.classList.remove('is-empty');
        el.bentoShowAction.title = 'Perform';
        el.bentoShowAction.setAttribute('aria-label', `Perform ${sl.title || 'setlist'}`);
        el.bentoShowAction.onclick = (e) => {
          e.stopPropagation();
          loadSetlist(sl.id, sl);
          const first = (sl.songs || []).findIndex(s => !isSetlistNote(s));
          if (first >= 0) startPerformance(first);
        };
      }
    } else {
      if (el.bentoShowCountdown) el.bentoShowCountdown.textContent = 'Unscheduled';
      if (el.bentoShowTitle) el.bentoShowTitle.textContent = 'No upcoming show';
      if (el.bentoShowMeta) el.bentoShowMeta.textContent = 'Add a show date on any setlist to track countdown & readiness';
      el.bentoShowTimers?.classList.add('hidden');
      el.bentoShowProgressWrap?.classList.add('hidden');
      el.bentoShowOpen?.classList.add('hidden');
      el.bentoShowNotify?.classList.add('hidden');
      if (el.bentoUpcomingCard) {
        el.bentoUpcomingCard.classList.add('is-clickable');
        el.bentoUpcomingCard.onclick = (e) => {
          if (e.target.closest('button, a, select, .bento-setlist-progress')) return;
          switchHomeTab('setlists');
        };
      }
      if (el.bentoShowAction) {
        el.bentoShowAction.textContent = 'Schedule Setlist';
        el.bentoShowAction.classList.remove('is-play');
        el.bentoUpcomingCard?.classList.add('is-empty');
        el.bentoShowAction.removeAttribute('title');
        el.bentoShowAction.removeAttribute('aria-label');
        el.bentoShowAction.onclick = (e) => { e.stopPropagation(); switchHomeTab('setlists'); };
      }
    }
  }

  function updateHomeCounts() {
    const cs = document.getElementById('nav-count-songs');
    const cl = document.getElementById('nav-count-setlists');
    const cv = document.getElementById('nav-count-violin');
    if (cs) cs.textContent = allSongs.length;
    if (cl) cl.textContent = allSetlists.length;
    if (cv) cv.textContent = RAGAM_DATA.length + customRagams.length;
    updateBentoOverview();

    const sub = document.getElementById('home-page-subtitle');
    if (!sub) return;
    if (activeHomeTab === 'songs') sub.textContent = `${allSongs.length} song${allSongs.length !== 1 ? 's' : ''} in library`;
    else if (activeHomeTab === 'setlists') sub.textContent = `${allSetlists.length} setlist${allSetlists.length !== 1 ? 's' : ''} ready for stage`;
    else if (activeHomeTab === 'guitar') sub.textContent = 'Chords, movable diagrams, 14 scales, fretboard, virtual guitar & chromatic tuner';
    else if (activeHomeTab === 'piano') sub.textContent = 'Chord diagrams, inversions, interactive keyboard & chromatic tuner';
    else if (activeHomeTab === 'violin') sub.textContent = `${RAGAM_DATA.length + customRagams.length} ragams, 5 violin tones, shruti drone & chromatic tuner`;
    else if (activeHomeTab === 'metronome') sub.textContent = 'Western meters, Indian talas, custom accent counts & studio .wav clicks';
  }

  function renderSongGrid(songs) {
    if (!el.songGrid) return;
    const q = (el.homeSearch?.value || '').toLowerCase().trim();
    const keyFilter = el.songsKeyFilter?.value || '';
    const sortBy = el.songsSort?.value || 'recent';

    const list = songs.filter(s => {
      if (!(s.title && s.title.trim()) && !(s.artist && s.artist.trim())) return false;
      if (q && !(s.title || '').toLowerCase().includes(q) && !(s.artist || '').toLowerCase().includes(q)) return false;
      if (keyFilter && (s.key || '').replace(/b/g, '') !== keyFilter && s.key !== keyFilter) return false;
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'title') return (a.title || '').localeCompare(b.title || '');
      if (sortBy === 'artist') return (a.artist || '').localeCompare(b.artist || '');
      if (sortBy === 'key') return (a.key || '').localeCompare(b.key || '');
      const ta = a.updatedAt?.seconds || 0;
      const tb = b.updatedAt?.seconds || 0;
      return tb - ta;
    });

    if (el.songsShowingCount) {
      el.songsShowingCount.textContent = list.length === songs.length ? `${list.length} total` : `Showing ${list.length} of ${songs.length}`;
    }

    el.songGrid.innerHTML = '';
    if (list.length === 0) {
      el.songGrid.innerHTML = `<div class="empty-illus"><svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg><span>${q || keyFilter ? 'No songs match your filter.' : '<strong>No songs yet</strong><br>Import a PDF or create a new chord sheet.'}</span></div>`;
      return;
    }

    list.forEach((s, idx) => {
      const row = document.createElement('div');
      row.className = 'song-row-item';
      const dateStr = s.updatedAt?.seconds ? new Date(s.updatedAt.seconds * 1000).toLocaleDateString() : '—';
      const keyClass = s.keyMode === 'minor' ? 'minor' : 'major';
      const keyLabel = formatDisplayNote(s.key || 'C') + (s.keyMode === 'minor' ? 'm' : '');
      const rawTs = (s.timeSignature || '').trim();
      const tsText = rawTs || '4/4';
      const tsCls = rawTs ? 'song-ts-badge' : 'song-ts-badge is-default';
      row.innerHTML = `
        <span class="songs-col-num">${String(idx + 1).padStart(2, '0')}</span>
        <span class="song-key-disc ${keyClass}" aria-hidden="true">${esc(keyLabel)}</span>
        <div class="song-row-info">
          <div class="song-row-title">${esc(s.title || 'Untitled')}</div>
          <div class="song-row-artist">${esc(s.artist || 'Unknown Artist')}</div>
        </div>
        <div class="song-row-key ${keyClass}">${esc(keyLabel)}</div>
        <div class="song-row-tempo hidden-mobile"><span class="song-bpm-val">${s.tempo || 120} <span class="song-bpm-unit">BPM</span></span><span class="${tsCls}">${esc(tsText)}</span></div>
        <div class="song-row-date hidden-mobile">${dateStr}</div>
        <button type="button" class="song-row-delete" title="Delete Song" aria-label="Delete ${esc(s.title || 'song')}">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>`;
      row.addEventListener('click', (e) => {
        if (e.target.closest('.song-row-delete')) { e.stopPropagation(); deleteSong(s.id, s.title); return; }
        loadSong(s.id);
      });
      el.songGrid.appendChild(row);
    });
  }

  async function deleteSong(id, title) {
    if (!requireAdmin('delete songs')) return;
    if (!db || !id) return;
    const ok = await showConfirm({
      title: 'Delete Chord Sheet',
      subtitle: 'This action cannot be undone',
      messageHtml: `Permanently delete <strong>"${esc(title || 'Untitled')}"</strong> from your song library?`,
      confirmText: 'Delete Song',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await db.collection('songs').doc(id).delete();
      toast('Song deleted', 'info');
    } catch (e) {
      toast(e?.code === 'permission-denied' ? 'Admin sign-in required to delete.' : 'Delete failed', 'error');
    }
  }

  async function loadSong(id, data, pushState = true) {
    currentSongId = id;
    let loaded = data || allSongs.find(s => s.id === id);
    if ((!loaded || !Array.isArray(loaded.lines)) && db && id) {
      try { const d = await db.collection('songs').doc(id).get(); if (d.exists) loaded = { id, ...d.data() }; } catch (_) {}
    }
    if (!loaded) return;
    song = { title: '', artist: '', key: 'C', keyMode: 'major', tempo: 120, timeSignature: '', capo: 0, raga: '', transposeAmount: 0, preferSharps: false, lines: [], ...JSON.parse(JSON.stringify(loaded)) };
    undoStack = []; redoStack = []; updateUndoButtons();
    selectedLines.clear();
    syncMetaInputs();
    updateTransposeDisplay();
    // Phones open a sheet for reading, so scrolling can't change it; admins tap the pencil to edit
    switchTab(window.innerWidth <= 768 ? 'preview' : 'edit');
    setCleanSnapshot('Saved to Cloud');
    showScreen('editor', pushState);
  }

  // ═══════════════════════════════════════════════════════
  // SETLISTS (With Gig Details, Maps, Search, Rename & Reorder)
  // ═══════════════════════════════════════════════════════
  function formatTime12h(timeStr) {
    if (!timeStr || !/^\d{1,2}:\d{2}$/.test(timeStr)) return '';
    const [hRaw, m] = timeStr.split(':').map(Number);
    const ampm = hRaw >= 12 ? 'PM' : 'AM';
    const h = hRaw % 12 || 12;
    return `${h}:${String(m).padStart(2, '0')} ${ampm}`;
  }

  function computeRangeMins(fromStr, toStr) {
    if (!fromStr || !toStr || !/^\d{1,2}:\d{2}$/.test(fromStr) || !/^\d{1,2}:\d{2}$/.test(toStr)) return 0;
    const [fh, fm] = fromStr.split(':').map(Number);
    const [th, tm] = toStr.split(':').map(Number);
    let diff = (th * 60 + tm) - (fh * 60 + fm);
    if (diff <= 0) diff += 1440; // handle across-midnight gigs
    return diff;
  }

  function formatDurationMins(mins) {
    const m = parseInt(mins, 10) || 0;
    if (m <= 0) return '0m';
    const h = Math.floor(m / 60);
    const r = m % 60;
    if (h > 0 && r > 0) return `${h}h ${r}m`;
    if (h > 0) return `${h}h`;
    return `${r}m`;
  }

  function getSetlistDurationInfo(sl, songCount) {
    const rangeMins = computeRangeMins(sl?.showTime, sl?.showEndTime);
    if (rangeMins > 0) {
      return { mins: rangeMins, text: formatDurationMins(rangeMins), label: 'Show Duration', isExplicit: true };
    }
    const explicit = parseInt(sl?.gigDurationMins, 10) || 0;
    if (explicit > 0) {
      return { mins: explicit, text: formatDurationMins(explicit), label: 'Show Duration', isExplicit: true };
    }
    const est = songCount * 4;
    return { mins: est, text: '~' + formatDurationMins(est), label: 'Est. Time', isExplicit: false };
  }

  function getSoundcheckDurationMins(sl) {
    const rangeMins = computeRangeMins(sl?.callTime, sl?.soundcheckEndTime);
    if (rangeMins > 0) return rangeMins;
    return parseInt(sl?.soundcheckDurationMins, 10) || 0;
  }

  function syncPreviewColButtons() {
    el.btnPreviewCol1?.classList.toggle('active', !previewTwoCol);
    el.btnPreviewCol2?.classList.toggle('active', previewTwoCol);
  }

  function syncPerfColButtons() {
    el.btnPerfCol1?.classList.toggle('active', !perfTwoCol);
    el.btnPerfCol2?.classList.toggle('active', perfTwoCol);
  }

  function getSoundcheckDateTime(sl) {
    if (!sl || !sl.callTime) return null;
    const dStr = sl.soundcheckDate || sl.showDate;
    if (!dStr) return null;
    return getGigDateTime(dStr, sl.callTime);
  }

  function formatClockCountdown(targetDate) {
    if (!targetDate) return '';
    const diffMs = targetDate.getTime() - Date.now();
    if (diffMs <= 0) {
      return diffMs > -3600000 * 3 ? 'Live Now' : 'Passed';
    }
    const totalSec = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = n => String(n).padStart(2, '0');
    if (days > 0) return `${days}d ${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    return `${pad(mins)}:${pad(secs)}`;
  }

  function updateLiveClocks() {
    document.querySelectorAll('[data-sc-target]').forEach(node => {
      const ms = parseInt(node.getAttribute('data-sc-target'), 10);
      if (!ms || isNaN(ms)) return;
      node.textContent = formatClockCountdown(new Date(ms));
    });
  }

  function getSetlistMapsHref(sl) {
    if (!sl) return '';
    const raw = (sl.mapUrl || '').trim();
    if (/^https?:\/\//i.test(raw)) return raw;
    if (raw) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(raw)}`;
    const q = [sl.venue, sl.location].map(v => (v || '').trim()).filter(Boolean).join(', ');
    if (!q) return '';
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  }

  // Overall feel of a set, from the tempo of the songs in it (same slow / mid / upbeat zones as Analytics)
  function getSetlistEnergy(items) {
    const bpms = items.map(it => parseInt(allSongs.find(s => s.id === it.id)?.tempo, 10)).filter(n => n > 0);
    if (!bpms.length) return { label: '—', level: 0 };
    const slow = bpms.filter(b => b < 90).length / bpms.length;
    const fast = bpms.filter(b => b > 125).length / bpms.length;
    if (slow >= 0.25 && fast >= 0.25) return { label: 'Mixed', level: 2 };
    if (fast >= 0.4) return { label: 'High', level: 3 };
    if (slow >= 0.4) return { label: 'Chill', level: 1 };
    return { label: 'Steady', level: 2 };
  }

  const PLAY_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.52.85l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 7 4.5Z"/></svg>';

  function renderSetlistGrid(setlists) {
    if (!el.setlistGrid) return;
    const q = (el.homeSearch?.value || '').toLowerCase().trim();
    el.setlistGrid.innerHTML = '';

    const createCard = document.createElement('div');
    createCard.className = 'setlist-create-card';
    createCard.innerHTML = `
      <div class="setlist-create-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg></div>
      <p class="setlist-create-title">New Setlist</p>
      <p class="setlist-create-sub">Organize songs for a gig</p>`;
    createCard.addEventListener('click', createNewSetlist);
    el.setlistGrid.appendChild(createCard);

    // Order: coming gigs (soonest first), then undated sets, then played gigs (latest first)
    const rank = sl => { const d = getDaysUntilDate(sl.showDate); return d === null ? [1, 0] : d >= 0 ? [0, d] : [2, -d]; };
    const ordered = [...setlists].sort((a, b) => { const x = rank(a), y = rank(b); return x[0] - y[0] || x[1] - y[1]; });
    ordered.filter(sl => !q || (sl.title || '').toLowerCase().includes(q) || (sl.venue || '').toLowerCase().includes(q) || (sl.location || '').toLowerCase().includes(q)).forEach(sl => {
      const items = (sl.songs || []).filter(it => it && !isSetlistNote(it) && it.id);
      const playedCount = items.filter(it => it.played).length;
      const pct = items.length ? Math.round((playedCount / items.length) * 100) : 0;
      const isCompleted = items.length > 0 && pct === 100;
      const energy = getSetlistEnergy(items);
      const durInfo = getSetlistDurationInfo(sl, items.length);
      const badge = formatCountdownBadge(sl.showDate);
      const niceDate = formatNiceDate(sl.showDate);
      const niceTime = [formatTime12h(sl.showTime), formatTime12h(sl.showEndTime)].filter(Boolean).join(' – ');
      const scDt = getSoundcheckDateTime(sl);
      const scTimeStr = [formatTime12h(sl.callTime), formatTime12h(sl.soundcheckEndTime)].filter(Boolean).join(' – ');
      const scDur = getSoundcheckDurationMins(sl);
      const dateLine = [niceDate, niceTime].filter(Boolean).join(' · ');
      const placeLine = [sl.venue, sl.location].filter(Boolean).join(', ');
      const mapsHref = getSetlistMapsHref(sl);
      const clockSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';

      const card = document.createElement('div');
      card.className = 'setlist-card-new setlist-card-lg' + (isCompleted ? ' is-completed' : '');
      card.innerHTML = `
        <div class="setlist-card-top">
          <div class="setlist-badges-row">
            ${isCompleted ? `<span class="sl-completed-badge">&#10003; Completed</span>` : ''}
            <span class="sl-countdown-pill ${badge.cls}">${esc(badge.text)}</span>
            ${dateLine ? `<span class="sl-date-label">${esc(dateLine)}</span>` : ''}
          </div>
          <button type="button" class="song-row-delete" title="Delete Setlist" style="opacity:0.55">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
        <div>
          <h3 class="setlist-card-title">${esc(sl.title || 'Untitled')}</h3>
          <div class="setlist-card-place-row">
            ${placeLine ? `<p class="setlist-card-venue">${esc(placeLine)}</p>` : ''}
          </div>
        </div>
        ${scTimeStr ? `
          <div class="sl-sc-clock-box ${isCompleted ? 'is-done' : ''}">
            <span class="sl-sc-clock-left">${clockSvg}<span>Soundcheck · ${esc(scTimeStr)}${scDur ? ` (${scDur}m)` : ''}</span></span>
            <strong class="sl-sc-clock-val" ${scDt && !isCompleted ? `data-sc-target="${scDt.getTime()}"` : ''}>${isCompleted ? 'Done' : (scDt ? esc(formatClockCountdown(scDt)) : esc(scTimeStr))}</strong>
          </div>` : ''}
        <div class="setlist-metrics-row">
          <div class="sl-metric"><strong>${items.length}</strong><span>Songs</span></div>
          <div class="sl-metric"><strong>${esc(durInfo.text)}</strong><span>${esc(durInfo.label)}</span></div>
          <div class="sl-metric"><strong class="sl-energy">${energy.label}<i class="sl-energy-bars lv${energy.level}" aria-hidden="true"><b></b><b></b><b></b></i></strong><span>Energy</span></div>
        </div>
        <div class="setlist-progress-bar"><div class="setlist-progress-fill" style="width:${pct}%"></div></div>
        <div class="setlist-card-foot">
          ${mapsHref
            ? `<a class="sl-maps-btn" href="${esc(mapsHref)}" target="_blank" rel="noopener noreferrer" title="Open location in Google Maps"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg><span>Open in Maps</span></a>`
            : `<span class="setlist-card-count ${isCompleted ? 'is-done' : ''}">${playedCount} / ${items.length} played</span>`}
          <button type="button" class="btn-play-round btn-sl-perform" title="Perform" aria-label="Perform ${esc(sl.title || 'setlist')}">${PLAY_SVG}</button>
        </div>`;
      card.addEventListener('click', (e) => {
        if (e.target.closest('.sl-maps-btn')) { e.stopPropagation(); return; }
        if (e.target.closest('.song-row-delete')) { e.stopPropagation(); deleteSetlistById(sl.id, sl.title); return; }
        if (e.target.closest('.btn-sl-perform')) {
          e.stopPropagation();
          loadSetlist(sl.id, sl);
          const first = (sl.songs || []).findIndex(s => !isSetlistNote(s));
          if (first >= 0) startPerformance(first);
          return;
        }
        loadSetlist(sl.id, sl);
      });
      el.setlistGrid.appendChild(card);
    });
  }

  function createNewSetlist() {
    editingSetlistId = null;
    document.getElementById('gig-form-tools')?.classList.add('hidden');
    if (el.modalSetlistTitle) el.modalSetlistTitle.textContent = 'Create New Setlist';
    if (el.modalSetlistSubtitle) el.modalSetlistSubtitle.textContent = 'Schedule gig details, venue, and map link for your band';
    if (el.btnConfirmCreateSetlist) el.btnConfirmCreateSetlist.textContent = 'Create Setlist';
    el.inputSetlistName.value = '';
    if (el.inputSetlistDate) el.inputSetlistDate.value = '';
    if (el.inputSetlistTime) el.inputSetlistTime.value = '';
    if (el.inputSetlistEndTime) el.inputSetlistEndTime.value = '';
    if (el.inputSetlistDuration) el.inputSetlistDuration.value = '';
    if (el.inputSetlistScDate) el.inputSetlistScDate.value = '';
    if (el.inputSetlistCallTime) el.inputSetlistCallTime.value = '';
    if (el.inputSetlistScEndTime) el.inputSetlistScEndTime.value = '';
    if (el.inputSetlistScDuration) el.inputSetlistScDuration.value = '';
    if (el.inputSetlistVenue) el.inputSetlistVenue.value = '';
    if (el.inputSetlistLocation) el.inputSetlistLocation.value = '';
    if (el.inputSetlistMapUrl) el.inputSetlistMapUrl.value = '';
    if (el.inputSetlistNotifyMode) el.inputSetlistNotifyMode.value = 'auto';
    if (el.inputSetlistNotifyLead) el.inputSetlistNotifyLead.value = '30';
    if (el.inputSetlistNotes) el.inputSetlistNotes.value = '';
    el.modalCreateSetlist.classList.add('open');
    el.inputSetlistName.focus();
  }

  function editCurrentSetlistDetails() {
    if (!currentSetlistId || !currentSetlist) return;
    editingSetlistId = currentSetlistId;
    document.getElementById('gig-form-tools')?.classList.remove('hidden');
    document.getElementById('btn-gig-form-ics')?.classList.toggle('hidden', !currentSetlist.showDate);
    if (el.modalSetlistTitle) el.modalSetlistTitle.textContent = 'Edit Gig & Setlist Details';
    if (el.modalSetlistSubtitle) el.modalSetlistSubtitle.textContent = 'Update schedule, venue, call time, map link, and notes';
    if (el.btnConfirmCreateSetlist) el.btnConfirmCreateSetlist.textContent = 'Save Changes';
    el.inputSetlistName.value = currentSetlist.title || '';
    if (el.inputSetlistDate) el.inputSetlistDate.value = currentSetlist.showDate || '';
    if (el.inputSetlistTime) el.inputSetlistTime.value = currentSetlist.showTime || '';
    if (el.inputSetlistEndTime) el.inputSetlistEndTime.value = currentSetlist.showEndTime || '';
    if (el.inputSetlistDuration) el.inputSetlistDuration.value = currentSetlist.gigDurationMins || computeRangeMins(currentSetlist.showTime, currentSetlist.showEndTime) || '';
    if (el.inputSetlistScDate) el.inputSetlistScDate.value = currentSetlist.soundcheckDate || '';
    if (el.inputSetlistCallTime) el.inputSetlistCallTime.value = currentSetlist.callTime || '';
    if (el.inputSetlistScEndTime) el.inputSetlistScEndTime.value = currentSetlist.soundcheckEndTime || '';
    if (el.inputSetlistScDuration) el.inputSetlistScDuration.value = currentSetlist.soundcheckDurationMins || computeRangeMins(currentSetlist.callTime, currentSetlist.soundcheckEndTime) || '';
    if (el.inputSetlistVenue) el.inputSetlistVenue.value = currentSetlist.venue || '';
    if (el.inputSetlistLocation) el.inputSetlistLocation.value = currentSetlist.location || '';
    if (el.inputSetlistMapUrl) el.inputSetlistMapUrl.value = currentSetlist.mapUrl || '';
    if (el.inputSetlistNotifyMode) el.inputSetlistNotifyMode.value = currentSetlist.notifyMode || 'auto';
    if (el.inputSetlistNotifyLead) el.inputSetlistNotifyLead.value = String(currentSetlist.notifyLeadMins || 30);
    if (el.inputSetlistNotes) el.inputSetlistNotes.value = currentSetlist.gigNotes || '';
    el.modalCreateSetlist.classList.add('open');
    el.inputSetlistName.focus();
  }

  async function confirmCreateSetlist() {
    const title = el.inputSetlistName.value.trim();
    const showFrom = el.inputSetlistTime?.value || '';
    const showTo = el.inputSetlistEndTime?.value || '';
    const scFrom = el.inputSetlistCallTime?.value || '';
    const scTo = el.inputSetlistScEndTime?.value || '';
    const details = {
      title,
      showDate: el.inputSetlistDate?.value || '',
      showTime: showFrom,
      showEndTime: showTo,
      gigDurationMins: parseInt(el.inputSetlistDuration?.value, 10) || computeRangeMins(showFrom, showTo) || 0,
      soundcheckDate: el.inputSetlistScDate?.value || '',
      callTime: scFrom,
      soundcheckEndTime: scTo,
      soundcheckDurationMins: parseInt(el.inputSetlistScDuration?.value, 10) || computeRangeMins(scFrom, scTo) || 0,
      venue: el.inputSetlistVenue?.value.trim() || '',
      location: el.inputSetlistLocation?.value.trim() || '',
      mapUrl: el.inputSetlistMapUrl?.value.trim() || '',
      notifyMode: el.inputSetlistNotifyMode?.value || 'auto',
      notifyLeadMins: parseInt(el.inputSetlistNotifyLead?.value, 10) || 30,
      gigNotes: el.inputSetlistNotes?.value.trim() || ''
    };
    if (!title) return toast('Enter a setlist name', 'error');
    el.modalCreateSetlist.classList.remove('open');
    if (!db) return toast('Cloud sync unavailable', 'error');
    try {
      if (editingSetlistId) {
        const targetId = editingSetlistId;
        editingSetlistId = null;
        await db.collection('setlists').doc(targetId).update({
          ...details,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        if (currentSetlistId === targetId && currentSetlist) {
          currentSetlist = { ...currentSetlist, ...details };
          el.setlistTitleDisplay.textContent = currentSetlist.title || 'Setlist';
          updateSetlistDateUI();
        }
        toast('Gig details updated', 'success');
      } else {
        const payload = { ...details, songs: [], updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
        const res = await db.collection('setlists').add(payload);
        toast('Setlist created', 'success');
        loadSetlist(res.id, { ...details, songs: [] });
      }
    } catch (_) {
      toast(editingSetlistId ? 'Failed to update gig details' : 'Failed to create setlist', 'error');
    }
  }

  function updateSetlistDateUI() {
    const strip = el.setlistGigStrip;
    if (!strip || !currentSetlist) return;
    const sl = currentSetlist;
    const hasDetails = !!(sl.showDate || sl.showTime || sl.callTime || sl.venue || sl.location || sl.mapUrl || sl.gigNotes);
    if (!hasDetails) {
      strip.innerHTML = `
        <button type="button" class="gig-empty-cta" id="btn-gig-edit-inline">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          <span>+ Add show date, time, venue &amp; maps link</span>
        </button>`;
      strip.querySelector('#btn-gig-edit-inline')?.addEventListener('click', editCurrentSetlistDetails);
      return;
    }

    const badge = formatCountdownBadge(sl.showDate);
    const niceDate = formatNiceDate(sl.showDate);
    const niceTime = [formatTime12h(sl.showTime), formatTime12h(sl.showEndTime)].filter(Boolean).join(' – ');
    const callTime = [formatTime12h(sl.callTime), formatTime12h(sl.soundcheckEndTime)].filter(Boolean).join(' – ');
    const placeText = [sl.venue, sl.location].filter(Boolean).join(', ');
    const mapsHref = getSetlistMapsHref(sl);
    const calSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
    const clockSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
    const pinSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';
    const noteSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>';

    const chips = [];
    const slSongsOnly = (sl.songs || []).filter(it => it && !isSetlistNote(it) && it.id);
    const slDone = slSongsOnly.length > 0 && slSongsOnly.every(it => it.played);
    if (slDone) chips.push(`<span class="sl-completed-badge">&#10003; Completed Gig</span>`);
    if (sl.showDate) chips.push(`<span class="sl-countdown-pill ${badge.cls}">${esc(badge.text)}</span>`);
    if (niceDate || niceTime) {
      const durInfo = getSetlistDurationInfo(sl, slSongsOnly.length);
      chips.push(`<span class="gig-chip">${calSvg}<span>${esc([niceDate, niceTime].filter(Boolean).join(' · '))}${durInfo.isExplicit ? ` (${esc(durInfo.text)})` : ''}</span></span>`);
    }
    if (callTime) {
      const scDt = getSoundcheckDateTime(sl);
      const scDur = getSoundcheckDurationMins(sl);
      const scClock = scDt ? ` · <strong class="gig-sc-timer" data-sc-target="${scDt.getTime()}">${esc(formatClockCountdown(scDt))}</strong>` : '';
      chips.push(`<span class="gig-chip gig-chip-soundcheck">${clockSvg}<span>Soundcheck ${esc(callTime)}${scDur ? ` (${scDur}m)` : ''}${scClock}</span></span>`);
    }
    if (placeText) chips.push(`<span class="gig-chip">${pinSvg}<span>${esc(placeText)}</span></span>`);
    if (mapsHref) chips.push(`<a class="gig-chip gig-chip-maps" href="${esc(mapsHref)}" target="_blank" rel="noopener noreferrer">${pinSvg}<span>Open in Maps &#8599;</span></a>`);
    if (sl.gigNotes) chips.push(`<span class="gig-chip gig-chip-note" title="${esc(sl.gigNotes)}">${noteSvg}<span>${esc(sl.gigNotes)}</span></span>`);

    const nMode = sl.notifyMode || 'auto';
    const nLead = parseInt(sl.notifyLeadMins, 10) || 30;
    const bellSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';

    strip.innerHTML = `
      <div class="gig-chips-row">${chips.join('')}</div>
      <div class="gig-strip-actions">
        <button type="button" class="gig-edit-pill ${nMode === 'auto' ? 'active-auto' : ''}" id="btn-gig-notify-mode" title="Toggle Auto vs Manual soundcheck alerts">${bellSvg}<span>${nMode === 'auto' ? `Auto · ${nLead}m` : (nMode === 'manual' ? 'Manual Alert' : 'Alerts Off')}</span></button>
        <button type="button" class="gig-edit-pill" id="btn-gig-notify-now" title="Send push notification &amp; copy call sheet">Notify Now</button>
        ${sl.showDate ? `<button type="button" class="gig-edit-pill" id="btn-gig-ics" title="Download calendar alarm (.ics)">.ics Alarm</button>` : ''}
        <button type="button" class="gig-edit-pill" id="btn-gig-edit-inline">Edit Gig</button>
      </div>`;
    strip.querySelector('#btn-gig-edit-inline')?.addEventListener('click', editCurrentSetlistDetails);
    strip.querySelector('#btn-gig-notify-now')?.addEventListener('click', () => sendGigNotification({ ...sl, id: currentSetlistId }, sl.callTime ? 'soundcheck' : 'show', true));
    strip.querySelector('#btn-gig-ics')?.addEventListener('click', () => downloadGigIcs({ ...sl, id: currentSetlistId }));
    strip.querySelector('#btn-gig-notify-mode')?.addEventListener('click', async () => {
      const next = nMode === 'auto' ? 'manual' : (nMode === 'manual' ? 'off' : 'auto');
      currentSetlist.notifyMode = next;
      if (next === 'auto') await requestNotificationPermission();
      updateSetlistDateUI();
      syncSetlist();
      toast(`Soundcheck alerts set to ${next.toUpperCase()}`, 'success');
    });
  }

  function pushArrangeUndo() {
    if (!currentSetlist?.songs) return;
    arrangeUndoStack.push(currentSetlist.songs.map(it => ({ ...it })));
    if (arrangeUndoStack.length > 30) arrangeUndoStack.shift();
    updateArrangeBarUI();
  }

  function undoArrange() {
    if (!arrangeUndoStack.length || !currentSetlist) return;
    currentSetlist.songs = arrangeUndoStack.pop();
    arrangeSelectedIdx = null;
    renderSetlistSongs();
    syncSetlist();
    updateArrangeBarUI();
    toast('Order undone', 'info');
  }

  function moveSetlistItemToIndex(fromIdx, toIdx) {
    const arr = currentSetlist?.songs;
    if (!arr || fromIdx < 0 || fromIdx >= arr.length || toIdx < 0 || toIdx >= arr.length || fromIdx === toIdx) return;
    pushArrangeUndo();
    const [moved] = arr.splice(fromIdx, 1);
    arr.splice(toIdx, 0, moved);
    arrangeSelectedIdx = null;
    renderSetlistSongs();
    syncSetlist();
  }

  function updateArrangeBarUI() {
    const on = !!setlistArrangeMode;
    el.setlistScreen?.classList.toggle('arrange-mode', on);
    el.setlistSongList?.classList.toggle('arrange-mode', on);
    el.setlistArrangeBar?.classList.toggle('hidden', !on);
    if (el.btnSetlistArrangeToggle) {
      el.btnSetlistArrangeToggle.classList.toggle('active', on);
      el.btnSetlistArrangeToggle.setAttribute('aria-pressed', on ? 'true' : 'false');
      const lbl = el.btnSetlistArrangeToggle.querySelector('.arrange-toggle-label');
      if (lbl) lbl.textContent = on ? 'Done' : 'Arrange';
    }
    if (el.btnArrangeUndo) {
      el.btnArrangeUndo.disabled = arrangeUndoStack.length === 0;
    }
    if (!on || !el.setlistArrangeHint) return;
    const q = (el.setlistSearch?.value || '').trim();
    const selItem = arrangeSelectedIdx !== null ? currentSetlist?.songs?.[arrangeSelectedIdx] : null;
    if (q) {
      el.setlistArrangeHint.textContent = 'Clear search to drag-reorder — slot numbers still jump to exact position';
      el.btnArrangeCancelPick?.classList.add('hidden');
    } else if (selItem) {
      const selSong = isSetlistNote(selItem) ? null : allSongs.find(s => s.id === selItem.id);
      const selTitle = isSetlistNote(selItem) ? (selItem.text || 'Note') : (selSong?.title || 'Untitled');
      el.setlistArrangeHint.textContent = `Moving #${arrangeSelectedIdx + 1} "${selTitle}" — tap any item to place there, or use ↑/↓`;
      el.btnArrangeCancelPick?.classList.remove('hidden');
    } else {
      el.setlistArrangeHint.textContent = 'Drag grip, click # to jump slot, or tap a song then its new spot';
      el.btnArrangeCancelPick?.classList.add('hidden');
    }
  }

  function setSetlistArrangeMode(on) {
    setlistArrangeMode = !!on;
    arrangeSelectedIdx = null;
    if (setlistArrangeMode && el.setlistSearch?.value.trim()) {
      el.setlistSearch.value = '';
      el.btnSetlistSearchClear?.classList.add('hidden');
    }
    updateArrangeBarUI();
    renderSetlistSongs();
  }

  function updateArrangeNumbersLive() {
    Array.from(el.setlistSongList.children).forEach((child, pos) => {
      const badge = child.querySelector('.sl-arr-pos');
      if (badge) badge.textContent = String(pos + 1).padStart(2, '0');
    });
  }

  function sortSetlistSectionAware(compareFn, label) {
    const arr = currentSetlist?.songs;
    if (!arr || arr.length < 2) return;
    pushArrangeUndo();
    const result = [];
    let segment = [];
    const flush = () => {
      if (segment.length > 1) {
        segment.sort((a, b) => {
          const sa = allSongs.find(s => s.id === a.id) || {};
          const sb = allSongs.find(s => s.id === b.id) || {};
          return compareFn(sa, sb);
        });
      }
      result.push(...segment);
      segment = [];
    };
    arr.forEach(it => {
      if (isSetlistNote(it)) {
        flush();
        result.push(it);
      } else {
        segment.push(it);
      }
    });
    flush();
    currentSetlist.songs = result;
    arrangeSelectedIdx = null;
    renderSetlistSongs();
    syncSetlist();
    toast(label, 'success');
  }

  function reverseSetlistOrder() {
    const arr = currentSetlist?.songs;
    if (!arr || arr.length < 2) return;
    pushArrangeUndo();
    currentSetlist.songs = arr.slice().reverse();
    arrangeSelectedIdx = null;
    renderSetlistSongs();
    syncSetlist();
    toast('Setlist order reversed', 'info');
  }

  function attachArrangeTouchDrag(gripEl, itemEl) {
    if (!gripEl || !itemEl) return;
    gripEl.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || !currentSetlist?.songs) return;
      e.preventDefault();
      e.stopPropagation();
      const scroller = el.setlistSongList.closest('.setlist-main');
      const rect = itemEl.getBoundingClientRect();
      const offsetY = e.clientY - rect.top;
      const originOrder = currentSetlist.songs.map(it => ({ ...it }));
      const originIdxList = Array.from(el.setlistSongList.children).map(c => c.dataset.idx).join(',');
      isDragging = true;
      itemEl.classList.add('dragging');

      const ghost = itemEl.cloneNode(true);
      ghost.classList.remove('dragging');
      ghost.classList.add('sl-arr-touch-ghost');
      ghost.style.width = `${rect.width}px`;
      ghost.style.height = `${rect.height}px`;
      ghost.style.left = `${rect.left}px`;
      ghost.style.top = `${rect.top}px`;
      document.body.appendChild(ghost);

      const onMove = (ev) => {
        ev.preventDefault();
        ghost.style.top = `${ev.clientY - offsetY}px`;
        if (scroller) {
          const sRect = scroller.getBoundingClientRect();
          if (ev.clientY < sRect.top + 64) scroller.scrollTop -= 12;
          else if (ev.clientY > sRect.bottom - 64) scroller.scrollTop += 12;
        }
        const hit = document.elementsFromPoint(ev.clientX, ev.clientY).find(n => {
          const card = n.closest?.('.setlist-item');
          return card && card !== itemEl && card.parentElement === el.setlistSongList;
        });
        const target = hit ? hit.closest('.setlist-item') : null;
        if (target) {
          const kids = Array.from(el.setlistSongList.children);
          const dragPos = kids.indexOf(itemEl);
          const targetPos = kids.indexOf(target);
          if (dragPos !== -1 && targetPos !== -1 && dragPos !== targetPos) {
            el.setlistSongList.insertBefore(itemEl, dragPos < targetPos ? target.nextSibling : target);
            updateArrangeNumbersLive();
          }
        }
      };

      const finish = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        ghost.remove();
        itemEl.classList.remove('dragging');
        isDragging = false;
        const newIdxList = Array.from(el.setlistSongList.children).map(c => c.dataset.idx).join(',');
        if (newIdxList !== originIdxList) {
          arrangeUndoStack.push(originOrder);
          if (arrangeUndoStack.length > 30) arrangeUndoStack.shift();
          currentSetlist.songs = Array.from(el.setlistSongList.children)
            .map(c => originOrder[parseInt(c.dataset.idx, 10)])
            .filter(Boolean);
          arrangeSelectedIdx = null;
          syncSetlist();
          renderSetlistSongs();
          updateArrangeBarUI();
        } else {
          updateArrangeNumbersLive();
        }
      };

      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    });
  }

  function loadSetlist(id, data, pushState = true) {
    currentSetlistId = id;
    currentSetlist = data;
    setlistArrangeMode = false;
    arrangeSelectedIdx = null;
    arrangeUndoStack = [];
    el.setlistTitleDisplay.textContent = data.title || 'Setlist';
    if (el.setlistSearch) el.setlistSearch.value = '';
    if (el.btnSetlistSearchClear) el.btnSetlistSearchClear.classList.add('hidden');
    updateArrangeBarUI();
    updateSetlistDateUI();
    renderSetlistSongs();
    showScreen('setlist', pushState);
    if (window.setlistUnsub) window.setlistUnsub();
    if (db) {
      window.setlistUnsub = db.collection('setlists').doc(id).onSnapshot(doc => {
        if (doc.exists && !isDragging) {
          currentSetlist = doc.data();
          el.setlistTitleDisplay.textContent = currentSetlist.title || 'Setlist';
          updateSetlistDateUI();
          renderSetlistSongs();
        }
      });
    }
  }

  function renderSetlistSongs() {
    updateArrangeBarUI();
    el.setlistSongList.innerHTML = '';
    const items = currentSetlist?.songs || [];
    const totalSongs = items.filter(it => !isSetlistNote(it) && it.id).length;
    const playedSongs = items.filter(it => !isSetlistNote(it) && it.played).length;
    if (el.setlistProgressText) {
      el.setlistProgressText.textContent = `${totalSongs} song${totalSongs !== 1 ? 's' : ''}${playedSongs ? ` · ${playedSongs} played` : ''}`;
    }

    const q = (el.setlistSearch?.value || '').toLowerCase().trim();
    if (el.btnSetlistSearchClear) el.btnSetlistSearchClear.classList.toggle('hidden', !q);

    if (items.length === 0) {
      document.getElementById('btn-reset-played')?.classList.add('hidden');
      el.setlistSongList.innerHTML = '<div class="empty-illus"><svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg><span><strong>No songs yet</strong><br>Click <strong>+ Add Song</strong> to build your set.</span></div>';
      return;
    }

    document.getElementById('btn-reset-played')?.classList.toggle('hidden', !playedSongs);
    if (!songsLoaded && db) {
      el.setlistSongList.innerHTML = '<div class="empty-illus"><span>Loading songs…</span></div>';
      return;
    }

    let rendered = 0;
    let dragOriginOrder = null;
    let dragOriginIdxStr = '';
    items.forEach((sls, i) => {
      const isNote = isSetlistNote(sls);
      const songData = isNote ? null : allSongs.find(s => s.id === sls.id);
      if (!isNote && !songData) return;

      if (q) {
        const hay = isNote
          ? (sls.text || '').toLowerCase()
          : `${songData.title || ''} ${songData.artist || ''} ${songData.key || ''}`.toLowerCase();
        if (!hay.includes(q)) return;
      }
      rendered++;

      const item = document.createElement('div');
      item.dataset.idx = i;

      const moreSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>';
      const upSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m18 15-6-6-6 6"/></svg>';
      const dnSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>';
      const editSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
      const delSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>';
      const xSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

      if (setlistArrangeMode) {
        const isSel = arrangeSelectedIdx === i;
        const isTarget = arrangeSelectedIdx !== null && arrangeSelectedIdx !== i;
        item.className = 'setlist-item sl-arrange-item' + (sls.played ? ' played' : '') + (isNote ? ' note' : '') + (isSel ? ' sl-arr-selected' : '') + (isTarget ? ' sl-arr-pick-target' : '');
        const posLabel = String(i + 1).padStart(2, '0');
        const placeHint = isTarget ? '<span class="sl-arr-place-hint">Move here</span>' : '';
        if (isNote) {
          item.innerHTML = `
            <div class="sl-arr-grip" title="Drag to reorder">⋮⋮</div>
            <button type="button" class="sl-arr-pos" data-setlist-idx="${i}" title="Click to jump to a slot number">${posLabel}</button>
            <div class="sl-arr-main"><span class="sl-arr-title" title="${esc(sls.text || 'Note')}">${esc(sls.text || 'Note')}</span></div>
            ${placeHint}
            <div class="sl-arr-actions">
              <button type="button" class="sl-arr-btn btn-edit-note" data-setlist-idx="${i}" title="Edit Note" aria-label="Edit Note">${editSvg}</button>
              <button type="button" class="sl-arr-btn btn-move-up" data-setlist-idx="${i}" ${i === 0 ? 'disabled' : ''} title="Move Up" aria-label="Move Up">${upSvg}</button>
              <button type="button" class="sl-arr-btn btn-move-down" data-setlist-idx="${i}" ${i === items.length - 1 ? 'disabled' : ''} title="Move Down" aria-label="Move Down">${dnSvg}</button>
              <button type="button" class="sl-arr-btn btn-delete" data-setlist-idx="${i}" title="Remove" aria-label="Remove">${xSvg}</button>
            </div>`;
        } else {
          const slRaga = resolveSongRaga(songData);
          item.innerHTML = `
            <div class="sl-arr-grip" title="Drag to reorder">⋮⋮</div>
            <button type="button" class="sl-arr-pos" data-setlist-idx="${i}" title="Click to jump to a slot number">${posLabel}</button>
            <div class="sl-arr-main">
              <span class="sl-arr-title" title="${esc(songData.title || 'Untitled')}">${esc(songData.title || 'Untitled')}</span>
              <div class="sl-arr-meta">
                <span class="sl-arr-key">${esc(formatDisplayNote(songData.key || 'C'))}${songData.keyMode === 'minor' ? 'm' : ''}</span>
                ${songData.timeSignature ? `<span class="sl-arr-ts">${esc(songData.timeSignature)}</span>` : ''}
                ${songData.tempo ? `<span class="sl-arr-bpm">${esc(String(songData.tempo))}</span>` : ''}
                ${slRaga ? `<span class="sl-arr-raga">${esc(slRaga.name)}</span>` : ''}
              </div>
            </div>
            ${placeHint}
            <div class="sl-arr-actions">
              <button type="button" class="sl-arr-btn btn-move-up" data-setlist-idx="${i}" ${i === 0 ? 'disabled' : ''} title="Move Up" aria-label="Move Up">${upSvg}</button>
              <button type="button" class="sl-arr-btn btn-move-down" data-setlist-idx="${i}" ${i === items.length - 1 ? 'disabled' : ''} title="Move Down" aria-label="Move Down">${dnSvg}</button>
              <button type="button" class="sl-arr-btn btn-delete" data-setlist-idx="${i}" title="Remove" aria-label="Remove">${xSvg}</button>
            </div>`;
        }

        const posBtn = item.querySelector('.sl-arr-pos');
        posBtn?.addEventListener('click', (e) => {
          e.stopPropagation();
          const inp = document.createElement('input');
          inp.type = 'number';
          inp.className = 'sl-arr-pos-input';
          inp.min = '1';
          inp.max = String(items.length);
          inp.value = String(i + 1);
          inp.setAttribute('aria-label', 'Jump to slot number');
          posBtn.replaceWith(inp);
          inp.focus();
          inp.select();
          let committed = false;
          const commit = () => {
            if (committed) return;
            committed = true;
            const raw = parseInt(inp.value, 10);
            if (!isNaN(raw)) {
              const targetIdx = Math.max(1, Math.min(items.length, raw)) - 1;
              if (targetIdx !== i) {
                moveSetlistItemToIndex(i, targetIdx);
                return;
              }
            }
            renderSetlistSongs();
          };
          inp.addEventListener('keydown', (ke) => {
            if (ke.key === 'Enter') { ke.preventDefault(); commit(); }
            else if (ke.key === 'Escape') { committed = true; renderSetlistSongs(); }
          });
          inp.addEventListener('blur', commit);
        });

        item.addEventListener('click', (e) => {
          if (e.target.closest('.sl-arr-grip, .sl-arr-pos, .sl-arr-pos-input, button')) return;
          if (q) return;
          if (arrangeSelectedIdx === null) {
            arrangeSelectedIdx = i;
            renderSetlistSongs();
            updateArrangeBarUI();
          } else if (arrangeSelectedIdx === i) {
            arrangeSelectedIdx = null;
            renderSetlistSongs();
            updateArrangeBarUI();
          } else {
            moveSetlistItemToIndex(arrangeSelectedIdx, i);
          }
        });

        if (!q) attachArrangeTouchDrag(item.querySelector('.sl-arr-grip'), item);
      } else {
        item.className = 'setlist-item' + (sls.played ? ' played' : '') + (isNote ? ' note' : '');
        if (isNote) {
          item.innerHTML = `
            <div class="setlist-item-grip">⋮⋮</div>
            <div class="setlist-item-info"><span class="setlist-item-title">${esc(sls.text || 'Note')}</span></div>
            <button type="button" class="setlist-item-menu-trigger" data-setlist-idx="${i}" aria-label="Menu">${moreSvg}</button>
            <div class="setlist-item-actions-popup" id="item-menu-${i}">
              <button type="button" class="btn-move-up" data-setlist-idx="${i}">${upSvg} Move Up</button>
              <button type="button" class="btn-move-down" data-setlist-idx="${i}">${dnSvg} Move Down</button>
              <button type="button" class="btn-edit-note" data-setlist-idx="${i}">${editSvg} Edit Note</button>
              <button type="button" class="btn-delete" data-setlist-idx="${i}">${delSvg} Remove</button>
            </div>`;
        } else {
          const slRaga = resolveSongRaga(songData);
          const slRagaTitle = slRaga
            ? (slRaga.source === 'chords' ? 'Detected from song chords' : (slRaga.source === 'key' ? 'From song key scale' : 'Verified raga'))
            : '';
          item.innerHTML = `
            <div class="setlist-item-grip">⋮⋮</div>
            <div class="setlist-item-checkbox ${sls.played ? 'checked' : ''}">${sls.played ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>' : ''}</div>
            <div class="setlist-item-body">
              <div class="setlist-item-info">
                <span class="setlist-item-title">${esc(songData.title || 'Untitled')}</span>
                <span class="setlist-item-subtitle">${esc(songData.artist || 'Unknown')}</span>
                <div class="setlist-item-key-row">
                  <span class="setlist-item-meta" title="Key / Scale">${esc(formatDisplayNote(songData.key || 'C'))}${songData.keyMode === 'minor' ? 'm' : ''}</span>
                  <span class="sl-ts-tag" title="Time Signature">${esc(songData.timeSignature || '4/4')}</span>
                </div>
              </div>
              ${slRaga ? `<div class="setlist-item-badges"><span class="sl-raga-tag" title="${esc(slRagaTitle)}">${esc(slRaga.name)}</span></div>` : ''}
            </div>
            <button type="button" class="setlist-item-menu-trigger" data-setlist-idx="${i}" aria-label="Menu">${moreSvg}</button>
            <div class="setlist-item-actions-popup" id="item-menu-${i}">
              <button type="button" class="btn-move-up" data-setlist-idx="${i}">${upSvg} Move Up</button>
              <button type="button" class="btn-move-down" data-setlist-idx="${i}">${dnSvg} Move Down</button>
              <button type="button" class="btn-open-editor" data-song-id="${esc(songData.id)}">${editSvg} Edit Sheet</button>
              <button type="button" class="btn-delete" data-setlist-idx="${i}">${delSvg} Remove</button>
            </div>`;
          item.querySelector('.setlist-item-checkbox')?.addEventListener('click', (e) => { e.stopPropagation(); toggleSongPlayed(i); });
        }

        item.addEventListener('click', (e) => {
          if (e.target.closest('.setlist-item-checkbox, .setlist-item-menu-trigger, .setlist-item-actions-popup')) return;
          startPerformance(i);
        });
      }

      // Desktop drag-and-drop only when unfiltered
      if (!q) {
        item.draggable = true;
        item.addEventListener('dragstart', () => {
          isDragging = true;
          dragOriginOrder = currentSetlist.songs.map(it => ({ ...it }));
          dragOriginIdxStr = Array.from(el.setlistSongList.children).map(c => c.dataset.idx).join(',');
          item.classList.add('dragging');
        });
        item.addEventListener('dragover', (e) => {
          e.preventDefault();
          const dragging = el.setlistSongList.querySelector('.dragging');
          if (!dragging || dragging === item) return;
          if (setlistArrangeMode) {
            const kids = Array.from(el.setlistSongList.children);
            const dragPos = kids.indexOf(dragging);
            const targetPos = kids.indexOf(item);
            if (dragPos !== -1 && targetPos !== -1 && dragPos !== targetPos) {
              el.setlistSongList.insertBefore(dragging, dragPos < targetPos ? item.nextSibling : item);
              updateArrangeNumbersLive();
            }
          } else {
            const rect = item.getBoundingClientRect();
            el.setlistSongList.insertBefore(dragging, e.clientY < rect.top + rect.height / 2 ? item : item.nextSibling);
          }
        });
        item.addEventListener('dragend', () => {
          isDragging = false;
          item.classList.remove('dragging');
          const newIdxStr = Array.from(el.setlistSongList.children).map(c => c.dataset.idx).join(',');
          const srcOrder = dragOriginOrder || currentSetlist.songs;
          if (!setlistArrangeMode || newIdxStr !== dragOriginIdxStr) {
            if (setlistArrangeMode && dragOriginOrder) {
              arrangeUndoStack.push(dragOriginOrder);
              if (arrangeUndoStack.length > 30) arrangeUndoStack.shift();
            }
            currentSetlist.songs = Array.from(el.setlistSongList.children).map(c => srcOrder[parseInt(c.dataset.idx, 10)]).filter(Boolean);
            arrangeSelectedIdx = null;
            syncSetlist();
          }
          dragOriginOrder = null;
          renderSetlistSongs();
        });
      }

      el.setlistSongList.appendChild(item);
    });

    if (rendered === 0 && q) {
      el.setlistSongList.innerHTML = `<div style="text-align:center;padding:40px;color:var(--text-muted)">No items match "${esc(q)}".</div>`;
    }
  }

  async function syncSetlist() {
    if (!db || !currentSetlistId) return;
    await db.collection('setlists').doc(currentSetlistId).update({
      title: currentSetlist.title,
      showDate: currentSetlist.showDate || '',
      showTime: currentSetlist.showTime || '',
      showEndTime: currentSetlist.showEndTime || '',
      gigDurationMins: parseInt(currentSetlist.gigDurationMins, 10) || 0,
      soundcheckDate: currentSetlist.soundcheckDate || '',
      callTime: currentSetlist.callTime || '',
      soundcheckEndTime: currentSetlist.soundcheckEndTime || '',
      soundcheckDurationMins: parseInt(currentSetlist.soundcheckDurationMins, 10) || 0,
      venue: currentSetlist.venue || '',
      location: currentSetlist.location || '',
      mapUrl: currentSetlist.mapUrl || '',
      notifyMode: currentSetlist.notifyMode || 'auto',
      notifyLeadMins: parseInt(currentSetlist.notifyLeadMins, 10) || 30,
      gigNotes: currentSetlist.gigNotes || '',
      songs: currentSetlist.songs,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  async function toggleSongPlayed(idx) {
    if (!currentSetlist.songs[idx]) return;
    currentSetlist.songs[idx].played = !currentSetlist.songs[idx].played;
    renderSetlistSongs();
    await syncSetlist();
  }

  async function deleteSetlistById(id, title) {
    if (!requireAdmin('delete setlists')) return;
    if (!db || !id) return;
    const ok = await showConfirm({
      title: 'Delete Setlist',
      subtitle: 'This action cannot be undone',
      messageHtml: `Permanently delete setlist <strong>"${esc(title || 'Untitled')}"</strong>? Your songs will remain in the library.`,
      confirmText: 'Delete Setlist',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await db.collection('setlists').doc(id).delete();
      toast('Setlist deleted', 'info');
      if (currentSetlistId === id && currentScreen !== 'home') navBack('#setlists');
    } catch (e) {
      toast(e?.code === 'permission-denied' ? 'Admin sign-in required to delete.' : 'Delete failed', 'error');
    }
  }

  function moveSetlistItem(idx, dir) {
    const target = idx + dir;
    if (!currentSetlist?.songs || target < 0 || target >= currentSetlist.songs.length) return;
    if (setlistArrangeMode) pushArrangeUndo();
    [currentSetlist.songs[idx], currentSetlist.songs[target]] = [currentSetlist.songs[target], currentSetlist.songs[idx]];
    if (setlistArrangeMode && arrangeSelectedIdx === idx) arrangeSelectedIdx = target;
    renderSetlistSongs();
    syncSetlist();
  }

  let addSongActiveTab = 'pick';
  let bulkMatchedRows = [];

  function updateAddSongConfirmLabel() {
    if (!el.btnAddSongConfirm) return;
    if (addSongActiveTab === 'bulk') {
      const songCnt = new Set(bulkMatchedRows.filter(r => r.checked && r.songId).map(r => r.songId)).size;
      const noteCnt = el.bulkAddUnmatchedNotes?.checked ? bulkMatchedRows.filter(r => !r.songId).length : 0;
      const total = songCnt + noteCnt;
      el.btnAddSongConfirm.textContent = total > 0 ? `Add ${songCnt} Song${songCnt !== 1 ? 's' : ''}${noteCnt ? ` + ${noteCnt} Note${noteCnt !== 1 ? 's' : ''}` : ''}` : 'Add Matched';
    } else {
      el.btnAddSongConfirm.textContent = selectedSongIds.size ? `Add Selected (${selectedSongIds.size})` : 'Add Selected';
    }
  }

  function switchAddSongTab(tab) {
    addSongActiveTab = tab === 'bulk' ? 'bulk' : 'pick';
    const isBulk = addSongActiveTab === 'bulk';
    el.addSongTabPick?.classList.toggle('active', !isBulk);
    el.addSongTabBulk?.classList.toggle('active', isBulk);
    el.addSongPanePick?.classList.toggle('hidden', isBulk);
    el.addSongPaneBulk?.classList.toggle('hidden', !isBulk);
    el.addSongModalCard?.classList.toggle('modal-bulk-wide', isBulk);
    updateAddSongConfirmLabel();
    requestAnimationFrame(() => (isBulk ? el.bulkSongInput : el.addSongSearch)?.focus());
  }

  function runBulkMatch() {
    const raw = el.bulkSongInput?.value || '';
    if (!raw.trim()) {
      bulkMatchedRows = [];
      renderBulkMatchResults();
      return;
    }
    const existingIds = new Set((currentSetlist?.songs || []).filter(s => s && s.id).map(s => s.id));
    const autoPicked = new Set();
    const matches = window.DotWavImporter?.matchTracksToLibrary
      ? window.DotWavImporter.matchTracksToLibrary(raw, allSongs)
      : [];
    bulkMatchedRows = matches.map(m => {
      const bestId = m.best?.song?.id || '';
      const alreadyInSetlist = !!(bestId && existingIds.has(bestId));
      const shouldCheck = !!(bestId && !alreadyInSetlist && !autoPicked.has(bestId));
      if (shouldCheck) autoPicked.add(bestId);
      return {
        query: m.query,
        fromMashup: m.fromMashup || '',
        candidates: m.candidates || [],
        songId: bestId,
        score: m.best?.score || 0,
        tier: m.tier,
        alreadyInSetlist,
        checked: shouldCheck
      };
    });
    renderBulkMatchResults();
  }

  function renderBulkMatchResults() {
    if (!el.bulkMatchResults) return;
    if (!bulkMatchedRows.length) {
      if (el.bulkMatchSummary) el.bulkMatchSummary.textContent = 'Paste a list to match songs';
      el.bulkMatchResults.innerHTML = '<div class="bulk-empty-hint">Matched and similar songs from your library will appear here in exact setlist order.</div>';
      updateAddSongConfirmLabel();
      return;
    }
    const highCnt = bulkMatchedRows.filter(r => r.songId && r.tier === 'high').length;
    const simCnt = bulkMatchedRows.filter(r => r.songId && r.tier !== 'high').length;
    const missCnt = bulkMatchedRows.filter(r => !r.songId).length;
    if (el.bulkMatchSummary) {
      el.bulkMatchSummary.textContent = `${highCnt} matched · ${simCnt} similar · ${missCnt} unmatched`;
    }

    const existingIds = new Set((currentSetlist?.songs || []).filter(s => s && s.id).map(s => s.id));
    const sortedLib = [...allSongs].filter(s => s && s.id && s.title).sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    el.bulkMatchResults.innerHTML = '';

    bulkMatchedRows.forEach((row, idx) => {
      const div = document.createElement('div');
      const statusCls = !row.songId ? 'is-unmatched' : (row.tier === 'high' ? 'is-matched' : 'is-similar');
      div.className = `bulk-match-row ${statusCls}`;

      const badgeHtml = !row.songId
        ? '<span class="bm-badge none">No match</span>'
        : (row.alreadyInSetlist
            ? '<span class="bm-badge already">In setlist</span>'
            : (row.tier === 'high'
                ? `<span class="bm-badge high">${row.score >= 0.99 ? 'Exact' : Math.round(row.score * 100) + '%'}</span>`
                : `<span class="bm-badge similar">Similar ${Math.round(row.score * 100)}%</span>`));

      const candIds = new Set((row.candidates || []).map(c => c.song.id));
      const candOpts = (row.candidates || []).map(c => {
        const meta = [c.song.artist, c.song.key].filter(Boolean).join(' · ');
        return `<option value="${esc(c.song.id)}" ${row.songId === c.song.id ? 'selected' : ''}>${Math.round(c.score * 100)}% · ${esc(c.song.title)}${meta ? ` (${esc(meta)})` : ''}</option>`;
      }).join('');
      const otherOpts = sortedLib.filter(s => !candIds.has(s.id)).map(s => {
        const meta = [s.artist, s.key].filter(Boolean).join(' · ');
        return `<option value="${esc(s.id)}" ${row.songId === s.id ? 'selected' : ''}>${esc(s.title)}${meta ? ` (${esc(meta)})` : ''}</option>`;
      }).join('');

      div.innerHTML = `
        <input type="checkbox" class="bulk-row-check" ${row.checked ? 'checked' : ''} ${!row.songId ? 'disabled' : ''} aria-label="Include ${esc(row.query)}">
        <div class="bulk-row-body">
          <div class="bulk-row-top">
            <span class="bulk-row-query" title="${esc(row.query)}"><span class="bulk-row-num">${idx + 1}.</span>${esc(row.query)}${row.fromMashup ? '<span class="bulk-mashup-tag">Mashup</span>' : ''}</span>
            ${badgeHtml}
          </div>
          <select class="bulk-match-select" aria-label="Choose matching song for ${esc(row.query)}">
            <option value="">— Skip / No match —</option>
            ${candOpts ? `<optgroup label="Best Matches">${candOpts}</optgroup>` : ''}
            ${otherOpts ? `<optgroup label="All Library Songs">${otherOpts}</optgroup>` : ''}
          </select>
        </div>`;

      const chk = div.querySelector('.bulk-row-check');
      const sel = div.querySelector('.bulk-match-select');
      chk?.addEventListener('change', () => {
        row.checked = chk.checked;
        updateAddSongConfirmLabel();
      });
      sel?.addEventListener('change', () => {
        row.songId = sel.value;
        const foundCand = (row.candidates || []).find(c => c.song.id === row.songId);
        row.score = foundCand ? foundCand.score : (row.songId ? 1.0 : 0);
        row.tier = !row.songId ? 'none' : (row.score >= 0.85 ? 'high' : 'similar');
        row.alreadyInSetlist = !!(row.songId && existingIds.has(row.songId));
        row.checked = Boolean(row.songId);
        renderBulkMatchResults();
      });
      el.bulkMatchResults.appendChild(div);
    });
    updateAddSongConfirmLabel();
  }

  function openAddSongModal() {
    selectedSongIds.clear();
    bulkMatchedRows = [];
    if (el.addSongSearch) el.addSongSearch.value = '';
    if (el.bulkSongInput) el.bulkSongInput.value = '';
    if (el.bulkAddUnmatchedNotes) el.bulkAddUnmatchedNotes.checked = false;
    el.addSongModal.classList.add('open');
    renderAddSongResults('');
    renderBulkMatchResults();
    switchAddSongTab('pick');
  }

  function renderAddSongResults(q) {
    const query = (q || '').toLowerCase();
    const filtered = allSongs.filter(s =>
      !(currentSetlist?.songs || []).some(sls => sls.id === s.id) &&
      ((s.title || '').toLowerCase().includes(query) || (s.artist || '').toLowerCase().includes(query))
    );
    el.addSongResults.innerHTML = filtered.length ? '' : '<div style="padding:24px;text-align:center;color:var(--text-muted)">No available songs found</div>';
    filtered.forEach(s => {
      const div = document.createElement('div');
      div.className = `modal-song-result ${selectedSongIds.has(s.id) ? 'selected' : ''}`;
      div.innerHTML = `<div class="result-check"></div><div class="result-info"><strong>${esc(s.title || 'Untitled')}</strong><span style="font-size:.76rem;color:var(--text-muted)">${esc(s.artist || 'Unknown')} · ${esc(s.key || 'C')}</span></div>`;
      div.addEventListener('click', () => {
        selectedSongIds.has(s.id) ? selectedSongIds.delete(s.id) : selectedSongIds.add(s.id);
        renderAddSongResults(el.addSongSearch.value);
        updateAddSongConfirmLabel();
      });
      el.addSongResults.appendChild(div);
    });
    updateAddSongConfirmLabel();
  }

  function addSelectedToSetlist() {
    if (addSongActiveTab === 'bulk') {
      const addedIds = new Set();
      let songCount = 0;
      let noteCount = 0;
      const includeNotes = !!el.bulkAddUnmatchedNotes?.checked;
      for (const row of bulkMatchedRows) {
        if (row.checked && row.songId) {
          if (addedIds.has(row.songId)) continue;
          addedIds.add(row.songId);
          currentSetlist.songs.push({ id: row.songId, played: false, transpose: 0 });
          songCount++;
        } else if (!row.songId && includeNotes && row.query) {
          currentSetlist.songs.push({ type: 'note', text: row.query, played: false });
          noteCount++;
        }
      }
      if (!songCount && !noteCount) return toast('No matched songs selected', 'info');
      el.addSongModal.classList.remove('open');
      renderSetlistSongs();
      syncSetlist();
      toast(`Added ${songCount} song${songCount !== 1 ? 's' : ''}${noteCount ? ` and ${noteCount} note${noteCount !== 1 ? 's' : ''}` : ''}`, 'success');
      return;
    }
    if (!selectedSongIds.size) return toast('Select at least one song', 'info');
    selectedSongIds.forEach(id => currentSetlist.songs.push({ id, played: false, transpose: 0 }));
    el.addSongModal.classList.remove('open');
    renderSetlistSongs();
    syncSetlist();
    toast(`Added ${selectedSongIds.size} song(s)`, 'success');
  }

  function openAddNoteModal(editIdx = -1) {
    editingNoteIdx = editIdx;
    el.modalAddNote.querySelector('h2').textContent = editIdx >= 0 ? 'Edit Note' : 'Add Setlist Note';
    el.inputSetlistNote.value = editIdx >= 0 ? (currentSetlist.songs[editIdx]?.text || '') : '';
    el.modalAddNote.classList.add('open');
    el.inputSetlistNote.focus();
  }

  function confirmAddNote() {
    const text = el.inputSetlistNote.value.trim();
    if (!text) return toast('Enter note text', 'error');
    if (editingNoteIdx >= 0) currentSetlist.songs[editingNoteIdx].text = text;
    else currentSetlist.songs.push({ type: 'note', text, played: false });
    el.modalAddNote.classList.remove('open');
    renderSetlistSongs();
    syncSetlist();
  }

  // ═══════════════════════════════════════════════════════
  // PERFORMANCE STAGE MODE
  // ═══════════════════════════════════════════════════════
  function getActivePerfSongData() {
    const sls = currentSetlist?.songs?.[perfSongIdx];
    if (!sls || isSetlistNote(sls)) return null;
    const base = allSongs.find(s => s.id === sls.id);
    if (!base) return null;
    const copy = JSON.parse(JSON.stringify(base));
    const semitones = sls.transpose || 0;
    if (semitones !== 0) {
      const flat = useFlats(copy.key);
      (copy.lines || []).forEach(l => (l.chords || []).forEach(c => { c.name = transposeChord(c.name, semitones, flat); }));
      copy.key = transposeNote(copy.key, semitones, flat);
    }
    return copy;
  }

  function startPerformance(idx, pushState = true) {
    perfSongIdx = idx;
    // Auto-size stage typography & 2-col layout to fill large displays cleanly
    perfFontSize = window.innerWidth >= 1400 ? 20 : (window.innerWidth >= 1024 ? 18 : 16);
    perfTwoCol = window.innerWidth >= 1280;
    syncPerfColButtons();
    showScreen('performance', pushState);
    renderPerformanceSong();
  }

  function renderPerformanceSong() {
    const sls = currentSetlist?.songs?.[perfSongIdx];
    if (!sls) return;
    stopAutoScroll();
    stopMetronome();
    el.perfScrollToggle.classList.remove('active');
    el.perfScrollToggle.querySelector('span').textContent = 'Scroll';
    el.perfPlayedToggle.checked = !!sls.played;

    const songsOnly = currentSetlist.songs.filter(s => !isSetlistNote(s));
    if (isSetlistNote(sls)) {
      el.perfProgress.textContent = 'Note';
      el.perfSongTitle.textContent = sls.text || 'Note';
      el.perfSongArtist.textContent = 'Setlist Note';
      if (el.perfKeyBadge) el.perfKeyBadge.textContent = 'CUE';
      el.perfRagaBadge?.classList.add('hidden');
      el.perfChordsStrip.classList.add('hidden');
      el.btnPerfChords?.classList.remove('active');
      el.perfContent.innerHTML = `<div style="height:60vh;display:flex;align-items:center;justify-content:center;text-align:center;padding:32px;"><h1 style="font-size:2.6rem;color:var(--accent-primary);">${esc(sls.text)}</h1></div>`;
      return;
    }

    const songData = getActivePerfSongData();
    if (!songData) {
      el.perfSongTitle.textContent = songsLoaded ? 'Song not found' : 'Loading…';
      el.perfSongArtist.textContent = '';
      el.perfContent.innerHTML = '';
      return;
    }
    const pos = currentSetlist.songs.slice(0, perfSongIdx + 1).filter(s => !isSetlistNote(s)).length;
    el.perfProgress.textContent = `${pos} / ${songsOnly.length}`;
    el.perfSongTitle.textContent = songData.title || 'Untitled';
    el.perfSongArtist.textContent = songData.artist || 'Unknown';
    if (el.perfKeyBadge) el.perfKeyBadge.textContent = formatDisplayNote(songData.key || 'C') + (songData.keyMode === 'minor' ? 'm' : '');
    const perfRaga = resolveSongRaga(songData);
    if (el.perfRagaBadge) {
      if (perfRaga) {
        el.perfRagaBadge.textContent = perfRaga.name;
        el.perfRagaBadge.classList.remove('hidden');
      } else {
        el.perfRagaBadge.textContent = '';
        el.perfRagaBadge.classList.add('hidden');
      }
    }
    el.perfTransposeVal.textContent = (sls.transpose || 0) > 0 ? `+${sls.transpose}` : String(sls.transpose || 0);
    el.perfTempoVal.textContent = songData.tempo || 120;
    el.perfContent.style.setProperty('--perf-font-size', perfFontSize + 'px');
    el.perfContent.classList.toggle('two-col', perfTwoCol);
    syncPerfColButtons();
    el.btnPerfChords?.classList.toggle('active', perfChordsOpen);
    syncChordPrefControls();
    renderPreviewInto(el.perfContent, songData);
    refreshChordsStrip(el.perfChordsStrip, songData, perfChordsOpen, { simplify: localSimpleChords });
    el.perfMain.scrollTop = 0;
  }

  function toggleAutoScroll() {
    perfScrollActive = !perfScrollActive;
    el.perfScrollToggle.classList.toggle('active', perfScrollActive);
    el.perfScrollToggle.querySelector('span').textContent = perfScrollActive ? 'Stop' : 'Scroll';
    if (perfScrollActive) {
      lastPerfScrollTime = performance.now();
      el.perfMain._frac = el.perfMain.scrollTop;
      perfScrollTimer = setInterval(() => {
        if (!perfScrollActive) return;
        const now = performance.now();
        const delta = Math.min(now - lastPerfScrollTime, 100);
        lastPerfScrollTime = now;
        const norm = Math.max(0.01, Math.min(1, (parseFloat(el.perfScrollSpeed.value) || 45) / 100));
        const maxPxPerSec = window.innerWidth <= 768 ? 58 : (window.innerWidth <= 1080 ? 75 : 95);
        const minPxPerSec = window.innerWidth <= 768 ? 5 : 8;
        const pxPerSec = minPxPerSec + (maxPxPerSec - minPxPerSec) * Math.pow(norm, 1.35);
        el.perfMain._frac = (el.perfMain._frac ?? el.perfMain.scrollTop) + (pxPerSec / 1000) * delta;
        el.perfMain.scrollTop = Math.floor(el.perfMain._frac);
        if (el.perfMain.scrollTop + el.perfMain.clientHeight >= el.perfMain.scrollHeight - 6) {
          stopAutoScroll();
          el.perfScrollToggle.classList.remove('active');
          el.perfScrollToggle.querySelector('span').textContent = 'Scroll';
        }
      }, 30);
    } else stopAutoScroll();
  }
  function stopAutoScroll() {
    perfScrollActive = false;
    if (perfScrollTimer) { clearInterval(perfScrollTimer); perfScrollTimer = null; }
  }

  function parsePerfTimeSig(tsStr) {
    const raw = String(tsStr || '4/4').trim();
    const m = raw.match(/(\d+)\s*\/\s*(\d+)/);
    let num = m ? parseInt(m[1], 10) : 4;
    let den = m ? parseInt(m[2], 10) : 4;
    if (!Number.isFinite(num) || num < 1) num = 4;
    num = Math.min(16, num);
    if (![2, 4, 8, 16].includes(den)) den = 4;
    const presetMap = {
      '2/2':  [3, 1],
      '2/4':  [3, 1],
      '3/4':  [3, 1, 1],
      '3/8':  [3, 1, 1],
      '4/4':  [3, 1, 1, 1],
      '5/4':  [3, 1, 1, 2, 1],
      '5/8':  [3, 1, 1, 2, 1],
      '6/8':  [3, 1, 1, 2, 1, 1],
      '6/4':  [3, 1, 1, 2, 1, 1],
      '7/8':  [3, 1, 1, 2, 1, 1, 1],
      '7/4':  [3, 1, 1, 2, 1, 1, 1],
      '9/8':  [3, 1, 1, 2, 1, 1, 2, 1, 1],
      '11/8': [3, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1],
      '12/8': [3, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1]
    };
    const accents = presetMap[`${num}/${den}`] || Array.from({ length: num }, (_, i) => (i === 0 ? 3 : 1));
    return { num, den, accents };
  }

  function toggleMetronome() {
    metronomeOn = !metronomeOn;
    el.btnPerfMetronome?.classList.toggle('active', metronomeOn);
    if (!metronomeOn) { stopMetronome(); return; }
    const bpm = parseInt(el.perfTempoVal.textContent, 10) || 120;
    const activeSong = getActivePerfSongData();
    const ts = parsePerfTimeSig(activeSong?.timeSignature || '4/4');
    const stepMult = ts.den === 8 && bpm >= 160 ? 1 : (4 / ts.den);
    const ms = Math.max(140, Math.min(2000, Math.round((60000 / bpm) * stepMult)));
    const metroDot = el.btnPerfMetronome?.querySelector('.metro-dot');
    const unitEl = el.btnPerfMetronome?.querySelector('.perf-unit');
    let beatIdx = 0;
    const click = () => {
      const level = ts.accents[beatIdx] || 1;
      const displayBeat = beatIdx + 1;
      if (metroDot) metroDot.classList.toggle('is-downbeat', level >= 2);
      if (unitEl) unitEl.textContent = `${displayBeat}/${ts.num}`;
      if (window.DotWavStudio) {
        window.DotWavStudio.playMetronomeClick(level);
      } else {
        try {
          const ctx = window.__dotwavAudioCtx || (window.__dotwavAudioCtx = new (window.AudioContext || window.webkitAudioContext)());
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = level >= 3 ? 1100 : (level >= 2 ? 880 : 700);
          gain.gain.setValueAtTime(level >= 3 ? 0.16 : 0.1, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(); osc.stop(ctx.currentTime + 0.06);
        } catch (_) {}
      }
      beatIdx = (beatIdx + 1) % ts.num;
    };
    click();
    metronomeTimer = setInterval(click, ms);
  }
  function stopMetronome() {
    metronomeOn = false;
    el.btnPerfMetronome?.classList.remove('active');
    el.btnPerfMetronome?.querySelector('.metro-dot')?.classList.remove('is-downbeat');
    const unitEl = el.btnPerfMetronome?.querySelector('.perf-unit');
    if (unitEl) unitEl.textContent = 'BPM';
    if (metronomeTimer) { clearInterval(metronomeTimer); metronomeTimer = null; }
  }

  // ═══════════════════════════════════════════════════════
  // NAADAN CHORDS IMPORT
  // ═══════════════════════════════════════════════════════
  function openNaadanModal() {
    if (!requireAdmin('add songs')) return;
    el.naadanModal.classList.add('open');
    el.naadanSearch.value = '';
    el.naadanResults.innerHTML = `<div class="naadan-placeholder"><span>Search for a song to import</span></div>`;
    requestAnimationFrame(() => el.naadanSearch.focus());
  }
  window.__openNaadanModal = openNaadanModal;

  async function searchNaadan(q) {
    if (!q.trim()) return;
    el.naadanResults.innerHTML = `<div class="naadan-loading"><span>Searching…</span></div>`;
    try {
      const resp = await fetch(`${NAADAN_API}?s=${encodeURIComponent(q.trim())}`);
      const data = await resp.json();
      const items = data.Items || [];
      if (!items.length) { el.naadanResults.innerHTML = `<div class="naadan-empty">No songs found</div>`; return; }
      const langClass = { TAMIL: 'lang-tamil', HINDI: 'lang-hindi', TELUGU: 'lang-telugu' };
      el.naadanResults.innerHTML = items.map(it => {
        const name = it.song || it.title.split('  -  ')[0].trim();
        return `<div class="naadan-result-item" data-id="${esc(it.postId)}" data-title="${esc(name)}">
          <div class="naadan-result-info">
            <span class="naadan-result-title">${esc(name)}</span>
            <div class="naadan-result-meta">
              ${it.category ? `<span class="naadan-badge ${langClass[it.category] || ''}">${esc(it.category)}</span>` : ''}
              ${it.album ? `<span>${esc(it.album)}</span>` : ''}
              ${it.singers ? `<span>· ${esc(it.singers)}</span>` : ''}
            </div>
          </div>
          <span>&rsaquo;</span>
        </div>`;
      }).join('');
      el.naadanResults.querySelectorAll('.naadan-result-item').forEach(r => r.addEventListener('click', () => importNaadanSong(r.dataset.id, r.dataset.title)));
    } catch (_) { el.naadanResults.innerHTML = `<div class="naadan-empty">Search failed — check connection</div>`; }
  }

  async function importNaadanSong(postId, titleHint) {
    el.naadanModal.classList.remove('open');
    toast('Importing song…', 'info');
    try {
      const resp = await fetch(`${NAADAN_API}/${postId}`);
      const post = await resp.json();
      let headingCapo = 0;
      const sectionHeadingRe = /^(?:intro|verse|chorus|pre[- ]?chorus|bridge|pallavi|anupallavi|charanam|interlude|instrumental|outro|solo|hook|refrain|coda|tag|ending)(?:\s*\d*[A-Za-z]?)?$/i;
      const clean = (post.content || '')
        .replace(/\{start_heading\}([\s\S]*?)\{end_heading\}/gi, (_, inner) => {
          const txt = String(inner || '').trim();
          const cm = txt.match(/\bcapo(?:\s+(?:on|at))?(?:\s+fret)?\s*[:=-]?\s*(\d{1,2})(?:st|nd|rd|th)?(?:\s+fret)?\b/i);
          if (cm) {
            const c = parseInt(cm[1], 10);
            if (c >= 0 && c <= 12) headingCapo = c;
            return '';
          }
          return sectionHeadingRe.test(txt) ? `\n${txt}:\n` : '';
        })
        .replace(/\{start_strumming\}|\{end_strumming\}/gi, '')
        .replace(/\{start_italic\}|\{end_italic\}|\{separator\}/gi, '')
        .replace(/\{[^}]+\}/g, '');
      const parsed = window.DotWavImporter.parseChordSheetText(clean);
      const title = post.song || (post.title || '').split('  -  ')[0].trim() || titleHint;
      const rawScale = post.scale || parsed.key || 'C';
      const norm = normalizeKeyAndMode(rawScale, 'C', parsed.keyMode || 'major');
      const importedCapo = parseInt(post.capo, 10) || headingCapo || parseInt(parsed.capo, 10) || 0;
      const capoConv = convertImportedCapoToConcert(parsed.lines, norm.key, norm.keyMode, importedCapo, !!post.scale || !!parsed.key);
      const tempoNum = Math.round(parseFloat(post.tempo)) || parsed.tempo || 120;
      const timeSignature = String(post.timeSignature || parsed.timeSignature || '').trim();
      currentSongId = null;
      song = {
        title,
        artist: post.singers || parsed.artist || '',
        key: capoConv.key,
        keyMode: norm.keyMode,
        tempo: tempoNum,
        timeSignature,
        raga: '',
        capo: 0,
        transposeAmount: 0,
        preferSharps: false,
        lines: capoConv.lines
      };
      undoStack = []; redoStack = []; updateUndoButtons();
      syncMetaInputs();
      updateTransposeDisplay();
      switchTab('edit');
      showScreen('editor');
      save();
      syncToCloud();
      setCleanSnapshot('Saved to Cloud');
      toast(capoConv.converted ? `"${title}" imported (Capo ${importedCapo} → concert ${capoConv.key})` : `"${title}" imported!`, 'success');
    } catch (_) { toast('Import failed', 'error'); }
  }

  // ═══════════════════════════════════════════════════════
  // VIOLIN & RAGAM REFERENCE (131+ ragams + Custom Ragams)
  // ═══════════════════════════════════════════════════════
  const RAGAM_DATA = [
    { name:'Abheri', abbr:'Ab', tradition:'Carnatic', aroh:'S G2 M1 P N2 S', avaroh:'S N2 D2 P M1 G2 R2 S' },
    { name:'Abhogi', abbr:'Ab', tradition:'Carnatic', aroh:'S R2 G2 M1 D2 S', avaroh:'S D2 M1 G2 R2 S' },
    { name:'Ahiri', abbr:'Ah', tradition:'Carnatic', aroh:'S R1 S G3 M1 P D1 N2 S', avaroh:'S N2 D1 P M1 G3 R1 S' },
    { name:'Amrithavarshini', abbr:'Am', tradition:'Carnatic', aroh:'S G3 M2 P N3 S', avaroh:'S N3 P M2 G3 S' },
    { name:'Ananda Bhairavi', abbr:'An', tradition:'Carnatic', aroh:'S G2 R2 G2 M1 P D2 P S', avaroh:'S N2 D2 P M1 G2 R2 S' },
    { name:'Andolika', abbr:'An', tradition:'Carnatic', aroh:'S R2 M1 P N2 S', avaroh:'S N2 D2 M1 R2 S' },
    { name:'Arabhi', abbr:'Ar', tradition:'Carnatic', aroh:'S R2 M1 P D2 S', avaroh:'S N3 D2 P M1 G3 R2 S' },
    { name:'Asaveri', abbr:'As', tradition:'Carnatic', aroh:'S R1 M1 P D1 S', avaroh:'S N2 S P D1 M1 P R1 G2 R1 S' },
    { name:'Atana', abbr:'At', tradition:'Carnatic', aroh:'S R2 M1 P N3 S', avaroh:'S N3 D2 P M1 P G3 R2 S' },
    { name:'Bageshri', abbr:'Ba', tradition:'Hindustani', aroh:'S G2 M1 D2 N2 S', avaroh:'S N2 D2 M1 G2 R2 S' },
    { name:'Bahudari', abbr:'Ba', tradition:'Carnatic', aroh:'S G3 M1 P D2 N2 S', avaroh:'S N2 P M1 G3 S' },
    { name:'Begada', abbr:'Be', tradition:'Carnatic', aroh:'S G3 R2 G3 M1 P D2 P S', avaroh:'S N2 D2 P M1 G3 R2 S' },
    { name:'Behag', abbr:'Be', tradition:'Carnatic', aroh:'S G3 M1 P N3 D2 N3 S', avaroh:'S N3 D2 P M2 G3 M1 G3 R2 S' },
    { name:'Bhairavi', abbr:'Bh', tradition:'Carnatic', aroh:'S R2 G2 M1 P D2 N2 S', avaroh:'S N2 D1 P M1 G2 R2 S' },
    { name:'Bhoopalam', abbr:'Bh', tradition:'Carnatic', aroh:'S R1 G2 P D1 S', avaroh:'S D1 P G2 R1 S' },
    { name:'Bilahari', abbr:'Bi', tradition:'Carnatic', aroh:'S R2 G3 P D2 S', avaroh:'S N3 D2 P M1 G3 R2 S' },
    { name:'Bowli', abbr:'Bo', tradition:'Carnatic', aroh:'S R1 G3 P D1 S', avaroh:'S N3 D1 P G3 R1 S' },
    { name:'Brindavana Saranga', abbr:'Br', tradition:'Carnatic', aroh:'S R2 M1 P N3 S', avaroh:'S N2 P M1 R2 G2 R2 S' },
    { name:'Chakravakam', abbr:'Ch', tradition:'Carnatic', aroh:'S R1 G3 M1 P D2 N2 S', avaroh:'S N2 D2 P M1 G3 R1 S' },
    { name:'Chala Nattai', abbr:'Ch', tradition:'Carnatic', aroh:'S R3 G3 M1 P D3 N3 S', avaroh:'S N3 D3 P M1 G3 R3 S' },
    { name:'Chandrajyoti', abbr:'Ch', tradition:'Carnatic', aroh:'S R1 G2 M2 P D2 S', avaroh:'S D2 P M2 G2 R1 S' },
    { name:'Chandrakauns', abbr:'Ch', tradition:'Hindustani', aroh:'S G2 M1 D1 N3 S', avaroh:'S N3 D1 M1 G2 S' },
    { name:'Charukesi', abbr:'Ch', tradition:'Carnatic', aroh:'S R2 G3 M1 P D1 N2 S', avaroh:'S N2 D1 P M1 G3 R2 S' },
    { name:'Darbar', abbr:'Da', tradition:'Carnatic', aroh:'S R2 M1 P D2 N2 S', avaroh:'S N2 D2 P M1 R2 G2 G2 R2 S' },
    { name:'Darbari Kanada', abbr:'Da', tradition:'Hindustani', aroh:'S R2 G2 M1 P D1 N2 S', avaroh:'S D1 N2 P M1 P G2 M1 R2 S' },
    { name:'Desh', abbr:'De', tradition:'Hindustani', aroh:'S R2 M1 P N3 S', avaroh:'S N2 D2 P M1 G3 R2 S' },
    { name:'Deva Manohari', abbr:'De', tradition:'Carnatic', aroh:'S R2 M1 P D2 N2 S', avaroh:'S N2 D2 N2 P M1 R2 S' },
    { name:'Devagandhari', abbr:'De', tradition:'Carnatic', aroh:'S R2 M1 P D2 S', avaroh:'S N3 D2 P M1 G3 R2 S' },
    { name:'Dhanyasi', abbr:'Dh', tradition:'Carnatic', aroh:'S G2 M1 P N2 S', avaroh:'S N2 D1 P M1 G2 R1 S' },
    { name:'Dharmavati', abbr:'Dh', tradition:'Carnatic', aroh:'S R2 G2 M2 P D2 N3 S', avaroh:'S N3 D2 P M2 G2 R2 S' },
    { name:'Dwijavanti', abbr:'Dw', tradition:'Carnatic', aroh:'S R2 G3 M1 P D2 S', avaroh:'S N2 D2 P M1 G3 M1 R2 G2 R2 S' },
    { name:'Gambheera Nattai', abbr:'Ga', tradition:'Carnatic', aroh:'S G3 M1 P N3 S', avaroh:'S N3 P M1 G3 S' },
    { name:'Ganamoorthi', abbr:'Ga', tradition:'Carnatic', aroh:'S R1 G1 M1 P D1 N3 S', avaroh:'S N3 D1 P M1 G1 R1 S' },
    { name:'Gowlai', abbr:'Go', tradition:'Carnatic', aroh:'S R1 M1 P N3 S', avaroh:'S N3 P M1 R1 G3 M1 R1 S' },
    { name:'Gowri Manohari', abbr:'Go', tradition:'Carnatic', aroh:'S R2 G2 M1 P D2 N3 S', avaroh:'S N3 D2 P M1 G2 R2 S' },
    { name:'Hamir Kalyani', abbr:'Ha', tradition:'Carnatic', aroh:'S P M2 P D2 N3 S', avaroh:'S N3 D2 P M2 M1 G3 P M1 R2 S' },
    { name:'Hamsadwani', abbr:'Ha', tradition:'Carnatic', aroh:'S R2 G3 P N3 S', avaroh:'S N3 P G3 R2 S' },
    { name:'Hamsanadam', abbr:'Ha', tradition:'Carnatic', aroh:'S R2 M2 P N3 S', avaroh:'S N3 P M2 R2 S' },
    { name:'Hamsanandi', abbr:'Ha', tradition:'Carnatic', aroh:'S R1 G3 M2 D2 N3 S', avaroh:'S N3 D2 M2 G3 R1 S' },
    { name:'Hari Kambhoji', abbr:'Ha', tradition:'Carnatic', aroh:'S R2 G3 M1 P D2 N2 S', avaroh:'S N2 D2 P M1 G3 R2 S' },
    { name:'Hemavati', abbr:'He', tradition:'Carnatic', aroh:'S R2 G2 M2 P D2 N2 S', avaroh:'S N2 D2 P M2 G2 R2 S' },
    { name:'Hindolam', abbr:'Hi', tradition:'Carnatic', aroh:'S G2 M1 D1 N2 S', avaroh:'S N2 D1 M1 G2 S' },
    { name:'Huseni', abbr:'Hu', tradition:'Carnatic', aroh:'S R2 G2 M1 P N2 D2 N2 S', avaroh:'S N2 D1 P M1 G2 R2 S' },
    { name:'Jaganmohini', abbr:'Ja', tradition:'Carnatic', aroh:'S G3 M1 P N3 S', avaroh:'S N3 P M1 G3 R1 S' },
    { name:'Janaranjani', abbr:'Ja', tradition:'Carnatic', aroh:'S R2 G3 M1 P D2 P N3 S', avaroh:'S D2 P M1 R2 S' },
    { name:'Jayanthashri', abbr:'Ja', tradition:'Carnatic', aroh:'S G2 M1 D1 N2 S', avaroh:'S N2 D1 M1 P M1 G2 S' },
    { name:'Kadanakuthoohalam', abbr:'Ka', tradition:'Carnatic', aroh:'S R2 M1 D2 N3 G3 P S', avaroh:'S N3 D2 P M1 G3 R2 S' },
    { name:'Kalavati', abbr:'Ka', tradition:'Carnatic', aroh:'S R2 M1 P D2 S', avaroh:'S D2 P M1 R2 S' },
    { name:'Kalyana Vasantham', abbr:'Ka', tradition:'Carnatic', aroh:'S G2 M1 D1 N3 S', avaroh:'S N3 D1 P M1 G2 R2 S' },
    { name:'Kalyani', abbr:'Ka', tradition:'Carnatic', aroh:'S R2 G3 M2 P D2 N3 S', avaroh:'S N3 D2 P M2 G3 R2 S' },
    { name:'Kamala Manohari', abbr:'Ka', tradition:'Carnatic', aroh:'S G3 M1 P N3 S', avaroh:'S N3 D2 P M1 G3 S' },
    { name:'Kambhoji', abbr:'Ka', tradition:'Carnatic', aroh:'S R2 G3 M1 P D2 S', avaroh:'S N2 D2 P M1 G3 R2 S' },
    { name:'Kanada', abbr:'Ka', tradition:'Carnatic', aroh:'S R2 G2 M1 D2 N2 S', avaroh:'S N2 P M1 G2 M1 R2 S' },
    { name:'Kannada', abbr:'Ka', tradition:'Carnatic', aroh:'S G3 M1 P M1 D2 N3 S', avaroh:'S N3 S D2 P M1 G3 M1 R2 S' },
    { name:'Kannada Gowlai', abbr:'Ka', tradition:'Carnatic', aroh:'S R2 G2 M1 P N2 S', avaroh:'S N2 D2 P M1 G2 S' },
    { name:'Kapi', abbr:'Ka', tradition:'Carnatic', aroh:'S R2 M1 P N3 S', avaroh:'S N2 D2 N2 P M1 G2 R2 S' },
    { name:'Kharaharapriya', abbr:'Kh', tradition:'Carnatic', aroh:'S R2 G2 M1 P D2 N2 S', avaroh:'S N2 D2 P M1 G2 R2 S' },
    { name:'Karna Ranjani', abbr:'Ka', tradition:'Carnatic', aroh:'S R2 G2 M1 P D2 S', avaroh:'S N2 D2 P M1 G2 R2 S' },
    { name:'Kedara Gowlai', abbr:'Ke', tradition:'Carnatic', aroh:'S R2 M1 P N2 S', avaroh:'S N2 D2 P M1 G3 R2 S' },
    { name:'Kedaram', abbr:'Ke', tradition:'Carnatic', aroh:'S M1 G3 M1 P N3 S', avaroh:'S N3 P M1 G3 R2 S' },
    { name:'Keeravani', abbr:'Ke', tradition:'Carnatic', aroh:'S R2 G2 M1 P D1 N3 S', avaroh:'S N3 D1 P M1 G2 R2 S' },
    { name:'Khamas', abbr:'Kh', tradition:'Carnatic', aroh:'S M1 G3 M1 P D2 N2 S', avaroh:'S N2 D2 P M1 G3 R2 S' },
    { name:'Kuntalavarali', abbr:'Ku', tradition:'Carnatic', aroh:'S M1 P D2 N2 S', avaroh:'S N2 D2 P M1 S' },
    { name:'Kurinji', abbr:'Ku', tradition:'Carnatic', aroh:'S N3 S R2 G3 M1 P D2', avaroh:'D2 P M1 G3 R2 S N3 S' },
    { name:'Lalitha', abbr:'La', tradition:'Carnatic', aroh:'S R1 G3 M1 D1 N3 S', avaroh:'S N3 D1 M1 G3 R1 S' },
    { name:'Lathangi', abbr:'La', tradition:'Carnatic', aroh:'S R2 G3 M2 P D1 N3 S', avaroh:'S N3 D1 P M2 G3 R2 S' },
    { name:'Maand', abbr:'Ma', tradition:'Carnatic', aroh:'S G3 M1 P D2 S', avaroh:'S N3 D2 P M1 G3 R2 S' },
    { name:'Madhuvanti', abbr:'Ma', tradition:'Hindustani', aroh:'S G2 M2 P N3 S', avaroh:'S N3 D2 P M2 G2 R2 S' },
    { name:'Madhyamavati', abbr:'Ma', tradition:'Carnatic', aroh:'S R2 M1 P N2 S', avaroh:'S N2 P M1 R2 S' },
    { name:'Malahari', abbr:'Ma', tradition:'Carnatic', aroh:'S R1 M1 P D1 S', avaroh:'S D1 P M1 G3 R1 S' },
    { name:'Malayamarutham', abbr:'Ma', tradition:'Carnatic', aroh:'S R1 G3 P D2 N2 S', avaroh:'S N2 D2 P G3 R1 S' },
    { name:'Mandari', abbr:'Ma', tradition:'Carnatic', aroh:'S R1 G3 M2 P N3 S', avaroh:'S N3 P M2 G3 R1 S' },
    { name:'Manirangu', abbr:'Ma', tradition:'Carnatic', aroh:'S R2 M1 P N2 S', avaroh:'S N2 P M1 G2 R2 S' },
    { name:'Mayamalavagowlai', abbr:'Ma', tradition:'Carnatic', aroh:'S R1 G3 M1 P D1 N3 S', avaroh:'S N3 D1 P M1 G3 R1 S' },
    { name:'Mohana Kalyani', abbr:'Mo', tradition:'Carnatic', aroh:'S R2 G3 P D2 S', avaroh:'S N3 D2 P M2 G3 R2 S' },
    { name:'Mohanam', abbr:'Mo', tradition:'Carnatic', aroh:'S R2 G3 P D2 S', avaroh:'S D2 P G3 R2 S' },
    { name:'Mukhari', abbr:'Mu', tradition:'Carnatic', aroh:'S R2 M1 P N2 D1 S', avaroh:'S N2 D1 P M1 G2 R2 S' },
    { name:'Nadanamakriya', abbr:'Na', tradition:'Carnatic', aroh:'S R1 G3 M1 P D1 N3', avaroh:'N3 D1 P M1 G3 R1 S N3' },
    { name:'Nagaswarali', abbr:'Na', tradition:'Carnatic', aroh:'S G3 M1 P D2 S', avaroh:'S D2 P M1 G3 S' },
    { name:'Nalinakanthi', abbr:'Na', tradition:'Carnatic', aroh:'S G3 R2 M1 P N3 S', avaroh:'S N3 P M1 G3 R2 S' },
    { name:'Nasikabhooshani', abbr:'Na', tradition:'Carnatic', aroh:'S R3 G3 M2 P D2 N2 S', avaroh:'S N2 D2 P M2 G3 R3 S' },
    { name:'Natabhairavi', abbr:'Na', tradition:'Carnatic', aroh:'S R2 G2 M1 P D1 N2 S', avaroh:'S N2 D1 P M1 G2 R2 S' },
    { name:'Nattai', abbr:'Na', tradition:'Carnatic', aroh:'S R3 G3 M1 P D3 N3 S', avaroh:'S N3 P M1 R3 S' },
    { name:'Nattai Kurinji', abbr:'Na', tradition:'Carnatic', aroh:'S R2 G3 M1 N2 D2 N2 P D2 N2 S', avaroh:'S N2 D2 M1 G3 M1 P G3 R2 S' },
    { name:'Navarasa Kanada', abbr:'Na', tradition:'Carnatic', aroh:'S G2 M1 P S', avaroh:'S N2 D2 M1 G2 R2 S' },
    { name:'Nayaki', abbr:'Na', tradition:'Carnatic', aroh:'S R2 M1 P D2 N2 D2 P S', avaroh:'S N2 D2 P M1 R2 G2 R2 S' },
    { name:'Neelambari', abbr:'Ne', tradition:'Carnatic', aroh:'S R2 G3 M1 P D2 P N3 S', avaroh:'S N3 P M1 G3 R2 G3 S' },
    { name:'Neethimathi', abbr:'Ne', tradition:'Carnatic', aroh:'S R2 G2 M2 P D3 N3 S', avaroh:'S N3 D3 P M2 G2 R2 S' },
    { name:'Pantuvarali', abbr:'Pa', tradition:'Carnatic', aroh:'S R1 G3 M2 P D1 N3 S', avaroh:'S N3 D1 P M2 G3 R1 S' },
    { name:'Poornachandrika', abbr:'Po', tradition:'Carnatic', aroh:'S R2 G3 M1 P D2 P S', avaroh:'S N3 P D2 P M1 G3 R2 S' },
    { name:'Poorvikalyani', abbr:'Po', tradition:'Carnatic', aroh:'S R1 G3 M2 P D2 N3 S', avaroh:'S N3 D2 P M2 G3 R1 S' },
    { name:'Punnagavarali', abbr:'Pu', tradition:'Carnatic', aroh:'N2 S R1 G2 M1 P D1 N2', avaroh:'N2 D1 P M1 G2 R1 S N2' },
    { name:'Ramapriya', abbr:'Ra', tradition:'Carnatic', aroh:'S R1 G3 M2 P D2 N2 S', avaroh:'S N2 D2 P M2 G3 R1 S' },
    { name:'Ranjani', abbr:'Ra', tradition:'Carnatic', aroh:'S R2 G2 M2 D2 S', avaroh:'S N3 D2 M2 G2 S' },
    { name:'Rasikapriya', abbr:'Ra', tradition:'Carnatic', aroh:'S R3 G3 M2 P D3 N3 S', avaroh:'S N3 D3 P M2 G3 R3 S' },
    { name:'Rathipathipriya', abbr:'Ra', tradition:'Carnatic', aroh:'S R2 G2 P N3 S', avaroh:'S N3 P G2 R2 S' },
    { name:'Reethigowlai', abbr:'Re', tradition:'Carnatic', aroh:'S G2 R2 G2 M1 N2 D2 M1 N2 N2 S', avaroh:'S N2 D2 M1 G2 M1 P M1 G2 R2 S' },
    { name:'Revagupti', abbr:'Re', tradition:'Carnatic', aroh:'S R1 G3 P D1 S', avaroh:'S D1 P G3 R1 S' },
    { name:'Revati', abbr:'Re', tradition:'Carnatic', aroh:'S R1 M1 P N2 S', avaroh:'S N2 P M1 R1 S' },
    { name:'Sahana', abbr:'Sa', tradition:'Carnatic', aroh:'S R2 G3 M1 P M1 D2 N2 S', avaroh:'S N2 D2 P M1 G3 M1 R2 G3 R2 S' },
    { name:'Sama', abbr:'Sa', tradition:'Carnatic', aroh:'S R2 M1 P D2 S', avaroh:'S D2 P M1 G3 R2 S' },
    { name:'Saramati', abbr:'Sa', tradition:'Carnatic', aroh:'S R2 G2 M1 P D1 N2 S', avaroh:'S N2 D1 M1 G2 S' },
    { name:'Saranga', abbr:'Sa', tradition:'Carnatic', aroh:'S R2 G3 M2 P D2 N3 S', avaroh:'S N3 D2 P M2 R2 G3 M1 R2 S' },
    { name:'Sarasangi', abbr:'Sa', tradition:'Carnatic', aroh:'S R2 G3 M1 P D1 N3 S', avaroh:'S N3 D1 P M1 G3 R2 S' },
    { name:'Saraswathi', abbr:'Sa', tradition:'Carnatic', aroh:'S R2 M2 P D2 S', avaroh:'S N2 D2 P M2 R2 S' },
    { name:'Saveri', abbr:'Sa', tradition:'Carnatic', aroh:'S R1 M1 P D1 S', avaroh:'S N3 D1 P M1 G3 R1 S' },
    { name:'Senjurutti', abbr:'Se', tradition:'Carnatic', aroh:'D2 S R2 G3 M1 P D2 N2', avaroh:'N2 D2 P M1 G3 R2 S N2 D2 S' },
    { name:'Shankarabaranam', abbr:'Sh', tradition:'Carnatic', aroh:'S R2 G3 M1 P D2 N3 S', avaroh:'S N3 D2 P M1 G3 R2 S' },
    { name:'Shanmukhapriya', abbr:'Sh', tradition:'Carnatic', aroh:'S R2 G2 M2 P D1 N2 S', avaroh:'S N2 D1 P M2 G2 R2 S' },
    { name:'Shri Ragam', abbr:'Sh', tradition:'Carnatic', aroh:'S R2 M1 P N2 S', avaroh:'S N2 P D2 N2 P M1 R2 G2 R2 S' },
    { name:'Simhendramadhyamam', abbr:'Si', tradition:'Carnatic', aroh:'S R2 G2 M2 P D1 N3 S', avaroh:'S N3 D1 P M2 G2 R2 S' },
    { name:'Sindhu Bhairavi', abbr:'Si', tradition:'Carnatic', aroh:'S R2 G2 M1 G2 P D1 N2 S', avaroh:'S N2 D1 P M1 G2 R1 S' },
    { name:'Sivaranjani', abbr:'Si', tradition:'Carnatic', aroh:'S R2 G2 P D2 S', avaroh:'S D2 P G2 R2 S' },
    { name:'Sowrashtram', abbr:'So', tradition:'Carnatic', aroh:'S R1 G3 M1 P M1 D2 N3 S', avaroh:'S N3 D2 P M1 G3 R1 S' },
    { name:'Sriranjani', abbr:'Sr', tradition:'Carnatic', aroh:'S R2 G2 M1 D2 N2 S', avaroh:'S N2 D2 M1 G2 R2 S' },
    { name:'Subha Pantuvarali', abbr:'Su', tradition:'Carnatic', aroh:'S R1 G2 M2 P D1 N3 S', avaroh:'S N3 D1 P M2 G2 R1 S' },
    { name:'Suddha Dhanyasi', abbr:'Su', tradition:'Carnatic', aroh:'S G2 M1 P N2 S', avaroh:'S N2 P M1 G2 S' },
    { name:'Suddha Saveri', abbr:'Su', tradition:'Carnatic', aroh:'S R2 M1 P D2 S', avaroh:'S D2 P M1 R2 S' },
    { name:'Sumanesaranjani', abbr:'Su', tradition:'Carnatic', aroh:'S G2 M1 P N3 S', avaroh:'S N3 P M1 G2 S' },
    { name:'Sunadavinodini', abbr:'Su', tradition:'Carnatic', aroh:'S G3 M2 D2 N3 S', avaroh:'S N3 D2 M2 G3 S' },
    { name:'Surutti', abbr:'Su', tradition:'Carnatic', aroh:'S R2 M1 P N2 S', avaroh:'S N2 D2 P M1 G3 P M1 R2 S' },
    { name:'Surya', abbr:'Su', tradition:'Carnatic', aroh:'S G3 M1 D1 N3 S', avaroh:'S N3 D1 M1 G3 S' },
    { name:'Thilang', abbr:'Th', tradition:'Carnatic', aroh:'S G3 M1 P N3 S', avaroh:'S N2 P M1 G3 S' },
    { name:'Thodi', abbr:'Th', tradition:'Carnatic', aroh:'S R1 G2 M1 P D1 N2 S', avaroh:'S N2 D1 P M1 G2 R1 S' },
    { name:'Vachaspati', abbr:'Va', tradition:'Carnatic', aroh:'S R2 G3 M2 P D2 N2 S', avaroh:'S N2 D2 P M2 G3 R2 S' },
    { name:'Valaji', abbr:'Va', tradition:'Carnatic', aroh:'S G3 P D2 N2 S', avaroh:'S N2 D2 P G3 S' },
    { name:'Varali', abbr:'Va', tradition:'Carnatic', aroh:'S G1 R1 G1 M2 P D1 N3 S', avaroh:'S N3 D1 P M2 G1 R1 S' },
    { name:'Varamu', abbr:'Va', tradition:'Carnatic', aroh:'S R2 G2 M1 D2 N3 S', avaroh:'S N3 D2 M1 G2 R2 S' },
    { name:'Vasantha', abbr:'Va', tradition:'Carnatic', aroh:'S M1 G3 M1 D2 N3 S', avaroh:'S N3 D2 M1 G3 R1 S' },
    { name:'Vasanthi', abbr:'Va', tradition:'Carnatic', aroh:'S R1 G3 P D1 S', avaroh:'S D1 P G3 R1 S' },
    { name:'Vijayanagari', abbr:'Vi', tradition:'Carnatic', aroh:'S R2 G2 M2 P D2 S', avaroh:'S D2 P M2 G2 R2 S' },
    { name:'Yadukula Kambhoji', abbr:'Ya', tradition:'Carnatic', aroh:'S R2 M1 P D2 S', avaroh:'S N2 D2 P M1 G3 R2 S' },
    { name:'Yamuna Kalyani', abbr:'Ya', tradition:'Carnatic', aroh:'S R2 G3 M2 P D2 S', avaroh:'S D2 P M2 P G3 M1 R2 S' },
    { name:'Ahir Bhairav', abbr:'AB', tradition:'Hindustani', aroh:'S R1 G3 M1 P D2 N2 S', avaroh:'S N2 D2 P M1 G3 R1 S' },
    { name:'Asavari', abbr:'As', tradition:'Hindustani', aroh:'S R2 G2 M1 P D1 N2 S', avaroh:'S N2 D1 P M1 G2 R2 S' },
    { name:'Bhairav', abbr:'Bv', tradition:'Hindustani', aroh:'S R1 G3 M1 P D1 N3 S', avaroh:'S N3 D1 P M1 G3 R1 S' },
    { name:'Bhimpalasi', abbr:'Bp', tradition:'Hindustani', aroh:'S G2 M1 P N2 S', avaroh:'S N2 D2 P M1 G2 R2 S' },
    { name:'Bhupali', abbr:'Bh', tradition:'Hindustani', aroh:'S R2 G3 P D2 S', avaroh:'S D2 P G3 R2 S' },
    { name:'Bilawal', abbr:'Bi', tradition:'Hindustani', aroh:'S R2 G3 M1 P D2 N3 S', avaroh:'S N3 D2 P M1 G3 R2 S' },
    { name:'Dwijavanthi', abbr:'Dw', tradition:'Carnatic', aroh:'S R2 M1 G3 M1 P D2 S', avaroh:'S N2 D2 P M1 G3 M1 R2 G2 R2 S' },
    { name:'Gourimanohari', abbr:'Gm', tradition:'Carnatic', aroh:'S R2 G2 M1 P D2 N3 S', avaroh:'S N3 D2 P M1 G2 R2 S' },
    { name:'Hamsadhwani', abbr:'Ha', tradition:'Carnatic', aroh:'S R2 G3 P N3 S', avaroh:'S N3 P G3 R2 S' },
    { name:'Harikambhoji', abbr:'Hk', tradition:'Carnatic', aroh:'S R2 G3 M1 P D2 N2 S', avaroh:'S N2 D2 P M1 G3 R2 S' },
    { name:'Jaijaiwanti', abbr:'Jj', tradition:'Hindustani', aroh:'S R2 G3 M1 P N3 S', avaroh:'S N2 D2 P M1 G3 R2 G2 R2 S' },
    { name:'Kafi', abbr:'Kf', tradition:'Hindustani', aroh:'S R2 G2 M1 P D2 N2 S', avaroh:'S N2 D2 P M1 G2 R2 S' },
    { name:'Khamaj', abbr:'Km', tradition:'Hindustani', aroh:'S G3 M1 P D2 N3 S', avaroh:'S N2 D2 P M1 G3 R2 S' },
    { name:'Malkauns', abbr:'Mk', tradition:'Hindustani', aroh:'S G2 M1 D1 N2 S', avaroh:'S N2 D1 M1 G2 S' },
    { name:'Multani', abbr:'Mu', tradition:'Hindustani', aroh:'S G2 M2 P N3 S', avaroh:'S N3 D1 P M2 G2 R1 S' },
    { name:'Pahadi', abbr:'Pa', tradition:'Hindustani', aroh:'S R2 G3 P D2 S', avaroh:'S N3 D2 P M1 G3 R2 S' },
    { name:'Tilak Kamod', abbr:'TK', tradition:'Hindustani', aroh:'S R2 G3 S R2 M1 P N3 S', avaroh:'S P D2 M1 G3 S R2 G3 S' },
    { name:'Yaman', abbr:'Ya', tradition:'Hindustani', aroh:'S R2 G3 M2 P D2 N3 S', avaroh:'S N3 D2 P M2 G3 R2 S' },
    { name:'Major Scale', abbr:'Ma', tradition:'Western', aroh:'S R2 G3 M1 P D2 N3 S', avaroh:'S N3 D2 P M1 G3 R2 S' },
    { name:'Natural Minor', abbr:'Na', tradition:'Western', aroh:'S R2 G2 M1 P D1 N2 S', avaroh:'S N2 D1 P M1 G2 R2 S' },
    { name:'Harmonic Minor', abbr:'Ha', tradition:'Western', aroh:'S R2 G2 M1 P D1 N3 S', avaroh:'S N3 D1 P M1 G2 R2 S' },
    { name:'Melodic Minor', abbr:'Me', tradition:'Western', aroh:'S R2 G2 M1 P D2 N3 S', avaroh:'S N2 D1 P M1 G2 R2 S' },
    { name:'Dorian Mode', abbr:'Do', tradition:'Western', aroh:'S R2 G2 M1 P D2 N2 S', avaroh:'S N2 D2 P M1 G2 R2 S' },
    { name:'Mixolydian Mode', abbr:'Mi', tradition:'Western', aroh:'S R2 G3 M1 P D2 N2 S', avaroh:'S N2 D2 P M1 G3 R2 S' },
    { name:'Major Pentatonic', abbr:'Ma', tradition:'Western', aroh:'S R2 G3 P D2 S', avaroh:'S D2 P G3 R2 S' },
    { name:'Minor Pentatonic', abbr:'Mi', tradition:'Western', aroh:'S G2 M1 P N2 S', avaroh:'S N2 P M1 G2 S' }
  ];

  // Aliases & curated film-song → raga reference map (partial coverage; never invents fake ragas)
  const RAGA_ALIASES = {
    'shankarabharanam': 'Shankarabaranam',
    'sankarabharanam': 'Shankarabaranam',
    'shivaranjani': 'Sivaranjani',
    'shuddha saveri': 'Suddha Saveri',
    'shuddha dhanyasi': 'Suddha Dhanyasi',
    'charukeshi': 'Charukesi',
    'kirwani': 'Keeravani',
    'keeravaani': 'Keeravani',
    'todi': 'Thodi',
    'hanumatodi': 'Thodi',
    'tilang': 'Thilang',
    'sindhubhairavi': 'Sindhu Bhairavi',
    'mayamalavagowla': 'Mayamalavagowlai',
    'khamaj': 'Khamaj',
    'bhoopali': 'Bhupali',
    'mohan': 'Mohanam',
    'kalyan': 'Kalyani',
    'dwijavanti': 'Dwijavanthi',
    'jayjaywanti': 'Jaijaiwanti',
    'asavari': 'Asavari',
    'bhairav': 'Bhairav',
    'harikamboji': 'Harikambhoji'
  };

  const SONG_RAGA_HINTS = [
    { keys: ['mitwa', 'mithuva'], raga: 'Khamaj' },
    { keys: ['munbe vaa', 'munbe va'], raga: 'Multani' },
    { keys: ['ennavale', 'en avale'], raga: 'Keeravani' },
    { keys: ['aayiram kannumayi', 'ayiram kanavayi', 'ayiram kannumai'], raga: 'Shankarabaranam' },
    { keys: ['vennila chandana', 'venila chandan'], raga: 'Manirangu' },
    { keys: ['phir le aya dil', 'phir le ava dil'], raga: 'Tilak Kamod' },
    { keys: ['bawra mann'], raga: 'Charukesi' },
    { keys: ['ishq sufiyana'], raga: 'Bhupali' },
    { keys: ['apna bana le', 'apna bana'], raga: 'Bhairavi' },
    { keys: ['pinneyum pinneyum'], raga: 'Keeravani' },
    { keys: ['mizhiyoram'], raga: 'Desh' },
    { keys: ['malare'], raga: 'Kalyani' },
    { keys: ['mazhaye thoomazhaye', 'mazhaye'], raga: 'Mohanam' },
    { keys: ['mudhal nee'], raga: 'Natabhairavi' },
    { keys: ['lailakame'], raga: 'Keeravani' },
    { keys: ['aaradhike'], raga: 'Suddha Saveri' },
    { keys: ['thaniye'], raga: 'Shankarabaranam' },
    { keys: ['harimuraleeravam', 'hari muraleeravam'], raga: 'Sindhu Bhairavi' },
    { keys: ['devasabhathalam'], raga: 'Mohanam' },
    { keys: ['oru rathri koodi'], raga: 'Kharaharapriya' },
    { keys: ['lag ja gale'], raga: 'Pahadi' },
    { keys: ['kun faya kun'], raga: 'Bhimpalasi' },
    { keys: ['channa mereya'], raga: 'Charukesi' },
    { keys: ['vaseegara'], raga: 'Khamas' },
    { keys: ['pachai nirame'], raga: 'Abheri' },
    { keys: ['uyire'], raga: 'Charukesi' },
    { keys: ['tum hi ho'], raga: 'Natabhairavi' },
    { keys: ['chaiyya chaiyya'], raga: 'Bhairavi' },
    { keys: ['tere bina'], raga: 'Yaman' },
    { keys: ['kal ho naa ho'], raga: 'Bilawal' },
    { keys: ['kesariya'], raga: 'Bilawal' },
    { keys: ['kabira'], raga: 'Bilawal' },
    { keys: ['aaj jaane ki zid'], raga: 'Yaman' },
    { keys: ['mere dholna'], raga: 'Bhairavi' },
    { keys: ['piya bole', 'piyu bole'], raga: 'Dwijavanthi' },
    { keys: ['nee kavithaigala'], raga: 'Neelambari' }
  ];

  const RAGA_STYLE_KEY = 'dotwav-raga-tradition';
  const SONG_RAGA_OVERRIDES_KEY = 'dotwav-song-raga-overrides';
  let preferredRagaStyle = (() => {
    try {
      const v = localStorage.getItem(RAGA_STYLE_KEY);
      return v === 'hindustani' ? 'hindustani' : 'carnatic';
    } catch (_) {
      return 'carnatic';
    }
  })();
  let localSongRagaOverrides = (() => {
    try {
      return JSON.parse(localStorage.getItem(SONG_RAGA_OVERRIDES_KEY) || '{}') || {};
    } catch (_) {
      return {};
    }
  })();
  function persistSongRagaOverrides() {
    try { localStorage.setItem(SONG_RAGA_OVERRIDES_KEY, JSON.stringify(localSongRagaOverrides)); } catch (_) {}
  }
  function getSongOverrideKey(songId, title) {
    if (songId) return `id:${songId}`;
    const tn = normalizeRagaQuery(title || '');
    return tn ? `t:${tn}` : '';
  }
  function getSongRagaOverride(targetSong) {
    if (!targetSong) return null;
    if (targetSong.id && localSongRagaOverrides[`id:${targetSong.id}`]) {
      return localSongRagaOverrides[`id:${targetSong.id}`];
    }
    const tn = normalizeRagaQuery(targetSong.title || '');
    if (tn && localSongRagaOverrides[`t:${tn}`]) {
      return localSongRagaOverrides[`t:${tn}`];
    }
    return null;
  }
  let activeSongRagaTimers = [];

  const RAGA_EQUIVALENTS = {
    'Khamaj':          { carnatic: 'Khamas',          hindustani: 'Khamaj' },
    'Khamas':          { carnatic: 'Khamas',          hindustani: 'Khamaj' },
    'Bhupali':         { carnatic: 'Mohanam',         hindustani: 'Bhupali' },
    'Mohanam':         { carnatic: 'Mohanam',         hindustani: 'Bhupali' },
    'Yaman':           { carnatic: 'Kalyani',         hindustani: 'Yaman' },
    'Kalyani':         { carnatic: 'Kalyani',         hindustani: 'Yaman' },
    'Bilawal':         { carnatic: 'Shankarabaranam', hindustani: 'Bilawal' },
    'Shankarabaranam': { carnatic: 'Shankarabaranam', hindustani: 'Bilawal' },
    'Kafi':            { carnatic: 'Kharaharapriya',  hindustani: 'Kafi' },
    'Kharaharapriya':  { carnatic: 'Kharaharapriya',  hindustani: 'Kafi' },
    'Bhimpalasi':      { carnatic: 'Abheri',          hindustani: 'Bhimpalasi' },
    'Abheri':          { carnatic: 'Abheri',          hindustani: 'Bhimpalasi' },
    'Malkauns':        { carnatic: 'Hindolam',        hindustani: 'Malkauns' },
    'Hindolam':        { carnatic: 'Hindolam',        hindustani: 'Malkauns' },
    'Ahir Bhairav':    { carnatic: 'Chakravakam',     hindustani: 'Ahir Bhairav' },
    'Chakravakam':     { carnatic: 'Chakravakam',     hindustani: 'Ahir Bhairav' },
    'Bageshri':        { carnatic: 'Sriranjani',      hindustani: 'Bageshri' },
    'Sriranjani':      { carnatic: 'Sriranjani',      hindustani: 'Bageshri' },
    'Multani':         { carnatic: 'Thodi',           hindustani: 'Multani' },
    'Thodi':           { carnatic: 'Thodi',           hindustani: 'Multani' },
    'Pahadi':          { carnatic: 'Mohanam',         hindustani: 'Pahadi' },
    'Bhairavi':        { carnatic: 'Sindhu Bhairavi', hindustani: 'Bhairavi' },
    'Sindhu Bhairavi': { carnatic: 'Sindhu Bhairavi', hindustani: 'Bhairavi' },
    'Tilak Kamod':     { carnatic: 'Desh',            hindustani: 'Tilak Kamod' },
    'Desh':            { carnatic: 'Desh',            hindustani: 'Tilak Kamod' },
    'Natabhairavi':    { carnatic: 'Natabhairavi',    hindustani: 'Asavari' },
    'Asavari':         { carnatic: 'Natabhairavi',    hindustani: 'Asavari' },
    'Mayamalavagowlai':{ carnatic: 'Mayamalavagowlai',hindustani: 'Bhairav' },
    'Bhairav':         { carnatic: 'Mayamalavagowlai',hindustani: 'Bhairav' },
    'Harikambhoji':    { carnatic: 'Harikambhoji',    hindustani: 'Khamaj' },
    'Dwijavanthi':     { carnatic: 'Dwijavanthi',     hindustani: 'Jaijaiwanti' },
    'Jaijaiwanti':     { carnatic: 'Dwijavanthi',     hindustani: 'Jaijaiwanti' }
  };

  function setPreferredRagaStyle(style) {
    const next = style === 'hindustani' ? 'hindustani' : 'carnatic';
    if (next === preferredRagaStyle) return;
    preferredRagaStyle = next;
    try { localStorage.setItem(RAGA_STYLE_KEY, next); } catch (_) {}
    if (currentScreen === 'performance' && currentSetlist) renderPerformanceSong();
    if (currentScreen === 'setlist' && currentSetlist) renderSetlistSongs();
    if (el.previewContent) renderPreview();
  }

  function applyRagaTradition(base) {
    if (!base) return null;
    if (base.hasCustomScale) {
      return { ...base, altName: base.altName || '', activeStyle: preferredRagaStyle };
    }
    const eq = RAGA_EQUIVALENTS[base.name];
    if (eq && eq[preferredRagaStyle]) {
      const targetName = eq[preferredRagaStyle];
      const mapped = findRagamByName(targetName);
      if (mapped) {
        const alt = preferredRagaStyle === 'carnatic' ? eq.hindustani : eq.carnatic;
        return {
          ...mapped,
          source: base.source,
          altName: alt && alt !== mapped.name ? alt : '',
          activeStyle: preferredRagaStyle
        };
      }
    }
    return { ...base, altName: '', activeStyle: preferredRagaStyle };
  }

  const PARENT_RAGA_PROFILES = [
    { name: 'Shankarabaranam',    mode: 'major', pcs: [0,2,4,5,7,9,11], tieBonus: 0.025 },
    { name: 'Harikambhoji',       mode: 'major', pcs: [0,2,4,5,7,9,10], tieBonus: 0.005 },
    { name: 'Kalyani',            mode: 'major', pcs: [0,2,4,6,7,9,11], tieBonus: 0.005 },
    { name: 'Charukesi',          mode: 'major', pcs: [0,2,4,5,7,8,10], tieBonus: 0 },
    { name: 'Sarasangi',          mode: 'major', pcs: [0,2,4,5,7,8,11], tieBonus: 0 },
    { name: 'Mayamalavagowlai',   mode: 'major', pcs: [0,1,4,5,7,8,11], tieBonus: 0 },
    { name: 'Chakravakam',        mode: 'major', pcs: [0,1,4,5,7,9,10], tieBonus: 0 },
    { name: 'Vachaspati',         mode: 'major', pcs: [0,2,4,6,7,9,10], tieBonus: 0 },
    { name: 'Natabhairavi',       mode: 'minor', pcs: [0,2,3,5,7,8,10], tieBonus: 0.025 },
    { name: 'Keeravani',          mode: 'minor', pcs: [0,2,3,5,7,8,11], tieBonus: 0.005 },
    { name: 'Kharaharapriya',     mode: 'minor', pcs: [0,2,3,5,7,9,10], tieBonus: 0.005 },
    { name: 'Thodi',              mode: 'minor', pcs: [0,1,3,5,7,8,10], tieBonus: 0 },
    { name: 'Gourimanohari',      mode: 'minor', pcs: [0,2,3,5,7,9,11], tieBonus: 0 },
    { name: 'Simhendramadhyamam', mode: 'minor', pcs: [0,2,3,6,7,8,11], tieBonus: 0 },
    { name: 'Shanmukhapriya',     mode: 'minor', pcs: [0,2,3,6,7,8,10], tieBonus: 0 }
  ];

  function chordToWeightedPcs(chordStr) {
    const raw = String(chordStr || '').trim().replace(/\s+/g, '');
    if (!raw) return [];
    const m = raw.match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
    if (!m) return [];
    const rootPc = getSongKeyRootIndex(m[1]);
    const q = (m[2] || '').toLowerCase();
    const bass = m[3] || '';
    const out = [[rootPc, 2.2]];
    const add = (off, w) => out.push([(rootPc + off) % 12, w]);

    if (/^dim|°|o/.test(q)) {
      add(3, 2.0);
      add(6, 1.2);
    } else if (/^aug|\+/.test(q)) {
      add(4, 2.0);
      add(8, 1.2);
    } else if (/sus2/.test(q)) {
      add(2, 2.0);
      add(7, 1.2);
    } else if (/sus4|^sus$/.test(q)) {
      add(5, 2.0);
      add(7, 1.2);
    } else if (/^5$/.test(q)) {
      add(7, 1.2);
    } else if (/^(m|min|-)(?!aj)/.test(q)) {
      add(3, 2.0);
      add(7, 1.2);
    } else {
      add(4, 2.0);
      add(7, 1.2);
    }

    if (/maj7|Δ7|maj9|maj11|maj13/.test(q)) add(11, 1.4);
    else if (/dim7|°7/.test(q)) add(9, 1.4);
    else if (/(7|9|11|13)/.test(q)) add(10, 1.4);

    if (/(^|[^0-9])6([^0-9]|$)/.test(q) && !/maj/.test(q)) add(9, 1.4);
    if (/add9/.test(q)) add(2, 1.4);

    if (bass) out.push([getSongKeyRootIndex(bass), 1.4]);
    return out;
  }

  function inferRagaFromSongChords(targetSong) {
    const lines = (targetSong && targetSong.lines) || [];
    const chordNames = [];
    for (const line of lines) {
      if (line && Array.isArray(line.chords)) {
        for (const c of line.chords) {
          if (c && c.name) chordNames.push(c.name);
        }
      }
    }
    const distinct = new Set(chordNames.map(c => String(c).trim().toLowerCase()).filter(Boolean));
    if (chordNames.length < 2 || distinct.size < 2) return null;

    const rootPc = getSongKeyRootIndex(targetSong.key || 'C');
    const hist = new Array(12).fill(0);
    let totalWeight = 0;
    for (const name of chordNames) {
      const pairs = chordToWeightedPcs(name);
      for (const [pc, w] of pairs) {
        const rel = ((pc - rootPc) % 12 + 12) % 12;
        hist[rel] += w;
        totalWeight += w;
      }
    }
    if (totalWeight <= 0) return null;

    const songMode = targetSong.keyMode === 'minor' ? 'minor' : 'major';
    let best = null;
    let bestScore = -Infinity;
    for (const profile of PARENT_RAGA_PROFILES) {
      const set = new Set(profile.pcs);
      let inW = 0, outW = 0;
      for (let i = 0; i < 12; i++) {
        if (set.has(i)) inW += hist[i];
        else outW += hist[i];
      }
      const modeBonus = profile.mode === songMode ? 0.06 : 0;
      const score = (inW - 1.35 * outW) / totalWeight + modeBonus + profile.tieBonus;
      if (score > bestScore) {
        bestScore = score;
        best = profile;
      }
    }
    if (!best) return null;
    const found = findRagamByName(best.name);
    return found ? { ...found, source: 'chords' } : null;
  }

  function normalizeRagaQuery(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/\s*[:\-–—]\s*(unplugged|acoustic|live|cover|remix|chords?|version|ver|karaoke|instrumental).*$/g, '')
      .replace(/\((unplugged|acoustic|live|cover|remix|chords?|version|ver|karaoke|instrumental|official)[^)]*\)/g, ' ')
      .replace(/\b(unplugged|acoustic|chords?|live|cover|remix)\b/g, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function findRagamByName(rawName) {
    const clean = (rawName || '').trim();
    if (!clean) return null;
    const lower = clean.toLowerCase();
    const alias = RAGA_ALIASES[lower];
    const all = [...customRagams, ...RAGAM_DATA];
    return all.find(r => (r.name || '').toLowerCase() === (alias || clean).toLowerCase()) ||
           all.find(r => (r.name || '').toLowerCase() === lower) ||
           null;
  }

  function getAllRagasSorted() {
    const all = [...customRagams.map(r => ({ ...r, isCustom: true })), ...RAGAM_DATA].filter(r => r && r.name);
    const seen = new Set();
    const sorted = [];
    for (const r of all) {
      const k = r.name.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      sorted.push(r);
    }
    const rank = (r) => r.tradition === 'Carnatic' ? 0 : (r.tradition === 'Hindustani' ? 1 : 2);
    sorted.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    return sorted;
  }

  function normalizeSwaraToken(rawTok) {
    const t = String(rawTok || '').trim().replace(/['’*]+$/g, '');
    if (!t) return '';
    const map = {
      s: 'S', sa: 'S',
      r1: 'R1', ri1: 'R1', re1: 'R1', r: 'R1',
      r2: 'R2', ri2: 'R2', re2: 'R2',
      r3: 'R3', ri3: 'R3', re3: 'R3',
      g1: 'G1', ga1: 'G1',
      g2: 'G2', ga2: 'G2', g: 'G2',
      g3: 'G3', ga3: 'G3',
      m1: 'M1', ma1: 'M1', m: 'M1',
      m2: 'M2', ma2: 'M2',
      p: 'P', pa: 'P',
      d1: 'D1', da1: 'D1', dha1: 'D1', d: 'D1',
      d2: 'D2', da2: 'D2', dha2: 'D2',
      d3: 'D3', da3: 'D3', dha3: 'D3',
      n1: 'N1', ni1: 'N1',
      n2: 'N2', ni2: 'N2', n: 'N2',
      n3: 'N3', ni3: 'N3'
    };
    const exactUpperMap = { R: 'R2', G: 'G3', M: 'M1', D: 'D2', N: 'N3' };
    if (exactUpperMap[t]) return exactUpperMap[t];
    const mapped = map[t.toLowerCase()];
    if (mapped && SWARA_OFFSETS[mapped] !== undefined) return mapped;
    const up = t.toUpperCase();
    return SWARA_OFFSETS[up] !== undefined ? up : '';
  }

  function normalizeSwaraString(rawStr) {
    return String(rawStr || '')
      .split(/[\s,;\-|/]+/)
      .map(normalizeSwaraToken)
      .filter(Boolean)
      .join(' ');
  }

  function resolveSongRaga(targetSong) {
    if (!targetSong) return null;
    // Tier 1: Saved explicit raga (local per-song override first, then song doc)
    const ov = getSongRagaOverride(targetSong);
    const explicit = String((ov && ov.raga !== undefined ? ov.raga : targetSong.raga) || '').trim();
    const customAroh = normalizeSwaraString((ov && ov.ragaAroh !== undefined ? ov.ragaAroh : targetSong.ragaAroh) || '');
    const customAvaroh = normalizeSwaraString((ov && ov.ragaAvaroh !== undefined ? ov.ragaAvaroh : targetSong.ragaAvaroh) || '');
    if (explicit === '-' || explicit.toLowerCase() === 'none') return null;
    if (explicit || customAroh || customAvaroh) {
      const found = explicit ? findRagamByName(explicit) : null;
      const base = found
        ? {
            ...found,
            name: explicit || found.name,
            aroh: customAroh || found.aroh || '',
            avaroh: customAvaroh || found.avaroh || '',
            hasCustomScale: !!(customAroh || customAvaroh),
            source: 'saved'
          }
        : {
            name: explicit || 'Custom Raga',
            aroh: customAroh || customAvaroh || '',
            avaroh: customAvaroh || customAroh || '',
            tradition: 'Carnatic',
            hasCustomScale: !!(customAroh || customAvaroh),
            source: 'saved',
            altName: '',
            activeStyle: preferredRagaStyle
          };
      return applyRagaTradition(base);
    }
    // Tier 2: Curated classical reference lookup
    const titleNorm = normalizeRagaQuery(targetSong.title || '');
    if (titleNorm) {
      for (const entry of SONG_RAGA_HINTS) {
        if (entry.keys.some(k => titleNorm === k || titleNorm.includes(k))) {
          const found = findRagamByName(entry.raga);
          if (found) return applyRagaTradition({ ...found, source: 'reference' });
        }
      }
    }
    // Tier 3: Harmonic analysis of the song's chords
    const chordMatch = inferRagaFromSongChords(targetSong);
    if (chordMatch) return applyRagaTradition(chordMatch);
    // Tier 4: Song key scale fallback so every song still gets a playable guide
    if (targetSong.key || targetSong.title) {
      const baseName = targetSong.keyMode === 'minor' ? 'Natabhairavi' : 'Shankarabaranam';
      const fallback = findRagamByName(baseName);
      if (fallback) return applyRagaTradition({ ...fallback, source: 'key' });
    }
    return null;
  }

  function populateRagaDatalist() {
    const dl = document.getElementById('raga-presets');
    if (!dl) return;
    const sorted = getAllRagasSorted();
    dl.innerHTML = sorted.map(r => `<option value="${esc(r.name)}">${esc(r.tradition || '')}</option>`).join('');
  }

  async function saveSongRagaOverride(songId, newRaga, customAroh = '', customAvaroh = '', songTitle = '') {
    const cleanName = String(newRaga || '').trim();
    const cleanAroh = normalizeSwaraString(customAroh);
    const cleanAvaroh = normalizeSwaraString(customAvaroh);
    const targetId = songId || currentSongId || '';
    const existing = targetId ? allSongs.find(s => s.id === targetId) : null;
    const effectiveTitle = songTitle || existing?.title || (song?.title || '');
    const ovKey = getSongOverrideKey(targetId, effectiveTitle);
    const titleOvKey = effectiveTitle ? `t:${normalizeRagaQuery(effectiveTitle)}` : '';

    let storeName = '';
    let storeAroh = '';
    let storeAvaroh = '';

    if (!cleanName && !cleanAroh && !cleanAvaroh) {
      // Reset to auto-detect
      if (ovKey) delete localSongRagaOverrides[ovKey];
      if (titleOvKey) delete localSongRagaOverrides[titleOvKey];
      persistSongRagaOverrides();
    } else {
      storeName = cleanName || 'Custom Raga';
      const finalAroh = cleanAroh || cleanAvaroh;
      const finalAvaroh = cleanAvaroh || cleanAroh;
      const builtin = RAGAM_DATA.find(r => (r.name || '').toLowerCase() === storeName.toLowerCase());
      const notesCustomized = !!(finalAroh || finalAvaroh) && (
        !builtin ||
        normalizeSwaraString(builtin.aroh) !== finalAroh ||
        normalizeSwaraString(builtin.avaroh) !== finalAvaroh
      );
      storeAroh = notesCustomized ? finalAroh : '';
      storeAvaroh = notesCustomized ? finalAvaroh : '';

      if (!builtin && (finalAroh || finalAvaroh)) {
        const cIdx = customRagams.findIndex(r => (r.name || '').toLowerCase() === storeName.toLowerCase());
        const entry = {
          name: storeName,
          abbr: storeName.slice(0, 2),
          tradition: 'Carnatic',
          aroh: finalAroh,
          avaroh: finalAvaroh,
          notes: 'Custom'
        };
        if (cIdx >= 0) customRagams[cIdx] = { ...customRagams[cIdx], ...entry };
        else customRagams.push(entry);
        try { localStorage.setItem(CUSTOM_RAGAM_KEY, JSON.stringify(customRagams)); } catch (_) {}
        populateRagaDatalist();
        if (typeof updateHomeCounts === 'function') updateHomeCounts();
      }

      if (ovKey) {
        localSongRagaOverrides[ovKey] = { raga: storeName, ragaAroh: storeAroh, ragaAvaroh: storeAvaroh };
        persistSongRagaOverrides();
      }
    }

    if (existing) {
      existing.raga = storeName;
      existing.ragaAroh = storeAroh;
      existing.ragaAvaroh = storeAvaroh;
    }

    const editingCurrent = !targetId || targetId === currentSongId || (currentScreen === 'editor');
    if (editingCurrent && song) {
      song.raga = storeName;
      song.ragaAroh = storeAroh;
      song.ragaAvaroh = storeAvaroh;
      syncMetaInputs();
      save();
      if (targetId && targetId === currentSongId && currentScreen === 'editor') syncToCloud();
    }

    let cloudSaved = false;
    if (db && targetId && typeof isAdminUser === 'function' && isAdminUser()) {
      try {
        await db.collection('songs').doc(targetId).set({
          raga: storeName,
          ragaAroh: storeAroh,
          ragaAvaroh: storeAvaroh,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
        cloudSaved = true;
      } catch (_) {}
    }

    if (currentScreen === 'performance' && currentSetlist) renderPerformanceSong();
    if (currentScreen === 'setlist' && currentSetlist) renderSetlistSongs();
    if (el.previewContent) renderPreview();

    if (!storeName) toast('Raga reset to auto-detect', 'info');
    else if (cloudSaved || (editingCurrent && currentScreen === 'editor')) toast(`Saved "${storeName}"${storeAroh ? ' with custom notes' : ''}`, 'success');
    else toast(`Saved "${storeName}" on this device`, 'success');
  }

  function getSongKeyRootIndex(keyStr) {
    const k = String(keyStr || 'C').trim();
    const base = k.match(/^([A-G][#b]?)/)?.[1] || 'C';
    let idx = SHARP_NOTES.indexOf(base);
    if (idx === -1) idx = FLAT_NOTES.indexOf(base);
    return idx === -1 ? 0 : idx;
  }

  function getScaleMidiSequence(scaleStr, keyStr, isAsc) {
    const base = 60 + getSongKeyRootIndex(keyStr);
    const toks = String(scaleStr || '').split(/[\s,;\-|/]+/).filter(Boolean);
    let oct = 0, last = -1;
    return toks.map((raw, idx) => {
      const explicitHigh = /['’*]$/.test(raw);
      const n = normalizeSwaraToken(raw) || raw;
      const off = SWARA_OFFSETS[n] ?? 0;
      if (isAsc && off <= last && last !== -1) oct += 12;
      else if (!isAsc && idx === 0 && off === 0) oct = 12;
      else if (!isAsc && off > last && last !== -1) oct -= 12;
      last = off;
      return { token: n, off, midi: base + off + oct, isHighS: n === 'S' && (explicitHigh || (isAsc && idx > 0) || (!isAsc && idx === 0)) };
    });
  }

  function buildSongRagaCardHtml(ragaInfo, keyStr, songTitle = '', songArtist = '', songId = '', savedRaga = '') {
    const rootPc = getSongKeyRootIndex(keyStr);
    const useFlats = !localPreferSharps;
    const notesList = useFlats ? FLAT_NOTES : SHARP_NOTES;
    const renderChips = (scaleStr, isAsc) => {
      const seq = getScaleMidiSequence(scaleStr, keyStr, isAsc);
      const dirKey = isAsc ? 'aroh' : 'avaroh';
      return {
        count: seq.length || 1,
        html: seq.map((item, idx) => {
          const n = item.token;
          const west = notesList[(rootPc + item.off) % 12];
          const label = item.isHighS ? "S'" : n;
          const cls = /[1]$/.test(n) ? 'sw-v1' : (/[3]$/.test(n) ? 'sw-v3' : (/[2]$/.test(n) ? 'sw-v2' : 'sw-nat'));
          return `<button type="button" class="cs-swara-chip ${cls}" data-midi="${item.midi}" data-dir="${dirKey}" data-seq-idx="${idx}" title="Play ${esc(SWARA_NAMES[n] || n)} (${esc(west)})"><strong>${label}</strong><em>${esc(west)}</em></button>`;
        }).join('')
      };
    };
    const isCarnatic = preferredRagaStyle !== 'hindustani';
    const altHtml = ragaInfo.altName
      ? `<span class="cs-raga-alt" title="Equivalent raga in the other tradition">≈ ${esc(ragaInfo.altName)}</span>`
      : '';
    const srcMap = {
      saved:     { label: 'Saved',       cls: 'is-verified', tip: 'Saved raga for this song' },
      reference: { label: 'Reference',   cls: 'is-verified', tip: 'Matched from curated classical song reference' },
      chords:    { label: 'From Chords', cls: 'is-inferred', tip: 'Inferred automatically by matching the song chords to parent ragas' },
      key:       { label: 'Key Scale',   cls: 'is-inferred', tip: 'Mapped from the song key scale — click search to double-check online' }
    };
    const srcMeta = srcMap[ragaInfo.source] || srcMap.reference;
    const srcHtml = `<span class="cs-raga-source ${srcMeta.cls}" title="${esc(srcMeta.tip)}">${esc(srcMeta.label)}</span>`;
    const qParts = [songTitle, songArtist, 'raga OR ragam'].filter(Boolean).join(' ');
    const lookupUrl = `https://www.google.com/search?q=${encodeURIComponent(qParts)}`;
    const lookupHtml = songTitle
      ? `<a class="btn-cs-raga-edit-lookup" href="${esc(lookupUrl)}" target="_blank" rel="noopener noreferrer" title="Look up exact raga on Google" aria-label="Look up exact raga on Google"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg><span>Search</span></a>`
      : '';
    const playIcon = '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
    const editIcon = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
    const arohVal = ragaInfo.aroh || 'S R2 G3 M1 P D2 N3 S';
    const avarohVal = ragaInfo.avaroh || 'S N3 D2 P M1 G3 R2 S';
    const arohChips = renderChips(arohVal, true);
    const avarohChips = renderChips(avarohVal, false);
    const editPrefill = savedRaga || ragaInfo.name || '';
    return `
      <div class="cs-raga-card" data-aroh="${esc(arohVal)}" data-avaroh="${esc(avarohVal)}" data-key="${esc(keyStr || 'C')}" data-song-id="${esc(songId || '')}" data-raga-name="${esc(ragaInfo.name || '')}" data-song-title="${esc(songTitle || '')}">
        <div class="cs-raga-head">
          <div class="cs-raga-top">
            <div class="cs-raga-title-wrap">
              <span class="cs-raga-title" title="${esc(srcMeta.tip)}">${esc(ragaInfo.name)}</span>
              ${altHtml}
              <span class="cs-raga-key-ref">Sa = ${esc(notesList[rootPc])}</span>
            </div>
            <div class="cs-raga-head-right">
              <button type="button" class="btn-cs-raga-edit" title="Edit or define raga" aria-label="Edit or define raga">${editIcon}</button>
              <button type="button" class="btn-cs-raga-toggle" title="Collapse or expand raga card" aria-label="Toggle Arohana and Avarohana">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="6 9 12 15 18 9"/></svg>
              </button>
            </div>
          </div>
          <div class="cs-raga-toolbar">
            <div class="cs-raga-trad-switch" role="group" aria-label="Raga tradition">
              <button type="button" class="cs-raga-trad-btn ${isCarnatic ? 'active' : ''}" data-raga-trad="carnatic" aria-pressed="${isCarnatic}">Carnatic</button>
              <button type="button" class="cs-raga-trad-btn ${!isCarnatic ? 'active' : ''}" data-raga-trad="hindustani" aria-pressed="${!isCarnatic}">Hindustani</button>
            </div>
            <div class="cs-raga-tool-right">
              <button type="button" class="btn-cs-raga-edit-notes" title="Edit Arohana &amp; Avarohana notes">${editIcon}<span>Edit Notes</span></button>
              <button type="button" class="btn-cs-raga-play" title="Play Arohana &amp; Avarohana on violin">
                ${playIcon}
                <span>Play Both</span>
              </button>
            </div>
          </div>
        </div>
        <div class="cs-raga-editor hidden">
          <div class="cs-raga-edit-row">
            <div class="cs-raga-combo">
              <input type="text" class="cs-raga-edit-input" value="${esc(editPrefill)}" placeholder="Search or type raga name..." maxlength="60" autocomplete="off">
              <div class="cs-raga-dropdown hidden" role="listbox"></div>
            </div>
          </div>
          <div class="cs-raga-custom-fields">
            <div class="cs-raga-field-group">
              <label>Arohana (Ascending)</label>
              <input type="text" class="cs-raga-edit-aroh" value="${esc(arohVal)}" placeholder="e.g. S R2 G3 P D2 S" maxlength="100" autocomplete="off">
            </div>
            <div class="cs-raga-field-group">
              <label>Avarohana (Descending)</label>
              <input type="text" class="cs-raga-edit-avaroh" value="${esc(avarohVal)}" placeholder="e.g. S D2 P G3 R2 S" maxlength="100" autocomplete="off">
            </div>
          </div>
          <p class="cs-raga-edit-tip">Tap any note block below to swap (e.g. N3 &rarr; N2), tap <strong>+</strong> to insert an extra block, or edit text directly.</p>
          <div class="cs-raga-edit-actions">
            <button type="button" class="btn-cs-raga-edit-save">Save</button>
            <button type="button" class="btn-cs-raga-edit-auto" title="Reset back to automatic detection">Auto</button>
            ${lookupHtml}
            <button type="button" class="btn-cs-raga-edit-cancel">Cancel</button>
          </div>
        </div>
        <div class="cs-raga-rows">
          <div class="cs-raga-panel">
            <div class="cs-raga-panel-head">
              <button type="button" class="cs-raga-dir-btn" data-play-dir="aroh" title="Play ascending scale (Arohana)">
                <span class="cs-raga-dir-label">${playIcon}<span>↑ Arohana</span></span>
                <span class="cs-raga-dir-sub">Play Asc</span>
              </button>
              <button type="button" class="btn-cs-dir-edit" data-edit-dir="aroh" title="Edit Arohana notes" aria-label="Edit Arohana notes">${editIcon}</button>
            </div>
            <div class="cs-raga-swaras" data-swara-dir="aroh" style="--swara-cols:${Math.min(arohChips.count, 8)}">${arohChips.html}</div>
          </div>
          <div class="cs-raga-panel">
            <div class="cs-raga-panel-head">
              <button type="button" class="cs-raga-dir-btn" data-play-dir="avaroh" title="Play descending scale (Avarohana)">
                <span class="cs-raga-dir-label">${playIcon}<span>↓ Avarohana</span></span>
                <span class="cs-raga-dir-sub">Play Desc</span>
              </button>
              <button type="button" class="btn-cs-dir-edit" data-edit-dir="avaroh" title="Edit Avarohana notes" aria-label="Edit Avarohana notes">${editIcon}</button>
            </div>
            <div class="cs-raga-swaras" data-swara-dir="avaroh" style="--swara-cols:${Math.min(avarohChips.count, 8)}">${avarohChips.html}</div>
          </div>
        </div>
        <div class="cs-swara-picker-popover hidden"></div>
      </div>`;
  }

  function stopSongRagaPlayback(cardEl) {
    activeSongRagaTimers.forEach(t => clearTimeout(t));
    activeSongRagaTimers = [];
    document.querySelectorAll('.cs-swara-chip.is-playing').forEach(el => el.classList.remove('is-playing'));
    document.querySelectorAll('.cs-raga-dir-btn.is-active-dir').forEach(el => el.classList.remove('is-active-dir'));
    if (cardEl) {
      cardEl.querySelectorAll('.cs-swara-chip.is-playing').forEach(el => el.classList.remove('is-playing'));
      cardEl.querySelectorAll('.cs-raga-dir-btn.is-active-dir').forEach(el => el.classList.remove('is-active-dir'));
    }
  }

  async function playSongRagaScale(arohStr, avarohStr, keyStr, cardEl = null, dirMode = 'both') {
    stopSongRagaPlayback(cardEl);
    if (window.DotWavStudio) {
      await window.DotWavStudio.waitForViolinSampler?.();
    } else if (!(await initTone())) {
      return;
    }

    const playSeq = (str, isAsc, startDelay) => {
      const seq = getScaleMidiSequence(str, keyStr, isAsc);
      const dirKey = isAsc ? 'aroh' : 'avaroh';
      const stepMs = 340;
      const dirBtn = cardEl?.querySelector(`.cs-raga-dir-btn[data-play-dir="${dirKey}"]`);
      if (dirBtn) {
        activeSongRagaTimers.push(setTimeout(() => {
          cardEl?.querySelectorAll('.cs-raga-dir-btn.is-active-dir').forEach(b => b.classList.remove('is-active-dir'));
          dirBtn.classList.add('is-active-dir');
        }, startDelay));
      }
      seq.forEach((item, idx) => {
        const timer = setTimeout(() => {
          if (window.DotWavStudio) window.DotWavStudio.playViolinNote(item.midi, 0.36);
          else if (toneSynth) toneSynth.triggerAttackRelease(Tone.Frequency(item.midi, 'midi').toFrequency(), 0.34);
          if (cardEl) {
            cardEl.querySelectorAll('.cs-swara-chip.is-playing').forEach(c => c.classList.remove('is-playing'));
            const chip = cardEl.querySelector(`.cs-swara-chip[data-dir="${dirKey}"][data-seq-idx="${idx}"]`);
            if (chip) chip.classList.add('is-playing');
          }
        }, startDelay + idx * stepMs);
        activeSongRagaTimers.push(timer);
      });
      return startDelay + seq.length * stepMs;
    };

    let endMs = 0;
    if (dirMode === 'aroh' && arohStr) {
      endMs = playSeq(arohStr, true, 0);
    } else if (dirMode === 'avaroh' && avarohStr) {
      endMs = playSeq(avarohStr, false, 0);
    } else {
      const afterAroh = arohStr ? playSeq(arohStr, true, 0) + 220 : 0;
      endMs = avarohStr ? playSeq(avarohStr, false, afterAroh) : afterAroh;
    }

    activeSongRagaTimers.push(setTimeout(() => {
      stopSongRagaPlayback(cardEl);
    }, endMs + 280));
  }

  let toneSynth = null;
  let activeScalePart = null;
  async function initTone() {
    if (typeof Tone === 'undefined') return false;
    try { await Tone.start(); } catch (_) {}
    if (!toneSynth) {
      toneSynth = new Tone.FMSynth({ harmonicity: 1, modulationIndex: 1.4, oscillator: { type: 'sine' }, modulation: { type: 'triangle' }, envelope: { attack: 0.08, decay: 0.2, sustain: 0.7, release: 0.9 } }).toDestination();
    }
    return true;
  }

  const SWARA_OFFSETS = { S:0, R1:1, R2:2, G1:2, G2:3, R3:3, G3:4, M1:5, M2:6, P:7, D1:8, D2:9, N1:9, N2:10, D3:10, N3:11 };
  const SWARA_NAMES = { S:'Sa', R1:'Ri1', R2:'Ri2', G1:'Ga1', G2:'Ga2', R3:'Ri3', G3:'Ga3', M1:'Ma1', M2:'Ma2', P:'Pa', D1:'Dha1', D2:'Dha2', N1:'Ni1', N2:'Ni2', D3:'Dha3', N3:'Ni3' };

  function getBaseMidi() {
    const sel = $('#ragam-scale-select');
    const v = sel ? sel.value : 'C4';
    const m = v.match(/^([A-G]#?)(\d)$/);
    return m ? (parseInt(m[2], 10) + 1) * 12 + SHARP_NOTES.indexOf(m[1]) : 60;
  }

  function getSwaraStyle(n) {
    if (/[1]$/.test(n)) return 'background:rgba(249,115,22,0.14);color:#f97316;border:1px solid rgba(249,115,22,0.32)';
    if (/[3]$/.test(n)) return 'background:rgba(139,92,246,0.14);color:#8b5cf6;border:1px solid rgba(139,92,246,0.32)';
    if (/[2]$/.test(n)) return 'background:rgba(6,182,212,0.12);color:#06b6d4;border:1px solid rgba(6,182,212,0.30)';
    return 'background:var(--bg-surface);color:var(--text-secondary);border:1px solid var(--border)';
  }

  async function playScale(scaleStr, isAsc, buttonEl) {
    if (!window.DotWavStudio && !(await initTone())) return;
    if (activeScalePart) { activeScalePart.stop(); activeScalePart.dispose(); activeScalePart = null; }
    if (typeof Tone !== 'undefined' && Tone.Transport) Tone.Transport.stop();
    const notes = (scaleStr || '').split(' ').filter(Boolean);
    const base = getBaseMidi();
    const badges = buttonEl?.closest('.ragam-stage-block')?.querySelectorAll('.stage-note-tile') || [];
    let oct = 0, last = -1;
    notes.forEach((n, idx) => {
      const off = SWARA_OFFSETS[n] ?? 0;
      if (isAsc && off <= last && last !== -1) oct += 12;
      else if (!isAsc && idx === 0 && off === 0) oct = 12;
      else if (!isAsc && off > last && last !== -1) oct -= 12;
      last = off;
      const midi = base + off + oct;
      const badge = badges[idx];
      setTimeout(() => {
        if (window.DotWavStudio) window.DotWavStudio.playViolinNote(midi, 0.38);
        else if (toneSynth) toneSynth.triggerAttackRelease(Tone.Frequency(midi, 'midi').toFrequency(), 0.36);
        if (badge) {
          document.querySelectorAll('.stage-note-tile.playing').forEach(b => b.classList.remove('playing'));
          badge.classList.add('playing');
          setTimeout(() => badge.classList.remove('playing'), 380);
        }
      }, idx * 420);
    });
  }

  window.playSingleNote = async function (n, isHigh) {
    const off = SWARA_OFFSETS[n] ?? 0;
    const midi = getBaseMidi() + off + (isHigh ? 12 : 0);
    if (window.DotWavStudio) {
      window.DotWavStudio.playViolinNote(midi, 0.72);
      return;
    }
    if (!(await initTone())) return;
    toneSynth.triggerAttackRelease(Tone.Frequency(midi, 'midi').toFrequency(), 0.5);
  };

  let selectedRagamName = 'Abheri';
  function renderRagamStage(r) {
    const stage = el.ragamDetailStage || $('#ragam-detail-stage');
    if (!stage || !r) return;
    const baseMidi = getBaseMidi();
    const t = (r.tradition || '').toLowerCase();
    const tc = t === 'carnatic' ? '#f97316' : (t === 'hindustani' ? '#06b6d4' : '#a78bfa');
    const tb = t === 'carnatic' ? 'rgba(249,115,22,0.14)' : (t === 'hindustani' ? 'rgba(6,182,212,0.14)' : 'rgba(167,139,250,0.14)');
    const renderBigBadges = (sc) => sc.split(' ').filter(Boolean).map((n, idx) => {
      const off = SWARA_OFFSETS[n] ?? 0;
      const west = SHARP_NOTES[(baseMidi + off) % 12];
      const isHigh = idx > 0 && n === 'S';
      return `<button type="button" class="stage-note-tile" style="${getSwaraStyle(n)}" onclick="window.playSingleNote('${n}',${isHigh})"><strong>${SWARA_NAMES[n] || n}</strong><span>${west}</span></button>`;
    }).join('');
    stage.innerHTML = `
      <div class="ragam-stage-card">
        <div class="ragam-stage-top">
          <div class="ragam-stage-abbr" style="background:${tb};color:${tc};border:1px solid ${tc}">${esc(r.abbr || (r.name || 'Ra').slice(0, 2))}</div>
          <div>
            <h2 class="ragam-stage-title">${esc(r.name)}</h2>
            <span class="ragam-tradition-badge" style="background:${tb};color:${tc}">${esc(r.tradition)}</span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm ragam-back-mobile hidden-desktop" id="btn-ragam-back-list">All Ragams</button>
        </div>
        ${r.notes ? `<p class="ragam-stage-desc">${esc(r.notes)}</p>` : ''}
        <div class="ragam-stage-block">
          <div class="ragam-stage-rowhead">
            <span>Aroh · Ascending</span>
            <button type="button" class="btn btn-primary btn-sm btn-play-scale" data-scale="${esc(r.aroh)}" data-dir="asc">Play Ascending</button>
          </div>
          <div class="ragam-stage-notes">${renderBigBadges(r.aroh)}</div>
        </div>
        <div class="ragam-stage-block">
          <div class="ragam-stage-rowhead">
            <span>Avaroh · Descending</span>
            <button type="button" class="btn btn-secondary btn-sm btn-play-scale" data-scale="${esc(r.avaroh)}" data-dir="desc">Play Descending</button>
          </div>
          <div class="ragam-stage-notes">${renderBigBadges(r.avaroh)}</div>
        </div>
      </div>`;
    stage.querySelectorAll('.btn-play-scale').forEach(pb => pb.addEventListener('click', () => playScale(pb.dataset.scale, pb.dataset.dir === 'asc', pb)));
    stage.querySelector('#btn-ragam-back-list')?.addEventListener('click', () => el.ragamExplorer?.classList.remove('mobile-show-stage'));
  }

  function renderRagamList(query) {
    const listEl = $('#ragam-list');
    if (!listEl) return;
    const trad = document.querySelector('.tradition-filter-btn.active')?.dataset.tradition || 'all';
    const q = (query || '').toLowerCase().trim();
    const filtered = [...RAGAM_DATA, ...customRagams].filter(r => {
      if (trad !== 'all' && (r.tradition || '').toLowerCase() !== trad) return false;
      return !q || (r.name || '').toLowerCase().includes(q) || (r.tradition || '').toLowerCase().includes(q) || (r.mood || '').toLowerCase().includes(q);
    });
    listEl.innerHTML = filtered.length ? '' : '<div style="padding:28px;text-align:center;color:var(--text-muted);">No ragams match your search.</div>';
    if (!filtered.length) return;
    const active = filtered.find(r => r.name === selectedRagamName) || filtered[0];
    selectedRagamName = active.name;
    renderRagamStage(active);

    filtered.forEach(r => {
      const t = (r.tradition || '').toLowerCase();
      const tc = t === 'carnatic' ? '#f97316' : (t === 'hindustani' ? '#06b6d4' : '#a78bfa');
      const tb = t === 'carnatic' ? 'rgba(249,115,22,0.12)' : (t === 'hindustani' ? 'rgba(6,182,212,0.12)' : 'rgba(167,139,250,0.12)');
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'ragam-master-item' + (r.name === selectedRagamName ? ' active' : '');
      row.innerHTML = `
        <span class="ragam-abbr" style="background:${tb};color:${tc};border:1px solid ${tc}">${esc(r.abbr || (r.name || 'Ra').slice(0, 2))}</span>
        <span class="ragam-master-name">${esc(r.name)}</span>
        <span class="ragam-tradition-badge" style="background:${tb};color:${tc}">${esc(r.tradition)}</span>`;
      row.addEventListener('click', () => {
        selectedRagamName = r.name;
        listEl.querySelectorAll('.ragam-master-item').forEach(b => b.classList.remove('active'));
        row.classList.add('active');
        renderRagamStage(r);
        el.ragamExplorer?.classList.add('mobile-show-stage');
      });
      listEl.appendChild(row);
    });
  }

  // ═══════════════════════════════════════════════════════
  // EVENT BINDING
  // ═══════════════════════════════════════════════════════
  function bindEvents() {
    // Theme toggle buttons (all screens) + segmented sidebar switch
    document.querySelectorAll('.btn-theme-toggle').forEach(btn => btn.addEventListener('click', toggleTheme));
    document.querySelectorAll('[data-set-theme]').forEach(btn => btn.addEventListener('click', () => applyTheme(btn.dataset.setTheme)));

    // Quick Studio Bento actions
    safeBind('#bento-act-pdf', 'click', () => openImportModal('home', 'pdf'));
    safeBind('#bento-act-new', 'click', newSheet);
    safeBind('#bento-act-naadan', 'click', openNaadanModal);
    safeBind('#bento-act-setlist', 'click', createNewSetlist);

    // Home nav (desktop + mobile)
    ['songs', 'setlists', 'guitar', 'piano', 'violin', 'metronome'].forEach(tab => {
      document.querySelectorAll(`[data-tab="${tab}"]`).forEach(btn => {
        if (btn.closest('.home-nav')) btn.addEventListener('click', () => switchHomeTab(tab));
      });
    });

    // Violin subtabs, tone selector & Sa-Pa drone
    document.querySelectorAll('#violin-subtabs .hub-subtab').forEach(btn => {
      btn.addEventListener('click', () => {
        violinSubtab = btn.dataset.vsub;
        document.querySelectorAll('#violin-subtabs .hub-subtab').forEach(b => b.classList.toggle('active', b === btn));
        el.violinRagamsPane?.classList.toggle('hidden', violinSubtab !== 'ragams');
        el.violinTunerPane?.classList.toggle('hidden', violinSubtab !== 'tuner');
        if (violinSubtab === 'tuner') window.DotWavStudio?.mountInstrumentTuner(el.violinProTuner, 'violin');
        else window.DotWavStudio?.stopAllTuners();
      });
    });
    if (el.violinToneSelect && window.DotWavStudio) {
      el.violinToneSelect.value = window.DotWavStudio.getViolinTone();
      el.violinToneSelect.addEventListener('change', () => {
        window.DotWavStudio.setViolinTone(el.violinToneSelect.value);
        if (window.DotWavStudio.isViolinDroneActive()) {
          window.DotWavStudio.startViolinDrone(getBaseMidi(), true);
        }
        window.DotWavStudio.playViolinNote(getBaseMidi(), 0.72);
      });
    }
    el.btnViolinDrone?.addEventListener('click', () => {
      if (!window.DotWavStudio) return;
      if (window.DotWavStudio.isViolinDroneActive()) {
        window.DotWavStudio.stopViolinDrone();
        el.btnViolinDrone.classList.remove('active', 'btn-primary');
        el.btnViolinDrone.classList.add('btn-secondary');
        el.btnViolinDrone.textContent = 'Sa-Pa Drone';
      } else {
        window.DotWavStudio.startViolinDrone(getBaseMidi(), true);
        el.btnViolinDrone.classList.add('active', 'btn-primary');
        el.btnViolinDrone.classList.remove('btn-secondary');
        el.btnViolinDrone.textContent = 'Stop Drone';
      }
    });

    // Home search & filters (single clean listener!)
    const runHomeFilter = debounce(() => {
      el.btnHomeSearchClear?.classList.toggle('hidden', !el.homeSearch.value);
      refreshActiveHomeTab();
    }, 90);
    el.homeSearch?.addEventListener('input', runHomeFilter);
    el.btnHomeSearchClear?.addEventListener('click', () => { el.homeSearch.value = ''; el.btnHomeSearchClear.classList.add('hidden'); refreshActiveHomeTab(); });
    el.songsKeyFilter?.addEventListener('change', () => { renderSongGrid(allSongs); updateBentoOverview(); });
    el.songsSort?.addEventListener('change', () => renderSongGrid(allSongs));
    el.bentoAnalyticsSetlist?.addEventListener('change', updateBentoOverview);
    el.bentoSetlistProgress?.addEventListener('click', e => {
      if (e.target.closest('select')) return;
      e.stopPropagation();
      const sl = allSetlists.find(x => x.id === el.bentoAnalyticsSetlist?.value);
      if (sl) loadSetlist(sl.id, sl); else switchHomeTab('setlists');
    });

    // Home action buttons
    safeBind('#btn-home-import-pdf', 'click', () => openImportModal('home', 'pdf'));
    safeBind('#btn-home-new', 'click', () => {
      if (activeHomeTab === 'songs') newSheet();
      else if (activeHomeTab === 'setlists') createNewSetlist();
      else if (activeHomeTab === 'violin') el.modalAddRagam.classList.add('open');
    });
    el.cardCreate?.addEventListener('click', newSheet);
    el.cardCreateSetlist?.addEventListener('click', createNewSetlist);

    // Editor delegated events
    el.editorContent.addEventListener('click', e => {
      const cueEl = e.target.closest('.cue-divider');
      if (cueEl) { openCueModal(parseInt(cueEl.dataset.idx, 10)); return; }
      const row = e.target.closest('.editor-line');
      if (row) {
        cursorIdx = parseInt(row.dataset.idx, 10);
        el.editorContent.querySelectorAll('.cursor-target').forEach(n => n.classList.remove('cursor-target'));
        row.classList.add('cursor-target');
        updateInsertIndicator();
      }
      onGripClick(e);
      onChordLaneClick(e);
      onLineActionClick(e);
      onLyricClick(e);
      onSectionClick(e);
    });
    el.editorContent.addEventListener('change', e => {
      if (e.target.classList.contains('repeat-select')) {
        const idx = parseInt(e.target.dataset.idx, 10);
        pushUndo();
        song.lines[idx].repeat = e.target.value;
        save();
      }
    });
    el.editorContent.addEventListener('input', e => {
      if (e.target.classList.contains('chord-note-input')) {
        const idx = parseInt(e.target.dataset.idx, 10);
        song.lines[idx].note = e.target.value;
        save();
      }
    });
    el.editorContent.addEventListener('pointerdown', onChordPointerDown);
    window.addEventListener('pointermove', onChordPointerMove);
    window.addEventListener('pointerup', onChordPointerUp);
    window.addEventListener('pointercancel', () => { slideState?.badge.classList.remove('sliding'); slideState = null; });
    // Long-press must not pick up and reorder lines on touch screens (use the Up / Down bar)
    el.editorContent.addEventListener('touchstart', e => e.target.closest('.editor-line')?.removeAttribute('draggable'), { passive: true });
    el.editorContent.addEventListener('dragstart', onDragStart);
    el.editorContent.addEventListener('dragover', onDragOver);
    el.editorContent.addEventListener('drop', onDrop);

    // Editor toolbar (NO duplicates!)
    safeBind('#btn-add-line', 'click', addLine);
    safeBind('#btn-add-chords', 'click', addChordOnlyLine);
    safeBind('#btn-add-cue', 'click', () => openCueModal(-1));
    safeBind('#btn-add-section', 'click', addSection);
    safeBind('#btn-insert-above', 'click', () => setInsertPositionMode('above'));
    safeBind('#btn-insert-below', 'click', () => setInsertPositionMode('below'));
    safeBind('#insert-indicator-hint', 'click', () => setInsertPositionMode(insertPositionMode === 'above' ? 'below' : 'above'));
    safeBind('#btn-preview-col-1', 'click', () => {
      previewTwoCol = false;
      el.previewContent.classList.remove('two-col');
      syncPreviewColButtons();
    });
    safeBind('#btn-preview-col-2', 'click', () => {
      previewTwoCol = true;
      el.previewContent.classList.add('two-col');
      syncPreviewColButtons();
    });
    // Auto-calculate Show & Soundcheck durations from From/To times
    const autoCalcShowDur = () => {
      const m = computeRangeMins(el.inputSetlistTime?.value, el.inputSetlistEndTime?.value);
      if (m > 0 && el.inputSetlistDuration) el.inputSetlistDuration.value = m;
    };
    const autoCalcScDur = () => {
      const m = computeRangeMins(el.inputSetlistCallTime?.value, el.inputSetlistScEndTime?.value);
      if (m > 0 && el.inputSetlistScDuration) el.inputSetlistScDuration.value = m;
    };
    el.inputSetlistTime?.addEventListener('change', autoCalcShowDur);
    el.inputSetlistEndTime?.addEventListener('change', autoCalcShowDur);
    el.inputSetlistCallTime?.addEventListener('change', autoCalcScDur);
    el.inputSetlistScEndTime?.addEventListener('change', autoCalcScDur);
    // Cue modal bindings
    safeBind('#btn-cue-close', 'click', () => el.cueModal.classList.remove('open'));
    safeBind('#btn-cue-cancel', 'click', () => el.cueModal.classList.remove('open'));
    safeBind('#btn-cue-save', 'click', saveCueFromModal);
    safeBind('#btn-cue-delete', 'click', () => {
      if (editingCueIdx >= 0) { pushUndo(); song.lines.splice(editingCueIdx, 1); el.cueModal.classList.remove('open'); renderEditor(); save(); }
    });
    el.cueModal?.addEventListener('click', e => { if (e.target === el.cueModal) el.cueModal.classList.remove('open'); });
    document.querySelectorAll('.cue-preset-btn').forEach(b => b.addEventListener('click', () => {
      el.inputCueLabel.value = b.dataset.cueLabel || '';
      el.inputCueNote.value = b.dataset.cueNote || '';
      saveCueFromModal();
    }));
    // Setlist gig details modal & maps preview
    safeBind('#btn-edit-setlist-details', 'click', editCurrentSetlistDetails);
    safeBind('#btn-preview-maps', 'click', () => {
      const href = getSetlistMapsHref({
        mapUrl: el.inputSetlistMapUrl?.value,
        venue: el.inputSetlistVenue?.value,
        location: el.inputSetlistLocation?.value
      });
      if (!href) return toast('Enter a venue, city, or Google Maps link first', 'info');
      window.open(href, '_blank', 'noopener,noreferrer');
    });
    safeBind('#btn-import', 'click', () => openImportModal('editor', 'pdf'));
    safeBind('#btn-toggle-editor-chords', 'click', () => { editorChordsOpen = !editorChordsOpen; refreshChordsStrip(el.editorChordsStrip, song, editorChordsOpen); });
    safeBind('#btn-toggle-preview-chords', 'click', () => { previewChordsOpen = !previewChordsOpen; refreshChordsStrip(el.previewChordsStrip, song, previewChordsOpen, { simplify: localSimpleChords }); });
    safeBind('#btn-preview-export-pdf', 'click', exportPdf);
    safeBind('#btn-raw-apply', 'click', () => switchTab('edit'));

    // Editor header & tabs
    el.tabEdit.addEventListener('click', () => switchTab('edit'));
    el.tabSplit?.addEventListener('click', () => switchTab('split'));
    el.tabRaw.addEventListener('click', () => switchTab('raw'));
    el.tabPreview.addEventListener('click', () => switchTab('preview'));
    el.btnUndo?.addEventListener('click', undo);
    el.btnRedo?.addEventListener('click', redo);
    safeBind('#btn-save-now', 'click', () => explicitSave(true));
    safeBind('#btn-new', 'click', () => guardUnsavedExit(newSheet));
    safeBind('#btn-back-home', 'click', () => guardUnsavedExit(() => navBack('')));
    safeBind('#btn-toggle-sidebar', 'click', toggleSidebar);
    safeBind('#btn-sidebar-close', 'click', closeSidebar);
    el.sidebarOverlay?.addEventListener('click', closeSidebar);

    // Track unsaved raw text edits immediately
    el.rawTextarea?.addEventListener('input', () => {
      rawTextDirty = true;
      updateDirtyState();
    });

    // Custom studio alert / confirm / prompt dialog
    safeBind('#btn-app-dialog-close', 'click', () => closeAppDialog(appDialogMode === 'confirm' ? false : null));
    safeBind('#btn-app-dialog-cancel', 'click', () => closeAppDialog(appDialogMode === 'confirm' ? false : null));
    safeBind('#btn-app-dialog-confirm', 'click', () => {
      if (appDialogMode === 'prompt') closeAppDialog(el.appDialogInput?.value ?? '');
      else closeAppDialog(true);
    });
    el.appDialogModal?.addEventListener('click', e => {
      if (e.target === el.appDialogModal) closeAppDialog(appDialogMode === 'confirm' ? false : null);
    });
    el.appDialogInput?.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        closeAppDialog(el.appDialogInput.value);
      }
    });

    // Unsaved changes guard modal
    safeBind('#btn-unsaved-cancel', 'click', closeUnsavedModal);
    safeBind('#btn-unsaved-close', 'click', closeUnsavedModal);
    el.unsavedModal?.addEventListener('click', e => { if (e.target === el.unsavedModal) closeUnsavedModal(); });
    safeBind('#btn-unsaved-discard', 'click', () => {
      const fn = pendingLeaveAction;
      setCleanSnapshot();
      closeUnsavedModal();
      if (fn) fn();
    });
    safeBind('#btn-unsaved-save', 'click', async () => {
      const fn = pendingLeaveAction;
      await explicitSave(false);
      closeUnsavedModal();
      if (fn) fn();
    });

    // Browser tab close & back button guard
    window.addEventListener('beforeunload', e => {
      if (currentScreen === 'editor' && isAdminUser() && (isDirty || rawTextDirty)) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    window.addEventListener('popstate', () => {
      const skipGuard = skipLeaveGuard;
      skipLeaveGuard = false;
      if (!skipGuard && currentScreen === 'editor' && isAdminUser() && (isDirty || rawTextDirty)) {
        const target = window.location.hash;
        history.pushState({ from: target }, '', window.location.pathname + window.location.search + buildRoute());
        guardUnsavedExit(() => navBack(target));
        return;
      }
      applyRoute(window.location.hash);
    });

    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    document.addEventListener('fullscreenchange', syncViewport);

    // Saved artists autocomplete (Tab completion + dropdown)
    attachArtistAutocomplete(el.quickArtist);
    attachArtistAutocomplete(el.artist);
    attachArtistAutocomplete(el.pdfMetaArtist);

    // Admin auth modal bindings
    safeBind('#btn-admin-auth', 'click', openAdminAuthModal);
    safeBind('#btn-admin-auth-mobile', 'click', openAdminAuthModal);
    safeBind('#btn-admin-close', 'click', closeAdminAuthModal);
    el.adminAuthModal?.addEventListener('click', e => { if (e.target === el.adminAuthModal) closeAdminAuthModal(); });
    safeBind('#btn-admin-google', 'click', async () => {
      if (!auth) { setAdminError('Sign-in is currently unavailable.'); return; }
      setAdminError('');
      try {
        await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
        toast('Admin signed in', 'success');
      } catch (err) {
        if (err?.code === 'auth/popup-blocked') {
          try { await auth.signInWithRedirect(new firebase.auth.GoogleAuthProvider()); } catch (e2) { setAdminError(formatAuthError(e2)); }
          return;
        }
        if (err?.code === 'auth/popup-closed-by-user') { setAdminError(''); return; }
        setAdminError(formatAuthError(err));
      }
    });
    el.adminEmail?.addEventListener('input', () => setAdminError(''));
    el.adminPassword?.addEventListener('input', () => setAdminError(''));
    el.adminEmailForm?.addEventListener('submit', async e => {
      e.preventDefault();
      if (!auth) { setAdminError('Sign-in is currently unavailable.'); return; }
      const email = (el.adminEmail?.value || '').trim();
      const pass = el.adminPassword?.value || '';
      if (!email || !pass) return;
      setAdminError('');
      const submitBtn = document.getElementById('btn-admin-email-submit');
      if (submitBtn) submitBtn.disabled = true;
      try {
        await auth.signInWithEmailAndPassword(email, pass);
        if (el.adminPassword) el.adminPassword.value = '';
        toast('Admin signed in — deletes unlocked', 'success');
      } catch (err) {
        setAdminError(formatAuthError(err));
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
    safeBind('#btn-admin-signout', 'click', async () => {
      if (!auth) return;
      try {
        await auth.signOut();
        toast('Signed out — deletes locked', 'info');
      } catch (_) {
        toast('Sign-out failed', 'error');
      }
    });
    safeBind('#btn-request-admin-access', 'click', submitAdminAccessRequest);
    el.adminAddForm?.addEventListener('submit', e => {
      e.preventDefault();
      const val = (el.adminAddEmail?.value || '').trim();
      if (!val) return;
      approveAdminEmail(val);
      el.adminAddEmail.value = '';
    });

    // Rich chord popup controls
    el.chordInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); commitChordPopup(); }
      if (e.key === 'Escape') hideChordPopup(false);
    });
    safeBind('#btn-chord-save', 'click', commitChordPopup);
    safeBind('#btn-chord-del', 'click', deleteActiveChord);
    safeBind('#btn-chord-close', 'click', () => hideChordPopup(false));
    safeBind('#btn-chord-left', 'click', () => nudgeActiveChord(-1));
    safeBind('#btn-chord-right', 'click', () => nudgeActiveChord(1));
    document.querySelectorAll('#chord-popup-mods .mod-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        el.chordInput.value = el.chordInput.value + btn.dataset.mod;
        el.chordInput.focus();
      });
    });
    document.addEventListener('mousedown', e => {
      if (el.chordPopup.classList.contains('open') && !e.target.closest('#chord-popup, .chord-badge, .chord-lane, .chord-chip-pill, .btn-add-prog-chord, #btn-add-chords, #empty-btn-chords')) {
        hideChordPopup(true);
      }
    });

    // Selection bar
    safeBind('#btn-sel-up', 'click', moveSelectedUp);
    safeBind('#btn-sel-down', 'click', moveSelectedDown);
    safeBind('#btn-sel-dup', 'click', duplicateSelected);
    safeBind('#btn-sel-del', 'click', deleteSelected);
    safeBind('#btn-sel-clear', 'click', () => { selectedLines.clear(); renderEditor(); });

    // Metadata 2-way sync (sidebar + quickbar)
    const bindMeta = (a, b, field, transform = v => v, onAfter = null) => {
      const handler = (val) => {
        song[field] = transform(val);
        if (a) a.value = song[field];
        if (b) b.value = song[field];
        save();
        if (onAfter) onAfter();
      };
      a?.addEventListener('input', () => handler(a.value));
      a?.addEventListener('change', () => handler(a.value));
      b?.addEventListener('input', () => handler(b.value));
      b?.addEventListener('change', () => handler(b.value));
    };
    bindMeta(el.title, el.quickTitle, 'title');
    bindMeta(el.artist, el.quickArtist, 'artist');
    bindMeta(el.key, el.quickKey, 'key');
    bindMeta(el.keyMode, el.quickMode, 'keyMode');
    bindMeta(el.tempo, el.quickTempo, 'tempo', v => parseInt(v, 10) || 120);
    bindMeta(el.timeSig, el.quickTimeSig, 'timeSignature', v => (v || '').trim());
    bindMeta(el.capo, el.quickCapo, 'capo', v => parseInt(v, 10) || 0, () => {
      renderEditor();
      if (activeTab === 'preview' || activeTab === 'split') renderPreview();
    });
    bindMeta(el.raga, el.quickRaga, 'raga', v => (v || '').trim());
    el.perfRagaBadge?.addEventListener('click', () => {
      if (el.perfMain) el.perfMain.scrollTo({ top: 0, behavior: 'smooth' });
      const card = el.perfContent?.querySelector('.cs-raga-card');
      if (card) {
        card.classList.remove('is-collapsed');
        card.classList.remove('pulse-raga');
        void card.offsetWidth;
        card.classList.add('pulse-raga');
      }
    });
    el.toggleSharps?.addEventListener('change', () => setLocalPreferSharps(el.toggleSharps.checked));
    el.toggleSimpleChords?.addEventListener('change', () => setLocalSimpleChords(el.toggleSimpleChords.checked));
    safeBind('#btn-perf-sharps', 'click', () => setLocalPreferSharps(!localPreferSharps));
    safeBind('#btn-perf-simple', 'click', () => setLocalSimpleChords(!localSimpleChords));

    safeBind('#btn-transpose-up', 'click', () => transposeAll(1));
    safeBind('#btn-transpose-down', 'click', () => transposeAll(-1));
    safeBind('#btn-transpose-reset', 'click', () => { if (song.transposeAmount) { transposeAll(-song.transposeAmount); song.transposeAmount = 0; updateTransposeDisplay(); save(); } });
    safeBind('#btn-export-pdf', 'click', exportPdf);
    safeBind('#btn-share', 'click', shareSong);

    // Import modal (PDF + Text)
    el.importTabPdf?.addEventListener('click', () => switchImportTab('pdf'));
    el.importTabText?.addEventListener('click', () => switchImportTab('text'));
    safeBind('#btn-import-close', 'click', closeImportModal);
    safeBind('#btn-import-cancel', 'click', closeImportModal);
    el.btnImportConfirm?.addEventListener('click', confirmImport);
    el.importModal?.addEventListener('click', e => { if (e.target === el.importModal) closeImportModal(); });
    el.pdfDropzone?.addEventListener('click', () => el.pdfFileInput.click());
    el.pdfFileInput?.addEventListener('change', () => handlePdfSelected(el.pdfFileInput.files?.[0]));
    el.pdfDropzone?.addEventListener('dragover', e => { e.preventDefault(); el.pdfDropzone.classList.add('dragover'); });
    el.pdfDropzone?.addEventListener('dragleave', () => el.pdfDropzone.classList.remove('dragover'));
    el.pdfDropzone?.addEventListener('drop', e => { e.preventDefault(); el.pdfDropzone.classList.remove('dragover'); handlePdfSelected(e.dataTransfer.files?.[0]); });
    el.importTextarea?.addEventListener('paste', e => {
      const html = e.clipboardData?.getData('text/html');
      if (html && window.DotWavImporter?.parseHtmlToChordText) {
        const converted = window.DotWavImporter.parseHtmlToChordText(html);
        if (converted) {
          e.preventDefault();
          const ta = el.importTextarea;
          const start = ta.selectionStart ?? ta.value.length;
          const end = ta.selectionEnd ?? ta.value.length;
          ta.value = ta.value.slice(0, start) + converted + ta.value.slice(end);
          ta.selectionStart = ta.selectionEnd = start + converted.length;
          updateTextImportLivePreview();
          return;
        }
      }
      setTimeout(updateTextImportLivePreview, 0);
    });
    el.importTextarea?.addEventListener('input', debounce(updateTextImportLivePreview, 150));

    // Setlist controls
    safeBind('#btn-setlist-back', 'click', () => navBack('#setlists'));
    safeBind('#btn-delete-setlist', 'click', () => deleteSetlistById(currentSetlistId, currentSetlist?.title));
    safeBind('#btn-play-setlist', 'click', () => {
      const first = (currentSetlist?.songs || []).findIndex(s => !isSetlistNote(s));
      if (first >= 0) startPerformance(first);
      else toast('Add a song first', 'info');
    });
    safeBind('#btn-reset-played', 'click', () => {
      if (!currentSetlist?.songs?.length) return;
      currentSetlist.songs.forEach(s => { s.played = false; });
      renderSetlistSongs(); syncSetlist(); toast('All songs reset', 'info');
    });
    el.setlistTitleDisplay?.addEventListener('click', async () => {
      if (!currentSetlist) return;
      const next = await showPrompt({
        title: 'Rename Setlist',
        subtitle: 'Update the name of this gig setlist',
        defaultValue: currentSetlist.title || '',
        placeholder: 'Setlist name',
        confirmText: 'Save Name',
        variant: 'info',
        selectAll: true
      });
      if (next && next.trim()) { currentSetlist.title = next.trim(); el.setlistTitleDisplay.textContent = currentSetlist.title; syncSetlist(); }
    });
    el.setlistSearch?.addEventListener('input', renderSetlistSongs);
    el.btnSetlistSearchClear?.addEventListener('click', () => { el.setlistSearch.value = ''; renderSetlistSongs(); });
    safeBind('#btn-add-song', 'click', openAddSongModal);
    safeBind('#btn-add-note', 'click', () => openAddNoteModal(-1));
    safeBind('#btn-add-song-close', 'click', () => el.addSongModal.classList.remove('open'));
    safeBind('#btn-add-song-cancel', 'click', () => el.addSongModal.classList.remove('open'));
    safeBind('#btn-add-song-confirm', 'click', addSelectedToSetlist);
    el.addSongTabPick?.addEventListener('click', () => switchAddSongTab('pick'));
    el.addSongTabBulk?.addEventListener('click', () => switchAddSongTab('bulk'));
    el.bulkSongInput?.addEventListener('input', debounce(runBulkMatch, 160));
    el.bulkAddUnmatchedNotes?.addEventListener('change', updateAddSongConfirmLabel);
    safeBind('#btn-bulk-check-all', 'click', () => {
      const seen = new Set();
      bulkMatchedRows.forEach(r => {
        if (r.songId && !seen.has(r.songId)) { r.checked = true; seen.add(r.songId); }
        else r.checked = false;
      });
      renderBulkMatchResults();
    });
    safeBind('#btn-bulk-uncheck-all', 'click', () => {
      bulkMatchedRows.forEach(r => { r.checked = false; });
      renderBulkMatchResults();
    });
    el.btnBulkUploadList?.addEventListener('click', () => el.bulkListFileInput?.click());
    el.bulkListFileInput?.addEventListener('change', async () => {
      const f = el.bulkListFileInput.files?.[0];
      if (!f) return;
      try {
        const text = await window.DotWavImporter.extractRawFileText(f);
        if (el.bulkSongInput) el.bulkSongInput.value = text;
        runBulkMatch();
        toast(`Loaded "${f.name}"`, 'success');
      } catch (err) {
        toast(err.message || 'Could not read list file', 'error');
      } finally {
        el.bulkListFileInput.value = '';
      }
    });
    el.addSongSearch?.addEventListener('input', () => renderAddSongResults(el.addSongSearch.value));
    safeBind('#btn-select-all-songs', 'click', () => {
      allSongs.filter(s => !(currentSetlist?.songs || []).some(sls => sls.id === s.id)).forEach(s => selectedSongIds.add(s.id));
      renderAddSongResults(el.addSongSearch.value);
    });
    safeBind('#btn-deselect-all-songs', 'click', () => { selectedSongIds.clear(); renderAddSongResults(el.addSongSearch.value); });
    safeBind('#btn-confirm-create-setlist', 'click', confirmCreateSetlist);
    safeBind('#btn-gig-form-notify', 'click', () => { if (currentSetlist) sendGigNotification({ ...currentSetlist, id: currentSetlistId }, currentSetlist.callTime ? 'soundcheck' : 'show', true); });
    safeBind('#btn-gig-form-ics', 'click', () => { if (currentSetlist) downloadGigIcs({ ...currentSetlist, id: currentSetlistId }); });
    safeBind('#btn-cancel-create-setlist', 'click', () => el.modalCreateSetlist.classList.remove('open'));
    safeBind('#btn-close-create-setlist', 'click', () => el.modalCreateSetlist.classList.remove('open'));
    safeBind('#btn-confirm-add-note', 'click', confirmAddNote);
    safeBind('#btn-cancel-add-note', 'click', () => el.modalAddNote.classList.remove('open'));
    safeBind('#btn-close-add-note', 'click', () => el.modalAddNote.classList.remove('open'));

    safeBind('#btn-setlist-arrange-toggle', 'click', () => setSetlistArrangeMode(!setlistArrangeMode));
    safeBind('#btn-arrange-done', 'click', () => setSetlistArrangeMode(false));
    safeBind('#btn-arrange-cancel-pick', 'click', () => { arrangeSelectedIdx = null; renderSetlistSongs(); updateArrangeBarUI(); });
    safeBind('#btn-arrange-undo', 'click', undoArrange);
    safeBind('#btn-arrange-sort-key', 'click', () => {
      sortSetlistSectionAware((a, b) => {
        const ka = noteIndex(a.key || '');
        const kb = noteIndex(b.key || '');
        const oa = ka === -1 ? 99 : ka;
        const ob = kb === -1 ? 99 : kb;
        if (oa !== ob) return oa - ob;
        const ma = a.keyMode === 'minor' ? 1 : 0;
        const mb = b.keyMode === 'minor' ? 1 : 0;
        if (ma !== mb) return ma - mb;
        return String(a.title || '').localeCompare(String(b.title || ''));
      }, 'Sorted by key within each section');
    });
    safeBind('#btn-arrange-sort-bpm', 'click', () => {
      sortSetlistSectionAware((a, b) => {
        const ta = parseInt(a.tempo, 10) || 9999;
        const tb = parseInt(b.tempo, 10) || 9999;
        if (ta !== tb) return ta - tb;
        return String(a.title || '').localeCompare(String(b.title || ''));
      }, 'Sorted by BPM within each section');
    });
    safeBind('#btn-arrange-reverse', 'click', reverseSetlistOrder);

    document.addEventListener('keydown', (e) => {
      if (currentScreen !== 'setlist' || !setlistArrangeMode) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
      if (e.key === 'Escape') {
        if (arrangeSelectedIdx !== null) {
          arrangeSelectedIdx = null;
          renderSetlistSongs();
          updateArrangeBarUI();
        } else {
          setSetlistArrangeMode(false);
        }
      } else if (e.key === 'ArrowUp' && arrangeSelectedIdx !== null) {
        e.preventDefault();
        moveSetlistItem(arrangeSelectedIdx, -1);
      } else if (e.key === 'ArrowDown' && arrangeSelectedIdx !== null) {
        e.preventDefault();
        moveSetlistItem(arrangeSelectedIdx, 1);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoArrange();
      }
    });

    el.setlistSongList?.addEventListener('click', async e => {
      const trig = e.target.closest('.setlist-item-menu-trigger');
      if (trig) {
        e.stopPropagation();
        const id = `item-menu-${trig.dataset.setlistIdx}`;
        document.querySelectorAll('.setlist-item-actions-popup').forEach(m => m.id !== id && m.classList.remove('open'));
        document.getElementById(id)?.classList.toggle('open');
        return;
      }
      const up = e.target.closest('.btn-move-up');
      if (up) { moveSetlistItem(parseInt(up.dataset.setlistIdx, 10), -1); return; }
      const dn = e.target.closest('.btn-move-down');
      if (dn) { moveSetlistItem(parseInt(dn.dataset.setlistIdx, 10), 1); return; }
      const editNote = e.target.closest('.btn-edit-note');
      if (editNote) { openAddNoteModal(parseInt(editNote.dataset.setlistIdx, 10)); return; }
      const openEd = e.target.closest('.btn-open-editor');
      if (openEd) { loadSong(openEd.dataset.songId); return; }
      const del = e.target.closest('.btn-delete');
      if (del) {
        const idx = parseInt(del.dataset.setlistIdx, 10);
        const item = currentSetlist?.songs?.[idx];
        const itemLabel = item?.title || item?.noteTitle || (item?.type === 'note' ? 'this note' : 'this item');
        const ok = await showConfirm({
          title: 'Remove from Setlist',
          subtitle: currentSetlist?.title || 'Setlist',
          messageHtml: `Remove <strong>"${esc(itemLabel)}"</strong> from this setlist? The chord sheet stays in your library.`,
          confirmText: 'Remove',
          variant: 'danger'
        });
        if (ok && currentSetlist?.songs?.[idx] === item) {
          if (setlistArrangeMode) pushArrangeUndo();
          currentSetlist.songs.splice(idx, 1);
          arrangeSelectedIdx = null;
          renderSetlistSongs(); syncSetlist();
        }
      }
    });
    document.addEventListener('click', e => {
      if (!e.target.closest('.setlist-item-menu-trigger, .setlist-item-actions-popup')) {
        document.querySelectorAll('.setlist-item-actions-popup').forEach(m => m.classList.remove('open'));
      }
    });

    // Performance controls + swipe left/right
    const syncPerfDroneBtn = () => {
      const on = !!window.DotWavStudio?.isViolinDroneActive?.();
      el.btnPerfDrone?.classList.toggle('active', on);
      el.btnPerfDrone?.setAttribute('aria-pressed', on ? 'true' : 'false');
    };
    const getActivePerfRootMidi = () => {
      const d = getActivePerfSongData();
      return 60 + getSongKeyRootIndex(d?.key || 'C');
    };
    safeBind('#btn-perf-drone', 'click', async () => {
      if (window.DotWavStudio?.isViolinDroneActive?.()) {
        window.DotWavStudio.stopViolinDrone();
        syncPerfDroneBtn();
      } else {
        el.btnPerfDrone?.classList.add('active');
        el.btnPerfDrone?.setAttribute('aria-pressed', 'true');
        await window.DotWavStudio?.startViolinDrone?.(getActivePerfRootMidi(), false);
        syncPerfDroneBtn();
      }
    });
    safeBind('#btn-perf-close', 'click', () => {
      window.DotWavStudio?.stopViolinDrone?.();
      window.DotWavStudio?.stopSustainedViolinNote?.();
      syncPerfDroneBtn();
      navBack(`#setlist/${encodeURIComponent(currentSetlistId || '')}`);
    });
    safeBind('#btn-perf-next', 'click', () => {
      if (perfSongIdx < currentSetlist.songs.length - 1) {
        window.DotWavStudio?.stopViolinDrone?.();
        window.DotWavStudio?.stopSustainedViolinNote?.();
        syncPerfDroneBtn();
        perfSongIdx++;
        renderPerformanceSong();
        commitRoute(true);
      }
    });
    safeBind('#btn-perf-prev', 'click', () => {
      if (perfSongIdx > 0) {
        window.DotWavStudio?.stopViolinDrone?.();
        window.DotWavStudio?.stopSustainedViolinNote?.();
        syncPerfDroneBtn();
        perfSongIdx--;
        renderPerformanceSong();
        commitRoute(true);
      }
    });
    safeBind('#btn-perf-transpose-up', 'click', () => {
      const s = currentSetlist.songs[perfSongIdx];
      s.transpose = (s.transpose || 0) + 1;
      renderPerformanceSong();
      syncSetlist();
      if (window.DotWavStudio?.isViolinDroneActive?.()) {
        window.DotWavStudio.startViolinDrone(getActivePerfRootMidi(), false);
      }
    });
    safeBind('#btn-perf-transpose-down', 'click', () => {
      const s = currentSetlist.songs[perfSongIdx];
      s.transpose = (s.transpose || 0) - 1;
      renderPerformanceSong();
      syncSetlist();
      if (window.DotWavStudio?.isViolinDroneActive?.()) {
        window.DotWavStudio.startViolinDrone(getActivePerfRootMidi(), false);
      }
    });
    const updatePerfTempo = (delta) => {
      const d = allSongs.find(x => x.id === currentSetlist.songs[perfSongIdx]?.id);
      if (!d) return;
      d.tempo = Math.max(30, Math.min(300, (parseInt(d.tempo, 10) || 120) + delta));
      el.perfTempoVal.textContent = d.tempo;
      const metaTempo = el.perfContent?.querySelector('.cs-meta-tempo');
      if (metaTempo) metaTempo.innerHTML = `<strong>Tempo:</strong> ${d.tempo} BPM`;
      if (metronomeOn) { stopMetronome(); toggleMetronome(); }
    };
    safeBind('#btn-perf-tempo-up', 'click', () => updatePerfTempo(1));
    safeBind('#btn-perf-tempo-down', 'click', () => updatePerfTempo(-1));
    safeBind('#btn-perf-font-up', 'click', () => { perfFontSize = Math.min(28, perfFontSize + 2); el.perfContent.style.setProperty('--perf-font-size', perfFontSize + 'px'); });
    safeBind('#btn-perf-font-down', 'click', () => { perfFontSize = Math.max(12, perfFontSize - 2); el.perfContent.style.setProperty('--perf-font-size', perfFontSize + 'px'); });
    safeBind('#btn-perf-col-1', 'click', () => {
      perfTwoCol = false;
      el.perfContent.classList.remove('two-col');
      syncPerfColButtons();
    });
    safeBind('#btn-perf-col-2', 'click', () => {
      perfTwoCol = true;
      el.perfContent.classList.add('two-col');
      syncPerfColButtons();
    });
    safeBind('#btn-perf-chords', 'click', () => {
      perfChordsOpen = !perfChordsOpen;
      el.btnPerfChords?.classList.toggle('active', perfChordsOpen);
      refreshChordsStrip(el.perfChordsStrip, getActivePerfSongData(), perfChordsOpen, { simplify: localSimpleChords });
    });
    el.btnPerfMetronome?.addEventListener('click', toggleMetronome);
    el.perfScrollToggle?.addEventListener('click', toggleAutoScroll);
    safeBind('#btn-perf-fullscreen', 'click', () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); });
    el.perfPlayedToggle?.addEventListener('change', () => { const s = currentSetlist?.songs?.[perfSongIdx]; if (s) { s.played = el.perfPlayedToggle.checked; syncSetlist(); } });

    // Song switching by swipe is intentionally disabled (use the prev/next buttons)

    // Naadan & Custom Ragam modals
    el.naadanModal?.addEventListener('click', e => { if (e.target === el.naadanModal) el.naadanModal.classList.remove('open'); });
    safeBind('#btn-naadan-close', 'click', () => el.naadanModal.classList.remove('open'));
    el.naadanSearch?.addEventListener('input', debounce(e => searchNaadan(e.target.value), 320));
    document.querySelectorAll('.tradition-filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tradition-filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderRagamList(el.homeSearch?.value || '');
      });
    });
    $('#ragam-scale-select')?.addEventListener('change', () => renderRagamList(el.homeSearch?.value || ''));

    safeBind('#btn-close-add-ragam', 'click', () => el.modalAddRagam.classList.remove('open'));
    safeBind('#btn-cancel-add-ragam', 'click', () => el.modalAddRagam.classList.remove('open'));
    safeBind('#btn-confirm-add-ragam', 'click', () => {
      const name = $('#input-ragam-name').value.trim();
      const aroh = normalizeSwaraString($('#input-ragam-aroh').value.trim());
      const avaroh = normalizeSwaraString($('#input-ragam-avaroh').value.trim());
      if (!name || !aroh) return toast('Enter name and ascending notes', 'error');
      const entry = { name, abbr: name.slice(0, 2), tradition: $('#select-ragam-tradition').value, aroh, avaroh: avaroh || aroh, mood: $('#input-ragam-mood').value.trim(), notes: $('#input-ragam-notes').value.trim() || 'Custom' };
      const cIdx = customRagams.findIndex(r => (r.name || '').toLowerCase() === name.toLowerCase());
      if (cIdx >= 0) customRagams[cIdx] = { ...customRagams[cIdx], ...entry };
      else customRagams.push(entry);
      try { localStorage.setItem(CUSTOM_RAGAM_KEY, JSON.stringify(customRagams)); } catch (_) {}
      populateRagaDatalist();
      el.modalAddRagam.classList.remove('open');
      renderRagamList(el.homeSearch?.value || '');
      updateHomeCounts();
      toast(cIdx >= 0 ? `Updated "${name}"` : `Added "${name}"`, 'success');
    });

    // Pull-to-refresh ONLY on Songs / Setlists / Setlist detail, and never right after scrolling up to the top
    const REFRESH_PULL_PX = 155;
    let pull = null;
    let lastScrollTs = 0;
    const markScroll = () => { lastScrollTs = Date.now(); };
    el.homeMain?.addEventListener('scroll', markScroll, { passive: true });
    document.querySelector('.setlist-main')?.addEventListener('scroll', markScroll, { passive: true });

    const resetPtr = () => {
      if (el.ptrIndicator) {
        el.ptrIndicator.classList.remove('active');
        el.ptrIndicator.style.transform = '';
        el.ptrIndicator.style.opacity = '';
      }
    };
    const endPull = (refresh) => {
      const ready = !!el.ptrIndicator?.classList.contains('active');
      pull = null;
      resetPtr();
      if (ready && refresh) {
        toast('Refreshing…', 'info');
        setTimeout(() => location.reload(), 180);
      }
    };
    const canPullScreen = () =>
      (currentScreen === 'home' && (activeHomeTab === 'songs' || activeHomeTab === 'setlists')) ||
      currentScreen === 'setlist';

    document.addEventListener('touchstart', e => {
      pull = null;
      if (e.touches.length !== 1 || !canPullScreen()) return;
      if (Date.now() - lastScrollTs < 650) return; // user just momentum-scrolled up to the top
      if (e.target.closest('.modal-overlay, button, a, input, select, textarea, .home-sidebar, .setlist-item-grip, .sl-arr-grip, .setlist-arrange-bar, .songs-filter-bar, .home-topbar')) return;
      if (currentScreen === 'setlist' && setlistArrangeMode && e.target.closest('#setlist-song-list')) return;
      const scroller = currentScreen === 'home' ? el.homeMain : el.setlistSongList?.closest('.setlist-main');
      if (!scroller || scroller.scrollTop > 1) return;
      // Ensure no nested scrollable element under the finger is scrolled down
      let node = e.target;
      while (node && node !== scroller) {
        if (node.scrollTop > 0) return;
        node = node.parentElement;
      }
      pull = { x: e.touches[0].clientX, y: e.touches[0].clientY, scroller };
    }, { passive: true });
    document.addEventListener('touchmove', e => {
      if (!pull) return;
      if (!canPullScreen() || pull.scroller.scrollTop > 1) { pull = null; resetPtr(); return; }
      const dx = e.touches[0].clientX - pull.x;
      const dy = e.touches[0].clientY - pull.y;
      if (dy < -8) { pull = null; resetPtr(); return; }
      const isPullDown = dy > 24 && dy > Math.abs(dx) * 2.5;
      if (isPullDown && el.ptrIndicator) {
        const progress = Math.min(1, dy / REFRESH_PULL_PX);
        el.ptrIndicator.style.opacity = String(progress);
        el.ptrIndicator.style.transform = `translateX(-50%) translateY(${Math.round(progress * 64 - 50)}px)`;
        el.ptrIndicator.classList.toggle('active', dy >= REFRESH_PULL_PX);
      } else {
        resetPtr();
      }
    }, { passive: true });
    document.addEventListener('touchend', () => endPull(true), { passive: true });
    document.addEventListener('touchcancel', () => endPull(false), { passive: true });

    // Chord detail pop-up close
    safeBind('#btn-cdm-close', 'click', () => document.getElementById('chord-detail-modal')?.classList.remove('open'));
    document.getElementById('chord-detail-modal')?.addEventListener('click', e => {
      if (e.target.id === 'chord-detail-modal') e.target.classList.remove('open');
    });

    // Global keyboard shortcuts
    document.addEventListener('keydown', e => {
      if (el.appDialogModal?.classList.contains('open')) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeAppDialog(appDialogMode === 'confirm' ? false : null);
        }
        return;
      }
      if (e.target.closest('.modal-overlay')) {
        if (e.key === 'Escape') {
          pendingLeaveAction = null;
          document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
        }
        return;
      }
      if (e.code === 'Space' && currentScreen === 'home' && activeHomeTab === 'metronome' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
        e.preventDefault();
        if (window.DotWavStudio?.isMetronomeRunning()) window.DotWavStudio.stopStudioMetronome();
        else window.DotWavStudio?.startStudioMetronome();
        return;
      }
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && currentScreen === 'home' && activeHomeTab === 'metronome' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
        e.preventDefault();
        window.DotWavStudio?.nudgeMetronomeBpm(e.key === 'ArrowUp' ? 1 : -1);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && currentScreen === 'editor' && activeTab === 'edit' && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
        e.preventDefault(); e.shiftKey ? redo() : undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && currentScreen === 'editor' && activeTab === 'edit' && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
        e.preventDefault(); redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowUp' && currentScreen === 'editor') {
        e.preventDefault(); transposeAll(1);
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowDown' && currentScreen === 'editor') {
        e.preventDefault(); transposeAll(-1);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p' && currentScreen === 'editor') {
        e.preventDefault(); switchTab(activeTab === 'preview' ? 'edit' : 'preview');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e' && currentScreen === 'editor') {
        e.preventDefault(); exportPdf();
      }
    });

    // PWA Install (desktop + mobile)
    const runInstall = async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      el.btnInstallHeader?.classList.add('hidden');
      el.btnInstallMobile?.classList.add('hidden');
    };
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredPrompt = e;
      el.btnInstallHeader?.classList.remove('hidden');
      el.btnInstallMobile?.classList.remove('hidden');
    });
    el.btnInstallHeader?.addEventListener('click', runInstall);
    el.btnInstallMobile?.addEventListener('click', runInstall);
  }

  function init() {
    initTheme();
    cacheDom();
    syncChordPrefControls();
    load();
    hydrateCloudCaches();
    populateRagaDatalist();
    if (window.innerWidth <= 960) sidebarOpen = false;
    el.sidebar?.classList.toggle('collapsed', !sidebarOpen);

    if (loadFromUrl()) {
      document.documentElement.classList.remove('booting');
      syncMetaInputs();
      renderEditor();
      setCleanSnapshot('Saved locally');
      showScreen('editor');
      bindEvents();
      save();
      if (auth) auth.onAuthStateChanged(u => { currentUser = u; attachAdminListeners(u); updateAdminAuthUI(); });
      else updateAdminAuthUI();
      return;
    }

    syncMetaInputs();
    updateTransposeDisplay();
    setCleanSnapshot('Saved');
    bindEvents();
    if (auth) auth.onAuthStateChanged(u => { currentUser = u; attachAdminListeners(u); updateAdminAuthUI(); });
    else updateAdminAuthUI();
    applyRoute(window.location.hash, true);
    document.documentElement.classList.remove('booting');

    // 1-second lightweight DOM ticker for live Soundcheck timer clocks
    setInterval(updateLiveClocks, 1000);

    // 15-second ticker for analytics & auto early push notifications
    setInterval(() => {
      checkAutoGigNotifications();
    }, 15000);

    const isLocalDev = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    if ('serviceWorker' in navigator) {
      if (isLocalDev) {
        navigator.serviceWorker.getRegistrations().then(regs => regs.forEach(r => r.unregister())).catch(() => {});
        if (window.caches) caches.keys().then(keys => keys.forEach(k => caches.delete(k))).catch(() => {});
      } else {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
    }
  }

  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();
