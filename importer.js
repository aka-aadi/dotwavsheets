/* ═══════════════════════════════════════════════════════
   DotWav Importer — PDF Layout Parser & Smart Chord Text Parser
   Handles Moises PDFs, chords-above-lyrics, chord-only intros,
   section headers, repeat bars, and [Chord] bracket notation.
   ═══════════════════════════════════════════════════════ */
(function (rootScope) {
  'use strict';

  const CHORD_TOKEN_RE = /^(?:[A-G][#b♯♭]?(?:maj|min|m|M|dim|aug|sus|add)?(?:2|4|5|6|7|9|11|13)?(?:th)?(?:(?:maj|min|m|dim|aug|sus|add|#|\+|b|-)?(?:2|4|5|6|7|9|11|13))*(?:\/[A-G][#b♯♭]?m?)?|N\.?C\.?)$/;
  const EMBED_CHORD_CORE_SRC = '(?:(?:[ABDEG][#b♯♭]|[CF][#♯]|[A-G])(?:maj(?:7|9|11|13)?|min(?:7|9|11|13)?|dim7?|aug|sus[24]?|add(?:2|4|9|11)|m(?:aj7|7|9|11|6)?|M7|11|13|[245679])?(?:\\/[A-G][#b♯♭]?m?)?)';
  const COMMON_AM_EM_WORDS = /^(?:am|em)(?:azing|ong|ongst|erica|erican|ount|bition|use|used|using|ple|end|ateur|bulance|nesia|nesty|ber|bass|mail|pty|brace|otion|pire|ploy|erge|it|pathy|erald|power|phas)/i;
  const REPEAT_TOKEN_RE = /^(?:\(?\[?(?:[x×]\s*(\d+)|(\d+)\s*[x×])\]?\)?)$/i;
  const BAR_TOKEN_RE = /^(?:\|\|?|:?\|:?|\/|-|–|—|\.\.\.|\.)$/;
  const SECTION_KW = [
    'verse', 'chorus', 'pre-chorus', 'prechorus', 'post-chorus', 'postchorus',
    'bridge', 'intro', 'intro riff', 'outro', 'interlude', 'instrumental',
    'instrumental solo', 'solo', 'tag', 'ending', 'hook', 'refrain',
    'break', 'coda', 'riff', 'turnaround', 'vamp', 'ad-lib', 'adlib',
    'breakdown', 'buildup', 'drop', 'guitar solo', 'keyboard solo', 'violin solo'
  ];

  const SECTION_RE = new RegExp(
    `^(?:${SECTION_KW.map(k => k.replace('-', '[-\\s]?')).join('|')})(?:\\s*\\d*[A-Za-z]?)?\\s*:?$`,
    'i'
  );

  function cleanChordToken(t) {
    let s = (t || '').trim().replace(/♯/g, '#').replace(/♭/g, 'b').replace(/^[\(\[\|:]+|[\)\]\|:\s,;]+$/g, '');
    // Strip trailing dot unless token is N.C.
    if (!/^N\.?C\.?$/i.test(s)) s = s.replace(/\.+$/g, '');
    return s;
  }

  function isChordToken(t) {
    if (!t) return false;
    const clean = cleanChordToken(t);
    if (!clean) return false;
    return CHORD_TOKEN_RE.test(clean);
  }

  function isRepeatToken(t) {
    return REPEAT_TOKEN_RE.test((t || '').trim());
  }

  function normalizeRepeat(t) {
    const m = (t || '').trim().match(REPEAT_TOKEN_RE);
    if (!m) return '';
    return '×' + (m[1] || m[2]);
  }

  function isBarOrRepeatToken(t) {
    const c = (t || '').trim();
    return BAR_TOKEN_RE.test(c) || isRepeatToken(c);
  }

  function isChordLine(text, opts = {}) {
    const trimmed = (text || '').trim();
    if (!trimmed) return false;
    // Strip trailing repeat indicator before checking tokens
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const nonBar = tokens.filter(t => !isBarOrRepeatToken(t));
    if (nonBar.length === 0) return false;
    if (!nonBar.every(t => isChordToken(t))) return false;
    // Single-letter "A" guard to avoid treating prose lines like "A" falsely unless hinted
    if (nonBar.length === 1 && /^[A]$/.test(nonBar[0]) && !opts.allowSingleLetter) {
      return false;
    }
    return true;
  }

  function isSectionHeader(text) {
    const trimmed = (text || '').trim();
    if (!trimmed || trimmed.length > 48) return false;
    const bracket = trimmed.match(/^\[([^\]]+)\]$/);
    const candidate = bracket ? bracket[1].trim() : trimmed;
    if (SECTION_RE.test(candidate)) return true;
    // All-caps short label with colon like "INTRO:" or "RIFF 2:"
    if (/^[A-Z][A-Z0-9\s\-]{1,28}:$/.test(trimmed)) return true;
    return false;
  }

  function cleanSectionName(text) {
    const t = (text || '').trim();
    const bracket = t.match(/^\[([^\]]+)\]$/);
    return (bracket ? bracket[1] : t).replace(/:$/, '').trim();
  }

  function extractRepeatFromLine(text) {
    const m = (text || '').trim().match(/\s+(\(?\[?(?:[x×]\s*\d+|\d+\s*[x×])\]?\)?)$/i);
    if (!m) return { body: text, repeat: '' };
    return {
      body: text.slice(0, text.lastIndexOf(m[1])).trimEnd(),
      repeat: normalizeRepeat(m[1])
    };
  }

  function leadingSpaces(s) {
    const m = (s || '').match(/^(\s*)/);
    return m ? m[1].length : 0;
  }

  function enforceChordSpacing(chords) {
    const sorted = [...chords].sort((a, b) => a.pos - b.pos);
    const out = [];
    for (const c of sorted) {
      const name = cleanChordToken(c.name);
      if (!name) continue;
      let pos = Math.max(0, Math.round(c.pos));
      if (out.length > 0) {
        const prev = out[out.length - 1];
        const minPos = prev.pos + prev.name.length + 1;
        if (pos < minPos) pos = minPos;
      }
      out.push({ pos, name });
    }
    return out;
  }

  function parseChordProDirective(trimmed) {
    const m = trimmed.match(/^\{\s*([a-zA-Z_]+)(?:\s*:\s*([^}]*))?\s*\}$/);
    if (!m) return null;
    const cmd = m[1].toLowerCase();
    const val = (m[2] || '').trim();
    if (cmd === 'title' || cmd === 't') return { kind: 'meta', meta: { title: val } };
    if (cmd === 'artist' || cmd === 'a' || cmd === 'subtitle' || cmd === 'st') return { kind: 'meta', meta: { artist: val } };
    if (cmd === 'key' || cmd === 'k') {
      const km = val.match(/^([A-G][#b♯♭]?)(?:\s*(major|minor|maj|min|m))?(?:\s|$)/i);
      if (km) {
        return {
          kind: 'meta',
          meta: {
            key: km[1].charAt(0).toUpperCase() + km[1].slice(1).replace('♯', '#').replace('♭', 'b'),
            keyMode: km[2] && (/m(in)?$/i.test(km[2]) || km[2].toLowerCase() === 'minor') ? 'minor' : 'major'
          }
        };
      }
      return { kind: 'skip' };
    }
    if (cmd === 'tempo') {
      const t = parseInt(val, 10);
      return (t >= 20 && t <= 300) ? { kind: 'meta', meta: { tempo: t } } : { kind: 'skip' };
    }
    if (cmd === 'time' || cmd === 'timesig' || cmd === 'meter') {
      const tm = val.match(/(\d{1,2}\s*\/\s*\d{1,2})/);
      return tm ? { kind: 'meta', meta: { timeSignature: tm[1].replace(/\s+/g, '') } } : { kind: 'skip' };
    }
    if (cmd === 'capo') {
      const c = parseInt(val, 10);
      return (c >= 0 && c <= 12) ? { kind: 'meta', meta: { capo: c } } : { kind: 'skip' };
    }
    if (cmd === 'comment' || cmd === 'c' || cmd === 'cb' || cmd === 'ci') {
      return val ? { kind: 'section', text: cleanSectionName(val) } : { kind: 'skip' };
    }
    if (cmd === 'soc' || cmd === 'start_of_chorus') return { kind: 'section', text: val || 'CHORUS' };
    if (cmd === 'sov' || cmd === 'start_of_verse') return { kind: 'section', text: val || 'VERSE' };
    if (cmd === 'sob' || cmd === 'start_of_bridge') return { kind: 'section', text: val || 'BRIDGE' };
    if (cmd === 'eoc' || cmd === 'eov' || cmd === 'eob' || /^end_of_/.test(cmd)) return { kind: 'skip' };
    return { kind: 'skip' };
  }

  function parseMetaLine(trimmed) {
    const out = {};
    // Key / Scale (supports "Original Key: F Major")
    const keyMatch = trimmed.match(/^(?:original\s+)?(?:key|scale)\s*[:=-]\s*([A-G][#b♯♭]?)(?:\s*(major|minor|maj|min|m))?(?:\s|$)/i);
    if (keyMatch) {
      out.key = keyMatch[1].charAt(0).toUpperCase() + keyMatch[1].slice(1).replace('♯', '#').replace('♭', 'b');
      if (keyMatch[2]) {
        out.keyMode = /m(in)?$/i.test(keyMatch[2]) || keyMatch[2].toLowerCase() === 'minor' ? 'minor' : 'major';
      } else {
        out.keyMode = 'major';
      }
    }
    // Time Signature
    const tsMatch = trimmed.match(/^(?:time\s*signature|time\s*sig|time|meter)\s*[:=-]\s*(\d{1,2}\s*\/\s*\d{1,2})\b/i);
    if (tsMatch) {
      out.timeSignature = tsMatch[1].replace(/\s+/g, '');
    }
    // Tempo / BPM
    const tempoMatch = trimmed.match(/^(?:tempo|bpm)\s*[:=-]\s*(\d{2,3})(?:\s*bpm)?\b/i) || trimmed.match(/\b(\d{2,3})\s*bpm\b/i);
    if (tempoMatch) {
      const t = parseInt(tempoMatch[1], 10);
      if (t >= 20 && t <= 300) out.tempo = t;
    }
    // Capo (handles "Capo 1", "Capo: 1", "Capo Fret 1", "Capo on 1st fret", etc.)
    const capoMatch = trimmed.match(/\bcapo(?:\s+(?:on|at))?(?:\s+fret)?\s*[:=-]?\s*(\d{1,2})(?:st|nd|rd|th)?(?:\s+fret)?\b/i);
    if (capoMatch) {
      const c = parseInt(capoMatch[1], 10);
      if (c >= 0 && c <= 12) out.capo = c;
    }
    // Title / Song
    const titleMatch = trimmed.match(/^(?:title|song)\s*[:=-]\s*(.+)$/i);
    if (titleMatch) out.title = titleMatch[1].trim();
    // Standalone capo line (no colon) like "Capo Fret 1" or "Capo on 2nd fret"
    if (/^capo(?:\s+(?:on|at))?(?:\s+fret)?\s*[:=-]?\s*\d{1,2}(?:st|nd|rd|th)?(?:\s+fret)?$/i.test(trimmed)) {
      return { isMeta: true, meta: out };
    }
    // Only treat the line as pure metadata if it begins with a metadata label
    if (/^(?:original\s+key|key|scale|time\s*signature|time\s*sig|time|meter|tempo|bpm|capo|tuning|artist|composer|singer|album|chords\s+by|suggested\s+strumming|strumming(?:\s+pattern)?|title|song)\s*[:=-]/i.test(trimmed)) {
      const artistMatch = trimmed.match(/^(?:artist|composer|singer|by)\s*[:=-]\s*(.+)$/i);
      if (artistMatch) out.artist = artistMatch[1].trim();
      return { isMeta: true, meta: out };
    }
    return { isMeta: false, meta: {} };
  }

  function parseBracketLine(text) {
    const regex = /\[([^\]]+)\]/g;
    const chords = [];
    let plain = '';
    let last = 0;
    let m;
    while ((m = regex.exec(text)) !== null) {
      const before = text.substring(last, m.index);
      const pos = plain.length + before.length;
      plain += before;
      chords.push({ pos, name: m[1].trim() });
      last = m.index + m[0].length;
    }
    plain += text.substring(last);
    return { text: plain, chords: enforceChordSpacing(chords) };
  }

  function extractChordsFromLine(line, commonIndent = 0) {
    const chords = [];
    const re = /(\S+)/g;
    let m;
    while ((m = re.exec(line)) !== null) {
      if (isChordToken(m[1])) {
        const clean = cleanChordToken(m[1]);
        chords.push({ pos: Math.max(0, m.index - commonIndent), name: clean });
      }
    }
    return enforceChordSpacing(chords);
  }

  function isWatermarkLine(text) {
    const t = (text || '').trim().toLowerCase();
    if (!t) return true;
    if (t === 'moises' || t === 'moises.ai' || /^created with dotwav/.test(t)) return true;
    if (/^page\s+\d+(\s*(\/|of)\s*\d+)?$/i.test(t)) return true;
    if (/^\d+\s*\/\s*\d+$/.test(t)) return true;
    if (/^https?:\/\/\S+$/i.test(t)) return true;
    if (/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:org|com|net|in|co|io|app|info|me|ai)$/i.test(t)) return true;
    if (/^[.\-–—\s|•·]+$/.test(t)) return true;
    return false;
  }

  // Detects inline fused chords pasted from sites like ChordZone.org
  // e.g. "MazhFayDme thoGmomazhaAmye", "PDmeythiraBbngunno", "F/AmNee arinjo Dmnee"
  function parseEmbeddedInlineLine(line, docHasEmbedded = false) {
    const s = (line || '').replace(/\s+$/, '');
    if (!s.trim()) return null;
    if (isChordLine(s) || isSectionHeader(s) || /\[[^\]]+\]/.test(s)) return null;

    const re = new RegExp(EMBED_CHORD_CORE_SRC, 'g');
    const hits = [];
    let m;
    while ((m = re.exec(s)) !== null) {
      const tok = m[0];
      const idx = m.index;
      const end = idx + tok.length;
      const prev = idx > 0 ? s[idx - 1] : '';
      const prev2 = idx > 1 ? s[idx - 2] : '';
      const next = end < s.length ? s[end] : '';
      const qualified = tok.length > 1;
      const isStrongQual = tok.length > 2 || /[#b♯♭/\d]/.test(tok) || /^(?:Dm|Fm|Gm|Cm|Bm)$/.test(tok);

      // Avoid consuming common prefixes like "McDonald" when isolated
      if (!qualified && prev === 'c' && prev2 === 'M') continue;

      let ok = false;
      // 1) Embedded after lowercase letter (e.g. "MazhFayDme", "nirayeAm")
      if (prev && /[a-z]/.test(prev)) {
        if (qualified) {
          ok = true;
        } else if (!next || /[a-z\s.,!?'"’)-]/.test(next)) {
          ok = true;
        }
      }
      // 2) At start of word immediately before uppercase (e.g. "GmKanduvo", "F/AmNee")
      else if ((!prev || /\s/.test(prev)) && qualified && next && /[A-Z]/.test(next)) {
        ok = true;
      }
      // 3) After single initial capital letter of a word (e.g. "PDmeythira", "PGmeeli")
      else if (prev && /[A-Z]/.test(prev) && (idx === 1 || /\s/.test(prev2)) && qualified && next && /[a-z]/.test(next)) {
        ok = true;
      }
      // 4) At start of word before lowercase (e.g. "Dmnee") — only strong qualifiers or when document is known inline-chord
      else if ((!prev || /\s/.test(prev)) && qualified && next && /[a-z]/.test(next)) {
        const wordAfter = s.slice(idx).match(/^[A-Za-z]+/)?.[0] || '';
        if (isStrongQual) ok = true;
        else if (docHasEmbedded && !COMMON_AM_EM_WORDS.test(wordAfter)) ok = true;
      }
      // 5) Standalone trailing chord token preceded by whitespace (e.g. "... pooGmnkulire Am")
      else if (prev && /\s/.test(prev) && (!next || /^\s+$/.test(s.slice(end)))) {
        if (isChordToken(tok) && (hits.length > 0 || (docHasEmbedded && (qualified || /^[A-G]$/.test(tok))))) {
          ok = true;
        }
      }

      if (ok) {
        hits.push({ start: idx, end, name: tok, qualified });
        re.lastIndex = end;
      }
    }

    if (!hits.length) return null;
    const qualifiedCount = hits.filter(h => h.qualified).length;
    if (!(hits.length >= 2 || qualifiedCount >= 1 || docHasEmbedded)) return null;

    // Extra safety: if only 1 hit and no docHasEmbedded, require it to be clearly fused (not a normal capitalized word like "Amazing" or "Empty")
    if (!docHasEmbedded && hits.length === 1) {
      const h = hits[0];
      const prev = h.start > 0 ? s[h.start - 1] : '';
      const next = h.end < s.length ? s[h.end] : '';
      if ((!prev || /\s/.test(prev)) && /[a-z]/.test(next) && COMMON_AM_EM_WORDS.test(s.slice(h.start))) {
        return null;
      }
    }

    let plain = '';
    const chords = [];
    let cursor = 0;
    for (let k = 0; k < hits.length; k++) {
      const h = hits[k];
      let chunk = s.slice(cursor, h.start);
      const isTrailing = h.end === s.trimEnd().length && h.start > 0 && /\s/.test(s[h.start - 1]);
      if (isTrailing && k === hits.length - 1) {
        chunk = chunk.replace(/\s+$/, '');
      }
      plain += chunk;
      chords.push({ pos: plain.length, name: cleanChordToken(h.name) });
      cursor = h.end;
    }
    plain += s.slice(cursor);
    plain = plain.trimEnd();
    return { text: plain, chords: enforceChordSpacing(chords) };
  }

  // Converts pasted or uploaded HTML (e.g. ChordZone, Ultimate Guitar, rich web pages)
  // into [Chord] bracket text when inline chord elements are found.
  function parseHtmlToChordText(html) {
    if (!html || typeof DOMParser === 'undefined') return null;
    if (!/<[a-z][\s\S]*>/i.test(html)) return null;
    let doc;
    try {
      doc = new DOMParser().parseFromString(html, 'text/html');
    } catch (_) {
      return null;
    }
    const body = doc.body;
    if (!body) return null;

    // Remove script/style/nav junk
    body.querySelectorAll('script, style, noscript, svg').forEach(n => n.remove());

    let foundChordNodes = 0;
    const isLikelyChordEl = (el) => {
      const tag = (el.tagName || '').toLowerCase();
      if (el.children.length > 0) return false;
      const txt = (el.textContent || '').trim();
      if (!txt || txt.length > 14 || !isChordToken(txt)) return false;
      if (el.hasAttribute('data-chord') || el.hasAttribute('data-name')) return true;
      const cls = String(el.className || '').toLowerCase();
      if (/(?:^|[\s_-])(chord|ch|c|chd|chord-name)(?:$|[\s_-])/.test(cls)) return true;
      if (tag === 'sup' || tag === 'b' || tag === 'strong') return true;
      if (tag === 'span') {
        const parent = el.parentElement;
        if (parent && parent.textContent.trim().length > txt.length) return true;
      }
      return false;
    };

    const BLOCK_TAGS = new Set(['P', 'DIV', 'LI', 'TR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE', 'BLOCKQUOTE', 'SECTION', 'ARTICLE']);
    const lines = [];
    let cur = '';
    const flush = () => {
      lines.push(cur.replace(/\u00a0/g, ' ').replace(/\s+$/, ''));
      cur = '';
    };
    const walk = (node) => {
      if (!node) return;
      if (node.nodeType === 3) {
        cur += node.nodeValue || '';
        return;
      }
      if (node.nodeType !== 1) return;
      if (node.tagName === 'BR') { flush(); return; }
      if (isLikelyChordEl(node)) {
        const tok = cleanChordToken(node.textContent || '');
        cur += `[${tok}]`;
        foundChordNodes++;
        return;
      }
      const isBlock = BLOCK_TAGS.has(node.tagName);
      if (isBlock && cur.trim()) flush();
      for (const child of node.childNodes) walk(child);
      if (isBlock) flush();
    };
    walk(body);
    if (cur.trim()) flush();
    if (foundChordNodes < 2) return null;
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // ═══════════════════════════════════════════════════════
  // 1. SMART PLAIN-TEXT PARSER
  // ═══════════════════════════════════════════════════════
  function parseChordSheetText(rawText) {
    const rawLines = (rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\t/g, '    ').split('\n');
    const result = { title: '', artist: '', key: '', keyMode: '', tempo: null, timeSignature: '', capo: null, lines: [], format: 'plain' };
    let sawChordAbove = false;
    let sawBracket = false;
    let sawChordOnly = false;
    let sawInline = false;
    let headerPhase = true;

    // Pre-scan for embedded inline chords (e.g. ChordZone copy/paste)
    let embedDetectLines = 0;
    for (const rl of rawLines) {
      const tr = rl.trim();
      if (!tr || isWatermarkLine(tr) || isChordLine(tr) || isSectionHeader(tr) || /\[[^\]]+\]/.test(tr)) continue;
      if (parseMetaLine(tr).isMeta || parseChordProDirective(tr)) continue;
      const probe = parseEmbeddedInlineLine(tr, false);
      if (probe && probe.chords.length >= 1) embedDetectLines++;
    }
    const docHasEmbedded = embedDetectLines >= 2;
    let i = 0;

    // Optional short title at very top when followed by chord line or metadata
    while (i < rawLines.length && !rawLines[i].trim()) i++;
    if (i < rawLines.length) {
      const first = rawLines[i].trim();
      const secondIdx = (() => { let j = i + 1; while (j < rawLines.length && !rawLines[j].trim()) j++; return j; })();
      const second = secondIdx < rawLines.length ? rawLines[secondIdx].trim() : '';
      if (
        !isWatermarkLine(first) &&
        !isSectionHeader(first) &&
        !isChordLine(first) &&
        !/\[[^\]]+\]/.test(first) &&
        !parseMetaLine(first).isMeta &&
        !parseChordProDirective(first) &&
        first.length <= 64 &&
        (parseMetaLine(second).isMeta || isChordLine(second, { allowSingleLetter: true }) || isSectionHeader(second))
      ) {
        // Guard: don't steal an actual lyric line when followed by another plain lyric
        const looksLikeKeyOrSection = parseMetaLine(second).isMeta || isSectionHeader(second);
        const thirdIdx = (() => { let j = secondIdx + 1; while (j < rawLines.length && !rawLines[j].trim()) j++; return j; })();
        const third = thirdIdx < rawLines.length ? rawLines[thirdIdx].trim() : '';
        if (looksLikeKeyOrSection || (isChordLine(second, { allowSingleLetter: true }) && third && !isChordLine(third))) {
          // Only promote to title if separated by blank line OR followed by metadata/section OR starts with Title pattern
          if (secondIdx > i + 1 || looksLikeKeyOrSection || !/[.,!?]$/.test(first)) {
            result.title = first;
            i++;
          }
        }
      }
    }

    while (i < rawLines.length) {
      const rawLine = rawLines[i];
      const trimmed = rawLine.trim();

      if (!trimmed) {
        // Avoid leading/duplicate empty lines
        if (result.lines.length > 0 && result.lines[result.lines.length - 1].type !== 'empty') {
          result.lines.push({ type: 'empty', text: '', chords: [] });
        }
        i++;
        continue;
      }

      if (isWatermarkLine(trimmed)) {
        i++;
        continue;
      }

      // ChordPro brace directives ({title: ...}, {key: ...}, {time: 6/8}, {soc}, etc.)
      const cp = parseChordProDirective(trimmed);
      if (cp) {
        if (cp.kind === 'meta') {
          if (cp.meta.title && !result.title) result.title = cp.meta.title;
          if (cp.meta.artist && !result.artist) result.artist = cp.meta.artist;
          if (cp.meta.key) result.key = cp.meta.key;
          if (cp.meta.keyMode) result.keyMode = cp.meta.keyMode;
          if (cp.meta.tempo) result.tempo = cp.meta.tempo;
          if (cp.meta.timeSignature) result.timeSignature = cp.meta.timeSignature;
          if (cp.meta.capo !== undefined) result.capo = cp.meta.capo;
        } else if (cp.kind === 'section') {
          result.lines.push({ type: 'section', text: cp.text, chords: [] });
        }
        i++;
        continue;
      }

      if (headerPhase || parseMetaLine(trimmed).isMeta) {
        const metaInfo = parseMetaLine(trimmed);
        if (metaInfo.isMeta) {
          if (metaInfo.meta.title && !result.title) result.title = metaInfo.meta.title;
          if (metaInfo.meta.key) result.key = metaInfo.meta.key;
          if (metaInfo.meta.keyMode) result.keyMode = metaInfo.meta.keyMode;
          if (metaInfo.meta.tempo) result.tempo = metaInfo.meta.tempo;
          if (metaInfo.meta.timeSignature) result.timeSignature = metaInfo.meta.timeSignature;
          if (metaInfo.meta.capo !== undefined) result.capo = metaInfo.meta.capo;
          if (metaInfo.meta.artist && !result.artist) result.artist = metaInfo.meta.artist;
          i++;
          continue;
        }
      }

      headerPhase = false;

      if (isSectionHeader(trimmed)) {
        result.lines.push({ type: 'section', text: cleanSectionName(trimmed), chords: [] });
        i++;
        continue;
      }

      // Check chords-above-lyrics or standalone chord-only line
      const nextRaw = rawLines[i + 1];
      const nextTrim = nextRaw !== undefined ? nextRaw.trim() : '';
      const hasNextLyric = nextTrim !== '' && !isSectionHeader(nextTrim) && !isChordLine(nextTrim) && !isWatermarkLine(nextTrim) && !/\[[^\]]+\]/.test(nextTrim);
      let prevNonEmpty = null;
      for (let p = result.lines.length - 1; p >= 0; p--) {
        if (result.lines[p].type !== 'empty') { prevNonEmpty = result.lines[p]; break; }
      }
      const prevWasChord = !!prevNonEmpty && (prevNonEmpty.type === 'chords' || (prevNonEmpty.chords && prevNonEmpty.chords.length > 0));
      const prevIsSectionOrStart = !prevNonEmpty || prevNonEmpty.type === 'section';
      const isIsolatedSingleA = trimmed === 'A' && (sawChordAbove || sawChordOnly || sawBracket || prevWasChord || prevIsSectionOrStart || nextTrim === '');
      const allowSingle = hasNextLyric || prevWasChord || isIsolatedSingleA;

      if (isChordLine(rawLine, { allowSingleLetter: allowSingle })) {
        const { body, repeat } = extractRepeatFromLine(rawLine);
        if (hasNextLyric && !repeat) {
          const commonIndent = Math.min(leadingSpaces(body), leadingSpaces(nextRaw));
          const chords = extractChordsFromLine(body, commonIndent);
          const lyricText = nextRaw.slice(commonIndent).trimEnd();
          result.lines.push({ type: 'lyric', text: lyricText, chords });
          sawChordAbove = true;
          i += 2;
          continue;
        } else {
          // Standalone chord-only / intro / solo / repeat progression line
          const commonIndent = leadingSpaces(body);
          const chords = extractChordsFromLine(body, commonIndent);
          result.lines.push({ type: 'chords', text: '', chords, repeat: repeat || '', note: '' });
          sawChordOnly = true;
          i++;
          continue;
        }
      }

      // Check [Chord] bracket notation
      if (/\[[^\]]+\]/.test(trimmed)) {
        const parsed = parseBracketLine(trimmed);
        // Only treat brackets as chords if at least one bracket token is a valid chord
        if (parsed.chords.some(c => isChordToken(c.name))) {
          result.lines.push({ type: 'lyric', text: parsed.text, chords: parsed.chords });
          sawBracket = true;
          i++;
          continue;
        }
      }

      // Check embedded inline chords (e.g. ChordZone "MazhFayDme thoGmomazhaAmye")
      const embedded = parseEmbeddedInlineLine(trimmed, docHasEmbedded);
      if (embedded && embedded.chords.length > 0) {
        result.lines.push({ type: 'lyric', text: embedded.text, chords: embedded.chords });
        sawInline = true;
        i++;
        continue;
      }

      result.lines.push({ type: 'lyric', text: rawLine.trimEnd(), chords: [] });
      i++;
    }

    // Trim trailing empty lines
    while (result.lines.length > 0 && result.lines[result.lines.length - 1].type === 'empty') {
      result.lines.pop();
    }

    // Auto-label opening chord-only lines (like Moises intros) as INTRO
    if (result.lines.length > 0 && result.lines[0].type === 'chords') {
      result.lines.unshift({ type: 'section', text: 'INTRO', chords: [] });
    }

    if (sawInline && !sawChordAbove && !sawBracket) result.format = 'inline-chords';
    else if (sawChordAbove) result.format = 'chords-above-lyrics';
    else if (sawBracket) result.format = 'bracket-chords';
    else if (sawChordOnly) result.format = 'chord-progression';

    // Infer key from first chord if metadata didn't specify it
    if (!result.key) {
      for (const l of result.lines) {
        if (l.chords && l.chords.length > 0) {
          const km = l.chords[0].name.match(/^([A-G][#b]?)(m)?/);
          if (km) { result.key = km[1]; result.keyMode = km[2] ? 'minor' : 'major'; break; }
        }
      }
    }

    result.stats = computeStats(result.lines);
    return result;
  }

  function computeStats(lines) {
    let chordCount = 0;
    let sectionCount = 0;
    let lyricCount = 0;
    let chordOnlyCount = 0;
    for (const l of lines) {
      if (l.type === 'section') sectionCount++;
      else if (l.type === 'chords') { chordOnlyCount++; chordCount += (l.chords || []).length; }
      else if (l.type === 'lyric') { lyricCount++; chordCount += (l.chords || []).length; }
    }
    return { totalLines: lines.length, lyricCount, chordOnlyCount, sectionCount, chordCount };
  }

  // ═══════════════════════════════════════════════════════
  // 2. PDF COORDINATE-BASED LAYOUT PARSER
  // ═══════════════════════════════════════════════════════
  function isBoldHint(fontName, stylesMap) {
    if (!fontName) return false;
    const fn = String(fontName).toLowerCase();
    if (/bold|black|heavy|semi|demi|med/.test(fn)) return true;
    const st = stylesMap && stylesMap[fontName];
    if (st && st.fontFamily && /mono/i.test(st.fontFamily)) return false;
    return false;
  }

  function groupItemsIntoRows(items, pageHeight) {
    const valid = items
      .filter(it => it && typeof it.str === 'string' && it.str.trim() !== '')
      .map(it => ({
        str: it.str,
        x: it.x,
        y: it.y,
        width: it.width > 0 ? it.width : it.str.length * Math.max(4, (it.height || 11) * 0.55),
        height: it.height > 0 ? it.height : 11,
        fontName: it.fontName || '',
        colorHint: !!it.colorHint
      }));

    // Sort top-to-bottom (y descending), then left-to-right (x ascending)
    valid.sort((a, b) => (b.y - a.y) || (a.x - b.x));

    const rows = [];
    for (const it of valid) {
      const tol = Math.max(3.2, it.height * 0.45);
      let placed = null;
      for (let r = rows.length - 1; r >= 0 && rows.length - r <= 4; r--) {
        if (Math.abs(rows[r].y - it.y) <= tol) {
          placed = rows[r];
          break;
        }
      }
      if (placed) {
        placed.items.push(it);
        placed.maxHeight = Math.max(placed.maxHeight, it.height);
        placed.y = (placed.y * (placed.items.length - 1) + it.y) / placed.items.length;
      } else {
        rows.push({ y: it.y, maxHeight: it.height, pageHeight, items: [it] });
      }
    }

    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.items.sort((a, b) => a.x - b.x);
      // Estimate average character width for this row
      let totalW = 0;
      let totalC = 0;
      for (const it of r.items) {
        const len = it.str.length;
        if (len > 0 && it.width > 0) {
          totalW += it.width;
          totalC += len;
        }
      }
      r.avgCharW = totalC > 0 ? totalW / totalC : Math.max(4.5, r.maxHeight * 0.55);
      // Reconstruct display text preserving horizontal spacing
      let text = '';
      for (let k = 0; k < r.items.length; k++) {
        const it = r.items[k];
        if (k > 0) {
          const prev = r.items[k - 1];
          const gap = it.x - (prev.x + prev.width);
          if (gap > r.avgCharW * 0.35 && !prev.str.endsWith(' ') && !it.str.startsWith(' ')) {
            text += ' ';
          }
        }
        text += it.str;
      }
      r.text = text.trim();
    }
    return rows;
  }

  function buildLyricWithCharX(row) {
    let text = '';
    const charX = [];
    const avgCharW = row.avgCharW || 5.5;
    for (let k = 0; k < row.items.length; k++) {
      const it = row.items[k];
      if (k > 0) {
        const prev = row.items[k - 1];
        const gap = it.x - (prev.x + prev.width);
        if (gap > avgCharW * 0.35 && !prev.str.endsWith(' ') && !it.str.startsWith(' ')) {
          text += ' ';
          charX.push(prev.x + prev.width);
        }
      }
      const step = it.str.length > 0 ? it.width / it.str.length : avgCharW;
      for (let c = 0; c < it.str.length; c++) {
        text += it.str[c];
        charX.push(it.x + c * step);
      }
    }
    // Trim leading/trailing spaces while keeping charX aligned
    while (text.length > 0 && text[0] === ' ') { text = text.slice(1); charX.shift(); }
    while (text.length > 0 && text[text.length - 1] === ' ') { text = text.slice(0, -1); charX.pop(); }
    return { text, charX, avgCharW, endX: charX.length ? charX[charX.length - 1] + avgCharW : 0 };
  }

  function extractChordTokensWithX(row) {
    const tokens = [];
    for (const it of row.items) {
      const str = it.str;
      const step = str.length > 0 ? it.width / str.length : (row.avgCharW || 5.5);
      const re = /(\S+)/g;
      let m;
      while ((m = re.exec(str)) !== null) {
        const tok = cleanChordToken(m[1]);
        if (isChordToken(tok)) {
          tokens.push({ name: tok, x: it.x + m.index * step });
        }
      }
    }
    tokens.sort((a, b) => a.x - b.x);
    return tokens;
  }

  function mapChordXToPos(chordX, lyricInfo) {
    const { charX, avgCharW, endX } = lyricInfo;
    if (!charX.length) return 0;
    if (chordX <= charX[0]) return 0;
    if (chordX >= endX) {
      return charX.length + Math.round((chordX - endX) / Math.max(4, avgCharW));
    }
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < charX.length; i++) {
      const d = Math.abs(charX[i] - chordX);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function parsePdfPages(pagesData) {
    const result = { title: '', artist: '', key: '', keyMode: 'major', tempo: 120, timeSignature: '', capo: 0, lines: [], format: 'pdf' };
    let totalChars = 0;
    const allRows = [];

    pagesData.forEach((page, pIdx) => {
      const rows = groupItemsIntoRows(page.items || [], page.height || 842);
      rows.forEach(r => {
        totalChars += (r.text || '').length;
        r.pageIndex = pIdx;
        r.styles = page.styles || {};
        allRows.push(r);
      });
    });

    if (totalChars < 10) {
      throw new Error('This PDF appears to be scanned or image-only. Please upload a text-based PDF (like Moises or chord sheets exported from an editor), or paste the chords/lyrics manually.');
    }

    // Filter out watermarks & page chrome
    const cleanRows = allRows.filter(r => !isWatermarkLine(r.text));
    if (cleanRows.length === 0) {
      throw new Error('No readable song content found in this PDF.');
    }

    // Compute median body font height
    const heights = cleanRows.map(r => r.maxHeight).sort((a, b) => a - b);
    const medianH = heights[Math.floor(heights.length / 2)] || 11;

    // Detect title (largest font in top section of page 0)
    let titleRowIdx = -1;
    let bestTitleH = medianH * 1.25;
    for (let i = 0; i < Math.min(8, cleanRows.length); i++) {
      const r = cleanRows[i];
      if (r.pageIndex !== 0) break;
      if (r.maxHeight > bestTitleH && !isChordLine(r.text) && !isSectionHeader(r.text) && !parseMetaLine(r.text).isMeta) {
        bestTitleH = r.maxHeight;
        titleRowIdx = i;
      }
    }
    if (titleRowIdx !== -1) {
      result.title = cleanRows[titleRowIdx].text;
    }

    // Compute typical row spacing for vertical gap detection
    const gaps = [];
    for (let i = 1; i < cleanRows.length; i++) {
      if (cleanRows[i].pageIndex === cleanRows[i - 1].pageIndex) {
        const g = cleanRows[i - 1].y - cleanRows[i].y;
        if (g > 2 && g < 60) gaps.push(g);
      }
    }
    gaps.sort((a, b) => a - b);
    const medianGap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : medianH * 1.35;

    // Classify rows
    const rowTypes = cleanRows.map((r, idx) => {
      if (idx === titleRowIdx) return 'title';
      const metaInfo = parseMetaLine(r.text);
      if (idx < 10 && r.pageIndex === 0 && metaInfo.isMeta) return 'meta';
      if (isSectionHeader(r.text)) return 'section';
      const hasBold = r.items.some(it => isBoldHint(it.fontName, r.styles));
      if (isChordLine(r.text, { allowSingleLetter: hasBold })) return 'chord';
      // Check if an all-bold single-chord line like "A" or "G"
      if (hasBold && isChordLine(r.text, { allowSingleLetter: true })) return 'chord';
      return 'lyric';
    });

    // Second pass: if a single-token lyric row is literally "A" or "G" adjacent to chord/section rows, treat as chord
    for (let i = 0; i < cleanRows.length; i++) {
      if (rowTypes[i] === 'lyric' && /^[A-G]$/.test(cleanRows[i].text.trim())) {
        const prevT = i > 0 ? rowTypes[i - 1] : '';
        const nextT = i + 1 < cleanRows.length ? rowTypes[i + 1] : '';
        if (prevT === 'chord' || prevT === 'section' || nextT === 'chord' || nextT === 'lyric') {
          rowTypes[i] = 'chord';
        }
      }
    }

    // Consume metadata rows + build song lines
    const firstChordX = cleanRows.find((r, idx) => rowTypes[idx] === 'chord')?.items[0]?.x || 40;
    const minContentX = Math.min(...cleanRows.filter((r, idx) => rowTypes[idx] === 'chord' || rowTypes[idx] === 'lyric').map(r => r.items[0]?.x || 40), firstChordX);

    let i = 0;
    while (i < cleanRows.length) {
      const r = cleanRows[i];
      const t = rowTypes[i];

      if (t === 'title') {
        i++;
        continue;
      }
      if (t === 'meta') {
        const { meta } = parseMetaLine(r.text);
        if (meta.key) result.key = meta.key;
        if (meta.keyMode) result.keyMode = meta.keyMode;
        if (meta.tempo) result.tempo = meta.tempo;
        if (meta.timeSignature) result.timeSignature = meta.timeSignature;
        if (meta.capo !== undefined) result.capo = meta.capo;
        if (meta.artist && !result.artist) result.artist = meta.artist;
        if (meta.title && !result.title) result.title = meta.title;
        i++;
        continue;
      }
      if (t === 'section') {
        if (result.lines.length > 0 && result.lines[result.lines.length - 1].type !== 'empty') {
          result.lines.push({ type: 'empty', text: '', chords: [] });
        }
        result.lines.push({ type: 'section', text: cleanSectionName(r.text), chords: [] });
        i++;
        continue;
      }
      if (t === 'chord') {
        const next = cleanRows[i + 1];
        const nextType = rowTypes[i + 1];
        const samePage = next && next.pageIndex === r.pageIndex;
        const vGap = samePage ? (r.y - next.y) : Infinity;
        const pairsWithLyric = next && nextType === 'lyric' && samePage && vGap <= medianGap * 1.9;

        const chordTokens = extractChordTokensWithX(r);
        const { repeat } = extractRepeatFromLine(r.text);

        if (pairsWithLyric && !repeat) {
          const lyricInfo = buildLyricWithCharX(next);
          const rawChords = chordTokens.map(ct => ({
            name: ct.name,
            pos: mapChordXToPos(ct.x, lyricInfo)
          }));
          const chords = enforceChordSpacing(rawChords);
          result.lines.push({ type: 'lyric', text: lyricInfo.text, chords });
          i += 2;
          continue;
        } else {
          // Standalone chord-only line (intro / solo / progression)
          const avgW = Math.max(4.8, r.avgCharW || 6);
          const rawChords = chordTokens.map(ct => ({
            name: ct.name,
            pos: Math.max(0, Math.round((ct.x - minContentX) / avgW))
          }));
          const chords = enforceChordSpacing(rawChords);
          result.lines.push({ type: 'chords', text: '', chords, repeat: repeat || '', note: '' });
          i++;
          continue;
        }
      }

      // Plain lyric line (check inline fused chords as fallback for ChordZone PDFs)
      const embeddedPdf = parseEmbeddedInlineLine(r.text, false);
      if (embeddedPdf && embeddedPdf.chords.length >= 2) {
        result.lines.push({ type: 'lyric', text: embeddedPdf.text, chords: embeddedPdf.chords });
      } else {
        result.lines.push({ type: 'lyric', text: r.text, chords: [] });
      }
      i++;
    }

    // Trim leading/trailing empties
    while (result.lines.length > 0 && result.lines[0].type === 'empty') result.lines.shift();
    while (result.lines.length > 0 && result.lines[result.lines.length - 1].type === 'empty') result.lines.pop();

    // Auto-label opening chord-only lines (like Moises intros) as INTRO
    if (result.lines.length > 0 && result.lines[0].type === 'chords') {
      result.lines.unshift({ type: 'section', text: 'INTRO', chords: [] });
    }

    // Infer key from first chord if PDF didn't state it
    if (!result.key) {
      for (const l of result.lines) {
        if (l.chords && l.chords.length > 0) {
          const first = l.chords[0].name;
          const km = first.match(/^([A-G][#b]?)(m)?/);
          if (km) {
            result.key = km[1];
            result.keyMode = km[2] ? 'minor' : 'major';
            break;
          }
        }
      }
      if (!result.key) result.key = 'C';
    }

    result.stats = computeStats(result.lines);
    return result;
  }

  async function parsePdfFile(file) {
    if (typeof rootScope.pdfjsLib === 'undefined') {
      throw new Error('PDF parser library (PDF.js) is still loading. Please check your internet connection and try again.');
    }
    const pdfjs = rootScope.pdfjsLib;
    if (!pdfjs.GlobalWorkerOptions.workerSrc) {
      pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
    const pagesData = [];

    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent({ includeMarkedContent: false });
      const items = tc.items.map(it => {
        const tr = it.transform || [1, 0, 0, 1, 0, 0];
        const height = Math.hypot(tr[2], tr[3]) || Math.hypot(tr[0], tr[1]) || it.height || 11;
        return {
          str: it.str,
          x: tr[4],
          y: tr[5],
          width: it.width,
          height,
          fontName: it.fontName || ''
        };
      });
      pagesData.push({ width: viewport.width, height: viewport.height, items, styles: tc.styles || {} });
    }

    const parsed = parsePdfPages(pagesData);
    if (!parsed.title && file && file.name) {
      parsed.title = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    }
    return parsed;
  }

  function decodeXmlEntities(str) {
    return (str || '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  }

  async function extractZipEntryText(arrayBuffer, targetPath) {
    const view = new DataView(arrayBuffer);
    const bytes = new Uint8Array(arrayBuffer);
    // Find End of Central Directory (PK\x05\x06)
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Invalid DOCX archive.');
    const cdCount = view.getUint16(eocd + 10, true);
    let cdOff = view.getUint32(eocd + 16, true);
    const dec = new TextDecoder('utf-8');
    for (let n = 0; n < cdCount; n++) {
      if (view.getUint32(cdOff, true) !== 0x02014b50) break;
      const method = view.getUint16(cdOff + 10, true);
      const compSize = view.getUint32(cdOff + 20, true);
      const nameLen = view.getUint16(cdOff + 28, true);
      const extraLen = view.getUint16(cdOff + 30, true);
      const commentLen = view.getUint16(cdOff + 32, true);
      const localOff = view.getUint32(cdOff + 42, true);
      const name = dec.decode(bytes.subarray(cdOff + 46, cdOff + 46 + nameLen));
      if (name === targetPath) {
        const lhNameLen = view.getUint16(localOff + 26, true);
        const lhExtraLen = view.getUint16(localOff + 28, true);
        const dataStart = localOff + 30 + lhNameLen + lhExtraLen;
        const raw = bytes.subarray(dataStart, dataStart + compSize);
        if (method === 0) return dec.decode(raw);
        if (method === 8 && typeof DecompressionStream !== 'undefined') {
          const ds = new DecompressionStream('deflate-raw');
          const stream = new Blob([raw]).stream().pipeThrough(ds);
          const buf = await new Response(stream).arrayBuffer();
          return dec.decode(buf);
        }
        throw new Error('This browser cannot decompress DOCX files. Save as PDF or TXT and upload again.');
      }
      cdOff += 46 + nameLen + extraLen + commentLen;
    }
    throw new Error('Could not find document text inside DOCX file.');
  }

  async function parseUploadedFile(file) {
    if (!file) throw new Error('No file selected.');
    const name = file.name || '';
    const ext = (name.match(/\.([^.]+)$/) || ['', ''])[1].toLowerCase();
    const mime = (file.type || '').toLowerCase();
    const baseTitle = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    let parsed;

    if (ext === 'pdf' || mime === 'application/pdf') {
      parsed = await parsePdfFile(file);
    } else if (ext === 'json' || mime === 'application/json') {
      const obj = JSON.parse(await file.text());
      if (Array.isArray(obj.lines)) {
        parsed = {
          title: obj.title || baseTitle,
          artist: obj.artist || '',
          key: obj.key || 'C',
          keyMode: obj.keyMode === 'minor' ? 'minor' : 'major',
          tempo: parseInt(obj.tempo, 10) || 120,
          timeSignature: obj.timeSignature || obj.time || '',
          capo: parseInt(obj.capo, 10) || 0,
          lines: obj.lines,
          format: 'json'
        };
        parsed.stats = computeStats(parsed.lines);
      } else if (typeof obj.text === 'string' || typeof obj.content === 'string') {
        parsed = parseChordSheetText(obj.text || obj.content);
        if (obj.title && !parsed.title) parsed.title = obj.title;
        if (obj.artist && !parsed.artist) parsed.artist = obj.artist;
        if (obj.key && !parsed.key) parsed.key = obj.key;
        if (obj.tempo && !parsed.tempo) parsed.tempo = parseInt(obj.tempo, 10) || null;
        if ((obj.timeSignature || obj.time) && !parsed.timeSignature) parsed.timeSignature = obj.timeSignature || obj.time;
      } else {
        throw new Error('JSON file does not contain chord sheet "lines" or "text".');
      }
    } else if (ext === 'html' || ext === 'htm' || mime === 'text/html') {
      const html = await file.text();
      const converted = parseHtmlToChordText(html);
      if (converted) {
        parsed = parseChordSheetText(converted);
      } else if (typeof DOMParser !== 'undefined') {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        doc.querySelectorAll('script, style, noscript').forEach(n => n.remove());
        parsed = parseChordSheetText(doc.body?.innerText || doc.body?.textContent || '');
      } else {
        parsed = parseChordSheetText(html.replace(/<[^>]+>/g, '\n'));
      }
    } else if (ext === 'docx' || mime.includes('wordprocessingml')) {
      const xml = await extractZipEntryText(await file.arrayBuffer(), 'word/document.xml');
      const text = xml
        .replace(/<w:br[^>]*\/>/gi, '\n')
        .replace(/<w:tab[^>]*\/>/gi, '\t')
        .replace(/<\/w:p>/gi, '\n')
        .replace(/<[^>]+>/g, '');
      parsed = parseChordSheetText(decodeXmlEntities(text));
    } else {
      const text = await file.text();
      if (/<[a-z][\s\S]*>/i.test(text)) {
        const converted = parseHtmlToChordText(text);
        parsed = parseChordSheetText(converted || text);
      } else {
        parsed = parseChordSheetText(text);
      }
    }

    if (!parsed.title && baseTitle) parsed.title = baseTitle;
    if (!parsed.stats) parsed.stats = computeStats(parsed.lines || []);
    return parsed;
  }

  // ═══════════════════════════════════════════════════════
  // 3. BULK SETLIST IMPORT (List Parser + Fuzzy Phonetic Matcher)
  // ═══════════════════════════════════════════════════════
  const TRACK_NOISE_WORDS = /\b(?:chords?|lyrics?|guitar|piano|violin|tabs?|cover|unplugged|live|official|version|acoustic|karaoke|full\s+song|audio|video)\b/gi;
  const BULK_HEADER_RE = /^(?:#|no\.?|sl\.?\s*no\.?|track|track\s+title|song|song\s+title|title|final\s+list|setlist|song\s+list|playlist|order|artist|key|bpm|tempo|notes?|duration|remarks?)$/i;
  const BULK_DATE_RE = /^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{2,4})?$|^\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+\d{2,4})?$|^\d{4}-\d{2}-\d{2}$|^(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i;

  function normalizeTrackText(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(TRACK_NOISE_WORDS, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeTrackPhonetic(s) {
    return normalizeTrackText(s)
      .replace(/ph/g, 'f')
      .replace(/bh/g, 'b')
      .replace(/dh/g, 'd')
      .replace(/th/g, 't')
      .replace(/kh/g, 'k')
      .replace(/gh/g, 'g')
      .replace(/jh/g, 'j')
      .replace(/chh/g, 'c')
      .replace(/ch/g, 'c')
      .replace(/sh/g, 's')
      .replace(/zh/g, 'l')
      .replace(/w/g, 'v')
      .replace(/y/g, 'i')
      .replace(/ee/g, 'i')
      .replace(/oo/g, 'u')
      .replace(/aa/g, 'a')
      .replace(/ou/g, 'u')
      .replace(/au/g, 'a')
      .replace(/ae/g, 'e')
      .replace(/ai/g, 'i')
      .replace(/(.)\1+/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function levenshteinSim(a, b) {
    if (!a && !b) return 1;
    if (!a || !b) return 0;
    if (a === b) return 1;
    const m = a.length, n = b.length;
    if (Math.abs(m - n) > Math.max(m, n) * 0.75) return 0;
    let prev = new Array(n + 1);
    let curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= n; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      const tmp = prev; prev = curr; curr = tmp;
    }
    return 1 - prev[n] / Math.max(m, n);
  }

  function bigramDice(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    const sa = a.replace(/\s+/g, '');
    const sb = b.replace(/\s+/g, '');
    if (sa.length < 2 || sb.length < 2) return sa === sb ? 1 : 0;
    const map = new Map();
    for (let i = 0; i < sa.length - 1; i++) {
      const bg = sa.slice(i, i + 2);
      map.set(bg, (map.get(bg) || 0) + 1);
    }
    let overlap = 0;
    for (let j = 0; j < sb.length - 1; j++) {
      const bg = sb.slice(j, j + 2);
      const cnt = map.get(bg) || 0;
      if (cnt > 0) { overlap++; map.set(bg, cnt - 1); }
    }
    return (2 * overlap) / (sa.length - 1 + sb.length - 1);
  }

  function scoreSongMatch(query, songObj) {
    const title = (songObj && songObj.title) || '';
    const artist = (songObj && songObj.artist) || '';
    const qNorm = normalizeTrackText(query);
    const tNorm = normalizeTrackText(title);
    if (!qNorm || !tNorm) return 0;

    if (qNorm === tNorm) return 1.0;

    const qPhon = normalizeTrackPhonetic(query);
    const tPhon = normalizeTrackPhonetic(title);
    if (qPhon && tPhon && qPhon === tPhon) return 0.97;

    let best = 0;
    const qComp = qPhon.replace(/\s+/g, '');
    const tComp = tPhon.replace(/\s+/g, '');

    // Substring / prefix match (handles "Venila Chandan" vs "Vennila Chandana Kinnam", "Apna Bana" vs "Apna Bana Le")
    const minLen = Math.min(qNorm.length, tNorm.length);
    const maxLen = Math.max(qNorm.length, tNorm.length);
    if (minLen >= 4) {
      if (tNorm.includes(qNorm) || qNorm.includes(tNorm)) {
        const shorterIsQuery = qNorm.length <= tNorm.length;
        if (shorterIsQuery || (tNorm.length >= 5 && tNorm.length / qNorm.length >= 0.45)) {
          best = Math.max(best, 0.85 + 0.11 * (minLen / maxLen));
        }
      }
      if (qPhon.length >= 4 && tPhon.length >= 4 && (tPhon.includes(qPhon) || qPhon.includes(tPhon))) {
        const shorterIsQuery = qPhon.length <= tPhon.length;
        if (shorterIsQuery || (tPhon.length >= 5 && tPhon.length / qPhon.length >= 0.45)) {
          best = Math.max(best, 0.84 + 0.11 * (Math.min(qPhon.length, tPhon.length) / Math.max(qPhon.length, tPhon.length)));
        }
      }
      // Space-insensitive phonetic match (handles "En Avale" vs "Ennavale")
      if (qComp.length >= 5 && tComp.length >= 5 && (tComp.includes(qComp) || qComp.includes(tComp))) {
        best = Math.max(best, 0.83 + 0.11 * (Math.min(qComp.length, tComp.length) / Math.max(qComp.length, tComp.length)));
      }
    }

    // Token-by-token best fuzzy match (weighted by token length)
    const qToks = qPhon.split(' ').filter(Boolean);
    const tToks = tPhon.split(' ').filter(Boolean);
    if (qToks.length && tToks.length) {
      let wSum = 0, wTotal = 0;
      for (const qt of qToks) {
        let tb = 0;
        for (const tt of tToks) {
          const s = Math.max(levenshteinSim(qt, tt), bigramDice(qt, tt) * 0.94);
          if (s > tb) tb = s;
        }
        const w = Math.max(2, qt.length);
        wSum += tb * w;
        wTotal += w;
      }
      const tokScore = wTotal ? wSum / wTotal : 0;
      const wholeLev = Math.max(levenshteinSim(qNorm, tNorm), levenshteinSim(qPhon, tPhon), levenshteinSim(qComp, tComp));
      const wholeDice = Math.max(bigramDice(qNorm, tNorm), bigramDice(qPhon, tPhon));
      const combined = 0.45 * tokScore + 0.30 * wholeLev + 0.25 * wholeDice;
      best = Math.max(best, Math.min(0.94, combined));
    }

    // Small boost if the query also mentions the song's artist
    if (artist) {
      const aNorm = normalizeTrackText(artist);
      if (aNorm && aNorm.length >= 3 && qNorm.includes(aNorm)) {
        best = Math.min(1.0, best + 0.04);
      }
    }

    return Math.round(best * 1000) / 1000;
  }

  function parseBulkTrackList(rawText) {
    const lines = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const out = [];
    for (const raw of lines) {
      let s = raw.replace(/\u00a0/g, ' ').trim();
      if (!s) continue;
      // Strip trailing arrows & dash notes
      s = s.replace(/\s*(?:→|⇒|➜|➝|-->|->|—)\s*$/g, '').trim();
      // Ignore standalone row numbers from 2-col table copies
      if (/^\d{1,3}[.):\-]?$/.test(s)) continue;
      // Strip leading numbers / bullets / tabs
      s = s.replace(/^\d{1,3}\s*[.):\-]\s*/, '')
           .replace(/^\d{1,3}(?:\t+|\s{2,})/, '')
           .replace(/^(?:[-•*●▪◦]|\d+\t)\s*/, '')
           .trim();
      // Also strip a single leading number followed by space when followed by letters (e.g. "1 Mitwa")
      s = s.replace(/^\d{1,2}\s+(?=[A-Za-z])/, '').trim();
      // Re-trim trailing transition arrow in case of whitespace
      s = s.replace(/\s*(?:→|⇒|➜|➝|-->|->)\s*$/g, '').trim();
      // Take only first cell if copied as TSV with extra columns (e.g. "Mitwa\tEm\t120")
      if (s.includes('\t')) {
        const parts = s.split('\t').map(p => p.trim()).filter(Boolean);
        s = parts[0] && /^\d{1,3}$/.test(parts[0]) && parts[1] ? parts[1] : (parts[0] || '');
      }
      if (!s || s.length < 2) continue;
      if (BULK_HEADER_RE.test(s) || BULK_DATE_RE.test(s)) continue;
      if (/^#\s+track/i.test(s) || /^track\s+title\b/i.test(s)) continue;
      if (/^[_\-=*#.\s|]+$/.test(s)) continue;
      out.push(s);
    }
    return out;
  }

  function rankCandidates(query, librarySongs) {
    const scored = [];
    for (const s of (librarySongs || [])) {
      if (!s || !s.id || !s.title) continue;
      const score = scoreSongMatch(query, s);
      if (score >= 0.35) scored.push({ song: s, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 5);
  }

  function matchTracksToLibrary(rawText, librarySongs) {
    const tracks = parseBulkTrackList(rawText);
    const results = [];
    let idx = 0;

    for (const track of tracks) {
      const hasMashupSep = /\s*(?:×|\+|\/)\s*|\s+x\s+/i.test(track);
      const wholeCands = rankCandidates(track, librarySongs);
      const wholeBest = wholeCands[0] || null;
      const rawExact = wholeBest && wholeBest.song.title.toLowerCase().trim() === track.toLowerCase().trim();

      if (hasMashupSep && !rawExact) {
        const parts = track.split(/\s*(?:×|\+|\/)\s*|\s+x\s+/i).map(p => p.trim()).filter(p => p.length >= 2);
        if (parts.length > 1) {
          for (const part of parts) {
            const cands = rankCandidates(part, librarySongs);
            const top = cands[0] || null;
            const tier = top && top.score >= 0.85 ? 'high' : (top && top.score >= 0.56 ? 'similar' : 'none');
            results.push({ index: idx++, query: part, fromMashup: track, best: tier !== 'none' ? top : null, candidates: cands, tier });
          }
          continue;
        }
      }

      const tier = wholeBest && wholeBest.score >= 0.85 ? 'high' : (wholeBest && wholeBest.score >= 0.56 ? 'similar' : 'none');
      results.push({ index: idx++, query: track, fromMashup: '', best: tier !== 'none' ? wholeBest : null, candidates: wholeCands, tier });
    }
    return results;
  }

  async function extractRawFileText(file) {
    if (!file) throw new Error('No file selected.');
    const name = file.name || '';
    const ext = (name.match(/\.([^.]+)$/) || ['', ''])[1].toLowerCase();
    const mime = (file.type || '').toLowerCase();

    if (ext === 'pdf' || mime === 'application/pdf') {
      if (typeof rootScope.pdfjsLib === 'undefined') {
        throw new Error('PDF reader is still loading. Try again in a moment.');
      }
      const pdfjs = rootScope.pdfjsLib;
      if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }
      const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      const lines = [];
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const vp = page.getViewport({ scale: 1 });
        const tc = await page.getTextContent({ includeMarkedContent: false });
        const items = tc.items.map(it => {
          const tr = it.transform || [1, 0, 0, 1, 0, 0];
          return { str: it.str, x: tr[4], y: tr[5], width: it.width, height: Math.hypot(tr[2], tr[3]) || it.height || 11 };
        });
        for (const r of groupItemsIntoRows(items, vp.height)) {
          if (r.text) lines.push(r.text);
        }
      }
      return lines.join('\n');
    }
    if (ext === 'docx' || mime.includes('wordprocessingml')) {
      const xml = await extractZipEntryText(await file.arrayBuffer(), 'word/document.xml');
      const text = xml
        .replace(/<w:br[^>]*\/>/gi, '\n')
        .replace(/<w:tab[^>]*\/>/gi, '\t')
        .replace(/<\/w:p>/gi, '\n')
        .replace(/<[^>]+>/g, '');
      return decodeXmlEntities(text);
    }
    return await file.text();
  }

  const api = {
    isChordToken,
    isRepeatToken,
    normalizeRepeat,
    isBarOrRepeatToken,
    isChordLine,
    isSectionHeader,
    cleanSectionName,
    enforceChordSpacing,
    parseBracketLine,
    parseEmbeddedInlineLine,
    parseHtmlToChordText,
    parseChordSheetText,
    parsePdfPages,
    parsePdfFile,
    parseUploadedFile,
    normalizeTrackText,
    normalizeTrackPhonetic,
    scoreSongMatch,
    parseBulkTrackList,
    matchTracksToLibrary,
    extractRawFileText,
    computeStats
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (rootScope) {
    rootScope.DotWavImporter = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
