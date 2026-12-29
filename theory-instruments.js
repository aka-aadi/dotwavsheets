/* ═══════════════════════════════════════════════════════
   DotWav Theory & Instruments — Guitar, Piano & Scales
   Self-contained music theory engine + interactive SVG hubs
   ═══════════════════════════════════════════════════════ */
(function (rootScope) {
  'use strict';

  const SHARP_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT_NOTES  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const FLAT_KEYS   = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);
  const GUITAR_TUNINGS = {
    standard: { label: 'Standard (E A D G B E)', midi: [40, 45, 50, 55, 59, 64], names: ['E', 'A', 'D', 'G', 'B', 'e'] },
    dropD:    { label: 'Drop D (D A D G B E)',   midi: [38, 45, 50, 55, 59, 64], names: ['D', 'A', 'D', 'G', 'B', 'e'] },
    halfDown: { label: 'Half-Step Down (Eb)',    midi: [39, 44, 49, 54, 58, 63], names: ['Eb', 'Ab', 'Db', 'Gb', 'Bb', 'eb'] },
    dadgad:   { label: 'DADGAD',                 midi: [38, 45, 50, 55, 57, 62], names: ['D', 'A', 'D', 'G', 'A', 'd'] }
  };
  const STD_OPEN = GUITAR_TUNINGS.standard.midi;

  const CHORD_QUALITIES = {
    '':      { label: 'Major',          intervals: [0, 4, 7],        formula: '1 · 3 · 5' },
    'm':     { label: 'Minor',          intervals: [0, 3, 7],        formula: '1 · b3 · 5' },
    '7':     { label: 'Dominant 7',     intervals: [0, 4, 7, 10],    formula: '1 · 3 · 5 · b7' },
    'maj7':  { label: 'Major 7',        intervals: [0, 4, 7, 11],    formula: '1 · 3 · 5 · 7' },
    'm7':    { label: 'Minor 7',        intervals: [0, 3, 7, 10],    formula: '1 · b3 · 5 · b7' },
    'sus2':  { label: 'Suspended 2',    intervals: [0, 2, 7],        formula: '1 · 2 · 5' },
    'sus4':  { label: 'Suspended 4',    intervals: [0, 5, 7],        formula: '1 · 4 · 5' },
    'dim':   { label: 'Diminished',     intervals: [0, 3, 6],        formula: '1 · b3 · b5' },
    'dim7':  { label: 'Diminished 7',   intervals: [0, 3, 6, 9],     formula: '1 · b3 · b5 · bb7' },
    'aug':   { label: 'Augmented',      intervals: [0, 4, 8],        formula: '1 · 3 · #5' },
    'add9':  { label: 'Add 9',          intervals: [0, 4, 7, 14],    formula: '1 · 3 · 5 · 9' },
    '5':     { label: 'Power Chord',    intervals: [0, 7],           formula: '1 · 5' },
    '6':     { label: 'Major 6',        intervals: [0, 4, 7, 9],     formula: '1 · 3 · 5 · 6' },
    'm6':    { label: 'Minor 6',        intervals: [0, 3, 7, 9],     formula: '1 · b3 · 5 · 6' },
    '9':     { label: 'Dominant 9',     intervals: [0, 4, 7, 10, 14],formula: '1 · 3 · 5 · b7 · 9' },
    'm9':    { label: 'Minor 9',        intervals: [0, 3, 7, 10, 14],formula: '1 · b3 · 5 · b7 · 9' },
    'm7b5':  { label: 'Half-Dim 7',     intervals: [0, 3, 6, 10],    formula: '1 · b3 · b5 · b7' },
    '7sus4': { label: '7th Sus 4',      intervals: [0, 5, 7, 10],    formula: '1 · 4 · 5 · b7' },
    'maj9':  { label: 'Major 9',        intervals: [0, 4, 7, 11, 14],formula: '1 · 3 · 5 · 7 · 9' },
    'mmaj7': { label: 'Minor Maj 7',    intervals: [0, 3, 7, 11],    formula: '1 · b3 · 5 · 7' },
    'madd9': { label: 'Minor Add 9',    intervals: [0, 3, 7, 14],    formula: '1 · b3 · 5 · 9' }
  };

  const CORE_DISPLAY_QUALITIES = ['', 'm', '7', 'maj7', 'm7', 'sus2', 'sus4', 'dim', 'dim7', 'aug', 'add9', '5', '6', 'm6', '9', 'm7b5', '7sus4'];

  const SCALES = {
    major:            { name: 'Major (Ionian)',       intervals: [0, 2, 4, 5, 7, 9, 11], labels: ['R', '2', '3', '4', '5', '6', '7'], diatonic: true },
    minor:            { name: 'Natural Minor',        intervals: [0, 2, 3, 5, 7, 8, 10], labels: ['R', '2', 'b3', '4', '5', 'b6', 'b7'], diatonic: true },
    harmonicMinor:    { name: 'Harmonic Minor',       intervals: [0, 2, 3, 5, 7, 8, 11], labels: ['R', '2', 'b3', '4', '5', 'b6', '7'], diatonic: true },
    melodicMinor:     { name: 'Melodic Minor',        intervals: [0, 2, 3, 5, 7, 9, 11], labels: ['R', '2', 'b3', '4', '5', '6', '7'], diatonic: true },
    majorPentatonic:  { name: 'Major Pentatonic',     intervals: [0, 2, 4, 7, 9],        labels: ['R', '2', '3', '5', '6'], diatonic: false },
    minorPentatonic:  { name: 'Minor Pentatonic',     intervals: [0, 3, 5, 7, 10],       labels: ['R', 'b3', '4', '5', 'b7'], diatonic: false },
    blues:            { name: 'Blues',                intervals: [0, 3, 5, 6, 7, 10],    labels: ['R', 'b3', '4', 'b5', '5', 'b7'], diatonic: false },
    dorian:           { name: 'Dorian Mode',          intervals: [0, 2, 3, 5, 7, 9, 10], labels: ['R', '2', 'b3', '4', '5', '6', 'b7'], diatonic: true },
    phrygian:         { name: 'Phrygian Mode',        intervals: [0, 1, 3, 5, 7, 8, 10], labels: ['R', 'b2', 'b3', '4', '5', 'b6', 'b7'], diatonic: true },
    lydian:           { name: 'Lydian Mode',          intervals: [0, 2, 4, 6, 7, 9, 11], labels: ['R', '2', '3', '#4', '5', '6', '7'], diatonic: true },
    mixolydian:       { name: 'Mixolydian Mode',      intervals: [0, 2, 4, 5, 7, 9, 10], labels: ['R', '2', '3', '4', '5', '6', 'b7'], diatonic: true },
    locrian:          { name: 'Locrian Mode',         intervals: [0, 1, 3, 5, 6, 8, 10], labels: ['R', 'b2', 'b3', '4', 'b5', 'b6', 'b7'], diatonic: true },
    wholeTone:        { name: 'Whole Tone',           intervals: [0, 2, 4, 6, 8, 10],    labels: ['R', '2', '3', '#4', '#5', 'b7'], diatonic: false },
    spanishPhrygian:  { name: 'Spanish Phrygian',     intervals: [0, 1, 4, 5, 7, 8, 10], labels: ['R', 'b2', '3', '4', '5', 'b6', 'b7'], diatonic: false }
  };

  function noteIndex(note) {
    if (!note) return -1;
    const norm = note.charAt(0).toUpperCase() + note.slice(1).replace('♯', '#').replace('♭', 'b');
    let i = SHARP_NOTES.indexOf(norm);
    if (i === -1) i = FLAT_NOTES.indexOf(norm);
    return i;
  }

  function noteName(pc, preferFlats) {
    const idx = ((pc % 12) + 12) % 12;
    return preferFlats ? FLAT_NOTES[idx] : SHARP_NOTES[idx];
  }

  function normalizeQuality(raw) {
    if (!raw) return '';
    let q = raw.trim()
      .replace(/th$/i, '')
      .replace(/Δ/g, 'maj')
      .replace(/ø/g, 'm7b5')
      .replace(/°/g, 'dim')
      .replace(/\+$/g, 'aug')
      .replace(/^major/i, 'maj')
      .replace(/^maj$/i, '')
      .replace(/^M(?![a-z])/, '')
      .replace(/^minor/i, 'm')
      .replace(/^min/i, 'm')
      .replace(/^-(?=$|\d)/, 'm')
      .replace(/^M7/, 'maj7')
      .replace(/^M9/, 'maj9')
      .replace(/^mMaj7/i, 'mmaj7')
      .replace(/^m7-5/, 'm7b5')
      .replace(/^sus$/i, 'sus4')
      .replace(/^dom7/i, '7')
      .replace(/^o7/, 'dim7')
      .replace(/^o$/, 'dim');
    if (q === 'Maj7') q = 'maj7';
    if (q === 'Maj9') q = 'maj9';
    return q;
  }

  function parseChordName(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const cleaned = raw.trim().replace(/[()]/g, '');
    if (!cleaned || /^n\.?c\.?$/i.test(cleaned)) return null;
    const m = cleaned.match(/^([A-Ga-g][#b♯♭]?)(.*?)(?:\/([A-Ga-g][#b♯♭]?))?$/);
    if (!m) return null;
    const rootRaw = m[1].charAt(0).toUpperCase() + m[1].slice(1).replace('♯', '#').replace('♭', 'b');
    const rootPc = noteIndex(rootRaw);
    if (rootPc === -1) return null;
    const rawQual = m[2] || '';
    let qual = normalizeQuality(rawQual);
    if (!CHORD_QUALITIES[qual]) {
      // Friendly fallback for compound extensions
      if (/m7.*b5/i.test(qual)) qual = 'm7b5';
      else if (/maj9/i.test(qual)) qual = 'maj9';
      else if (/maj7/i.test(qual)) qual = 'maj7';
      else if (/dim7/i.test(qual)) qual = 'dim7';
      else if (/dim/i.test(qual)) qual = 'dim';
      else if (/aug/i.test(qual)) qual = 'aug';
      else if (/7sus/i.test(qual)) qual = '7sus4';
      else if (/sus2/i.test(qual)) qual = 'sus2';
      else if (/sus4|sus/i.test(qual)) qual = 'sus4';
      else if (/m9/i.test(qual)) qual = 'm9';
      else if (/m6/i.test(qual)) qual = 'm6';
      else if (/m7/i.test(qual)) qual = 'm7';
      else if (/add9/i.test(qual)) qual = rawQual.startsWith('m') && !rawQual.startsWith('maj') ? 'madd9' : 'add9';
      else if (/^m/i.test(qual)) qual = 'm';
      else if (/9/.test(qual)) qual = '9';
      else if (/7/.test(qual)) qual = '7';
      else if (/6/.test(qual)) qual = '6';
      else if (/5/.test(qual)) qual = '5';
      else qual = '';
    }
    const bassRaw = m[3] ? (m[3].charAt(0).toUpperCase() + m[3].slice(1).replace('♯', '#').replace('♭', 'b')) : null;
    const bassPc = bassRaw ? noteIndex(bassRaw) : rootPc;
    const preferFlats = rootRaw.includes('b') || (bassRaw && bassRaw.includes('b'));
    const def = CHORD_QUALITIES[qual] || CHORD_QUALITIES[''];
    const pcs = [];
    for (const iv of def.intervals) {
      const pc = (rootPc + iv) % 12;
      if (!pcs.includes(pc)) pcs.push(pc);
    }
    return {
      input: cleaned,
      root: rootRaw,
      rootPc,
      quality: qual,
      qualityLabel: def.label,
      formula: def.formula,
      intervals: def.intervals,
      bass: bassRaw,
      bassPc: bassPc === -1 ? rootPc : bassPc,
      isSlash: !!(bassRaw && bassPc !== -1 && bassPc !== rootPc),
      preferFlats,
      pitchClasses: pcs,
      notes: pcs.map(pc => noteName(pc, preferFlats))
    };
  }

  function getScaleNotes(root, scaleId) {
    const scale = SCALES[scaleId] || SCALES.major;
    const rootPc = noteIndex(root);
    if (rootPc === -1) return [];
    const preferFlats = root.includes('b') || (scaleId.includes('minor') || scaleId === 'blues' || scaleId === 'dorian' || scaleId === 'phrygian' || scaleId === 'locrian' ? FLAT_KEYS.has(root + 'm') : FLAT_KEYS.has(root));
    return scale.intervals.map((iv, idx) => {
      const pc = (rootPc + iv) % 12;
      return { pc, note: noteName(pc, preferFlats), interval: scale.labels[idx], semitone: iv };
    });
  }

  const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  function getDiatonicChords(root, scaleId) {
    const baseScaleId = SCALES[scaleId] && SCALES[scaleId].diatonic ? scaleId : (scaleId.includes('minor') || scaleId === 'blues' ? 'minor' : 'major');
    const scale = SCALES[baseScaleId];
    const rootPc = noteIndex(root);
    if (rootPc === -1 || scale.intervals.length !== 7) return { triads: [], sevenths: [], sourceScale: baseScaleId };
    const preferFlats = root.includes('b') || FLAT_KEYS.has(baseScaleId.includes('minor') ? root + 'm' : root);
    const ivs = scale.intervals;
    const triads = [];
    const sevenths = [];

    for (let i = 0; i < 7; i++) {
      const rPc = (rootPc + ivs[i]) % 12;
      const tPc = (rootPc + ivs[(i + 2) % 7]) % 12;
      const fPc = (rootPc + ivs[(i + 4) % 7]) % 12;
      const sPc = (rootPc + ivs[(i + 6) % 7]) % 12;
      const d3 = (tPc - rPc + 12) % 12;
      const d5 = (fPc - rPc + 12) % 12;
      const d7 = (sPc - rPc + 12) % 12;

      let triQual = '';
      let roman = ROMAN_UPPER[i];
      if (d3 === 4 && d5 === 7) { triQual = ''; roman = ROMAN_UPPER[i]; }
      else if (d3 === 3 && d5 === 7) { triQual = 'm'; roman = ROMAN_UPPER[i].toLowerCase(); }
      else if (d3 === 3 && d5 === 6) { triQual = 'dim'; roman = ROMAN_UPPER[i].toLowerCase() + '°'; }
      else if (d3 === 4 && d5 === 8) { triQual = 'aug'; roman = ROMAN_UPPER[i] + '+'; }

      let sevQual = triQual;
      let roman7 = roman;
      if (d3 === 4 && d5 === 7 && d7 === 11) { sevQual = 'maj7'; roman7 = ROMAN_UPPER[i] + 'maj7'; }
      else if (d3 === 4 && d5 === 7 && d7 === 10) { sevQual = '7'; roman7 = ROMAN_UPPER[i] + '7'; }
      else if (d3 === 3 && d5 === 7 && d7 === 10) { sevQual = 'm7'; roman7 = ROMAN_UPPER[i].toLowerCase() + '7'; }
      else if (d3 === 3 && d5 === 6 && d7 === 10) { sevQual = 'm7b5'; roman7 = ROMAN_UPPER[i].toLowerCase() + 'ø7'; }
      else if (d3 === 3 && d5 === 6 && d7 === 9) { sevQual = 'dim7'; roman7 = ROMAN_UPPER[i].toLowerCase() + '°7'; }
      else if (d3 === 3 && d5 === 7 && d7 === 11) { sevQual = 'mmaj7'; roman7 = ROMAN_UPPER[i].toLowerCase() + 'mM7'; }
      else if (d3 === 4 && d5 === 8 && d7 === 11) { sevQual = 'aug'; roman7 = ROMAN_UPPER[i] + '+'; }

      const nName = noteName(rPc, preferFlats);
      triads.push({ degree: i + 1, roman, name: nName + triQual, root: nName, quality: triQual });
      sevenths.push({ degree: i + 1, roman: roman7, name: nName + sevQual, root: nName, quality: sevQual });
    }
    return { triads, sevenths, sourceScale: baseScaleId };
  }

  // ═══════════════════════════════════════════════════════
  // GUITAR CHORD VOICINGS (Hand-verified open & barre)
  // Format: { frets: [E,A,D,G,B,e], fingers: [...], baseFret, barres: [{fret,from,to}] }
  // frets: -1 = mute, 0 = open, >0 = fret number (absolute)
  // ═══════════════════════════════════════════════════════
  const GUITAR_VOICINGS = {
    'C':      [
      { frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], baseFret: 1 },
      { frets: [-1, 3, 5, 5, 5, 3], fingers: [0, 1, 2, 3, 4, 1], baseFret: 3, barres: [{ fret: 3, from: 1, to: 5 }] }
    ],
    'D':      [
      { frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2], baseFret: 1 },
      { frets: [-1, 5, 7, 7, 7, 5], fingers: [0, 1, 2, 3, 4, 1], baseFret: 5, barres: [{ fret: 5, from: 1, to: 5 }] }
    ],
    'E':      [
      { frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0], baseFret: 1 },
      { frets: [-1, 7, 9, 9, 9, 7], fingers: [0, 1, 2, 3, 4, 1], baseFret: 7, barres: [{ fret: 7, from: 1, to: 5 }] }
    ],
    'F':      [
      { frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1], baseFret: 1, barres: [{ fret: 1, from: 0, to: 5 }] },
      { frets: [-1, -1, 3, 2, 1, 1], fingers: [0, 0, 3, 2, 1, 1], baseFret: 1, barres: [{ fret: 1, from: 4, to: 5 }] }
    ],
    'G':      [
      { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3], baseFret: 1 },
      { frets: [3, 5, 5, 4, 3, 3], fingers: [1, 3, 4, 2, 1, 1], baseFret: 3, barres: [{ fret: 3, from: 0, to: 5 }] }
    ],
    'A':      [
      { frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0], baseFret: 1 },
      { frets: [5, 7, 7, 6, 5, 5], fingers: [1, 3, 4, 2, 1, 1], baseFret: 5, barres: [{ fret: 5, from: 0, to: 5 }] }
    ],
    'B':      [
      { frets: [-1, 2, 4, 4, 4, 2], fingers: [0, 1, 2, 3, 4, 1], baseFret: 2, barres: [{ fret: 2, from: 1, to: 5 }] },
      { frets: [7, 9, 9, 8, 7, 7], fingers: [1, 3, 4, 2, 1, 1], baseFret: 7, barres: [{ fret: 7, from: 0, to: 5 }] }
    ],
    'Am':     [
      { frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0], baseFret: 1 },
      { frets: [5, 7, 7, 5, 5, 5], fingers: [1, 3, 4, 1, 1, 1], baseFret: 5, barres: [{ fret: 5, from: 0, to: 5 }] }
    ],
    'Bm':     [
      { frets: [-1, 2, 4, 4, 3, 2], fingers: [0, 1, 3, 4, 2, 1], baseFret: 2, barres: [{ fret: 2, from: 1, to: 5 }] },
      { frets: [7, 9, 9, 7, 7, 7], fingers: [1, 3, 4, 1, 1, 1], baseFret: 7, barres: [{ fret: 7, from: 0, to: 5 }] }
    ],
    'Cm':     [
      { frets: [-1, 3, 5, 5, 4, 3], fingers: [0, 1, 3, 4, 2, 1], baseFret: 3, barres: [{ fret: 3, from: 1, to: 5 }] },
      { frets: [8, 10, 10, 8, 8, 8], fingers: [1, 3, 4, 1, 1, 1], baseFret: 8, barres: [{ fret: 8, from: 0, to: 5 }] }
    ],
    'Dm':     [
      { frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1], baseFret: 1 },
      { frets: [-1, 5, 7, 7, 6, 5], fingers: [0, 1, 3, 4, 2, 1], baseFret: 5, barres: [{ fret: 5, from: 1, to: 5 }] }
    ],
    'Em':     [
      { frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0], baseFret: 1 },
      { frets: [-1, 7, 9, 9, 8, 7], fingers: [0, 1, 3, 4, 2, 1], baseFret: 7, barres: [{ fret: 7, from: 1, to: 5 }] }
    ],
    'Fm':     [
      { frets: [1, 3, 3, 1, 1, 1], fingers: [1, 3, 4, 1, 1, 1], baseFret: 1, barres: [{ fret: 1, from: 0, to: 5 }] }
    ],
    'Gm':     [
      { frets: [3, 5, 5, 3, 3, 3], fingers: [1, 3, 4, 1, 1, 1], baseFret: 3, barres: [{ fret: 3, from: 0, to: 5 }] }
    ],
    'C7':     [{ frets: [-1, 3, 2, 3, 1, 0], fingers: [0, 3, 2, 4, 1, 0], baseFret: 1 }],
    'D7':     [{ frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3], baseFret: 1 }],
    'E7':     [{ frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0], baseFret: 1 }],
    'F7':     [{ frets: [1, 3, 1, 2, 1, 1], fingers: [1, 3, 1, 2, 1, 1], baseFret: 1, barres: [{ fret: 1, from: 0, to: 5 }] }],
    'G7':     [{ frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1], baseFret: 1 }],
    'A7':     [{ frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 1, 0, 2, 0], baseFret: 1 }],
    'B7':     [{ frets: [-1, 2, 1, 2, 0, 2], fingers: [0, 2, 1, 3, 0, 4], baseFret: 1 }],
    'Cmaj7':  [{ frets: [-1, 3, 2, 0, 0, 0], fingers: [0, 3, 2, 0, 0, 0], baseFret: 1 }],
    'Dmaj7':  [{ frets: [-1, -1, 0, 2, 2, 2], fingers: [0, 0, 0, 1, 1, 1], baseFret: 1, barres: [{ fret: 2, from: 3, to: 5 }] }],
    'Emaj7':  [{ frets: [0, 2, 1, 1, 0, 0], fingers: [0, 3, 1, 2, 0, 0], baseFret: 1 }],
    'Fmaj7':  [{ frets: [-1, -1, 3, 2, 1, 0], fingers: [0, 0, 3, 2, 1, 0], baseFret: 1 }],
    'Gmaj7':  [{ frets: [3, 2, 0, 0, 0, 2], fingers: [3, 2, 0, 0, 0, 1], baseFret: 1 }],
    'Amaj7':  [{ frets: [-1, 0, 2, 1, 2, 0], fingers: [0, 0, 2, 1, 3, 0], baseFret: 1 }],
    'Bmaj7':  [{ frets: [-1, 2, 4, 3, 4, 2], fingers: [0, 1, 3, 2, 4, 1], baseFret: 2, barres: [{ fret: 2, from: 1, to: 5 }] }],
    'Am7':    [{ frets: [-1, 0, 2, 0, 1, 0], fingers: [0, 0, 2, 0, 1, 0], baseFret: 1 }],
    'Dm7':    [{ frets: [-1, -1, 0, 2, 1, 1], fingers: [0, 0, 0, 2, 1, 1], baseFret: 1, barres: [{ fret: 1, from: 4, to: 5 }] }],
    'Em7':    [{ frets: [0, 2, 0, 0, 0, 0], fingers: [0, 2, 0, 0, 0, 0], baseFret: 1 }],
    'Bm7':    [{ frets: [-1, 2, 4, 2, 3, 2], fingers: [0, 1, 3, 1, 2, 1], baseFret: 2, barres: [{ fret: 2, from: 1, to: 5 }] }],
    'C#m7':   [{ frets: [-1, 4, 6, 4, 5, 4], fingers: [0, 1, 3, 1, 2, 1], baseFret: 4, barres: [{ fret: 4, from: 1, to: 5 }] }],
    'F#m7':   [{ frets: [2, 4, 2, 2, 2, 2], fingers: [1, 3, 1, 1, 1, 1], baseFret: 2, barres: [{ fret: 2, from: 0, to: 5 }] }],
    'G#m7':   [{ frets: [4, 6, 4, 4, 4, 4], fingers: [1, 3, 1, 1, 1, 1], baseFret: 4, barres: [{ fret: 4, from: 0, to: 5 }] }],
    'Asus2':  [{ frets: [-1, 0, 2, 2, 0, 0], fingers: [0, 0, 1, 2, 0, 0], baseFret: 1 }],
    'Dsus2':  [{ frets: [-1, -1, 0, 2, 3, 0], fingers: [0, 0, 0, 1, 3, 0], baseFret: 1 }],
    'Asus4':  [{ frets: [-1, 0, 2, 2, 3, 0], fingers: [0, 0, 1, 2, 3, 0], baseFret: 1 }],
    'Dsus4':  [{ frets: [-1, -1, 0, 2, 3, 3], fingers: [0, 0, 0, 1, 2, 3], baseFret: 1 }],
    'Esus4':  [{ frets: [0, 2, 2, 2, 0, 0], fingers: [0, 2, 3, 4, 0, 0], baseFret: 1 }],
    'Csus4':  [{ frets: [-1, 3, 3, 0, 1, 1], fingers: [0, 3, 4, 0, 1, 1], baseFret: 1, barres: [{ fret: 1, from: 4, to: 5 }] }],
    'Cadd9':  [{ frets: [-1, 3, 2, 0, 3, 0], fingers: [0, 2, 1, 0, 3, 0], baseFret: 1 }],
    'Gadd9':  [{ frets: [3, 2, 0, 2, 0, 3], fingers: [2, 1, 0, 3, 0, 4], baseFret: 1 }],
    'Dadd9':  [{ frets: [-1, -1, 0, 2, 3, 0], fingers: [0, 0, 0, 1, 2, 0], baseFret: 1 }],
    'Aadd9':  [{ frets: [-1, 0, 2, 4, 2, 0], fingers: [0, 0, 1, 4, 2, 0], baseFret: 1 }],
    'Eadd9':  [{ frets: [0, 2, 4, 1, 0, 0], fingers: [0, 2, 4, 1, 0, 0], baseFret: 1 }],
    'Cdim':   [{ frets: [-1, 3, 4, 5, 4, -1], fingers: [0, 1, 2, 4, 3, 0], baseFret: 3 }],
    'Ddim':   [{ frets: [-1, -1, 0, 1, 3, 1], fingers: [0, 0, 0, 1, 3, 2], baseFret: 1 }],
    'Edim':   [{ frets: [-1, -1, 2, 3, 5, 3], fingers: [0, 0, 1, 2, 4, 3], baseFret: 2 }],
    'Caug':   [{ frets: [-1, 3, 2, 1, 1, 0], fingers: [0, 4, 3, 1, 2, 0], baseFret: 1 }],
    'E/G#':   [{ frets: [4, -1, 2, 4, 5, 4], fingers: [1, 0, 1, 2, 4, 3], baseFret: 2 }],
    'E/B':    [{ frets: [-1, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0], baseFret: 1 }],
    'A/E':    [{ frets: [0, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0], baseFret: 1 }],
    'B/D#':   [{ frets: [-1, 6, 4, 4, 4, -1], fingers: [0, 3, 1, 1, 1, 0], baseFret: 4, barres: [{ fret: 4, from: 2, to: 4 }] }],
    'B/A':    [{ frets: [-1, 0, 4, 4, 4, 2], fingers: [0, 0, 2, 3, 4, 1], baseFret: 2 }],
    'B7/A':   [{ frets: [-1, 0, 1, 2, 0, 2], fingers: [0, 0, 1, 2, 0, 3], baseFret: 1 }],
    'G/B':    [{ frets: [-1, 2, 0, 0, 0, 3], fingers: [0, 1, 0, 0, 0, 3], baseFret: 1 }],
    'C/G':    [{ frets: [3, 3, 2, 0, 1, 0], fingers: [3, 4, 2, 0, 1, 0], baseFret: 1 }],
    'D/F#':   [{ frets: [2, -1, 0, 2, 3, 2], fingers: [1, 0, 0, 2, 4, 3], baseFret: 1 }],
    'Dm/C':   [{ frets: [-1, 3, 0, 2, 3, 1], fingers: [0, 3, 0, 2, 4, 1], baseFret: 1 }]
  };

  // Movable E-shape (root on string 0) and A-shape (root on string 1) templates
  // offsets are relative to root fret r
  const MOVABLE_TEMPLATES = {
    '':      { E: [0, 2, 2, 1, 0, 0], A: [-1, 0, 2, 2, 2, 0], Ef: [1, 3, 4, 2, 1, 1], Af: [0, 1, 2, 3, 4, 1], Ebar: [0, 5], Abar: [1, 5] },
    'm':     { E: [0, 2, 2, 0, 0, 0], A: [-1, 0, 2, 2, 1, 0], Ef: [1, 3, 4, 1, 1, 1], Af: [0, 1, 3, 4, 2, 1], Ebar: [0, 5], Abar: [1, 5] },
    '7':     { E: [0, 2, 0, 1, 0, 0], A: [-1, 0, 2, 0, 2, 0], Ef: [1, 3, 1, 2, 1, 1], Af: [0, 1, 3, 1, 4, 1], Ebar: [0, 5], Abar: [1, 5] },
    'maj7':  { E: [0, 2, 1, 1, 0, 0], A: [-1, 0, 2, 1, 2, 0], Ef: [1, 4, 2, 3, 1, 1], Af: [0, 1, 3, 2, 4, 1], Ebar: [0, 5], Abar: [1, 5] },
    'm7':    { E: [0, 2, 0, 0, 0, 0], A: [-1, 0, 2, 0, 1, 0], Ef: [1, 3, 1, 1, 1, 1], Af: [0, 1, 3, 1, 2, 1], Ebar: [0, 5], Abar: [1, 5] },
    'sus2':  { A: [-1, 0, 2, 2, 0, 0], Af: [0, 1, 3, 4, 1, 1], Abar: [1, 5] },
    'sus4':  { E: [0, 2, 2, 2, 0, 0], A: [-1, 0, 2, 2, 3, 0], Ef: [1, 2, 3, 4, 1, 1], Af: [0, 1, 2, 3, 4, 1], Ebar: [0, 5], Abar: [1, 5] },
    'dim':   { A: [-1, 0, 1, 2, 1, -1], Af: [0, 1, 2, 4, 3, 0] },
    'dim7':  { E: [0, -1, -1, 0, -1, 0], A: [-1, 0, 1, -1, 1, -1], Ef: [1, 0, 0, 2, 0, 3], Af: [0, 1, 2, 0, 3, 0] },
    'aug':   { E: [0, -1, 2, 1, 1, 0], Ef: [1, 0, 4, 2, 3, 1], A: [-1, 0, 3, 2, 2, -1], Af: [0, 1, 4, 2, 3, 0] },
    '5':     { E: [0, 2, 2, -1, -1, -1], A: [-1, 0, 2, 2, -1, -1], Ef: [1, 3, 4, 0, 0, 0], Af: [0, 1, 3, 4, 0, 0] },
    '6':     { E: [0, 2, -1, 1, 2, 0], Ef: [1, 3, 0, 2, 4, 1], A: [-1, 0, 2, 2, 2, 2], Af: [0, 1, 3, 3, 3, 3], Abar: [1, 5] },
    'm6':    { E: [0, -1, -1, 0, 2, 0], A: [-1, 0, 2, -1, 1, 2], Ef: [1, 0, 0, 2, 4, 3], Af: [0, 1, 3, 0, 2, 4] },
    '9':     { A: [-1, 0, -1, 0, 0, 0], Af: [0, 2, 0, 3, 4, 4] },
    'm9':    { A: [-1, 0, -1, 0, 0, -1], Af: [0, 2, 1, 3, 4, 0] },
    'm7b5':  { E: [0, -1, 0, 0, -1, -1], A: [-1, 0, 1, 0, 1, -1], Ef: [1, 0, 2, 3, 0, 0], Af: [0, 1, 3, 2, 4, 0] },
    '7sus4': { E: [0, 2, 0, 2, 0, 0], A: [-1, 0, 2, 0, 3, 0], Ef: [1, 3, 1, 4, 1, 1], Af: [0, 1, 3, 1, 4, 1], Ebar: [0, 5], Abar: [1, 5] },
    'add9':  { E: [0, 2, 4, 1, 0, 0], Ef: [1, 3, 4, 2, 1, 1], Ebar: [0, 5] },
    'maj9':  { A: [-1, 0, -1, 1, 0, 0], Af: [0, 2, 1, 3, 4, 4] },
    'mmaj7': { A: [-1, 0, 2, 1, 1, 0], Af: [0, 1, 4, 2, 3, 1], Abar: [1, 5] },
    'madd9': { E: [0, 2, 4, 0, 0, 0], Ef: [1, 2, 4, 1, 1, 1], Ebar: [0, 5] }
  };

  function validateVoicing(frets, chordInfo, requireBass) {
    if (!frets || frets.length !== 6) return false;
    const allowedPcs = chordInfo.isSlash
      ? [...chordInfo.pitchClasses, chordInfo.bassPc]
      : chordInfo.pitchClasses;
    const soundedPcs = [];
    let lowestPc = -1;
    for (let s = 0; s < 6; s++) {
      const f = frets[s];
      if (f < 0) continue;
      const pc = (STD_OPEN[s] + f) % 12;
      if (lowestPc === -1) lowestPc = pc;
      if (!allowedPcs.includes(pc)) return false;
      if (!soundedPcs.includes(pc)) soundedPcs.push(pc);
    }
    if (soundedPcs.length < Math.min(2, chordInfo.pitchClasses.length)) return false;
    if (requireBass && chordInfo.isSlash && lowestPc !== chordInfo.bassPc) return false;
    return true;
  }

  function buildMovableVoicing(templateFrets, templateFingers, barSpan, rootFret, shift) {
    const absFrets = templateFrets.map(f => (f < 0 ? -1 : f + rootFret + shift));
    if (absFrets.some(f => f > 15 || (f !== -1 && f < 0))) return null;
    const nonZero = absFrets.filter(f => f > 0);
    const minF = nonZero.length ? Math.min(...nonZero) : 1;
    const maxF = nonZero.length ? Math.max(...nonZero) : 1;
    if (maxF - minF > 4) return null;
    const baseFret = minF <= 1 && maxF <= 4 ? 1 : minF;
    const barres = [];
    if (barSpan && rootFret + shift > 0) {
      barres.push({ fret: rootFret + shift, from: barSpan[0], to: barSpan[1] });
    }
    return { frets: absFrets, fingers: templateFingers.slice(), baseFret, barres };
  }

  function solveSlashVoicing(chordInfo) {
    // Search playable voicings where lowest sounded string is bassPc
    const results = [];
    const bassStr = [0, 1, 2];
    for (const bs of bassStr) {
      const bassFret = ((chordInfo.bassPc - (STD_OPEN[bs] % 12)) + 12) % 12;
      const startBass = bassFret === 0 ? [0, 12] : [bassFret];
      for (const bf of startBass) {
        if (bf > 9) continue;
        const winStart = bf === 0 ? 1 : bf;
        const winEnd = Math.min(12, winStart + 3);
        const frets = new Array(6).fill(-1);
        frets[bs] = bf;
        const usedPcs = new Set([chordInfo.bassPc]);
        for (let s = bs + 1; s < 6; s++) {
          let best = -1;
          let bestScore = -1;
          for (let f = 0; f <= winEnd; f++) {
            if (f !== 0 && f < winStart - 1) continue;
            if (f !== 0 && bf > 0 && Math.abs(f - bf) > 3) continue;
            const pc = (STD_OPEN[s] + f) % 12;
            if (!chordInfo.pitchClasses.includes(pc)) continue;
            let score = usedPcs.has(pc) ? 2 : 10;
            if (f === 0) score += 3;
            if (score > bestScore) { bestScore = score; best = f; }
          }
          frets[s] = best;
          if (best >= 0) usedPcs.add((STD_OPEN[s] + best) % 12);
        }
        if (validateVoicing(frets, chordInfo, true)) {
          const nonZero = frets.filter(f => f > 0);
          const minF = nonZero.length ? Math.min(...nonZero) : 1;
          const maxF = nonZero.length ? Math.max(...nonZero) : 1;
          if (maxF - minF <= 4) {
            const baseFret = maxF <= 4 ? 1 : minF;
            const fingers = frets.map(f => (f <= 0 ? 0 : Math.min(4, Math.max(1, f - minF + 1))));
            results.push({ frets, fingers, baseFret, barres: [] });
          }
        }
      }
    }
    return results;
  }

  function getGuitarVoicings(chordName) {
    const info = parseChordName(chordName);
    if (!info) return [];
    const enharmKey = noteName(info.rootPc, false) + info.quality;
    const flatKey = noteName(info.rootPc, true) + info.quality;
    const exactKey = info.root + info.quality + (info.isSlash ? '/' + noteName(info.bassPc, false) : '');
    const flatSlashKey = info.root + info.quality + (info.isSlash ? '/' + noteName(info.bassPc, true) : '');

    const list = [];
    const seen = new Set();
    const pushIfValid = (v, requireBass) => {
      if (!v) return;
      if (!validateVoicing(v.frets, info, requireBass)) return;
      const sig = v.frets.join(',');
      if (seen.has(sig)) return;
      seen.add(sig);
      list.push(v);
    };

    if (info.isSlash) {
      (GUITAR_VOICINGS[exactKey] || []).forEach(v => pushIfValid(v, true));
      (GUITAR_VOICINGS[flatSlashKey] || []).forEach(v => pushIfValid(v, true));
      solveSlashVoicing(info).forEach(v => pushIfValid(v, true));
    }

    (GUITAR_VOICINGS[enharmKey] || []).forEach(v => pushIfValid(v, false));
    (GUITAR_VOICINGS[flatKey] || []).forEach(v => pushIfValid(v, false));

    const tmpl = MOVABLE_TEMPLATES[info.quality];
    if (tmpl) {
      if (tmpl.E) {
        const rE = ((info.rootPc - (STD_OPEN[0] % 12)) + 12) % 12;
        pushIfValid(buildMovableVoicing(tmpl.E, tmpl.Ef, tmpl.Ebar, rE, 0), false);
      }
      if (tmpl.A) {
        const rA = ((info.rootPc - (STD_OPEN[1] % 12)) + 12) % 12;
        pushIfValid(buildMovableVoicing(tmpl.A, tmpl.Af, tmpl.Abar, rA, 0), false);
      }
      if (tmpl.E) {
        const rE = ((info.rootPc - (STD_OPEN[0] % 12)) + 12) % 12;
        if (rE <= 3) pushIfValid(buildMovableVoicing(tmpl.E, tmpl.Ef, tmpl.Ebar, rE, 12), false);
      }
    }

    // Last-resort accurate triad search if a rare chord still has no voicing
    if (list.length === 0) {
      for (const sStart of [0, 1, 2]) {
        const rf = ((info.rootPc - (STD_OPEN[sStart] % 12)) + 12) % 12;
        const winStart = rf === 0 ? 1 : rf;
        const frets = new Array(6).fill(-1);
        frets[sStart] = rf;
        for (let s = sStart + 1; s < 6; s++) {
          for (let f = Math.max(0, winStart - 1); f <= Math.min(12, winStart + 3); f++) {
            const pc = (STD_OPEN[s] + f) % 12;
            if (info.pitchClasses.includes(pc)) { frets[s] = f; break; }
          }
        }
        const nonZero = frets.filter(f => f > 0);
        const minF = nonZero.length ? Math.min(...nonZero) : 1;
        const maxF = nonZero.length ? Math.max(...nonZero) : 1;
        pushIfValid({
          frets,
          fingers: frets.map(f => (f <= 0 ? 0 : Math.min(4, Math.max(1, f - minF + 1)))),
          baseFret: maxF <= 4 ? 1 : minF,
          barres: []
        }, false);
        if (list.length > 0) break;
      }
    }

    return list;
  }

  // ═══════════════════════════════════════════════════════
  // ICON HELPERS (Crisp Lucide-style SVGs)
  // ═══════════════════════════════════════════════════════
  const ICON_PLAY = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
  const ICON_VOL  = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
  const ICON_DOWN = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>';
  const ICON_UP   = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>';
  const ICON_STOP = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';

  // ═══════════════════════════════════════════════════════
  // REALISTIC AUDIO ENGINES & SELECTABLE SOUND PRESETS
  // ═══════════════════════════════════════════════════════
  const PIANO_SOUND_KEY = 'dotwav-piano-sound';
  const GUITAR_SOUND_KEY = 'dotwav-guitar-sound';

  const PIANO_PRESETS = {
    grand:       'Grand Piano',
    rhodes:      'Electric Piano (Rhodes)',
    upright:     'Bright Upright',
    pad:         'Warm Synth Pad',
    harpsichord: 'Harpsichord'
  };
  const GUITAR_PRESETS = {
    acoustic: 'Acoustic Guitar',
    nylon:    'Classical Nylon',
    electric: 'Clean Electric',
    jazz:     'Jazz Hollowbody',
    rock:     'Overdrive Rock'
  };

  let pianoSoundMode = (typeof localStorage !== 'undefined' && localStorage.getItem(PIANO_SOUND_KEY)) || 'grand';
  let guitarSoundMode = (typeof localStorage !== 'undefined' && localStorage.getItem(GUITAR_SOUND_KEY)) || 'acoustic';
  if (!PIANO_PRESETS[pianoSoundMode]) pianoSoundMode = 'grand';
  if (!GUITAR_PRESETS[guitarSoundMode]) guitarSoundMode = 'acoustic';

  let audioCtx = null;
  let guitarMasterComp = null;
  let pianoSampler = null;
  let pianoSamplerReady = false;
  let pianoSamplerPromise = null;
  let pianoFallbackSynth = null;
  let pianoExtraSynths = {};
  let guitarReverbNode = null;
  let guitarToneSynths = {};
  let toneMasterNode = null;

  function getToneMaster(Tone) {
    if (!toneMasterNode && Tone) {
      toneMasterNode = new Tone.Limiter(-2).toDestination();
    }
    return toneMasterNode || Tone.Destination;
  }

  function getGuitarMaster(ctx) {
    if (!guitarMasterComp) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 12;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.1;
      comp.connect(ctx.destination);
      guitarMasterComp = comp;
    }
    return guitarMasterComp;
  }

  function getAudioCtx() {
    if (typeof window === 'undefined') return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (_) {}
    }
    return audioCtx;
  }

  function getGuitarReverb(ctx) {
    if (guitarReverbNode) return guitarReverbNode;
    const len = Math.floor(ctx.sampleRate * 1.15);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8);
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = buf;
    const wet = ctx.createGain();
    wet.gain.value = 0.16;
    conv.connect(wet);
    wet.connect(ctx.destination);
    guitarReverbNode = conv;
    return conv;
  }

  // Physical-modeling fractional-delay Karplus-Strong guitar engine (all 5 presets)
  let overdriveCurve = null;
  function getOverdriveCurve() {
    if (overdriveCurve) return overdriveCurve;
    const n = 2048;
    overdriveCurve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      overdriveCurve[i] = Math.tanh(x * 4.5) * 0.85;
    }
    return overdriveCurve;
  }

  let guitarSamplers = {};
  let guitarSamplerReady = {};
  let guitarSamplerPromises = {};
  const FLUID_BASE = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/';
  const GUITAR_SAMPLE_MAP = {
    acoustic: 'acoustic_guitar_steel-mp3',
    nylon:    'acoustic_guitar_nylon-mp3',
    electric: 'electric_guitar_clean-mp3',
    jazz:     'electric_guitar_jazz-mp3',
    rock:     'overdriven_guitar-mp3'
  };

  function ensureGuitarSampler(Tone, mode) {
    if (!Tone) return null;
    if (guitarSamplers[mode]) return guitarSamplers[mode];
    const folder = GUITAR_SAMPLE_MAP[mode];
    if (!folder) return null;
    try {
      const master = getToneMaster(Tone);
      const rev = new Tone.Reverb({ decay: mode === 'jazz' ? 2.4 : 1.3, wet: mode === 'rock' ? 0.14 : 0.18 }).connect(master);
      let resolveReady;
      guitarSamplerPromises[mode] = new Promise(resolve => { resolveReady = resolve; });
      const safetyTimer = setTimeout(() => resolveReady && resolveReady(false), 2000);
      guitarSamplers[mode] = new Tone.Sampler({
        urls: {
          'E2': 'E2.mp3',
          'A2': 'A2.mp3',
          'D3': 'D3.mp3',
          'G3': 'G3.mp3',
          'B3': 'B3.mp3',
          'E4': 'E4.mp3'
        },
        release: 1.1,
        baseUrl: `${FLUID_BASE}${folder}/`,
        onload: () => {
          clearTimeout(safetyTimer);
          guitarSamplerReady[mode] = true;
          if (resolveReady) resolveReady(true);
        }
      }).connect(rev);
      guitarSamplers[mode].volume.value = mode === 'rock' ? -4 : -2;
    } catch (_) {
      guitarSamplerPromises[mode] = Promise.resolve(false);
    }
    return guitarSamplers[mode] || null;
  }

  async function waitForGuitarSampler(Tone, mode) {
    if (!Tone) return false;
    if (guitarSamplerReady[mode] && guitarSamplers[mode]) return true;
    ensureGuitarSampler(Tone, mode);
    if (guitarSamplerPromises[mode]) await guitarSamplerPromises[mode];
    return !!(guitarSamplerReady[mode] && guitarSamplers[mode]);
  }

  function playKarplusGuitar(midi, delaySec = 0, durationSec = 2.6, preset = 'acoustic') {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const sr = ctx.sampleRate;
    const totalSamples = Math.floor(sr * durationSec);
    const buf = ctx.createBuffer(1, totalSamples, sr);
    const data = buf.getChannelData(0);

    // Exact fractional delay period prevents upper-fret pitch drift
    const periodF = Math.max(2.5, sr / freq - 0.5);
    const periodI = Math.floor(periodF);
    const frac = periodF - periodI;

    const decay =
      preset === 'nylon' ? 0.9945 :
      preset === 'jazz' ? 0.9955 :
      preset === 'rock' ? 0.9978 :
      preset === 'electric' ? 0.9970 : 0.9966;
    const bright =
      preset === 'nylon' ? 0.30 :
      preset === 'jazz' ? 0.28 :
      preset === 'rock' ? 0.72 :
      preset === 'electric' ? 0.62 : 0.55;

    // Seed pick pluck burst (colored noise + gentle thumb/plectrum transient)
    let prev = 0;
    const seedLen = periodI + 2;
    for (let i = 0; i < seedLen; i++) {
      const noise = Math.random() * 2 - 1;
      prev = prev * (1 - bright) + noise * bright;
      data[i] = prev * (preset === 'rock' ? 0.95 : 0.85);
    }
    // Karplus-Strong fractional-delay averaging loop
    for (let i = seedLen; i < totalSamples; i++) {
      const idxA = i - periodI;
      const idxB = idxA - 1;
      const sA = data[idxA] || 0;
      const sB = data[idxB] || sA;
      const delayed = sA * (1 - frac) + sB * frac;
      const next = data[idxA + 1] || sA;
      const avg = 0.52 * delayed + 0.48 * next;
      data[i] = avg * decay;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const nodes = [];
    if (preset === 'nylon') {
      const b1 = ctx.createBiquadFilter(); b1.type = 'lowshelf'; b1.frequency.value = 180; b1.gain.value = 5.5;
      const b2 = ctx.createBiquadFilter(); b2.type = 'peaking'; b2.frequency.value = 340; b2.Q.value = 1.4; b2.gain.value = 3.0;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2100;
      nodes.push(b1, b2, lp);
    } else if (preset === 'jazz') {
      const b1 = ctx.createBiquadFilter(); b1.type = 'lowshelf'; b1.frequency.value = 280; b1.gain.value = 6.0;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1450; lp.Q.value = 0.9;
      nodes.push(b1, lp);
    } else if (preset === 'electric') {
      const scoop = ctx.createBiquadFilter(); scoop.type = 'peaking'; scoop.frequency.value = 450; scoop.Q.value = 1.2; scoop.gain.value = -4.5;
      const sparkle = ctx.createBiquadFilter(); sparkle.type = 'highshelf'; sparkle.frequency.value = 2800; sparkle.gain.value = 4.5;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
      nodes.push(scoop, sparkle, lp);
    } else if (preset === 'rock') {
      const preGain = ctx.createGain(); preGain.gain.value = 2.8;
      const shaper = ctx.createWaveShaper(); shaper.curve = getOverdriveCurve(); shaper.oversample = '2x';
      const midPunch = ctx.createBiquadFilter(); midPunch.type = 'peaking'; midPunch.frequency.value = 1200; midPunch.Q.value = 1.1; midPunch.gain.value = 4.0;
      const cab = ctx.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 3500;
      nodes.push(preGain, shaper, midPunch, cab);
    } else {
      // Dreadnought acoustic steel-string body
      const air = ctx.createBiquadFilter(); air.type = 'peaking'; air.frequency.value = 105; air.Q.value = 2.2; air.gain.value = 4.5;
      const top = ctx.createBiquadFilter(); top.type = 'peaking'; top.frequency.value = 230; top.Q.value = 1.5; top.gain.value = 3.2;
      const pick = ctx.createBiquadFilter(); pick.type = 'peaking'; pick.frequency.value = 1150; pick.Q.value = 1.1; pick.gain.value = 2.5;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5400;
      nodes.push(air, top, pick, lp);
    }

    const gain = ctx.createGain();
    const startAt = ctx.currentTime + delaySec;
    const peak = preset === 'rock' ? 0.18 : 0.22;
    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.linearRampToValueAtTime(peak, startAt + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + durationSec);

    let chain = src;
    for (const nd of nodes) { chain.connect(nd); chain = nd; }
    chain.connect(gain);
    gain.connect(getGuitarMaster(ctx));
    gain.connect(getGuitarReverb(ctx));
    src.start(startAt);
  }

  async function ensureTone() {
    if (typeof rootScope.Tone === 'undefined') return null;
    try { await rootScope.Tone.start(); } catch (_) {}
    return rootScope.Tone;
  }

  function ensureGrandSampler(Tone) {
    if (pianoSampler) return pianoSampler;
    try {
      const master = getToneMaster(Tone);
      const rev = new Tone.Reverb({ decay: 2.2, wet: 0.15 }).connect(master);
      let resolveReady;
      pianoSamplerPromise = new Promise(resolve => { resolveReady = resolve; });
      const safetyTimer = setTimeout(() => resolveReady && resolveReady(false), 2000);
      pianoSampler = new Tone.Sampler({
        urls: {
          'C3': 'C3.mp3',
          'F#3': 'Fs3.mp3',
          'C4': 'C4.mp3',
          'D#4': 'Ds4.mp3',
          'F#4': 'Fs4.mp3',
          'A4': 'A4.mp3',
          'C5': 'C5.mp3',
          'F#5': 'Fs5.mp3'
        },
        release: 1.4,
        baseUrl: 'https://tonejs.github.io/audio/salamander/',
        onload: () => {
          clearTimeout(safetyTimer);
          pianoSamplerReady = true;
          if (resolveReady) resolveReady(true);
        }
      }).connect(rev);
      pianoSampler.volume.value = -3;
    } catch (_) {
      pianoSamplerPromise = Promise.resolve(false);
    }
    return pianoSampler;
  }

  async function waitForGrandSampler(Tone) {
    if (!Tone) return false;
    if (pianoSamplerReady && pianoSampler) return true;
    ensureGrandSampler(Tone);
    if (pianoSamplerPromise) await pianoSamplerPromise;
    return !!(pianoSamplerReady && pianoSampler);
  }

  function getPianoSynthForMode(Tone, mode) {
    const master = getToneMaster(Tone);
    if (mode === 'grand') {
      ensureGrandSampler(Tone);
      if (pianoSampler && pianoSamplerReady) return pianoSampler;
      if (!pianoFallbackSynth) {
        pianoFallbackSynth = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle8' },
          envelope: { attack: 0.008, decay: 0.4, sustain: 0.25, release: 1.3 }
        }).connect(master);
        pianoFallbackSynth.volume.value = -7;
      }
      return pianoFallbackSynth;
    }
    if (!pianoExtraSynths[mode]) {
      if (mode === 'rhodes') {
        const trem = new Tone.Tremolo(4.2, 0.35).connect(master).start();
        const rev = new Tone.Reverb({ decay: 1.8, wet: 0.18 }).connect(trem);
        pianoExtraSynths[mode] = new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 3.0, modulationIndex: 2.1,
          oscillator: { type: 'sine' },
          modulation: { type: 'sine' },
          envelope: { attack: 0.008, decay: 0.7, sustain: 0.22, release: 1.35 },
          modulationEnvelope: { attack: 0.005, decay: 0.22, sustain: 0.08, release: 0.5 }
        }).connect(rev);
        pianoExtraSynths[mode].volume.value = -5;
      } else if (mode === 'upright') {
        const eq = new Tone.EQ3({ low: 2, mid: 1.5, high: 3 }).connect(master);
        const rev = new Tone.Reverb({ decay: 1.3, wet: 0.12 }).connect(eq);
        pianoExtraSynths[mode] = new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 1, modulationIndex: 1.2,
          oscillator: { type: 'triangle' },
          modulation: { type: 'sine' },
          envelope: { attack: 0.004, decay: 0.42, sustain: 0.14, release: 0.9 }
        }).connect(rev);
        pianoExtraSynths[mode].volume.value = -5;
      } else if (mode === 'pad') {
        const lp = new Tone.Filter(1450, 'lowpass').connect(master);
        const rev = new Tone.Reverb({ decay: 4.2, wet: 0.45 }).connect(lp);
        pianoExtraSynths[mode] = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
          envelope: { attack: 0.42, decay: 0.6, sustain: 0.78, release: 2.4 }
        }).connect(rev);
        pianoExtraSynths[mode].volume.value = -10;
      } else {
        // Harpsichord (plucked bright quill + subtle room)
        const rev = new Tone.Reverb({ decay: 1.1, wet: 0.16 }).connect(master);
        pianoExtraSynths[mode] = new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 2, modulationIndex: 4.5,
          oscillator: { type: 'sawtooth' },
          modulation: { type: 'square' },
          envelope: { attack: 0.002, decay: 0.42, sustain: 0.06, release: 0.35 }
        }).connect(rev);
        pianoExtraSynths[mode].volume.value = -9;
      }
    }
    return pianoExtraSynths[mode];
  }

  function getGuitarSynthForMode(Tone, mode) {
    if (!guitarToneSynths[mode]) {
      if (mode === 'jazz') {
        const lp = new Tone.Filter(1250, 'lowpass').toDestination();
        guitarToneSynths[mode] = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.01, decay: 0.38, sustain: 0.15, release: 1.1 }
        }).connect(lp);
        guitarToneSynths[mode].volume.value = -8;
      } else if (mode === 'rock') {
        const dist = new Tone.Distortion(0.45).toDestination();
        const lp = new Tone.Filter(2800, 'lowpass').connect(dist);
        guitarToneSynths[mode] = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'sawtooth' },
          envelope: { attack: 0.006, decay: 0.3, sustain: 0.35, release: 0.9 }
        }).connect(lp);
        guitarToneSynths[mode].volume.value = -14;
      } else {
        // Clean electric
        const ch = new Tone.Chorus(2.2, 2.0, 0.25).toDestination().start();
        const lp = new Tone.Filter(3400, 'lowpass').connect(ch);
        guitarToneSynths[mode] = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'sawtooth' },
          envelope: { attack: 0.005, decay: 0.42, sustain: 0.12, release: 1.25 }
        }).connect(lp);
        guitarToneSynths[mode].volume.value = -12;
      }
    }
    return guitarToneSynths[mode];
  }

  function setPianoSound(mode) {
    if (!PIANO_PRESETS[mode]) return;
    pianoSoundMode = mode;
    try { localStorage.setItem(PIANO_SOUND_KEY, mode); } catch (_) {}
    if (mode === 'grand') ensureTone().then(T => T && ensureGrandSampler(T));
  }
  function setGuitarSound(mode) {
    if (!GUITAR_PRESETS[mode]) return;
    guitarSoundMode = mode;
    try { localStorage.setItem(GUITAR_SOUND_KEY, mode); } catch (_) {}
    ensureTone().then(T => T && ensureGuitarSampler(T, mode));
  }
  function getPianoSoundMode() { return pianoSoundMode; }
  function getGuitarSoundMode() { return guitarSoundMode; }

  async function playGuitarNote(midi, delaySec = 0, durationSec = 2.4) {
    const mode = guitarSoundMode;
    const Tone = await ensureTone();
    if (Tone && await waitForGuitarSampler(Tone, mode)) {
      try {
        const note = Tone.Frequency(midi, 'midi').toNote();
        guitarSamplers[mode].triggerAttackRelease(note, Math.min(2.6, durationSec), Tone.now() + delaySec);
        return;
      } catch (_) {}
    }
    playKarplusGuitar(midi, delaySec, durationSec, mode);
  }

  async function playGuitarChord(chordName, voicingIdx = 0, direction = 'down') {
    const voicings = getGuitarVoicings(chordName);
    const v = voicings[voicingIdx] || voicings[0];
    if (!v) return;
    const indices = [0, 1, 2, 3, 4, 5].filter(s => v.frets[s] >= 0);
    if (direction === 'up') indices.reverse();
    const gap = direction === 'arp' ? 0.14 : 0.036;
    const mode = guitarSoundMode;
    const Tone = await ensureTone();
    if (Tone && await waitForGuitarSampler(Tone, mode)) {
      const startAt = Tone.now() + 0.02;
      indices.forEach((s, step) => {
        try {
          const note = Tone.Frequency(STD_OPEN[s] + v.frets[s], 'midi').toNote();
          guitarSamplers[mode].triggerAttackRelease(note, 2.3, startAt + step * gap);
        } catch (_) {}
      });
      return;
    }
    indices.forEach((s, step) => {
      playKarplusGuitar(STD_OPEN[s] + v.frets[s], step * gap, 2.3, mode);
    });
  }

  async function playPianoNote(midi, duration = 1.0) {
    const Tone = await ensureTone();
    if (!Tone) return;
    if (pianoSoundMode === 'grand') await waitForGrandSampler(Tone);
    const s = getPianoSynthForMode(Tone, pianoSoundMode);
    const note = Tone.Frequency(midi, 'midi').toNote();
    s.triggerAttackRelease(note, duration);
  }

  function getPianoChordMidis(chordName, inversion = 0) {
    const info = parseChordName(chordName);
    if (!info) return [];
    const base = 60 + info.rootPc;
    let midis = info.intervals.map(iv => base + iv);
    if (midis.some(m => m > 83)) midis = midis.map(m => m - 12);
    const inv = Math.max(0, inversion % midis.length);
    for (let i = 0; i < inv; i++) midis.push(midis.shift() + 12);
    return midis.map(m => {
      while (m > 83) m -= 12;
      while (m < 60) m += 12;
      return m;
    }).sort((a, b) => a - b);
  }

  async function playPianoChord(chordName, inversion = 0, arpeggio = false) {
    const Tone = await ensureTone();
    if (!Tone) return;
    if (pianoSoundMode === 'grand') await waitForGrandSampler(Tone);
    const rhMidis = getPianoChordMidis(chordName, inversion);
    if (!rhMidis.length) return;
    const info = parseChordName(chordName);
    // Warm two-hand voicing: add left-hand bass root/slash-bass an octave below (clamped >= C2 / 36)
    let lhBass = 48 + (info ? (info.isSlash ? info.bassPc : info.rootPc) : (rhMidis[0] % 12));
    while (lhBass > 55) lhBass -= 12;
    while (lhBass < 36) lhBass += 12;
    const allMidis = [lhBass, ...rhMidis.filter(m => m !== lhBass)];
    const s = getPianoSynthForMode(Tone, pianoSoundMode);
    const now = Tone.now();
    if (arpeggio) {
      allMidis.forEach((m, i) => s.triggerAttackRelease(Tone.Frequency(m, 'midi').toNote(), 1.5, now + i * 0.13));
    } else {
      // Natural human 14ms roll across both hands
      allMidis.forEach((m, i) => s.triggerAttackRelease(Tone.Frequency(m, 'midi').toNote(), 1.8, now + i * 0.014));
    }
  }

  // ═══════════════════════════════════════════════════════
  // SVG RENDERERS (Theme-aware via CSS variables)
  // ═══════════════════════════════════════════════════════
  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderGuitarChordSVG(chordName, voicingIdx = 0, options = {}) {
    const info = parseChordName(chordName);
    const voicings = getGuitarVoicings(chordName);
    const v = voicings[voicingIdx] || voicings[0];
    if (!info || !v) return `<div class="diagram-empty">${escHtml(chordName)}</div>`;
    const compact = !!options.compact;
    const W = compact ? 136 : 168;
    const H = compact ? 164 : 196;
    const padL = compact ? 28 : 34;
    const padR = compact ? 16 : 20;
    const padT = compact ? 42 : 50;
    const fretRows = 4;
    const gridW = W - padL - padR;
    const gridH = compact ? 84 : 104;
    const strStep = gridW / 5;
    const fretStep = gridH / fretRows;
    const stringLabels = ['E', 'A', 'D', 'G', 'B', 'e'];

    let svg = `<svg class="chord-svg guitar-chord-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escHtml(chordName)} guitar chord diagram">`;
    svg += `<text x="${W / 2}" y="${compact ? 17 : 20}" text-anchor="middle" class="svg-chord-title">${escHtml(chordName)}</text>`;
    for (let s = 0; s < 6; s++) {
      svg += `<text x="${padL + s * strStep}" y="${padT - (compact ? 16 : 19)}" text-anchor="middle" class="svg-str-label">${stringLabels[s]}</text>`;
    }
    for (let s = 0; s < 6; s++) {
      const x = padL + s * strStep;
      const y = padT - (compact ? 7 : 8);
      if (v.frets[s] === -1) {
        const half = compact ? 3.2 : 3.8;
        const cy = y - 1;
        svg += `<line x1="${x - half}" y1="${cy - half}" x2="${x + half}" y2="${cy + half}" class="svg-mute-line"/>`;
        svg += `<line x1="${x + half}" y1="${cy - half}" x2="${x - half}" y2="${cy + half}" class="svg-mute-line"/>`;
      } else if (v.frets[s] === 0) svg += `<circle cx="${x}" cy="${y - 1}" r="${compact ? 3.2 : 3.8}" class="svg-open"/>`;
    }
    for (let r = 0; r < fretRows; r++) {
      svg += `<text x="${padL - (compact ? 10 : 12)}" y="${padT + (r + 0.5) * fretStep + 3}" text-anchor="end" class="svg-fret-num">${v.baseFret + r}</text>`;
    }
    for (let r = 0; r <= fretRows; r++) {
      const y = padT + r * fretStep;
      svg += `<line x1="${padL}" y1="${y}" x2="${padL + gridW}" y2="${y}" class="${r === 0 && v.baseFret === 1 ? 'svg-nut' : 'svg-fret-line'}"/>`;
    }
    for (let s = 0; s < 6; s++) {
      const x = padL + s * strStep;
      svg += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + gridH}" class="svg-str-line" stroke-width="${1.6 - s * 0.12}"/>`;
    }
    if (v.barres && v.barres.length) {
      for (const b of v.barres) {
        const rel = b.fret - v.baseFret + 1;
        if (rel >= 1 && rel <= fretRows) {
          const x1 = padL + b.from * strStep;
          const x2 = padL + b.to * strStep;
          const y = padT + (rel - 0.5) * fretStep;
          const r = compact ? 6.5 : 8;
          svg += `<rect x="${x1 - r}" y="${y - r}" width="${x2 - x1 + r * 2}" height="${r * 2}" rx="${r}" class="svg-barre"/>`;
        }
      }
    }
    for (let s = 0; s < 6; s++) {
      const f = v.frets[s];
      if (f <= 0) continue;
      const rel = f - v.baseFret + 1;
      if (rel < 1 || rel > fretRows) continue;
      const x = padL + s * strStep;
      const y = padT + (rel - 0.5) * fretStep;
      const r = compact ? 6.5 : 8;
      const isRoot = (STD_OPEN[s] + f) % 12 === info.rootPc;
      svg += `<circle cx="${x}" cy="${y}" r="${r}" class="${isRoot ? 'svg-dot-root' : 'svg-dot'}"/>`;
      if (v.fingers && v.fingers[s]) {
        svg += `<text x="${x}" y="${y + (compact ? 3 : 3.5)}" text-anchor="middle" class="svg-finger-txt">${v.fingers[s]}</text>`;
      }
    }
    svg += `<text x="${W / 2}" y="${padT + gridH + (compact ? 22 : 26)}" text-anchor="middle" class="svg-chord-notes">${escHtml(info.notes.join(' · '))}</text>`;
    return svg + `</svg>`;
  }

  function renderGuitarFretboardSVG(root, scaleId, displayMode = 'notes', tuningKey = 'standard') {
    const tuning = GUITAR_TUNINGS[tuningKey] || GUITAR_TUNINGS.standard;
    const scaleNotes = getScaleNotes(root, scaleId);
    const scaleMap = new Map();
    scaleNotes.forEach(sn => scaleMap.set(sn.pc, sn));
    const rootPc = noteIndex(root);
    const frets = 15, W = 900, H = 216, padL = 44, padR = 20, padT = 26, padB = 34;
    const boardW = W - padL - padR, boardH = H - padT - padB, fretW = boardW / frets, strH = boardH / 5;
    let svg = `<svg class="fretboard-svg" viewBox="0 0 ${W} ${H}" width="100%" role="img">`;
    svg += `<rect x="${padL}" y="${padT}" width="${boardW}" height="${boardH}" rx="4" class="fb-wood"/>`;
    for (const f of [3, 5, 7, 9, 12, 15]) {
      const cx = padL + (f - 0.5) * fretW;
      if (f === 12) {
        svg += `<circle cx="${cx}" cy="${padT + strH * 1.5}" r="5" class="fb-inlay"/><circle cx="${cx}" cy="${padT + strH * 3.5}" r="5" class="fb-inlay"/>`;
      } else svg += `<circle cx="${cx}" cy="${padT + boardH / 2}" r="5" class="fb-inlay"/>`;
    }
    for (let f = 0; f <= frets; f++) {
      const x = padL + f * fretW;
      svg += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + boardH}" class="${f === 0 ? 'svg-nut' : 'svg-fret-line'}"/>`;
      if (f > 0) svg += `<text x="${x - fretW / 2}" y="${H - 12}" text-anchor="middle" class="svg-fret-num">${f}</text>`;
    }
    for (let row = 0; row < 6; row++) {
      const s = 5 - row, y = padT + row * strH;
      svg += `<line x1="${padL}" y1="${y}" x2="${padL + boardW}" y2="${y}" class="svg-str-line" stroke-width="${1 + row * 0.25}"/>`;
      svg += `<text x="14" y="${y + 4}" class="svg-str-label">${tuning.names[s]}</text>`;
      for (let f = 0; f <= frets; f++) {
        const midi = tuning.midi[s] + f, pc = midi % 12, info = scaleMap.get(pc);
        if (!info) continue;
        const cx = f === 0 ? padL - 12 : padL + (f - 0.5) * fretW;
        svg += `<g class="fb-note-hit" data-midi="${midi}" style="cursor:pointer"><circle cx="${cx}" cy="${y}" r="11" class="${pc === rootPc ? 'fb-dot-root' : 'fb-dot'}"/><text x="${cx}" y="${y + 3.5}" text-anchor="middle" class="fb-dot-txt">${escHtml(displayMode === 'intervals' ? info.interval : info.note)}</text></g>`;
      }
    }
    return svg + `</svg>`;
  }

  const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11];
  const BLACK_DEFS = [
    { pc: 1, after: 0 }, { pc: 3, after: 1 },
    { pc: 6, after: 3 }, { pc: 8, after: 4 }, { pc: 10, after: 5 }
  ];

  function renderPianoKeyboardSVG(activeMidis, rootPc, options = {}) {
    const compact = !!options.compact;
    const interactive = !!options.interactive;
    const whiteW = compact ? 15 : 32;
    const whiteH = compact ? 64 : 124;
    const blackW = compact ? 10 : 20;
    const blackH = compact ? 40 : 76;
    const octaves = 2, startMidi = 60, totalW = octaves * 7 * whiteW;
    const activeSet = new Set(activeMidis || []);
    const activePcs = options.highlightByPc ? new Set(options.activePcs || []) : null;
    const labelMap = options.labelMap || null;

    let svg = `<svg class="piano-svg${compact ? ' compact' : ''}" viewBox="0 0 ${totalW} ${whiteH}" width="${compact ? totalW : '100%'}" ${compact ? `height="${whiteH}"` : `style="max-width:${totalW}px;height:auto"`} role="img" aria-label="Piano keyboard diagram">`;
    for (let o = 0; o < octaves; o++) {
      for (let w = 0; w < 7; w++) {
        const pc = WHITE_PCS[w], midi = startMidi + o * 12 + pc, x = (o * 7 + w) * whiteW;
        const isActive = activePcs ? activePcs.has(pc) : activeSet.has(midi);
        const cls = isActive && pc === rootPc ? 'pk-white root' : (isActive ? 'pk-white active' : 'pk-white');
        svg += `<rect x="${x}" y="0" width="${whiteW}" height="${whiteH}" rx="${compact ? 2 : 4}" class="${cls}" ${interactive ? `data-midi="${midi}" style="cursor:pointer"` : ''}/>`;
        if (isActive && (!compact || activeSet.has(midi))) {
          if (!compact) svg += `<text x="${x + whiteW / 2}" y="${whiteH - 12}" text-anchor="middle" class="pk-label">${escHtml(labelMap ? (labelMap.get(pc) || noteName(pc, false)) : noteName(pc, false))}</text>`;
          else svg += `<circle cx="${x + whiteW / 2}" cy="${whiteH - 10}" r="3" class="pk-dot"/>`;
        }
      }
    }
    for (let o = 0; o < octaves; o++) {
      for (const bd of BLACK_DEFS) {
        const midi = startMidi + o * 12 + bd.pc, x = (o * 7 + bd.after + 1) * whiteW - blackW / 2;
        const isActive = activePcs ? activePcs.has(bd.pc) : activeSet.has(midi);
        const cls = isActive && bd.pc === rootPc ? 'pk-black root' : (isActive ? 'pk-black active' : 'pk-black');
        svg += `<rect x="${x}" y="0" width="${blackW}" height="${blackH}" rx="${compact ? 1.5 : 3}" class="${cls}" ${interactive ? `data-midi="${midi}" style="cursor:pointer"` : ''}/>`;
        if (isActive && !compact) svg += `<text x="${x + blackW / 2}" y="${blackH - 8}" text-anchor="middle" class="pk-label-black">${escHtml(labelMap ? (labelMap.get(bd.pc) || noteName(bd.pc, false)) : noteName(bd.pc, false))}</text>`;
        else if (isActive && compact) svg += `<circle cx="${x + blackW / 2}" cy="${blackH - 8}" r="2.6" class="pk-dot"/>`;
      }
    }
    return svg + `</svg>`;
  }

  function renderPianoChordSVG(chordName, inversion = 0, options = {}) {
    const info = parseChordName(chordName);
    if (!info) return `<div class="diagram-empty">${escHtml(chordName)}</div>`;
    return renderPianoKeyboardSVG(getPianoChordMidis(chordName, inversion), info.rootPc, {
      compact: options.compact !== false,
      interactive: !!options.interactive
    });
  }

  function renderPianoScaleSVG(root, scaleId) {
    const scaleNotes = getScaleNotes(root, scaleId);
    const labelMap = new Map();
    scaleNotes.forEach(n => labelMap.set(n.pc, n.note));
    return renderPianoKeyboardSVG([], noteIndex(root), { compact: false, interactive: true, highlightByPc: true, activePcs: scaleNotes.map(n => n.pc), labelMap });
  }

  // ═══════════════════════════════════════════════════════
  // ENLARGED CHORD DETAIL POP-UP MODAL
  // ═══════════════════════════════════════════════════════
  const modalState = { chord: 'C', mode: 'guitar', vIdx: 0, inv: 0 };

  function openChordModal(chordName, mode = 'guitar', idx = 0) {
    const modal = document.getElementById('chord-detail-modal');
    const body = document.getElementById('cdm-body');
    const title = document.getElementById('cdm-title');
    const subtitle = document.getElementById('cdm-subtitle');
    if (!modal || !body) return;
    modalState.chord = chordName;
    modalState.mode = mode;
    if (mode === 'guitar') modalState.vIdx = idx;
    else modalState.inv = idx;

    const renderModal = () => {
      const info = parseChordName(modalState.chord);
      if (!info) return;
      title.textContent = modalState.chord;
      subtitle.textContent = `${info.qualityLabel} · ${info.formula}`;

      const invLabels = ['Root', '1st Inv', '2nd Inv', '3rd Inv'];
      const voicings = getGuitarVoicings(modalState.chord);
      const maxInv = Math.max(1, info.intervals.length);
      const curV = modalState.vIdx % Math.max(1, voicings.length);
      const curInv = modalState.inv % maxInv;

      const diagramHtml = modalState.mode === 'guitar'
        ? renderGuitarChordSVG(modalState.chord, curV, { compact: false })
        : renderPianoChordSVG(modalState.chord, curInv, { compact: false, interactive: false });

      const switcherHtml = modalState.mode === 'guitar'
        ? (voicings.length > 1 ? `<button type="button" class="btn btn-secondary btn-sm" id="cdm-next-var">Voicing ${curV + 1} / ${voicings.length}</button>` : '')
        : `<button type="button" class="btn btn-secondary btn-sm" id="cdm-next-var">${invLabels[curInv] || 'Root'}</button>`;

      const actionsHtml = modalState.mode === 'guitar'
        ? `<button type="button" class="btn btn-primary btn-sm" id="cdm-play-main">${ICON_DOWN} Strum Down</button>
           <button type="button" class="btn btn-secondary btn-sm" id="cdm-play-alt">${ICON_UP} Strum Up</button>
           <button type="button" class="btn btn-ghost btn-sm" id="cdm-play-arp">${ICON_PLAY} Arpeggio</button>`
        : `<button type="button" class="btn btn-primary btn-sm" id="cdm-play-main">${ICON_PLAY} Play Chord</button>
           <button type="button" class="btn btn-secondary btn-sm" id="cdm-play-arp">${ICON_UP} Arpeggio</button>`;

      const notePills = info.notes.map((n, i) => `<span class="cdm-note-pill ${i === 0 ? 'root' : ''}">${escHtml(n)}</span>`).join('');

      body.innerHTML = `
        <div class="cdm-top-controls">
          <div class="segmented-sm">
            <button type="button" class="seg-btn ${modalState.mode === 'guitar' ? 'active' : ''}" data-cdm-mode="guitar">Guitar</button>
            <button type="button" class="seg-btn ${modalState.mode === 'piano' ? 'active' : ''}" data-cdm-mode="piano">Piano</button>
          </div>
          ${switcherHtml}
        </div>
        <div class="cdm-diagram-box">${diagramHtml}</div>
        <div class="cdm-notes-row">${notePills}</div>
        <div class="cdm-actions">${actionsHtml}</div>
      `;

      body.querySelectorAll('[data-cdm-mode]').forEach(b => b.addEventListener('click', () => { modalState.mode = b.dataset.cdmMode; renderModal(); }));
      body.querySelector('#cdm-next-var')?.addEventListener('click', () => {
        if (modalState.mode === 'guitar') modalState.vIdx++;
        else modalState.inv++;
        renderModal();
      });
      body.querySelector('#cdm-play-main')?.addEventListener('click', () => {
        if (modalState.mode === 'guitar') playGuitarChord(modalState.chord, curV, 'down');
        else playPianoChord(modalState.chord, curInv, false);
      });
      body.querySelector('#cdm-play-alt')?.addEventListener('click', () => playGuitarChord(modalState.chord, curV, 'up'));
      body.querySelector('#cdm-play-arp')?.addEventListener('click', () => {
        if (modalState.mode === 'guitar') playGuitarChord(modalState.chord, curV, 'arp');
        else playPianoChord(modalState.chord, curInv, true);
      });
    };

    renderModal();
    modal.classList.add('open');
  }

  // ═══════════════════════════════════════════════════════
  // REUSABLE SONG CHORDS STRIP (Editor / Preview / Performance)
  // ═══════════════════════════════════════════════════════
  function renderSongChordsStrip(containerEl, uniqueChords, instrumentMode = 'guitar') {
    if (!containerEl) return;
    if (!uniqueChords || uniqueChords.length === 0) {
      containerEl.innerHTML = `<div class="chords-strip-empty">No chords detected in this song yet.</div>`;
      return;
    }
    const cards = uniqueChords.map(ch => {
      const svg = instrumentMode === 'piano'
        ? `<div class="strip-chord-name">${escHtml(ch)}</div>${renderPianoChordSVG(ch, 0, { compact: true, interactive: false })}`
        : renderGuitarChordSVG(ch, 0, { compact: true });
      return `<button type="button" class="strip-chord-card" data-chord="${escHtml(ch)}" title="Click to inspect & hear ${escHtml(ch)}">${svg}</button>`;
    }).join('');
    containerEl.innerHTML = `
      <div class="chords-strip-bar">
        <span class="chords-strip-title">Song Chords (${uniqueChords.length})</span>
        <div class="segmented-sm">
          <button type="button" class="seg-btn ${instrumentMode === 'guitar' ? 'active' : ''}" data-inst="guitar">Guitar</button>
          <button type="button" class="seg-btn ${instrumentMode === 'piano' ? 'active' : ''}" data-inst="piano">Piano</button>
        </div>
      </div>
      <div class="chords-strip-scroll">${cards}</div>
    `;
    containerEl.querySelectorAll('.seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        renderSongChordsStrip(containerEl, uniqueChords, btn.dataset.inst);
        if (typeof containerEl._onModeChange === 'function') containerEl._onModeChange(btn.dataset.inst);
      });
    });
    containerEl.querySelectorAll('.strip-chord-card').forEach(card => {
      card.addEventListener('click', () => {
        const ch = card.dataset.chord;
        if (instrumentMode === 'piano') playPianoChord(ch, 0);
        else playGuitarChord(ch, 0);
        openChordModal(ch, instrumentMode, 0);
      });
    });
  }

  // ═══════════════════════════════════════════════════════
  // VIRTUAL PIANO HELPER (Chord detection + Key bindings)
  // ═══════════════════════════════════════════════════════
  const VP_KEY_BINDS = {
    'z': 0, 's': 1, 'x': 2, 'd': 3, 'c': 4, 'v': 5, 'g': 6, 'b': 7, 'h': 8, 'n': 9, 'j': 10, 'm': 11,
    'q': 12, '2': 13, 'w': 14, '3': 15, 'e': 16, 'r': 17, '5': 18, 't': 19, '6': 20, 'y': 21, '7': 22, 'u': 23
  };
  const VP_OFFSET_LABEL = {};
  Object.entries(VP_KEY_BINDS).forEach(([k, v]) => { VP_OFFSET_LABEL[v] = k.toUpperCase(); });

  function detectChordFromMidis(midiSet) {
    if (!midiSet || midiSet.size < 2) return '';
    const pcs = [...new Set([...midiSet].map(m => m % 12))].sort((a, b) => a - b);
    if (pcs.length < 2) return '';
    const tests = [
      { name: '', ivs: [0, 4, 7] }, { name: 'm', ivs: [0, 3, 7] },
      { name: 'maj7', ivs: [0, 4, 7, 11] }, { name: '7', ivs: [0, 4, 7, 10] },
      { name: 'm7', ivs: [0, 3, 7, 10] }, { name: 'sus4', ivs: [0, 5, 7] },
      { name: 'sus2', ivs: [0, 2, 7] }, { name: 'dim', ivs: [0, 3, 6] },
      { name: 'aug', ivs: [0, 4, 8] }, { name: '5', ivs: [0, 7] }
    ];
    for (const r of pcs) {
      const rel = new Set(pcs.map(p => (p - r + 12) % 12));
      for (const t of tests) {
        if (rel.size === t.ivs.length && t.ivs.every(x => rel.has(x))) {
          return SHARP_NOTES[r] + t.name;
        }
      }
    }
    return '';
  }

  let vpActiveKeyHandler = null;
  let vpActiveKeyUpHandler = null;
  function detachVirtualPianoKeys() {
    if (vpActiveKeyHandler) { window.removeEventListener('keydown', vpActiveKeyHandler); vpActiveKeyHandler = null; }
    if (vpActiveKeyUpHandler) { window.removeEventListener('keyup', vpActiveKeyUpHandler); vpActiveKeyUpHandler = null; }
  }

  // ═══════════════════════════════════════════════════════
  // INTERACTIVE GUITAR HUB (with Virtual Acoustic Guitar!)
  // ═══════════════════════════════════════════════════════
  const guitarState = {
    subtab: 'chords', root: 'C', scale: 'major', displayMode: 'notes', tuning: 'standard',
    diatonicMode: 'triads', voicingIdx: {}, vgMode: 'chord', vgChord: 'C', vgScaleGuide: ''
  };
  let guitarTunerSynth = null;
  let guitarTunerActiveString = -1;

  function renderSoundSelectHtml(id, presets, active) {
    const opts = Object.entries(presets).map(([k, lbl]) => `<option value="${k}" ${active === k ? 'selected' : ''}>${escHtml(lbl)}</option>`).join('');
    return `<label class="sound-select-wrap" for="${id}">${ICON_VOL}<select id="${id}" class="select-ctrl compact">${opts}</select></label>`;
  }

  function mountGuitarHub(containerEl, searchQuery = '') {
    if (!containerEl) return;
    if (typeof rootScope.Tone !== 'undefined') ensureGuitarSampler(rootScope.Tone, guitarSoundMode);
    const q = (searchQuery || '').trim().toLowerCase();

    const subtabBar = `
      <div class="hub-top-row">
        <div class="hub-subtabs">
          <button type="button" class="hub-subtab ${guitarState.subtab === 'chords' ? 'active' : ''}" data-sub="chords">Chord Diagrams</button>
          <button type="button" class="hub-subtab ${guitarState.subtab === 'scales' ? 'active' : ''}" data-sub="scales">Scales &amp; Fretboard</button>
          <button type="button" class="hub-subtab ${guitarState.subtab === 'key' ? 'active' : ''}" data-sub="key">Scale Chords</button>
          <button type="button" class="hub-subtab ${guitarState.subtab === 'virtual' ? 'active' : ''}" data-sub="virtual">Virtual Guitar</button>
          <button type="button" class="hub-subtab ${guitarState.subtab === 'tuner' ? 'active' : ''}" data-sub="tuner">Tuner</button>
        </div>
        ${renderSoundSelectHtml('gt-sound-select', GUITAR_PRESETS, guitarSoundMode)}
      </div>
    `;

    const rootBar = `
      <div class="root-pills-row">
        ${SHARP_NOTES.map(n => `<button type="button" class="root-pill ${guitarState.root === n ? 'active' : ''}" data-root="${n}">${n}</button>`).join('')}
      </div>
    `;

    let body = '';
    if (guitarState.subtab === 'chords') {
      const qualList = CORE_DISPLAY_QUALITIES.filter(ql => {
        const ch = guitarState.root + ql;
        const label = CHORD_QUALITIES[ql]?.label || '';
        return !q || ch.toLowerCase().includes(q) || label.toLowerCase().includes(q);
      });
      const cards = qualList.map(ql => {
        const ch = guitarState.root + ql;
        const voicings = getGuitarVoicings(ch);
        const vIdx = (guitarState.voicingIdx[ch] || 0) % Math.max(1, voicings.length);
        return `
          <div class="chord-card clickable-card" data-open-chord="${escHtml(ch)}" data-open-idx="${vIdx}" title="Click to open enlarged chord view">
            <div class="chord-card-top">
              <span class="chord-card-qual">${escHtml(CHORD_QUALITIES[ql].label)}</span>
              <div class="chord-card-actions">
                ${voicings.length > 1 ? `<button type="button" class="btn-chip btn-voicing-next" data-chord="${escHtml(ch)}" title="Next voicing">${vIdx + 1}/${voicings.length}</button>` : ''}
                <button type="button" class="btn-chip btn-play-chord" data-chord="${escHtml(ch)}" data-vidx="${vIdx}" aria-label="Strum ${escHtml(ch)}">${ICON_PLAY}</button>
              </div>
            </div>
            <div class="chord-card-svg">${renderGuitarChordSVG(ch, vIdx)}</div>
            <div class="chord-card-formula">${escHtml(CHORD_QUALITIES[ql].formula)}</div>
          </div>`;
      }).join('');
      body = `${rootBar}<div class="chord-diagrams-grid">${cards || '<div class="hub-empty">No matching chords.</div>'}</div>`;
    } else if (guitarState.subtab === 'scales') {
      const scaleOpts = Object.entries(SCALES).map(([id, s]) => `<option value="${id}" ${guitarState.scale === id ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('');
      const tuningOpts = Object.entries(GUITAR_TUNINGS).map(([id, t]) => `<option value="${id}" ${guitarState.tuning === id ? 'selected' : ''}>${escHtml(t.label)}</option>`).join('');
      const notes = getScaleNotes(guitarState.root, guitarState.scale);
      const notePills = notes.map((n, i) => `<button type="button" class="scale-note-chip ${i === 0 ? 'root' : ''}" data-midi="${52 + n.semitone + noteIndex(guitarState.root)}"><strong>${escHtml(n.note)}</strong><span>${escHtml(n.interval)}</span></button>`).join('');
      body = `
        ${rootBar}
        <div class="hub-toolbar-card">
          <div class="hub-toolbar-group"><label>Scale</label><select id="gt-scale-select" class="select-ctrl">${scaleOpts}</select></div>
          <div class="hub-toolbar-group"><label>Tuning</label><select id="gt-tuning-select" class="select-ctrl">${tuningOpts}</select></div>
          <div class="hub-toolbar-group"><label>Display</label>
            <div class="segmented-sm">
              <button type="button" class="seg-btn ${guitarState.displayMode === 'notes' ? 'active' : ''}" data-dmode="notes">Notes</button>
              <button type="button" class="seg-btn ${guitarState.displayMode === 'intervals' ? 'active' : ''}" data-dmode="intervals">Intervals</button>
            </div>
          </div>
        </div>
        <div class="scale-notes-row">${notePills}</div>
        <div class="fretboard-wrap">${renderGuitarFretboardSVG(guitarState.root, guitarState.scale, guitarState.displayMode, guitarState.tuning)}</div>
        <p class="hub-hint">Tap any highlighted fret to pluck that note using <strong>${escHtml(GUITAR_PRESETS[guitarSoundMode])}</strong>.</p>
      `;
    } else if (guitarState.subtab === 'key') {
      const scaleOpts = Object.entries(SCALES).filter(([, s]) => s.diatonic).map(([id, s]) => `<option value="${id}" ${guitarState.scale === id ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('');
      const diatonic = getDiatonicChords(guitarState.root, guitarState.scale);
      const list = guitarState.diatonicMode === 'sevenths' ? diatonic.sevenths : diatonic.triads;
      const cards = list.map(d => `
        <div class="chord-card diatonic-card clickable-card" data-open-chord="${escHtml(d.name)}" data-open-idx="0" title="Click to open enlarged chord view">
          <div class="chord-card-top">
            <span class="roman-badge">${escHtml(d.roman)}</span>
            <button type="button" class="btn-chip btn-play-chord" data-chord="${escHtml(d.name)}" data-vidx="0" aria-label="Strum ${escHtml(d.name)}">${ICON_PLAY}</button>
          </div>
          <div class="chord-card-svg">${renderGuitarChordSVG(d.name, 0, { compact: true })}</div>
        </div>`).join('');
      body = `
        ${rootBar}
        <div class="hub-toolbar-card">
          <div class="hub-toolbar-group"><label>Key Scale</label><select id="gt-key-scale" class="select-ctrl">${scaleOpts}</select></div>
          <div class="hub-toolbar-group"><label>Chord Type</label>
            <div class="segmented-sm">
              <button type="button" class="seg-btn ${guitarState.diatonicMode === 'triads' ? 'active' : ''}" data-dm="triads">Triads</button>
              <button type="button" class="seg-btn ${guitarState.diatonicMode === 'sevenths' ? 'active' : ''}" data-dm="sevenths">7th Chords</button>
            </div>
          </div>
        </div>
        <div class="chord-diagrams-grid compact-grid">${cards}</div>
      `;
    } else if (guitarState.subtab === 'virtual') {
      const tuning = GUITAR_TUNINGS[guitarState.tuning] || GUITAR_TUNINGS.standard;
      const tuningOpts = Object.entries(GUITAR_TUNINGS).map(([id, t]) => `<option value="${id}" ${guitarState.tuning === id ? 'selected' : ''}>${escHtml(t.label)}</option>`).join('');
      const guideOpts = `<option value="">Off</option>` + Object.entries(SCALES).map(([id, s]) => `<option value="${id}" ${guitarState.vgScaleGuide === id ? 'selected' : ''}>${escHtml(guitarState.root + ' ' + s.name)}</option>`).join('');
      const diatonic = getDiatonicChords(guitarState.root, 'major').triads;
      const activeVoicing = (guitarState.vgMode === 'chord' && guitarState.vgChord) ? (getGuitarVoicings(guitarState.vgChord)[0] || null) : null;
      const activeChordInfo = activeVoicing ? parseChordName(guitarState.vgChord) : null;
      const scalePcs = guitarState.vgScaleGuide ? new Set(getScaleNotes(guitarState.root, guitarState.vgScaleGuide).map(n => n.pc)) : new Set();

      const chordPills = diatonic.map(d => `<button type="button" class="vg-chord-pill ${guitarState.vgMode === 'chord' && guitarState.vgChord === d.name ? 'active' : ''}" data-vg-chord="${escHtml(d.name)}">${escHtml(d.name)}</button>`).join('');

      let neckCells = '';
      for (let row = 0; row < 6; row++) {
        const s = 5 - row; // top = high e
        const thick = (1.2 + row * 0.42).toFixed(2);
        for (let f = 0; f <= 12; f++) {
          const midi = tuning.midi[s] + f;
          const pc = midi % 12;
          const isFretted = activeVoicing && activeVoicing.frets[s] === f;
          const isRoot = activeChordInfo && pc === activeChordInfo.rootPc;
          const inScale = !isFretted && scalePcs.has(pc);
          const lbl = f === 0 ? tuning.names[s] : (isFretted || inScale ? noteName(pc, false) : '');
          neckCells += `<div class="vg-fret-cell ${f === 0 ? 'nut-cell' : ''} ${isFretted ? 'fretted' : ''} ${isFretted && isRoot ? 'root-note' : ''} ${inScale ? 'in-scale' : ''}" data-s="${s}" data-f="${f}" data-midi="${midi}">
            <span class="vg-string-wire" style="height:${thick}px"></span>
            <span class="vg-fret-dot">${escHtml(lbl)}</span>
          </div>`;
        }
      }
      const fretNums = ['OPEN', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => `<span>${n}</span>`).join('');

      body = `
        <div class="vg-wrap">
          <div class="hub-toolbar-card">
            <div class="hub-toolbar-group"><label>Mode</label>
              <div class="segmented-sm">
                <button type="button" class="seg-btn ${guitarState.vgMode === 'chord' ? 'active' : ''}" data-vgm="chord">Chord Strum</button>
                <button type="button" class="seg-btn ${guitarState.vgMode === 'free' ? 'active' : ''}" data-vgm="free">Free Play</button>
              </div>
            </div>
            <div class="hub-toolbar-group"><label>Tuning</label><select id="vg-tuning" class="select-ctrl compact">${tuningOpts}</select></div>
            <div class="hub-toolbar-group"><label>Scale Guide</label><select id="vg-scale-guide" class="select-ctrl compact">${guideOpts}</select></div>
            <div class="hub-toolbar-group"><label>Strum</label>
              <div class="btn-row-sm">
                <button type="button" class="btn btn-primary btn-sm" id="vg-strum-down">${ICON_DOWN} Down</button>
                <button type="button" class="btn btn-secondary btn-sm" id="vg-strum-up">${ICON_UP} Up</button>
                <button type="button" class="btn btn-ghost btn-sm" id="vg-strum-arp">${ICON_PLAY} Arp</button>
              </div>
            </div>
          </div>
          ${guitarState.vgMode === 'chord' ? `<div class="vg-chords-bar"><span class="chord-popup-label" style="margin-right:4px;">Key ${escHtml(guitarState.root)}:</span>${chordPills}</div>` : ''}
          <div class="vp-readout">
            <span class="vp-readout-notes" id="vg-note-readout">${guitarState.vgMode === 'chord' ? `Ready: ${escHtml(guitarState.vgChord)}` : 'Tap any string or drag the strum bar'}</span>
            <span class="vp-readout-chord">${escHtml(GUITAR_PRESETS[guitarSoundMode])}</span>
          </div>
          <div class="vg-body">
            <div class="vg-neck-scroll">
              <div class="vg-neck" id="vg-neck">${neckCells}</div>
              <div class="vg-fret-nums">${fretNums}</div>
            </div>
            <div class="vg-strum-strip" id="vg-strum-strip" title="Drag vertically across to strum">
              <span>${ICON_DOWN}</span><span>STRUM</span><span>${ICON_UP}</span>
            </div>
          </div>
        </div>
      `;
    } else {
      body = `<div id="gt-pro-tuner"></div>`;
    }

    containerEl.innerHTML = subtabBar + body;

    if (guitarState.subtab === 'tuner') {
      window.DotWavStudio?.mountInstrumentTuner(containerEl.querySelector('#gt-pro-tuner'), 'guitar');
    }

    // Bind events
    containerEl.querySelector('#gt-sound-select')?.addEventListener('change', e => { setGuitarSound(e.target.value); mountGuitarHub(containerEl, searchQuery); });
    containerEl.querySelectorAll('.hub-subtab').forEach(b => b.addEventListener('click', () => { stopGuitarTuner(); guitarState.subtab = b.dataset.sub; mountGuitarHub(containerEl, searchQuery); }));
    containerEl.querySelectorAll('.root-pill').forEach(b => b.addEventListener('click', () => { guitarState.root = b.dataset.root; mountGuitarHub(containerEl, searchQuery); }));
    containerEl.querySelectorAll('.btn-voicing-next').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); guitarState.voicingIdx[b.dataset.chord] = (guitarState.voicingIdx[b.dataset.chord] || 0) + 1; mountGuitarHub(containerEl, searchQuery); }));
    containerEl.querySelectorAll('.btn-play-chord').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); playGuitarChord(b.dataset.chord, parseInt(b.dataset.vidx || '0', 10)); }));
    containerEl.querySelectorAll('[data-open-chord]').forEach(card => card.addEventListener('click', () => openChordModal(card.dataset.openChord, 'guitar', parseInt(card.dataset.openIdx || '0', 10))));
    containerEl.querySelectorAll('.scale-note-chip').forEach(b => b.addEventListener('click', () => playGuitarNote(parseInt(b.dataset.midi, 10), 0, 1.8)));
    containerEl.querySelectorAll('.fb-note-hit').forEach(h => h.addEventListener('click', () => playGuitarNote(parseInt(h.dataset.midi, 10), 0, 1.8)));
    containerEl.querySelector('#gt-scale-select')?.addEventListener('change', e => { guitarState.scale = e.target.value; mountGuitarHub(containerEl, searchQuery); });
    containerEl.querySelector('#gt-key-scale')?.addEventListener('change', e => { guitarState.scale = e.target.value; mountGuitarHub(containerEl, searchQuery); });
    containerEl.querySelector('#gt-tuning-select')?.addEventListener('change', e => { guitarState.tuning = e.target.value; mountGuitarHub(containerEl, searchQuery); });
    containerEl.querySelector('#gt-tuner-tuning')?.addEventListener('change', e => { stopGuitarTuner(); guitarState.tuning = e.target.value; mountGuitarHub(containerEl, searchQuery); });
    containerEl.querySelectorAll('[data-dmode]').forEach(b => b.addEventListener('click', () => { guitarState.displayMode = b.dataset.dmode; mountGuitarHub(containerEl, searchQuery); }));
    containerEl.querySelectorAll('[data-dm]').forEach(b => b.addEventListener('click', () => { guitarState.diatonicMode = b.dataset.dm; mountGuitarHub(containerEl, searchQuery); }));
    containerEl.querySelector('#gt-tuner-stop')?.addEventListener('click', () => { stopGuitarTuner(); mountGuitarHub(containerEl, searchQuery); });

    // Virtual Guitar bindings
    containerEl.querySelectorAll('[data-vgm]').forEach(b => b.addEventListener('click', () => { guitarState.vgMode = b.dataset.vgm; mountGuitarHub(containerEl, searchQuery); }));
    containerEl.querySelectorAll('[data-vg-chord]').forEach(b => b.addEventListener('click', () => { guitarState.vgChord = b.dataset.vgChord; mountGuitarHub(containerEl, searchQuery); playGuitarChord(guitarState.vgChord, 0, 'down'); }));
    containerEl.querySelector('#vg-tuning')?.addEventListener('change', e => { guitarState.tuning = e.target.value; mountGuitarHub(containerEl, searchQuery); });
    containerEl.querySelector('#vg-scale-guide')?.addEventListener('change', e => { guitarState.vgScaleGuide = e.target.value; mountGuitarHub(containerEl, searchQuery); });

    const readout = containerEl.querySelector('#vg-note-readout');
    const triggerStrum = (dir) => {
      if (guitarState.vgMode === 'chord' && guitarState.vgChord) {
        playGuitarChord(guitarState.vgChord, 0, dir);
        if (readout) readout.textContent = `Strumming ${guitarState.vgChord} (${dir})`;
        containerEl.querySelectorAll('.vg-fret-cell.fretted').forEach(c => { c.classList.add('ringing'); setTimeout(() => c.classList.remove('ringing'), 280); });
      } else {
        const t = GUITAR_TUNINGS[guitarState.tuning] || GUITAR_TUNINGS.standard;
        const arr = dir === 'up' ? [...t.midi].reverse() : t.midi;
        arr.forEach((m, idx) => playGuitarNote(m, idx * (dir === 'arp' ? 0.13 : 0.036), 2.2));
        if (readout) readout.textContent = `Open strum (${t.label})`;
      }
    };
    containerEl.querySelector('#vg-strum-down')?.addEventListener('click', () => triggerStrum('down'));
    containerEl.querySelector('#vg-strum-up')?.addEventListener('click', () => triggerStrum('up'));
    containerEl.querySelector('#vg-strum-arp')?.addEventListener('click', () => triggerStrum('arp'));

    const strip = containerEl.querySelector('#vg-strum-strip');
    if (strip) {
      let sy = null;
      strip.addEventListener('pointerdown', e => { sy = e.clientY; strip.setPointerCapture?.(e.pointerId); });
      strip.addEventListener('pointerup', e => {
        if (sy === null) return;
        const dir = e.clientY < sy - 8 ? 'up' : 'down';
        triggerStrum(dir);
        sy = null;
      });
    }
    containerEl.querySelectorAll('.vg-fret-cell').forEach(cell => {
      cell.addEventListener('pointerdown', () => {
        const midi = parseInt(cell.dataset.midi, 10);
        playGuitarNote(midi, 0, 2.2);
        cell.classList.add('ringing');
        setTimeout(() => cell.classList.remove('ringing'), 260);
        if (readout) readout.textContent = `Note: ${noteName(midi % 12, false)}${Math.floor(midi / 12 - 1)}`;
      });
    });

    // Tuner buttons
    containerEl.querySelectorAll('.tuner-string-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const idx = parseInt(btn.dataset.sidx, 10), midi = parseInt(btn.dataset.midi, 10);
        if (guitarTunerActiveString === idx) { stopGuitarTuner(); mountGuitarHub(containerEl, searchQuery); return; }
        const Tone = await ensureTone();
        if (!Tone) return;
        stopGuitarTuner();
        guitarTunerSynth = new Tone.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: 0.06, decay: 0.1, sustain: 0.9, release: 0.5 } }).toDestination();
        guitarTunerSynth.volume.value = -10;
        guitarTunerSynth.triggerAttack(Tone.Frequency(midi, 'midi').toFrequency());
        guitarTunerActiveString = idx;
        mountGuitarHub(containerEl, searchQuery);
      });
    });
  }

  function stopGuitarTuner() {
    if (guitarTunerSynth) { try { guitarTunerSynth.triggerRelease(); guitarTunerSynth.dispose(); } catch (_) {} guitarTunerSynth = null; }
    guitarTunerActiveString = -1;
    window.DotWavStudio?.stopAllTuners();
  }

  // ═══════════════════════════════════════════════════════
  // INTERACTIVE PIANO HUB (with Virtual Grand Piano!)
  // ═══════════════════════════════════════════════════════
  const pianoState = {
    subtab: 'chords', root: 'C', scale: 'major', diatonicMode: 'triads', inversions: {},
    vpBaseMidi: 48, vpSustain: false, vpShowBinds: true, vpScaleGuide: ''
  };

  function mountPianoHub(containerEl, searchQuery = '') {
    if (!containerEl) return;
    if (typeof rootScope.Tone !== 'undefined' && pianoSoundMode === 'grand') ensureGrandSampler(rootScope.Tone);
    detachVirtualPianoKeys();
    const q = (searchQuery || '').trim().toLowerCase();

    const subtabBar = `
      <div class="hub-top-row">
        <div class="hub-subtabs">
          <button type="button" class="hub-subtab ${pianoState.subtab === 'chords' ? 'active' : ''}" data-sub="chords">Chord Diagrams</button>
          <button type="button" class="hub-subtab ${pianoState.subtab === 'scales' ? 'active' : ''}" data-sub="scales">Scales &amp; Keyboard</button>
          <button type="button" class="hub-subtab ${pianoState.subtab === 'key' ? 'active' : ''}" data-sub="key">Scale Chords</button>
          <button type="button" class="hub-subtab ${pianoState.subtab === 'virtual' ? 'active' : ''}" data-sub="virtual">Virtual Piano</button>
          <button type="button" class="hub-subtab ${pianoState.subtab === 'tuner' ? 'active' : ''}" data-sub="tuner">Tuner</button>
        </div>
        ${renderSoundSelectHtml('pn-sound-select', PIANO_PRESETS, pianoSoundMode)}
      </div>
    `;
    const rootBar = `<div class="root-pills-row">${SHARP_NOTES.map(n => `<button type="button" class="root-pill ${pianoState.root === n ? 'active' : ''}" data-root="${n}">${n}</button>`).join('')}</div>`;

    let body = '';
    if (pianoState.subtab === 'chords') {
      const invLabels = ['Root', '1st Inv', '2nd Inv', '3rd Inv'];
      const qualList = CORE_DISPLAY_QUALITIES.filter(ql => {
        const ch = pianoState.root + ql, label = CHORD_QUALITIES[ql]?.label || '';
        return !q || ch.toLowerCase().includes(q) || label.toLowerCase().includes(q);
      });
      const cards = qualList.map(ql => {
        const ch = pianoState.root + ql, info = parseChordName(ch);
        const inv = (pianoState.inversions[ch] || 0) % Math.max(1, info.intervals.length);
        return `
          <div class="chord-card piano-chord-card clickable-card" data-open-chord="${escHtml(ch)}" data-open-idx="${inv}" title="Click to open enlarged chord view">
            <div class="chord-card-top">
              <div><strong class="piano-chord-title">${escHtml(ch)}</strong><span class="chord-card-qual">${escHtml(CHORD_QUALITIES[ql].label)}</span></div>
              <div class="chord-card-actions">
                <button type="button" class="btn-chip btn-inv-next" data-chord="${escHtml(ch)}">${invLabels[inv] || 'Root'}</button>
                <button type="button" class="btn-chip btn-play-pchord" data-chord="${escHtml(ch)}" data-inv="${inv}" aria-label="Play ${escHtml(ch)}">${ICON_PLAY}</button>
              </div>
            </div>
            <div class="piano-diagram-wrap">${renderPianoChordSVG(ch, inv, { compact: true, interactive: false })}</div>
            <div class="chord-card-formula">${escHtml(info.notes.join(' · '))} (${escHtml(info.formula)})</div>
          </div>`;
      }).join('');
      body = `${rootBar}<div class="piano-diagrams-grid">${cards || '<div class="hub-empty">No matching chords.</div>'}</div>`;
    } else if (pianoState.subtab === 'scales') {
      const scaleOpts = Object.entries(SCALES).map(([id, s]) => `<option value="${id}" ${pianoState.scale === id ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('');
      const notes = getScaleNotes(pianoState.root, pianoState.scale);
      const notePills = notes.map((n, i) => `<button type="button" class="scale-note-chip ${i === 0 ? 'root' : ''}" data-midi="${60 + n.semitone + noteIndex(pianoState.root)}"><strong>${escHtml(n.note)}</strong><span>${escHtml(n.interval)}</span></button>`).join('');
      body = `
        ${rootBar}
        <div class="hub-toolbar-card">
          <div class="hub-toolbar-group"><label>Scale</label><select id="pn-scale-select" class="select-ctrl">${scaleOpts}</select></div>
          <div class="hub-toolbar-group"><label>Audition</label>
            <div class="btn-row-sm">
              <button type="button" class="btn btn-primary btn-sm" id="pn-play-asc">${ICON_PLAY} Ascending</button>
              <button type="button" class="btn btn-ghost btn-sm" id="pn-play-desc">Descending</button>
            </div>
          </div>
        </div>
        <div class="scale-notes-row">${notePills}</div>
        <div class="piano-scale-wrap">${renderPianoScaleSVG(pianoState.root, pianoState.scale)}</div>
        <p class="hub-hint">Click any key to hear it using <strong>${escHtml(PIANO_PRESETS[pianoSoundMode])}</strong>.</p>
      `;
    } else if (pianoState.subtab === 'key') {
      const scaleOpts = Object.entries(SCALES).filter(([, s]) => s.diatonic).map(([id, s]) => `<option value="${id}" ${pianoState.scale === id ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('');
      const diatonic = getDiatonicChords(pianoState.root, pianoState.scale);
      const list = pianoState.diatonicMode === 'sevenths' ? diatonic.sevenths : diatonic.triads;
      const cards = list.map(d => {
        const info = parseChordName(d.name);
        return `
          <div class="chord-card piano-chord-card clickable-card" data-open-chord="${escHtml(d.name)}" data-open-idx="0" title="Click to open enlarged chord view">
            <div class="chord-card-top">
              <div style="display:flex;align-items:center;gap:8px;"><span class="roman-badge">${escHtml(d.roman)}</span><strong class="piano-chord-title">${escHtml(d.name)}</strong></div>
              <button type="button" class="btn-chip btn-play-pchord" data-chord="${escHtml(d.name)}" data-inv="0" aria-label="Play ${escHtml(d.name)}">${ICON_PLAY}</button>
            </div>
            <div class="piano-diagram-wrap">${renderPianoChordSVG(d.name, 0, { compact: true, interactive: false })}</div>
            <div class="chord-card-formula">${escHtml(info ? info.notes.join(' · ') : '')}</div>
          </div>`;
      }).join('');
      body = `
        ${rootBar}
        <div class="hub-toolbar-card">
          <div class="hub-toolbar-group"><label>Key Scale</label><select id="pn-key-scale" class="select-ctrl">${scaleOpts}</select></div>
          <div class="hub-toolbar-group"><label>Chord Type</label>
            <div class="segmented-sm">
              <button type="button" class="seg-btn ${pianoState.diatonicMode === 'triads' ? 'active' : ''}" data-dm="triads">Triads</button>
              <button type="button" class="seg-btn ${pianoState.diatonicMode === 'sevenths' ? 'active' : ''}" data-dm="sevenths">7th Chords</button>
            </div>
          </div>
        </div>
        <div class="piano-diagrams-grid">${cards}</div>
      `;
    } else if (pianoState.subtab === 'tuner') {
      body = `<div id="pn-pro-tuner"></div>`;
    } else {
      // 3-Octave Playable Virtual Grand Piano
      const octStart = Math.floor(pianoState.vpBaseMidi / 12 - 1);
      const scaleGuideOpts = `<option value="">Off</option>` + Object.entries(SCALES).map(([id, s]) => `<option value="${id}" ${pianoState.vpScaleGuide === id ? 'selected' : ''}>${escHtml(pianoState.root + ' ' + s.name)}</option>`).join('');
      const scalePcs = pianoState.vpScaleGuide ? new Set(getScaleNotes(pianoState.root, pianoState.vpScaleGuide).map(n => n.pc)) : new Set();
      const rootPc = noteIndex(pianoState.root);

      let whiteHtml = '';
      let blackHtml = '';
      const totalWhites = 21; // 3 octaves
      let wIdx = 0;
      for (let o = 0; o < 3; o++) {
        for (const wpc of WHITE_PCS) {
          const midi = pianoState.vpBaseMidi + o * 12 + wpc;
          const off = midi - pianoState.vpBaseMidi;
          const noteLbl = SHARP_NOTES[wpc] + Math.floor(midi / 12 - 1);
          const bind = VP_OFFSET_LABEL[off] || '';
          const inSc = scalePcs.has(wpc);
          const isRt = inSc && wpc === rootPc;
          whiteHtml += `<div class="vp-key-white ${inSc ? 'in-scale' : ''} ${isRt ? 'scale-root' : ''}" data-midi="${midi}">
            ${bind ? `<span class="vp-key-bind">${bind}</span>` : ''}
            <span class="vp-key-note">${noteLbl}</span>
          </div>`;
          wIdx++;
        }
        for (const bd of BLACK_DEFS) {
          const midi = pianoState.vpBaseMidi + o * 12 + bd.pc;
          const off = midi - pianoState.vpBaseMidi;
          const leftPct = ((o * 7 + bd.after + 1) / totalWhites) * 100;
          const bind = VP_OFFSET_LABEL[off] || '';
          const inSc = scalePcs.has(bd.pc);
          const isRt = inSc && bd.pc === rootPc;
          blackHtml += `<div class="vp-key-black ${inSc ? 'in-scale' : ''} ${isRt ? 'scale-root' : ''}" data-midi="${midi}" style="left:${leftPct}%">
            ${bind ? `<span class="vp-key-bind">${bind}</span>` : ''}
            <span class="vp-key-note">${SHARP_NOTES[bd.pc]}</span>
          </div>`;
        }
      }

      body = `
        <div class="vp-wrap">
          <div class="hub-toolbar-card">
            <div class="hub-toolbar-group"><label>Octave Range</label>
              <div class="btn-row-sm" style="align-items:center;">
                <button type="button" class="btn btn-secondary btn-sm" id="vp-oct-down">-1</button>
                <span style="font-family:var(--font-mono);font-size:.82rem;font-weight:700;padding:0 6px;">C${octStart}–B${octStart + 2}</span>
                <button type="button" class="btn btn-secondary btn-sm" id="vp-oct-up">+1</button>
              </div>
            </div>
            <div class="hub-toolbar-group"><label>Sustain (Space)</label>
              <button type="button" class="btn ${pianoState.vpSustain ? 'btn-primary' : 'btn-secondary'} btn-sm" id="vp-sustain-btn">${pianoState.vpSustain ? 'Sustain ON' : 'Sustain OFF'}</button>
            </div>
            <div class="hub-toolbar-group"><label>Key Labels</label>
              <button type="button" class="btn ${pianoState.vpShowBinds ? 'btn-accent-soft' : 'btn-secondary'} btn-sm" id="vp-binds-btn">${pianoState.vpShowBinds ? 'Showing Keys' : 'Hidden'}</button>
            </div>
            <div class="hub-toolbar-group"><label>Scale Guide</label>
              <select id="vp-scale-guide" class="select-ctrl compact">${scaleGuideOpts}</select>
            </div>
          </div>
          <div class="vp-readout">
            <span class="vp-readout-notes" id="vp-notes-out">Click, drag, touch, or play with keyboard (Z–M / Q–U)</span>
            <span class="vp-readout-chord" id="vp-chord-out">${escHtml(PIANO_PRESETS[pianoSoundMode])}</span>
          </div>
          <div class="vp-keyboard-scroll">
            <div class="vp-keyboard ${pianoState.vpShowBinds ? '' : 'vp-hide-binds'}" id="vp-keyboard">${whiteHtml}${blackHtml}</div>
          </div>
        </div>
      `;
    }

    containerEl.innerHTML = subtabBar + body;

    if (pianoState.subtab === 'tuner') {
      window.DotWavStudio?.mountInstrumentTuner(containerEl.querySelector('#pn-pro-tuner'), 'piano');
    }

    // Bind events
    containerEl.querySelector('#pn-sound-select')?.addEventListener('change', e => { setPianoSound(e.target.value); mountPianoHub(containerEl, searchQuery); });
    containerEl.querySelectorAll('.hub-subtab').forEach(b => b.addEventListener('click', () => { window.DotWavStudio?.stopAllTuners(); pianoState.subtab = b.dataset.sub; mountPianoHub(containerEl, searchQuery); }));
    containerEl.querySelectorAll('.root-pill').forEach(b => b.addEventListener('click', () => { pianoState.root = b.dataset.root; mountPianoHub(containerEl, searchQuery); }));
    containerEl.querySelectorAll('.btn-inv-next').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); pianoState.inversions[b.dataset.chord] = (pianoState.inversions[b.dataset.chord] || 0) + 1; mountPianoHub(containerEl, searchQuery); }));
    containerEl.querySelectorAll('.btn-play-pchord').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); playPianoChord(b.dataset.chord, parseInt(b.dataset.inv || '0', 10)); }));
    containerEl.querySelectorAll('[data-open-chord]').forEach(card => card.addEventListener('click', () => openChordModal(card.dataset.openChord, 'piano', parseInt(card.dataset.openIdx || '0', 10))));
    containerEl.querySelectorAll('.scale-note-chip').forEach(b => b.addEventListener('click', () => playPianoNote(parseInt(b.dataset.midi, 10), 0.9)));
    containerEl.querySelectorAll('.piano-scale-wrap .piano-svg rect[data-midi]').forEach(key => {
      key.addEventListener('click', () => {
        playPianoNote(parseInt(key.getAttribute('data-midi'), 10), 0.85);
        key.classList.add('pressed');
        setTimeout(() => key.classList.remove('pressed'), 250);
      });
    });
    containerEl.querySelector('#pn-scale-select')?.addEventListener('change', e => { pianoState.scale = e.target.value; mountPianoHub(containerEl, searchQuery); });
    containerEl.querySelector('#pn-key-scale')?.addEventListener('change', e => { pianoState.scale = e.target.value; mountPianoHub(containerEl, searchQuery); });
    containerEl.querySelectorAll('[data-dm]').forEach(b => b.addEventListener('click', () => { pianoState.diatonicMode = b.dataset.dm; mountPianoHub(containerEl, searchQuery); }));

    const playScaleSeq = async (asc) => {
      const base = 60 + noteIndex(pianoState.root);
      const scale = SCALES[pianoState.scale] || SCALES.major;
      const seq = scale.intervals.map(iv => base + iv);
      seq.push(base + 12);
      if (!asc) seq.reverse();
      seq.forEach((m, i) => {
        setTimeout(() => {
          playPianoNote(m, 0.45);
          const k = containerEl.querySelector(`.piano-scale-wrap rect[data-midi="${m}"]`);
          if (k) { k.classList.add('pressed'); setTimeout(() => k.classList.remove('pressed'), 260); }
        }, i * 310);
      });
    };
    containerEl.querySelector('#pn-play-asc')?.addEventListener('click', () => playScaleSeq(true));
    containerEl.querySelector('#pn-play-desc')?.addEventListener('click', () => playScaleSeq(false));

    // Virtual Piano bindings
    if (pianoState.subtab === 'virtual') {
      ensureTone().then(T => T && pianoSoundMode === 'grand' && ensureGrandSampler(T));
      const pressedMidis = new Set();
      const notesOut = containerEl.querySelector('#vp-notes-out');
      const chordOut = containerEl.querySelector('#vp-chord-out');
      const kb = containerEl.querySelector('#vp-keyboard');

      const updateReadout = () => {
        if (!pressedMidis.size) {
          if (notesOut) notesOut.textContent = 'Ready — play keys with mouse, touch, or keyboard';
          if (chordOut) chordOut.textContent = PIANO_PRESETS[pianoSoundMode];
          return;
        }
        const names = [...pressedMidis].sort((a, b) => a - b).map(m => SHARP_NOTES[m % 12] + Math.floor(m / 12 - 1));
        if (notesOut) notesOut.textContent = names.join('  ·  ');
        const ch = detectChordFromMidis(pressedMidis);
        if (chordOut) chordOut.textContent = ch ? `Chord: ${ch}` : PIANO_PRESETS[pianoSoundMode];
      };

      const pressNote = (midi) => {
        const keyEl = kb?.querySelector(`[data-midi="${midi}"]`);
        if (keyEl) keyEl.classList.add('pressed');
        pressedMidis.add(midi);
        playPianoNote(midi, pianoState.vpSustain ? 2.8 : 0.95);
        updateReadout();
      };
      const releaseNote = (midi) => {
        const keyEl = kb?.querySelector(`[data-midi="${midi}"]`);
        if (keyEl) keyEl.classList.remove('pressed');
        pressedMidis.delete(midi);
        updateReadout();
      };

      let pointerDown = false;
      let lastMidi = null;
      kb?.addEventListener('pointerdown', e => {
        const key = e.target.closest('[data-midi]');
        if (!key) return;
        pointerDown = true;
        const m = parseInt(key.dataset.midi, 10);
        lastMidi = m;
        pressNote(m);
      });
      kb?.addEventListener('pointerover', e => {
        if (!pointerDown) return;
        const key = e.target.closest('[data-midi]');
        if (!key) return;
        const m = parseInt(key.dataset.midi, 10);
        if (m !== lastMidi) { if (lastMidi !== null) releaseNote(lastMidi); lastMidi = m; pressNote(m); }
      });
      window.addEventListener('pointerup', () => {
        if (pointerDown && lastMidi !== null) releaseNote(lastMidi);
        pointerDown = false; lastMidi = null;
      });

      const downKeys = new Set();
      vpActiveKeyHandler = (e) => {
        if (pianoState.subtab !== 'virtual' || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
        if (e.code === 'Space') { e.preventDefault(); pianoState.vpSustain = true; containerEl.querySelector('#vp-sustain-btn')?.classList.add('btn-primary'); return; }
        const k = e.key.toLowerCase();
        if (VP_KEY_BINDS[k] !== undefined && !downKeys.has(k) && !e.repeat) {
          downKeys.add(k);
          pressNote(pianoState.vpBaseMidi + VP_KEY_BINDS[k]);
        }
      };
      vpActiveKeyUpHandler = (e) => {
        if (e.code === 'Space') { pianoState.vpSustain = false; containerEl.querySelector('#vp-sustain-btn')?.classList.remove('btn-primary'); return; }
        const k = e.key.toLowerCase();
        if (VP_KEY_BINDS[k] !== undefined && downKeys.has(k)) {
          downKeys.delete(k);
          releaseNote(pianoState.vpBaseMidi + VP_KEY_BINDS[k]);
        }
      };
      window.addEventListener('keydown', vpActiveKeyHandler);
      window.addEventListener('keyup', vpActiveKeyUpHandler);

      containerEl.querySelector('#vp-oct-down')?.addEventListener('click', () => { pianoState.vpBaseMidi = Math.max(24, pianoState.vpBaseMidi - 12); mountPianoHub(containerEl, searchQuery); });
      containerEl.querySelector('#vp-oct-up')?.addEventListener('click', () => { pianoState.vpBaseMidi = Math.min(72, pianoState.vpBaseMidi + 12); mountPianoHub(containerEl, searchQuery); });
      containerEl.querySelector('#vp-sustain-btn')?.addEventListener('click', () => { pianoState.vpSustain = !pianoState.vpSustain; mountPianoHub(containerEl, searchQuery); });
      containerEl.querySelector('#vp-binds-btn')?.addEventListener('click', () => { pianoState.vpShowBinds = !pianoState.vpShowBinds; mountPianoHub(containerEl, searchQuery); });
      containerEl.querySelector('#vp-scale-guide')?.addEventListener('change', e => { pianoState.vpScaleGuide = e.target.value; mountPianoHub(containerEl, searchQuery); });
    }
  }

  const api = {
    SHARP_NOTES,
    FLAT_NOTES,
    CHORD_QUALITIES,
    SCALES,
    GUITAR_VOICINGS,
    GUITAR_TUNINGS,
    STD_OPEN,
    PIANO_PRESETS,
    GUITAR_PRESETS,
    noteIndex,
    noteName,
    parseChordName,
    getScaleNotes,
    getDiatonicChords,
    getGuitarVoicings,
    validateVoicing,
    getPianoChordMidis,
    renderGuitarChordSVG,
    renderGuitarFretboardSVG,
    renderPianoChordSVG,
    renderPianoScaleSVG,
    renderSongChordsStrip,
    openChordModal,
    mountGuitarHub,
    mountPianoHub,
    playGuitarChord,
    playGuitarNote,
    playPianoChord,
    playPianoNote,
    setPianoSound,
    setGuitarSound,
    getPianoSoundMode,
    getGuitarSoundMode,
    stopGuitarTuner,
    detachVirtualPianoKeys
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (rootScope) {
    rootScope.DotWavTheory = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
