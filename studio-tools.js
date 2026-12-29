/* ═══════════════════════════════════════════════════════
   DotWav Studio Tools v2 — Metronome · Tuner · Violin Engine
   Default .wav clicks · Clear Western & Indian Tala counts
   Silky 60fps Mic Tuner (#/b & Highlighted Sustain Pads)
   Realistic Violin Formants + FluidR3_GM + 4-String Tanpura
   ═══════════════════════════════════════════════════════ */
(() => {
  'use strict';

  const METRO_SOUND_KEY = 'dotwav-metro-sound';
  const VIOLIN_TONE_KEY = 'dotwav-violin-tone';
  const SHARP_NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const FLAT_NOTES  = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
  const FLUID_BASE  = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/';

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
    }[c]));
  }

  function midiToFreq(midi, a4 = 440) {
    return a4 * Math.pow(2, (midi - 69) / 12);
  }

  // ═══════════════════════════════════════════════════════
  // 1. SHARED WEB AUDIO ENGINE + REVERB + DEFAULT .WAVS
  // ═══════════════════════════════════════════════════════
  let audioCtx = null;
  let wavBuffers = { up: null, reg: null };
  let wavLoadPromise = null;
  let noiseBuffer = null;
  let hallReverb = null;
  let metroMaster = null;

  function ensureAudioCtx() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    if (!noiseBuffer && audioCtx) {
      const len = Math.floor(audioCtx.sampleRate * 0.25);
      noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    return audioCtx;
  }

  async function ensureAudioCtxReady() {
    const ctx = ensureAudioCtx();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      try { await ctx.resume(); } catch (_) {}
    }
    return ctx;
  }

  function getMetroMaster(ctx) {
    if (!metroMaster) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -8;
      comp.knee.value = 10;
      comp.ratio.value = 4;
      comp.attack.value = 0.002;
      comp.release.value = 0.08;
      comp.connect(ctx.destination);
      metroMaster = comp;
    }
    return metroMaster;
  }

  function getHallReverb(ctx) {
    if (hallReverb) return hallReverb;
    const len = Math.floor(ctx.sampleRate * 1.9);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = buf;
    const wet = ctx.createGain();
    wet.gain.value = 0.26;
    conv.connect(wet).connect(ctx.destination);
    hallReverb = conv;
    return conv;
  }

  async function loadDefaultWavs() {
    if (wavLoadPromise) return wavLoadPromise;
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    wavLoadPromise = (async () => {
      const loadOne = async (url) => {
        try {
          const resp = await fetch(url);
          if (!resp.ok) return null;
          const arr = await resp.arrayBuffer();
          return await ctx.decodeAudioData(arr);
        } catch (_) {
          return null;
        }
      };
      const [up, reg] = await Promise.all([
        loadOne('./MetronomeUp.wav'),
        loadOne('./Metronome.wav')
      ]);
      if (up) wavBuffers.up = up;
      if (reg) wavBuffers.reg = reg;
    })();
    return wavLoadPromise;
  }

  const METRO_SOUNDS = [
    { id: 'studio',    label: 'Studio Click (Default)' },
    { id: 'woodblock', label: 'Woodblock' },
    { id: 'rimshot',   label: 'Rimshot / Snare' },
    { id: 'hihat',     label: 'Hi-Hat Tick' },
    { id: 'digital',   label: 'Digital Beep' },
    { id: 'tabla',     label: 'Tabla Bols' }
  ];

  function getSavedMetroSound() {
    try {
      const v = localStorage.getItem(METRO_SOUND_KEY);
      if (METRO_SOUNDS.some(s => s.id === v)) return v;
    } catch (_) {}
    return 'studio';
  }

  function scheduleClickAt(ctx, time, level, soundId, volume = 0.9) {
    // level: 3 = strong bar 1, 2 = group accent, 1 = normal beat, 0.5 = subdivision (8th/triplet/16th), 0 = mute
    if (level <= 0 || !ctx) return;
    const vol = Math.max(0.05, Math.min(1.5, volume));
    const master = getMetroMaster(ctx);
    const gainVal = vol * (
      level >= 3 ? 0.96 :
      level >= 2 ? 0.84 :
      level >= 1 ? 0.74 : 0.82
    );

    const sound = soundId || getSavedMetroSound();

    if (sound === 'studio' && (wavBuffers.up || wavBuffers.reg)) {
      const buf = level >= 2 ? (wavBuffers.up || wavBuffers.reg) : (wavBuffers.reg || wavBuffers.up);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = level >= 3 ? 1.05 : (level >= 2 ? 0.90 : (level >= 1 ? 1.0 : 1.22));
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainVal, time);
      src.connect(g).connect(master);
      src.start(time);
      return;
    }

    if (sound === 'woodblock') {
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = level >= 3 ? 1050 : (level >= 2 ? 840 : (level >= 1 ? 660 : 1420));
      osc.frequency.setValueAtTime(baseFreq * 1.18, time);
      osc.frequency.exponentialRampToValueAtTime(baseFreq, time + 0.018);
      filt.type = 'bandpass';
      filt.frequency.value = baseFreq;
      filt.Q.value = 3.8;
      g.gain.setValueAtTime(0.001, time);
      g.gain.linearRampToValueAtTime(gainVal * 0.95, time + 0.002);
      g.gain.exponentialRampToValueAtTime(0.001, time + (level < 1 ? 0.042 : 0.068));
      osc.connect(filt).connect(g).connect(master);
      osc.start(time);
      osc.stop(time + 0.08);
      return;
    }

    if (sound === 'rimshot') {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(level >= 3 ? 460 : (level >= 2 ? 380 : (level >= 1 ? 310 : 540)), time);
      osc.frequency.exponentialRampToValueAtTime(140, time + 0.025);
      og.gain.setValueAtTime(gainVal * 0.78, time);
      og.gain.exponentialRampToValueAtTime(0.001, time + 0.042);
      osc.connect(og).connect(master);
      osc.start(time);
      osc.stop(time + 0.05);
      if (noiseBuffer) {
        const ns = ctx.createBufferSource();
        ns.buffer = noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = level < 1 ? 4200 : (level >= 2 ? 2200 : 3000);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(gainVal * 0.52, time);
        ng.gain.exponentialRampToValueAtTime(0.001, time + 0.032);
        ns.connect(hp).connect(ng).connect(master);
        ns.start(time);
        ns.stop(time + 0.04);
      }
      return;
    }

    if (sound === 'hihat' && noiseBuffer) {
      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'highpass';
      bp.frequency.value = level >= 3 ? 4800 : (level >= 2 ? 6200 : (level >= 1 ? 7600 : 9400));
      const g = ctx.createGain();
      const dur = level >= 3 ? 0.085 : (level >= 2 ? 0.062 : (level >= 1 ? 0.042 : 0.028));
      g.gain.setValueAtTime(gainVal * 0.62, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + dur);
      ns.connect(bp).connect(g).connect(master);
      ns.start(time);
      ns.stop(time + dur + 0.01);
      return;
    }

    if (sound === 'tabla') {
      const isDha = level >= 3;
      const isTin = level >= 2 && level < 3;
      const isSub = level < 1;
      if (isDha) {
        const bass = ctx.createOscillator();
        const bg = ctx.createGain();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(132, time);
        bass.frequency.exponentialRampToValueAtTime(88, time + 0.16);
        bg.gain.setValueAtTime(0.001, time);
        bg.gain.linearRampToValueAtTime(gainVal * 0.85, time + 0.005);
        bg.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
        bass.connect(bg).connect(master);
        bass.start(time);
        bass.stop(time + 0.27);
      }
      const day = ctx.createOscillator();
      const dg = ctx.createGain();
      day.type = isSub ? 'triangle' : 'sine';
      const dFreq = isDha ? 310 : (isTin ? 390 : (isSub ? 520 : 340));
      day.frequency.setValueAtTime(dFreq * 1.07, time);
      day.frequency.exponentialRampToValueAtTime(dFreq, time + 0.022);
      const decay = isTin ? 0.19 : (isSub ? 0.042 : 0.13);
      dg.gain.setValueAtTime(0.001, time);
      dg.gain.linearRampToValueAtTime(gainVal * (isSub ? 0.56 : 0.72), time + 0.003);
      dg.gain.exponentialRampToValueAtTime(0.001, time + decay);
      day.connect(dg).connect(master);
      day.start(time);
      day.stop(time + decay + 0.02);
      if (noiseBuffer && !isSub) {
        const ns = ctx.createBufferSource();
        ns.buffer = noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = isTin ? 2700 : 1900;
        bp.Q.value = 1.6;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(gainVal * 0.28, time);
        ng.gain.exponentialRampToValueAtTime(0.001, time + 0.028);
        ns.connect(bp).connect(ng).connect(master);
        ns.start(time);
        ns.stop(time + 0.035);
      }
      return;
    }

    // Digital quartz beep
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = level >= 3 ? 'square' : (level >= 2 ? 'triangle' : 'sine');
    osc.frequency.setValueAtTime(
      level >= 3 ? 1320 : (level >= 2 ? 1020 : (level >= 1 ? 760 : 1760)),
      time
    );
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(gainVal * (level >= 3 ? 0.28 : 0.48), time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.001, time + (level < 1 ? 0.035 : 0.055));
    osc.connect(g).connect(master);
    osc.start(time);
    osc.stop(time + 0.065);
  }

  async function playMetronomeClick(level = 1, soundOverride = null, volume = 0.9) {
    const ctx = await ensureAudioCtxReady();
    if (!ctx) return;
    const snd = soundOverride || getSavedMetroSound();
    if (snd === 'studio' && !wavBuffers.up) await loadDefaultWavs();
    scheduleClickAt(ctx, ctx.currentTime + 0.012, level, snd, volume);
  }

  // ═══════════════════════════════════════════════════════
  // 2. FULL-PAGE WESTERN & INDIAN TALA METRONOME HUB
  // ═══════════════════════════════════════════════════════
  const WESTERN_METERS = [
    { id: '2/2',  beats: 2,  denom: 2, groupings: ['2'] },
    { id: '3/2',  beats: 3,  denom: 2, groupings: ['3'] },
    { id: '2/4',  beats: 2,  denom: 4, groupings: ['2'] },
    { id: '3/4',  beats: 3,  denom: 4, groupings: ['3'] },
    { id: '4/4',  beats: 4,  denom: 4, groupings: ['4', '2+2'] },
    { id: '5/4',  beats: 5,  denom: 4, groupings: ['3+2', '2+3'] },
    { id: '6/4',  beats: 6,  denom: 4, groupings: ['3+3', '2+2+2'] },
    { id: '5/8',  beats: 5,  denom: 8, groupings: ['3+2', '2+3'] },
    { id: '6/8',  beats: 6,  denom: 8, groupings: ['3+3'] },
    { id: '7/8',  beats: 7,  denom: 8, groupings: ['3+4', '4+3', '2+2+3', '3+2+2'] },
    { id: '9/8',  beats: 9,  denom: 8, groupings: ['3+3+3', '2+2+2+3'] },
    { id: '11/8', beats: 11, denom: 8, groupings: ['3+3+3+2', '4+4+3'] },
    { id: '12/8', beats: 12, denom: 8, groupings: ['3+3+3+3', '4+4+4'] },
    { id: '7/16', beats: 7,  denom: 16, groupings: ['3+4', '4+3', '2+2+3'] },
    { id: '9/16', beats: 9,  denom: 16, groupings: ['3+3+3', '2+2+2+3'] },
    { id: '15/16', beats: 15, denom: 16, groupings: ['4+4+4+3', '3+3+3+3+3'] }
  ];

  const INDIAN_TALAS = [
    { id: 'adi',      name: 'Adi Tala',          beats: 8,  grouping: '4+2+2',       desc: 'Chatusra Triputa · Laghu-Drutam-Drutam', markers: { 0: 'Sam', 4: 'Taali', 6: 'Taali' } },
    { id: 'misra',    name: 'Misra Chapu',       beats: 7,  grouping: '3+4',         desc: 'Count: 1-2-3, 1-2-3-4',                  markers: { 0: 'Sam', 3: 'Accent' } },
    { id: 'khanda',   name: 'Khanda Chapu',      beats: 5,  grouping: '2+3',         desc: 'Count: 1-2, 1-2-3',                      markers: { 0: 'Sam', 2: 'Accent' } },
    { id: 'rupaka',   name: 'Rupaka',            beats: 3,  grouping: '1+2',         desc: '3-beat Carnatic cycle',                  markers: { 0: 'Sam', 1: 'Taali' } },
    { id: 'dadra',    name: 'Tisra Eka / Dadra', beats: 6,  grouping: '3+3',         desc: 'Count: 1-2-3, 1-2-3',                    markers: { 0: 'Sam', 3: 'Khali' } },
    { id: 'roopak_h', name: 'Roopak (Hind.)',    beats: 7,  grouping: '3+2+2',       desc: 'Starts on Khali · Taali on 4 & 6',       markers: { 0: 'Khali', 3: 'Taali', 5: 'Taali' } },
    { id: 'keherwa',  name: 'Keherwa',           beats: 8,  grouping: '4+4',         desc: 'Classic folk / film 8-beat groove',      markers: { 0: 'Sam', 4: 'Khali' } },
    { id: 'jhaptal',  name: 'Jhaptal',           beats: 10, grouping: '2+3+2+3',     desc: 'Dhi Na · Dhi Dhi Na',                    markers: { 0: 'Sam', 2: 'Taali', 5: 'Khali', 7: 'Taali' } },
    { id: 'ektaal',   name: 'Ektaal',            beats: 12, grouping: '2+2+2+2+2+2', desc: '12-beat Hindustani cycle',               markers: { 0: 'Sam', 2: 'Khali', 4: 'Taali', 6: 'Khali', 8: 'Taali', 10: 'Taali' } },
    { id: 'teentaal', name: 'Teentaal',          beats: 16, grouping: '4+4+4+4',     desc: '16-beat classic Hindustani cycle',       markers: { 0: 'Sam', 4: 'Taali', 8: 'Khali', 12: 'Taali' } }
  ];

  const SUBDIVISIONS = [
    { id: 'quarter',   name: 'Quarter',    sub: '1 per beat',       count: 1 },
    { id: 'eighth',    name: '8th Notes',  sub: '2 per beat · 1 &', count: 2 },
    { id: 'triplet',   name: 'Triplets',   sub: '3 per beat',       count: 3 },
    { id: 'sixteenth', name: '16th Notes', sub: '4 per beat · 1 e & a', count: 4 },
    { id: 'swing',     name: 'Swing',      sub: '2:1 triplet feel', count: 2 }
  ];

  const metroState = {
    mode: 'western',
    bpm: 104,
    meterId: '4/4',
    beats: 4,
    denom: 4,
    groupingStr: '4',
    customDenom: false,
    talaId: 'misra',
    subdivision: 'quarter',
    sound: getSavedMetroSound(),
    volume: 0.9,
    accents: [],
    markers: {},
    running: false,
    barCount: 0
  };

  function parseGrouping(str, totalBeats) {
    const nums = String(str || '').split(/[^0-9]+/).map(n => parseInt(n, 10)).filter(n => n > 0 && n <= 32);
    if (!nums.length) return [totalBeats];
    const sum = nums.reduce((a, b) => a + b, 0);
    if (sum === totalBeats) return nums;
    if (sum > totalBeats) {
      const trimmed = [];
      let acc = 0;
      for (const n of nums) {
        if (acc + n <= totalBeats) { trimmed.push(n); acc += n; }
        else { trimmed.push(totalBeats - acc); acc = totalBeats; break; }
      }
      return trimmed.filter(Boolean);
    }
    return [...nums, totalBeats - sum];
  }

  function buildBeatMetadata() {
    const groups = parseGrouping(metroState.groupingStr, metroState.beats);
    const accents = new Array(metroState.beats).fill(1);
    const localLabels = [];
    let pos = 0;
    groups.forEach((gLen, gi) => {
      for (let j = 0; j < gLen; j++) {
        localLabels.push({ num: j + 1, groupIdx: gi, isGroupStart: j === 0, groupLen: gLen });
        if (pos === 0) accents[pos] = 3;
        else if (j === 0) accents[pos] = 2;
        else accents[pos] = 1;
        pos++;
      }
    });
    return { groups, accents, localLabels };
  }

  function syncAccentsFromGrouping() {
    metroState.accents = buildBeatMetadata().accents;
  }
  syncAccentsFromGrouping();

  function describeWesternMeter(beats, denom, groups) {
    const noteWord = ({ 1: 'whole-note', 2: 'half-note', 4: 'quarter-note', 8: 'eighth-note', 16: '16th-note', 32: '32nd-note' })[denom] || `1/${denom}-note`;
    const countStr = groups.map(g => Array.from({ length: g }, (_, i) => i + 1).join('-')).join('  |  ');
    if (beats === 4 && denom === 4 && groups.length === 1) return `4 quarter-note beats per bar · Common Time (Count: 1-2-3-4)`;
    if (beats === 3 && denom === 4) return `3 quarter-note beats per bar · Waltz Feel (Count: 1-2-3)`;
    if (beats === 6 && denom === 8 && groups.length === 2) return `6 eighth-note beats · 2 big dotted-quarter pulses (Count: ${countStr})`;
    if (groups.length === 1) return `${beats} ${noteWord} beats per bar · Normal count: ${beats <= 12 ? Array.from({ length: beats }, (_, i) => i + 1).join('–') : `1 → ${beats}`} (accent on beat 1)`;
    return `${beats} ${noteWord} beats per bar · Grouped ${groups.join(' + ')} (Count: ${countStr})`;
  }

  function getTempoLabel(bpm) {
    if (bpm < 60) return 'Largo';
    if (bpm < 76) return 'Adagio';
    if (bpm < 108) return 'Andante';
    if (bpm < 120) return 'Moderato';
    if (bpm < 156) return 'Allegro';
    if (bpm < 176) return 'Vivace';
    return 'Presto';
  }

  let metroSchedulerTimer = null;
  let metroNextNoteTime = 0;
  let metroStepIdx = 0;
  let metroRootEl = null;
  let tapTimes = [];

  function getSubdivCount() {
    return (SUBDIVISIONS.find(s => s.id === metroState.subdivision) || SUBDIVISIONS[0]).count;
  }

  function getStepDurationSec(subIdx) {
    const beatSec = 60.0 / Math.max(20, Math.min(300, metroState.bpm));
    if (metroState.subdivision === 'swing') {
      return subIdx % 2 === 0 ? beatSec * (2 / 3) : beatSec * (1 / 3);
    }
    return beatSec / getSubdivCount();
  }

  function highlightBeatSub(beatIdx, subIdx, barCount) {
    if (!metroRootEl) return;
    metroRootEl.querySelectorAll('.metro-beat-pad').forEach(p => {
      const idx = parseInt(p.dataset.bidx, 10);
      const isAct = idx === beatIdx;
      p.classList.toggle('is-playing', isAct);
      p.querySelectorAll('.mbp-sub-pip').forEach((pip, s) => {
        pip.classList.toggle('lit', isAct && s === subIdx);
      });
    });
    const bc = metroRootEl.querySelector('#metro-bar-readout');
    if (bc) bc.textContent = `Bar ${barCount} · Beat ${beatIdx + 1}/${metroState.beats}`;
    if (subIdx === 0) {
      const pulse = metroRootEl.querySelector('#metro-pulse-ring');
      if (pulse) {
        pulse.classList.remove('pop', 'pop-strong');
        void pulse.offsetWidth;
        pulse.classList.add((metroState.accents[beatIdx] || 1) >= 3 ? 'pop-strong' : 'pop');
      }
    }
  }

  function metroScheduler() {
    const ctx = ensureAudioCtx();
    if (!ctx || !metroState.running) return;
    const scheduleAhead = 0.11;
    while (metroNextNoteTime < ctx.currentTime + scheduleAhead) {
      const subs = getSubdivCount();
      const beatIdx = Math.floor(metroStepIdx / subs) % metroState.beats;
      const subIdx = metroStepIdx % subs;
      const isDownSub = subIdx === 0;
      const level = isDownSub ? (metroState.accents[beatIdx] ?? 1) : 0.5;
      const playAt = metroNextNoteTime;

      if (level > 0) {
        scheduleClickAt(ctx, playAt, level, metroState.sound, metroState.volume);
      }
      if (isDownSub && beatIdx === 0) metroState.barCount += 1;
      const barSnap = metroState.barCount;
      const delayMs = Math.max(0, (playAt - ctx.currentTime) * 1000);
      setTimeout(() => {
        if (metroState.running) highlightBeatSub(beatIdx, subIdx, barSnap);
      }, delayMs);

      metroNextNoteTime += getStepDurationSec(subIdx);
      metroStepIdx = (metroStepIdx + 1) % (metroState.beats * subs);
    }
  }

  async function startStudioMetronome() {
    metroState.running = true;
    updateMetroPlayBtn();
    const ctx = await ensureAudioCtxReady();
    if (!ctx || !metroState.running) return;
    if (metroState.sound === 'studio' && !wavBuffers.up) {
      await loadDefaultWavs();
      if (!metroState.running) return;
    }
    metroStepIdx = 0;
    metroState.barCount = 0;
    metroNextNoteTime = ctx.currentTime + 0.05;
    if (metroSchedulerTimer) clearInterval(metroSchedulerTimer);
    metroSchedulerTimer = setInterval(metroScheduler, 22);
    metroScheduler();
  }

  function stopStudioMetronome() {
    metroState.running = false;
    if (metroSchedulerTimer) { clearInterval(metroSchedulerTimer); metroSchedulerTimer = null; }
    if (metroRootEl) {
      metroRootEl.querySelectorAll('.metro-beat-pad.is-playing').forEach(p => p.classList.remove('is-playing'));
      metroRootEl.querySelectorAll('.mbp-sub-pip.lit').forEach(p => p.classList.remove('lit'));
      const bc = metroRootEl.querySelector('#metro-bar-readout');
      if (bc) bc.textContent = 'Ready';
    }
    updateMetroPlayBtn();
  }

  function updateMetroPlayBtn() {
    if (!metroRootEl) return;
    const btn = metroRootEl.querySelector('#metro-play-toggle');
    if (!btn) return;
    btn.classList.toggle('is-running', metroState.running);
    btn.innerHTML = metroState.running
      ? `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg><span>Stop</span>`
      : `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg><span>Start</span>`;
  }

  function nudgeMetronomeBpm(delta) {
    metroState.bpm = Math.max(20, Math.min(300, Math.round(metroState.bpm + delta)));
    if (!metroRootEl) return;
    const inp = metroRootEl.querySelector('#metro-bpm-input');
    const sl = metroRootEl.querySelector('#metro-bpm-slider');
    const tn = metroRootEl.querySelector('#metro-tempo-name');
    if (inp) inp.value = metroState.bpm;
    if (sl) sl.value = metroState.bpm;
    if (tn) tn.textContent = getTempoLabel(metroState.bpm);
  }

  function renderBeatPadsHtml() {
    const meta = buildBeatMetadata();
    const subs = getSubdivCount();
    const groupsHtml = [];
    let pos = 0;
    meta.groups.forEach((gLen, gi) => {
      const pads = [];
      for (let j = 0; j < gLen; j++) {
        const idx = pos;
        const acc = metroState.accents[idx] ?? 1;
        const lbl = meta.localLabels[idx];
        const marker = metroState.mode === 'indian' ? (metroState.markers[idx] || '') : (idx === 0 ? 'Bar 1' : (j === 0 && gi > 0 ? 'Accent' : ''));
        const subPips = subs > 1
          ? `<span class="mbp-sub-row">${Array.from({ length: subs }, () => '<i class="mbp-sub-pip"></i>').join('')}</span>`
          : '';
        pads.push(`
          <button type="button" class="metro-beat-pad level-${acc}" data-bidx="${idx}" title="Click to change accent">
            <span class="mbp-marker">${escHtml(marker)}</span>
            <strong class="mbp-num">${lbl.num}</strong>
            ${subPips}
            <span class="mbp-dots">
              <i class="${acc >= 1 ? 'on' : ''}"></i>
              <i class="${acc >= 2 ? 'on' : ''}"></i>
              <i class="${acc >= 3 ? 'on' : ''}"></i>
            </span>
          </button>`);
        pos++;
      }
      groupsHtml.push(`<div class="metro-beat-group" style="flex:${gLen}">${pads.join('')}</div>`);
    });
    const patternText = meta.groups.map(g => Array.from({ length: g }, (_, i) => i + 1).join(' ')).join('  |  ');
    return `
      <div class="metro-count-banner">
        <span class="metro-count-label">${metroState.mode === 'indian' ? 'Tala Count' : 'Count Along'}</span>
        <span class="metro-count-pattern">${escHtml(patternText)}</span>
      </div>
      <div class="metro-beats-row ${metroState.beats > 10 ? 'is-many-beats' : ''}">${groupsHtml.join('<div class="metro-group-sep" aria-hidden="true"></div>')}</div>
    `;
  }

  function subdivHint() {
    const s = SUBDIVISIONS.find(x => x.id === metroState.subdivision) || SUBDIVISIONS[0];
    const extra = {
      quarter: 'Only the main beat clicks.',
      eighth: 'Main beat + 1 soft click between beats ("1 &").',
      triplet: 'Main beat + 2 soft clicks ("1 trip let").',
      sixteenth: 'Main beat + 3 soft clicks ("1 e & a").',
      swing: 'Long-short swing feel (2:1).'
    }[s.id];
    return `${s.name}: ${s.count} click${s.count > 1 ? 's' : ''} per beat. ${extra}`;
  }

  async function previewSubdivision() {
    const ctx = await ensureAudioCtxReady();
    if (!ctx) return;
    if (metroState.sound === 'studio' && !wavBuffers.up) await loadDefaultWavs();
    const subs = getSubdivCount();
    let t = ctx.currentTime + 0.03;
    for (let i = 0; i < subs; i++) {
      scheduleClickAt(ctx, t, i === 0 ? 3 : 0.5, metroState.sound, metroState.volume);
      t += getStepDurationSec(i);
    }
  }

  function subdivIcon(id) {
    const head = (cx, cy) => `<ellipse cx="${cx}" cy="${cy}" rx="3.6" ry="2.8" transform="rotate(-20 ${cx} ${cy})"/>`;
    const icons = {
      quarter: `${head(9, 18)}<rect x="11.6" y="4" width="1.8" height="14"/>`,
      eighth: `${head(6, 18)}${head(16, 16)}<rect x="8.6" y="5" width="1.6" height="13"/><rect x="18.6" y="3" width="1.6" height="13"/><polygon points="8.6,5 20.2,3 20.2,6 8.6,8"/>`,
      triplet: `${head(5, 19)}${head(12, 19)}${head(19, 19)}<rect x="7.4" y="9" width="1.5" height="10"/><rect x="14.4" y="9" width="1.5" height="10"/><rect x="21.4" y="9" width="1.5" height="10"/><polygon points="7.4,9 22.9,9 22.9,11 7.4,11"/><text x="15" y="6.5" font-size="6" font-weight="800" text-anchor="middle">3</text>`,
      sixteenth: `${head(6, 19)}${head(16, 17)}<rect x="8.6" y="5" width="1.6" height="14"/><rect x="18.6" y="3" width="1.6" height="14"/><polygon points="8.6,5 20.2,3 20.2,5.4 8.6,7.4"/><polygon points="8.6,9 20.2,7 20.2,9.4 8.6,11.4"/>`,
      swing: `${head(6, 18)}${head(18, 18)}<rect x="8.6" y="6" width="1.6" height="12"/><rect x="20.6" y="10" width="1.6" height="8"/><polygon points="8.6,6 22.2,10 22.2,12 8.6,8"/>`
    };
    return `<svg width="26" height="24" viewBox="0 0 26 24" fill="currentColor" aria-hidden="true">${icons[id] || icons.quarter}</svg>`;
  }

  function mountMetronomeHub(containerEl) {
    if (!containerEl) return;
    metroRootEl = containerEl;
    loadDefaultWavs();

    const stdDenoms = [2, 4, 8, 16, 32];
    const isCustomDenom = metroState.customDenom || !stdDenoms.includes(metroState.denom);
    const meta = buildBeatMetadata();
    const activeMeter = WESTERN_METERS.find(m => m.id === metroState.meterId);
    const groupPresets = metroState.mode === 'western' && activeMeter ? activeMeter.groupings : [];
    const soundOpts = METRO_SOUNDS.map(s => `<option value="${s.id}" ${metroState.sound === s.id ? 'selected' : ''}>${escHtml(s.label)}</option>`).join('');
    const talaInfo = INDIAN_TALAS.find(t => t.id === metroState.talaId);
    const normalStr = String(metroState.beats);
    const chipList = [normalStr, ...((metroState.mode === 'western' && activeMeter) ? activeMeter.groupings : (metroState.mode === 'indian' && talaInfo ? [talaInfo.grouping] : []))]
      .filter((g, i, a) => a.indexOf(g) === i);
    const groupChipsHtml = metroState.beats > 1
      ? `<div class="metro-group-chips">${chipList.map(g => `<button type="button" class="btn-chip ${g === normalStr ? 'metro-normal-chip' : ''} ${metroState.groupingStr === g ? 'active' : ''}" data-group="${g}">${g === normalStr ? `Normal 1\u2013${metroState.beats}` : g}</button>`).join('')}</div><p class="metro-field-hint">Normal counts 1 \u2192 ${metroState.beats} with the accent on beat 1. A grouping like <strong>3+4</strong> restarts the count (1-2-3 | 1-2-3-4) with an accent on each group.</p>`
      : '';

    const meterGrid = metroState.mode === 'western'
      ? `
        <div class="metro-presets-grid">
          ${WESTERN_METERS.filter(m => !['2/2', '3/2', '7/16', '9/16', '15/16'].includes(m.id) || metroState.meterId === m.id).map(m => `<button type="button" class="metro-preset-btn ${metroState.meterId === m.id ? 'active' : ''}" data-meter="${m.id}">${m.id}</button>`).join('')}
        </div>
        <div class="metro-explain-box">${escHtml(describeWesternMeter(metroState.beats, metroState.denom, meta.groups))}</div>
        <details class="metro-custom-details" ${(metroState.meterId === 'custom' || isCustomDenom || ['2/2', '3/2', '7/16', '9/16', '15/16'].includes(metroState.meterId)) ? 'open' : ''}>
          <summary>Custom meter · any beats, any note value (/2 /4 /8 /16…)</summary>
        <div class="metro-custom-row">
          <div class="metro-mini-field">
            <label for="metro-custom-beats">Beats per bar</label>
            <input type="number" id="metro-custom-beats" min="1" max="32" value="${metroState.beats}">
          </div>
          <div class="metro-mini-field">
            <label for="metro-custom-denom">Note value</label>
            <div class="metro-denom-wrap">
              <select id="metro-custom-denom">
                ${[[2, 'Half'], [4, 'Quarter'], [8, '8th'], [16, '16th'], [32, '32nd']].map(([d, n]) => `<option value="${d}" ${!isCustomDenom && metroState.denom === d ? 'selected' : ''}>/${d} (${n})</option>`).join('')}
                <option value="custom" ${isCustomDenom ? 'selected' : ''}>Custom...</option>
              </select>
              ${isCustomDenom ? `<input type="number" id="metro-custom-denom-num" min="1" max="64" value="${metroState.denom}" aria-label="Custom note value">` : ''}
            </div>
          </div>
          <div class="metro-mini-field flex-grow">
            <label for="metro-grouping-input">Count Pattern \u00b7 use + to group, e.g. 3+4</label>
            <input type="text" id="metro-grouping-input" value="${escHtml(metroState.groupingStr)}" placeholder="3+4">
          </div>
        </div>
        </details>
        ${groupChipsHtml}
      `
      : `
        <div class="metro-tala-grid">
          ${INDIAN_TALAS.map(t => `
            <button type="button" class="metro-tala-card ${metroState.talaId === t.id ? 'active' : ''}" data-tala="${t.id}">
              <div class="mtc-top"><strong>${escHtml(t.name)}</strong><span>${t.beats} · ${t.grouping}</span></div>
              <span class="mtc-desc">${escHtml(t.desc)}</span>
            </button>`).join('')}
        </div>
        ${talaInfo ? `<div class="metro-custom-row"><div class="metro-mini-field flex-grow"><label for="metro-grouping-input">Custom Grouping</label><input type="text" id="metro-grouping-input" value="${escHtml(metroState.groupingStr)}" placeholder="3+4"></div></div>${groupChipsHtml}` : ''}
      `;

    containerEl.innerHTML = `
      <div class="metro-shell">
        <div class="hub-top-row">
          <div class="hub-subtabs">
            <button type="button" class="hub-subtab ${metroState.mode === 'western' ? 'active' : ''}" data-mmode="western"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>Western Meters</button>
            <button type="button" class="hub-subtab ${metroState.mode === 'indian' ? 'active' : ''}" data-mmode="indian"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="14" rx="7" ry="6"/><path d="M5 14h14M12 8V4"/></svg>Indian Tala / Layam</button>
          </div>
          <div class="metro-sound-wrap">
            <label for="metro-sound-select">Click Sound</label>
            <select id="metro-sound-select" class="select-ctrl compact">${soundOpts}</select>
            <button type="button" class="btn btn-secondary btn-sm" id="metro-preview-sound"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg> Test</button>
          </div>
        </div>

        <div class="metro-stage-grid">
          <!-- Hero Tempo Card with Manual Arrows & Editable BPM -->
          <div class="metro-hero-card">
            <div class="metro-pulse-ring" id="metro-pulse-ring">
              <div class="metro-bpm-stepper">
                <button type="button" class="metro-arrow-btn" data-delta="-1" aria-label="Decrease BPM">&#9660;</button>
                <input type="number" id="metro-bpm-input" class="metro-bpm-input" min="20" max="300" value="${metroState.bpm}" aria-label="BPM">
                <button type="button" class="metro-arrow-btn" data-delta="1" aria-label="Increase BPM">&#9650;</button>
              </div>
              <span class="metro-bpm-sub">BPM · <em id="metro-tempo-name">${getTempoLabel(metroState.bpm)}</em></span>
              <span class="metro-bar-readout" id="metro-bar-readout">${metroState.running ? 'Playing...' : 'Ready'}</span>
            </div>

            <div class="metro-bpm-btns">
              <button type="button" class="metro-nudge-btn" data-delta="-5">&minus;5</button>
              <button type="button" class="metro-nudge-btn" data-delta="-1">&minus;1</button>
              <button type="button" class="metro-nudge-btn" data-delta="1">+1</button>
              <button type="button" class="metro-nudge-btn" data-delta="5">+5</button>
            </div>

            <input type="range" id="metro-bpm-slider" class="metro-slider" min="20" max="300" value="${metroState.bpm}">

            <div class="metro-hero-actions">
              <button type="button" class="btn metro-start-btn ${metroState.running ? 'is-running' : ''}" id="metro-play-toggle">
                ${metroState.running
                  ? `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg><span>Stop</span>`
                  : `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg><span>Start</span>`}
              </button>
              <button type="button" class="btn btn-secondary metro-tap-btn" id="metro-tap-btn"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V5a2 2 0 0 1 4 0v6"/><path d="M13 10a2 2 0 0 1 4 0v3a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-3l-2-4a2 2 0 0 1 3-2l2 2"/></svg> Tap Tempo</button>
            </div>

            <div class="metro-vol-row">
              <span>Volume</span>
              <input type="range" id="metro-vol-slider" min="0.1" max="1.3" step="0.05" value="${metroState.volume}">
              <span id="metro-vol-lbl">${Math.round(metroState.volume * 100)}%</span>
            </div>
          </div>

          <!-- Meter, Grouping & Clear Subdivision Cards -->
          <div class="metro-meter-card">
            <div class="metro-card-head">
              <h3>${metroState.mode === 'indian' ? 'Tala Cycle' : 'Time Signature'}</h3>
              <span class="metro-meter-badge">${metroState.mode === 'indian' ? escHtml(talaInfo?.name || '') : `${metroState.beats}/${metroState.denom}`}</span>
            </div>

            ${meterGrid}

            <div class="metro-subdiv-section">
              <span class="metro-subdiv-label">Clicks per beat</span>
              <p class="metro-field-hint metro-subdiv-hint">${escHtml(subdivHint())}</p>
              <div class="metro-subdiv-cards">
                ${SUBDIVISIONS.map(s => `
                  <button type="button" class="metro-subdiv-card ${metroState.subdivision === s.id ? 'active' : ''}" data-subdiv="${s.id}">
                    <span class="msc-icon">${subdivIcon(s.id)}</span>
                    <strong>${s.name}</strong>
                    <span>${s.sub}</span>
                  </button>`).join('')}
              </div>
            </div>
          </div>
        </div>

        <!-- Full-Width Interactive Beat Pads -->
        <div class="metro-pads-card">
          <div class="metro-pads-wrap" id="metro-pads-wrap">${renderBeatPadsHtml()}</div>
          <p class="hub-hint">Tap any beat pad to cycle accent (Strong &rarr; Accent &rarr; Soft &rarr; Mute). Use <kbd>Space</kbd> to start/stop and <kbd>&uarr;</kbd>/<kbd>&darr;</kbd> arrows to adjust speed.</p>
        </div>
      </div>
    `;

    const bindPads = () => {
      containerEl.querySelectorAll('.metro-beat-pad').forEach(pad => {
        pad.addEventListener('click', () => {
          const idx = parseInt(pad.dataset.bidx, 10);
          const cur = metroState.accents[idx] ?? 1;
          metroState.accents[idx] = cur === 3 ? 2 : (cur === 2 ? 1 : (cur === 1 ? 0 : 3));
          containerEl.querySelector('#metro-pads-wrap').innerHTML = renderBeatPadsHtml();
          bindPads();
        });
      });
    };
    bindPads();

    containerEl.querySelectorAll('[data-mmode]').forEach(b => b.addEventListener('click', () => {
      metroState.mode = b.dataset.mmode;
      metroStepIdx = 0;
      if (metroState.mode === 'indian') {
        const t = INDIAN_TALAS.find(x => x.id === metroState.talaId) || INDIAN_TALAS[1];
        metroState.beats = t.beats; metroState.denom = 8; metroState.groupingStr = t.grouping; metroState.markers = { ...t.markers };
      } else {
        const m = WESTERN_METERS.find(x => x.id === metroState.meterId) || WESTERN_METERS[2];
        metroState.beats = m.beats; metroState.denom = m.denom; metroState.groupingStr = m.groupings[0]; metroState.markers = {};
      }
      syncAccentsFromGrouping();
      mountMetronomeHub(containerEl);
    }));

    containerEl.querySelectorAll('[data-meter]').forEach(b => b.addEventListener('click', () => {
      const m = WESTERN_METERS.find(x => x.id === b.dataset.meter);
      if (!m) return;
      metroState.meterId = m.id; metroState.beats = m.beats; metroState.denom = m.denom; metroState.customDenom = false;
      metroState.groupingStr = m.groupings[0]; metroState.markers = {}; metroStepIdx = 0;
      syncAccentsFromGrouping();
      mountMetronomeHub(containerEl);
    }));

    containerEl.querySelectorAll('[data-group]').forEach(b => b.addEventListener('click', () => {
      metroState.groupingStr = b.dataset.group; metroStepIdx = 0;
      syncAccentsFromGrouping();
      mountMetronomeHub(containerEl);
    }));

    containerEl.querySelectorAll('[data-tala]').forEach(b => b.addEventListener('click', () => {
      const t = INDIAN_TALAS.find(x => x.id === b.dataset.tala);
      if (!t) return;
      metroState.talaId = t.id; metroState.beats = t.beats; metroState.denom = 8;
      metroState.groupingStr = t.grouping; metroState.markers = { ...t.markers }; metroStepIdx = 0;
      syncAccentsFromGrouping();
      mountMetronomeHub(containerEl);
    }));

    containerEl.querySelector('#metro-custom-beats')?.addEventListener('change', e => {
      metroState.beats = Math.max(1, Math.min(32, parseInt(e.target.value, 10) || 4));
      metroState.meterId = 'custom'; metroState.groupingStr = String(metroState.beats);
      metroState.markers = {}; metroStepIdx = 0;
      syncAccentsFromGrouping();
      mountMetronomeHub(containerEl);
    });

    containerEl.querySelector('#metro-custom-denom')?.addEventListener('change', e => {
      if (e.target.value === 'custom') metroState.customDenom = true;
      else { metroState.customDenom = false; metroState.denom = parseInt(e.target.value, 10) || 4; }
      mountMetronomeHub(containerEl);
    });

    containerEl.querySelector('#metro-custom-denom-num')?.addEventListener('change', e => {
      metroState.denom = Math.max(1, Math.min(64, parseInt(e.target.value, 10) || 4));
      mountMetronomeHub(containerEl);
    });

    containerEl.querySelector('#metro-grouping-input')?.addEventListener('change', e => {
      metroState.groupingStr = parseGrouping(e.target.value, metroState.beats).join('+');
      metroStepIdx = 0;
      syncAccentsFromGrouping();
      mountMetronomeHub(containerEl);
    });

    containerEl.querySelectorAll('[data-subdiv]').forEach(b => b.addEventListener('click', () => {
      metroState.subdivision = b.dataset.subdiv;
      metroStepIdx = 0;
      mountMetronomeHub(containerEl);
      if (!metroState.running) previewSubdivision();
    }));

    containerEl.querySelector('#metro-sound-select')?.addEventListener('change', e => {
      metroState.sound = e.target.value;
      try { localStorage.setItem(METRO_SOUND_KEY, metroState.sound); } catch (_) {}
      if (!metroState.running) {
        playMetronomeClick(3, metroState.sound, metroState.volume);
        setTimeout(() => playMetronomeClick(1, metroState.sound, metroState.volume), 240);
      }
    });

    containerEl.querySelector('#metro-preview-sound')?.addEventListener('click', () => {
      playMetronomeClick(3, metroState.sound, metroState.volume);
      setTimeout(() => playMetronomeClick(1, metroState.sound, metroState.volume), 240);
      setTimeout(() => playMetronomeClick(0.5, metroState.sound, metroState.volume), 360);
    });

    containerEl.querySelectorAll('[data-delta]').forEach(b => b.addEventListener('click', () => {
      nudgeMetronomeBpm(parseInt(b.dataset.delta, 10));
    }));

    containerEl.querySelector('#metro-bpm-input')?.addEventListener('change', e => {
      const target = parseInt(e.target.value, 10);
      if (!isNaN(target)) nudgeMetronomeBpm(target - metroState.bpm);
    });
    containerEl.querySelector('#metro-bpm-slider')?.addEventListener('input', e => {
      nudgeMetronomeBpm(parseInt(e.target.value, 10) - metroState.bpm);
    });

    containerEl.querySelector('#metro-vol-slider')?.addEventListener('input', e => {
      metroState.volume = parseFloat(e.target.value);
      const lbl = containerEl.querySelector('#metro-vol-lbl');
      if (lbl) lbl.textContent = Math.round(metroState.volume * 100) + '%';
    });

    containerEl.querySelector('#metro-play-toggle')?.addEventListener('click', () => {
      if (metroState.running) stopStudioMetronome();
      else startStudioMetronome();
    });

    containerEl.querySelector('#metro-tap-btn')?.addEventListener('click', () => {
      const now = performance.now();
      if (tapTimes.length && now - tapTimes[tapTimes.length - 1] > 2400) tapTimes = [];
      tapTimes.push(now);
      if (tapTimes.length > 6) tapTimes.shift();
      playMetronomeClick(1, metroState.sound, metroState.volume * 0.75);
      if (tapTimes.length >= 2) {
        let total = 0;
        for (let i = 1; i < tapTimes.length; i++) total += tapTimes[i] - tapTimes[i - 1];
        nudgeMetronomeBpm(60000 / (total / (tapTimes.length - 1)) - metroState.bpm);
      }
    });
  }

  // ═══════════════════════════════════════════════════════
  // 3. REALISTIC VIOLIN TONE ENGINE & 4-STRING TANPURA LOOP
  // ═══════════════════════════════════════════════════════
  const VIOLIN_TONES = [
    { id: 'concert_violin',  label: 'Concert Violin' },
    { id: 'carnatic_violin', label: 'Carnatic Solo Violin' },
    { id: 'electric_violin', label: 'Electric Violin' },
    { id: 'chamber_strings', label: 'Chamber Strings' },
    { id: 'tanpura_drone',   label: 'Tanpura / Shruti' }
  ];

  let violinSamplers = {};
  let violinSamplerReady = {};
  let violinSamplerPromises = {};
  let violinToneMaster = null;

  function getViolinToneMaster() {
    if (violinToneMaster || typeof window.Tone === 'undefined') return violinToneMaster;
    try {
      violinToneMaster = new window.Tone.Limiter(-2).toDestination();
    } catch (_) {}
    return violinToneMaster;
  }

  function ensureViolinSampler(mode) {
    if (typeof window.Tone === 'undefined') return null;
    const folder = mode === 'chamber_strings' ? 'string_ensemble_1-mp3' : (mode === 'tanpura_drone' ? null : 'violin-mp3');
    if (!folder) return null;
    if (violinSamplers[mode]) return violinSamplers[mode];
    try {
      const Tone = window.Tone;
      const master = getViolinToneMaster();
      const rev = new Tone.Reverb({ decay: mode === 'chamber_strings' ? 3.4 : 2.1, wet: mode === 'electric_violin' ? 0.16 : 0.28 });
      if (master) rev.connect(master); else rev.toDestination();
      violinSamplerPromises[mode] = new Promise(resolve => {
        let settled = false;
        const done = () => { if (!settled) { settled = true; resolve(violinSamplerReady[mode]); } };
        const timer = setTimeout(done, 2200);
        try {
          violinSamplers[mode] = new Tone.Sampler({
            urls: { 'G3': 'G3.mp3', 'C4': 'C4.mp3', 'E4': 'E4.mp3', 'A4': 'A4.mp3', 'D5': 'D5.mp3', 'G5': 'G5.mp3' },
            release: mode === 'chamber_strings' ? 0.9 : 0.35,
            baseUrl: `${FLUID_BASE}${folder}/`,
            onload: () => {
              violinSamplerReady[mode] = true;
              clearTimeout(timer);
              done();
            }
          }).connect(rev);
          violinSamplers[mode].volume.value = mode === 'electric_violin' ? -1 : -1.5;
        } catch (_) {
          clearTimeout(timer);
          done();
        }
      });
    } catch (_) {}
    return violinSamplers[mode] || null;
  }

  async function waitForViolinSampler(toneOverride = null) {
    const tone = toneOverride || getViolinTone();
    if (tone === 'carnatic_violin' || tone === 'tanpura_drone') return true;
    if (typeof window.Tone === 'undefined') return false;
    if (violinSamplerReady[tone] && violinSamplers[tone]) return true;
    ensureViolinSampler(tone);
    if (violinSamplerPromises[tone]) {
      try { await violinSamplerPromises[tone]; } catch (_) {}
    }
    return !!violinSamplerReady[tone];
  }

  function getViolinTone() {
    try {
      const v = localStorage.getItem(VIOLIN_TONE_KEY);
      if (VIOLIN_TONES.some(t => t.id === v)) return v;
    } catch (_) {}
    return 'concert_violin';
  }

  function setViolinTone(id) {
    if (!VIOLIN_TONES.some(t => t.id === id)) return;
    try { localStorage.setItem(VIOLIN_TONE_KEY, id); } catch (_) {}
    if (id !== 'tanpura_drone') ensureViolinSampler(id);
  }

  function playTanpuraPluck(ctx, midi, when, duration = 3.2, a4 = 440, gainPeak = 0.22) {
    const freq = midiToFreq(midi, a4);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.001, when);
    out.gain.linearRampToValueAtTime(gainPeak, when + 0.045);
    out.gain.exponentialRampToValueAtTime(0.001, when + duration);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(3600, freq * 8), when);
    lp.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 2.2), when + duration);
    lp.Q.value = 1.6;
    lp.connect(out);
    out.connect(ctx.destination);
    out.connect(getHallReverb(ctx));

    // Jawari buzzing harmonic series
    const harmonics = [[1, 0.55], [2, 0.28], [3, 0.18], [4, 0.09]];
    harmonics.forEach(([mul, amp]) => {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = mul === 1 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq * mul, when);
      og.gain.value = amp;
      osc.connect(og).connect(lp);
      osc.start(when);
      osc.stop(when + duration + 0.08);
    });
  }

  async function playViolinNote(midi, duration = 0.72, toneOverride = null, a4 = 440) {
    const ctx = await ensureAudioCtxReady();
    if (!ctx) return;
    const tone = toneOverride || getViolinTone();

    if (tone === 'tanpura_drone') {
      playTanpuraPluck(ctx, midi, ctx.currentTime + 0.005, Math.max(1.8, duration + 1.4), a4, 0.22);
      return;
    }

    // Wait for real FluidR3_GM violin/strings sample so note 1 never jumps from synth to sampler
    if (tone !== 'carnatic_violin' && typeof window.Tone !== 'undefined') {
      try { await window.Tone.start(); } catch (_) {}
      await waitForViolinSampler(tone);
      if (violinSamplerReady[tone] && violinSamplers[tone]) {
        try {
          const note = window.Tone.Frequency(midi, 'midi').toNote();
          violinSamplers[tone].triggerAttackRelease(note, Math.max(0.35, duration));
          return;
        } catch (_) {}
      }
    }

    // Upgraded 3-formant bowed string physical synthesis (calibrated to sampler loudness)
    const now = ctx.currentTime + 0.005;
    const freq = midiToFreq(midi, a4);
    const master = ctx.createGain();
    master.connect(getMetroMaster(ctx));
    const revSend = ctx.createGain();
    revSend.gain.value = 0.55;
    master.connect(revSend);
    revSend.connect(getHallReverb(ctx));

    // Parallel violin wooden body formant resonators
    const formants = tone === 'carnatic_violin'
      ? [[320, 2.2, 0.45], [1400, 3.0, 0.35], [2950, 2.6, 0.42]]
      : (tone === 'electric_violin'
        ? [[600, 1.4, 0.5], [2400, 1.8, 0.48], [4200, 1.4, 0.32]]
        : [[280, 2.4, 0.55], [460, 2.8, 0.45], [2450, 2.0, 0.28]]);

    const bus = ctx.createGain();
    formants.forEach(([ff, fq, fg]) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = ff;
      bp.Q.value = fq;
      const bg = ctx.createGain();
      bg.gain.value = fg;
      bus.connect(bp).connect(bg).connect(master);
    });
    // Direct warmth blend
    const directLp = ctx.createBiquadFilter();
    directLp.type = 'lowpass';
    directLp.frequency.value = tone === 'electric_violin' ? 4600 : (tone === 'chamber_strings' ? 1900 : 2800);
    const dg = ctx.createGain();
    dg.gain.value = 0.42;
    bus.connect(directLp).connect(dg).connect(master);

    const attack = tone === 'chamber_strings' ? 0.18 : (tone === 'electric_violin' ? 0.04 : 0.075);
    const release = tone === 'chamber_strings' ? 0.45 : 0.22;
    const peak = tone === 'chamber_strings' ? 0.135 : 0.175;

    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(peak, now + attack);
    master.gain.setValueAtTime(peak * 0.88, now + Math.max(attack, duration - 0.05));
    master.gain.exponentialRampToValueAtTime(0.001, now + duration + release);

    // Subtle expressive vibrato that blooms after bow attack
    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    vib.frequency.value = tone === 'carnatic_violin' ? 5.9 : 5.3;
    vibG.gain.setValueAtTime(0, now);
    vibG.gain.linearRampToValueAtTime(tone === 'electric_violin' ? freq * 0.0025 : freq * 0.0068, now + 0.18);
    vib.connect(vibG);
    vib.start(now);
    vib.stop(now + duration + release + 0.06);

    const detunes = tone === 'chamber_strings' ? [-11, -3, 3, 11] : (tone === 'concert_violin' ? [-2, 2] : [0]);
    detunes.forEach(dt => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      if (tone === 'carnatic_violin') {
        // Gentle singing Carnatic scoop into pitch
        osc.frequency.setValueAtTime(freq * 0.975, now);
        osc.frequency.exponentialRampToValueAtTime(freq, now + 0.065);
      } else {
        osc.frequency.setValueAtTime(freq, now);
      }
      osc.detune.value = dt;
      vibG.connect(osc.frequency);
      osc.connect(bus);
      osc.start(now);
      osc.stop(now + duration + release + 0.06);
    });

    // Rosined bow attack noise transient
    if (noiseBuffer && tone !== 'chamber_strings') {
      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3200;
      bp.Q.value = 2.0;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.06, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      ns.connect(bp).connect(ng).connect(master);
      ns.start(now);
      ns.stop(now + 0.1);
    }
  }

  let droneNodes = null;
  let tanpuraTimer = null;

  function stopViolinDrone() {
    if (tanpuraTimer) { clearInterval(tanpuraTimer); tanpuraTimer = null; }
    if (!droneNodes) return;
    try {
      const ctx = ensureAudioCtx();
      const t = ctx ? ctx.currentTime : 0;
      droneNodes.gain.gain.cancelScheduledValues(t);
      droneNodes.gain.gain.setTargetAtTime(0.0001, t, 0.08);
      droneNodes.oscs.forEach(o => { try { o.stop(t + 0.3); } catch (_) {} });
    } catch (_) {}
    droneNodes = null;
  }

  let sustainedNoteNode = null;

  function stopSustainedViolinNote() {
    if (!sustainedNoteNode) return;
    try {
      const ctx = ensureAudioCtx();
      const t = ctx ? ctx.currentTime : 0;
      sustainedNoteNode.gain.gain.cancelScheduledValues(t);
      sustainedNoteNode.gain.gain.setTargetAtTime(0.0001, t, 0.05);
      sustainedNoteNode.oscs.forEach(o => { try { o.stop(t + 0.22); } catch (_) {} });
    } catch (_) {}
    sustainedNoteNode = null;
  }

  async function startSustainedViolinNote(midi, toneOverride = null, a4 = 440) {
    stopSustainedViolinNote();
    const ctx = await ensureAudioCtxReady();
    if (!ctx) return;
    const tone = toneOverride || getViolinTone();
    const freq = midiToFreq(midi, a4);
    const now = ctx.currentTime;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.19, now + 0.09);
    gain.connect(getMetroMaster(ctx));
    const revSend = ctx.createGain();
    revSend.gain.value = 0.55;
    gain.connect(revSend);
    revSend.connect(getHallReverb(ctx));

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = tone === 'electric_violin' ? 3200 : (tone === 'carnatic_violin' ? 2400 : 1950);
    lp.Q.value = 1.2;
    lp.connect(gain);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = tone === 'carnatic_violin' ? 1400 : 480;
    bp.Q.value = 2.1;
    const bpGain = ctx.createGain();
    bpGain.gain.value = 0.35;
    bp.connect(bpGain).connect(gain);

    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    vib.frequency.value = tone === 'carnatic_violin' ? 5.8 : 5.2;
    vibG.gain.setValueAtTime(0, now);
    vibG.gain.linearRampToValueAtTime(tone === 'electric_violin' ? freq * 0.002 : freq * 0.006, now + 0.15);
    vib.connect(vibG);
    vib.start(now);

    const oscs = [vib];
    [['sawtooth', 0.42, 0], ['triangle', 0.58, 0]].forEach(([type, amp, detune]) => {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.value = detune;
      og.gain.value = amp;
      vibG.connect(osc.frequency);
      osc.connect(og);
      og.connect(lp);
      og.connect(bp);
      osc.start(now);
      oscs.push(osc);
    });

    sustainedNoteNode = { gain, oscs };
  }

  async function startViolinDrone(rootMidi = 60, withPa = true, a4 = 440) {
    stopViolinDrone();
    const ctx = await ensureAudioCtxReady();
    if (!ctx) return;
    const tone = getViolinTone();

    if (tone === 'tanpura_drone') {
      // Cyclical 4-string plucked Indian Tanpura: Pa -> Sa -> Sa -> low Sa (raised slightly if below C3 for clarity)
      const base = rootMidi < 55 ? rootMidi + 12 : rootMidi;
      const seq = withPa
        ? [base - 5, base, base, base - 12]
        : [base, base, base + 12, base];
      let step = 0;
      const pluck = () => {
        playTanpuraPluck(ctx, seq[step % seq.length], ctx.currentTime + 0.01, 3.4, a4, 0.25);
        step++;
      };
      pluck();
      tanpuraTimer = setInterval(pluck, 1250);
      droneNodes = { gain: { gain: { cancelScheduledValues() {}, setTargetAtTime() {} } }, oscs: [] };
      return;
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(withPa ? 0.24 : 0.28, ctx.currentTime + 0.22);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = withPa ? 140 : 180;
    hp.Q.value = 0.7;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = withPa
      ? (tone === 'electric_violin' ? 3200 : 2600)
      : (tone === 'electric_violin' ? 4000 : 3600);
    filter.Q.value = tone === 'carnatic_violin' ? 1.8 : 1.0;

    const presence = ctx.createBiquadFilter();
    presence.type = 'bandpass';
    presence.frequency.value = 1200;
    presence.Q.value = 1.2;
    const presGain = ctx.createGain();
    presGain.gain.value = withPa ? 0.22 : 0.34;

    hp.connect(filter);
    filter.connect(gain);
    hp.connect(presence);
    presence.connect(presGain).connect(gain);

    gain.connect(getMetroMaster(ctx));
    const revSend = ctx.createGain();
    revSend.gain.value = withPa ? 0.42 : 0.28;
    gain.connect(revSend);
    revSend.connect(getHallReverb(ctx));

    const oscs = [];
    if (!withPa) {
      // Bright, real-world-audible scale tonic reference (fundamental + upper presence octave, zero muddy sub-bass)
      const layers = [
        [rootMidi, 'triangle', 0.55],
        [rootMidi, 'sawtooth', 0.35],
        [rootMidi + 12, 'triangle', 0.22]
      ];
      layers.forEach(([m, type, amp]) => {
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = type;
        osc.frequency.value = midiToFreq(m, a4);
        og.gain.value = amp;
        osc.connect(og).connect(hp);
        osc.start();
        oscs.push(osc);
      });
    } else {
      const base = rootMidi < 55 ? rootMidi + 12 : rootMidi;
      const pitches = base < 60 ? [base, base + 7, base + 12] : [base, base + 7];
      pitches.forEach((m, idx) => {
        const detunes = tone === 'chamber_strings' ? [-5, 5] : [0];
        detunes.forEach(dt => {
          const osc = ctx.createOscillator();
          const og = ctx.createGain();
          osc.type = tone === 'electric_violin' ? 'sawtooth' : (idx === 0 ? 'triangle' : 'sawtooth');
          osc.frequency.value = midiToFreq(m, a4);
          osc.detune.value = dt;
          og.gain.value = (idx === 0 ? 0.42 : 0.24) / detunes.length;
          osc.connect(og).connect(hp);
          osc.start();
          oscs.push(osc);
        });
      });
    }
    droneNodes = { gain, oscs };
  }

  function isViolinDroneActive() {
    return !!droneNodes;
  }

  // ═══════════════════════════════════════════════════════
  // 4. SILKY 60FPS FULL-PAGE CHROMATIC & SUSTAIN TUNER
  // ═══════════════════════════════════════════════════════
  const GUITAR_TUNINGS = {
    standard:  { label: 'Standard (E-A-D-G-B-E)',  midi: [40, 45, 50, 55, 59, 64] },
    drop_d:    { label: 'Drop D (D-A-D-G-B-E)',    midi: [38, 45, 50, 55, 59, 64] },
    eb:        { label: 'Half-Step Down (Eb)',     midi: [39, 44, 49, 54, 58, 63] },
    d_std:     { label: 'Whole-Step Down (D)',     midi: [38, 43, 48, 53, 57, 62] },
    drop_cs:   { label: 'Drop C# (C#-G#-C#-F#)',   midi: [37, 44, 49, 54, 58, 63] },
    drop_c:    { label: 'Drop C (C-G-C-F-A-D)',    midi: [36, 43, 48, 53, 57, 62] },
    dadgad:    { label: 'DADGAD',                  midi: [38, 45, 50, 55, 57, 62] },
    open_g:    { label: 'Open G (D-G-D-G-B-D)',    midi: [38, 43, 50, 55, 59, 62] },
    open_d:    { label: 'Open D (D-A-D-F#-A-D)',   midi: [38, 45, 50, 54, 57, 62] }
  };

  const tunerState = {
    a4: 440,
    guitarPreset: 'standard',
    guitarShift: 0, // -4 to +4 semitones (#/b shift)
    violinMode: 'western', // 'western' | 'carnatic'
    violinSaPc: 0, // 0..11 (all 12 shruti keys including #/b!)
    pianoOctave: 4,
    useFlats: false,
    activePadKey: '',
    activePadMidi: -1,
    micRunning: false
  };

  let micStream = null;
  let micAnalyser = null;
  let micRaf = null;
  let activeTunerContainer = null;
  let activeTunerInstrument = 'guitar';
  let refLoopTimer = null;
  let refOscNodes = null;
  let smoothedCents = 0;
  let lastSignalAt = 0;

  function formatMidiName(midi, useFlats) {
    const names = useFlats ? FLAT_NOTES : SHARP_NOTES;
    return names[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
  }

  function getViolinTargetStrings() {
    if (tunerState.violinMode === 'western') {
      return [['G3', 55], ['D4', 62], ['A4', 69], ['E5', 76]];
    }
    const base = 48 + tunerState.violinSaPc; // C3..B3 lower Sa
    const sa = base <= 51 ? base + 12 : base;
    const midis = [sa - 12, sa - 5, sa, sa + 7];
    return midis.map((m, i) => [formatMidiName(m, tunerState.useFlats), m, i % 2 === 0 ? 'Sa' : 'Pa']);
  }

  function getGuitarTargetStrings() {
    const preset = GUITAR_TUNINGS[tunerState.guitarPreset] || GUITAR_TUNINGS.standard;
    return preset.midi.map(m => {
      const shifted = m + tunerState.guitarShift;
      return [formatMidiName(shifted, tunerState.useFlats || tunerState.guitarShift < 0), shifted];
    });
  }

  function stopRefTone() {
    if (refLoopTimer) { clearInterval(refLoopTimer); refLoopTimer = null; }
    if (refOscNodes) {
      try {
        const ctx = ensureAudioCtx();
        const t = ctx ? ctx.currentTime : 0;
        refOscNodes.gain.gain.cancelScheduledValues(t);
        refOscNodes.gain.gain.setTargetAtTime(0.0001, t, 0.05);
        refOscNodes.oscs.forEach(o => { try { o.stop(t + 0.18); } catch (_) {} });
      } catch (_) {}
      refOscNodes = null;
    }
    tunerState.activePadKey = '';
    tunerState.activePadMidi = -1;
    if (activeTunerContainer) {
      activeTunerContainer.querySelectorAll('.pt-pad.active').forEach(b => b.classList.remove('active'));
      const stopBtn = activeTunerContainer.querySelector('#pt-stop-tone');
      if (stopBtn) stopBtn.classList.add('hidden');
    }
  }

  function startSustainedRef(midi, instrument) {
    stopRefTone();
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    tunerState.activePadMidi = midi;

    if (instrument === 'violin') {
      const trigger = () => playViolinNote(midi, 1.5, null, tunerState.a4);
      trigger();
      refLoopTimer = setInterval(trigger, getViolinTone() === 'tanpura_drone' ? 1900 : 1350);
      return;
    }

    if (instrument === 'guitar' && window.DotWavTheory) {
      const trigger = () => window.DotWavTheory.playGuitarNote(midi, 0, 2.2);
      trigger();
      refLoopTimer = setInterval(trigger, 1750);
      return;
    }

    if (instrument === 'piano' && window.DotWavTheory) {
      const trigger = () => window.DotWavTheory.playPianoNote(midi, 1.9);
      trigger();
      refLoopTimer = setInterval(trigger, 1650);
      return;
    }

    // Fallback sustained pure tone
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = midiToFreq(midi, tunerState.a4);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    refOscNodes = { gain, oscs: [osc] };
  }

  // Fast NSDF autocorrelation pitch detection (fftSize=2048 -> silky 60fps!)
  function detectPitchNSDF(buf, sampleRate) {
    const N = buf.length;
    let sumSq = 0;
    for (let i = 0; i < N; i++) sumSq += buf[i] * buf[i];
    const rms = Math.sqrt(sumSq / N);
    if (rms < 0.004) return { freq: -1, rms };

    const minLag = Math.max(8, Math.floor(sampleRate / 1800));
    const maxLag = Math.min(N - 64, Math.floor(sampleRate / 62));
    let bestLag = -1;
    let bestCorr = 0;

    for (let lag = minLag; lag <= maxLag; lag++) {
      let num = 0, den = 0;
      const limit = N - lag;
      // Stride 2 cuts CPU in half with virtually zero accuracy loss
      for (let i = 0; i < limit; i += 2) {
        const a = buf[i];
        const b = buf[i + lag];
        num += a * b;
        den += a * a + b * b;
      }
      const nsdf = den > 0 ? (2 * num) / den : 0;
      if (nsdf > bestCorr) {
        bestCorr = nsdf;
        bestLag = lag;
      }
    }

    if (bestCorr < 0.58 || bestLag <= 0) return { freq: -1, rms };
    const freq = sampleRate / bestLag;
    return { freq: (freq >= 60 && freq <= 1850) ? freq : -1, rms };
  }

  function stopMicTuner() {
    tunerState.micRunning = false;
    if (micRaf) { cancelAnimationFrame(micRaf); micRaf = null; }
    if (micStream) {
      micStream.getTracks().forEach(t => t.stop());
      micStream = null;
    }
    micAnalyser = null;
    if (activeTunerContainer) {
      const btn = activeTunerContainer.querySelector('#pt-mic-toggle');
      if (btn) { btn.classList.remove('active'); btn.textContent = 'Start Mic Tuner'; }
      const st = activeTunerContainer.querySelector('#pt-status-pill');
      if (st) { st.textContent = 'Mic Off'; st.className = 'pt-status-pill idle'; }
      const lvl = activeTunerContainer.querySelector('#pt-level-fill');
      if (lvl) lvl.style.width = '0%';
    }
  }

  function stopAllTuners() {
    stopMicTuner();
    stopRefTone();
  }

  async function startMicTuner(containerEl) {
    stopMicTuner();
    const errEl = containerEl.querySelector('#pt-mic-error');
    if (errEl) { errEl.classList.add('hidden'); errEl.textContent = ''; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (errEl) {
        errEl.textContent = 'Live mic tuning is not available in this browser.';
        errEl.classList.remove('hidden');
      }
      return;
    }
    try {
      const ctx = ensureAudioCtx();
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      });
      const src = ctx.createMediaStreamSource(micStream);
      micAnalyser = ctx.createAnalyser();
      micAnalyser.fftSize = 2048;
      src.connect(micAnalyser);
      tunerState.micRunning = true;
      lastSignalAt = performance.now();

      const btn = containerEl.querySelector('#pt-mic-toggle');
      if (btn) { btn.classList.add('active'); btn.textContent = 'Stop Mic'; }
      const buf = new Float32Array(micAnalyser.fftSize);
      const noteEl = containerEl.querySelector('#pt-note-readout');
      const hzEl = containerEl.querySelector('#pt-hz-readout');
      const centsEl = containerEl.querySelector('#pt-cents-readout');
      const needleEl = containerEl.querySelector('#pt-needle');
      const statusEl = containerEl.querySelector('#pt-status-pill');
      const guideEl = containerEl.querySelector('#pt-guide-readout');
      const gaugeEl = containerEl.querySelector('#pt-gauge');
      const lvlEl = containerEl.querySelector('#pt-level-fill');

      const tick = () => {
        if (!tunerState.micRunning || !micAnalyser) return;
        micAnalyser.getFloatTimeDomainData(buf);
        const { freq, rms } = detectPitchNSDF(buf, ctx.sampleRate);
        const levelPct = Math.min(100, Math.round(rms * 650));
        if (lvlEl) lvlEl.style.width = levelPct + '%';

        const now = performance.now();
        if (freq > 0) {
          lastSignalAt = now;
          const midiFloat = 69 + 12 * Math.log2(freq / tunerState.a4);
          const midiRound = Math.round(midiFloat);
          const rawCents = (midiFloat - midiRound) * 100;
          smoothedCents = smoothedCents * 0.65 + rawCents * 0.35;
          const cents = Math.round(smoothedCents);
          const clamped = Math.max(-50, Math.min(50, cents));
          const inTune = Math.abs(cents) <= 5;
          const nLabel = formatMidiName(midiRound, tunerState.useFlats);

          if (noteEl) noteEl.textContent = nLabel;
          if (hzEl) hzEl.textContent = `${freq.toFixed(1)} Hz`;
          if (centsEl) centsEl.textContent = `${cents > 0 ? '+' : ''}${cents}¢`;
          if (needleEl) needleEl.style.left = `${50 + (clamped / 50) * 46}%`;
          if (gaugeEl) gaugeEl.classList.toggle('in-tune', inTune);
          if (statusEl) {
            statusEl.textContent = inTune ? 'IN TUNE' : (cents < 0 ? 'FLAT' : 'SHARP');
            statusEl.className = 'pt-status-pill ' + (inTune ? 'tune' : 'off');
          }
          if (guideEl) {
            guideEl.textContent = inTune ? 'Perfect pitch!' : (cents < 0 ? 'Tune UP ↑' : 'Tune DOWN ↓');
            guideEl.className = 'pt-guide ' + (inTune ? 'tune' : 'off');
          }
        } else if (now - lastSignalAt > 650) {
          if (statusEl) { statusEl.textContent = 'Listening...'; statusEl.className = 'pt-status-pill listening'; }
          if (guideEl) { guideEl.textContent = 'Play a note near your mic'; guideEl.className = 'pt-guide'; }
          if (gaugeEl) gaugeEl.classList.remove('in-tune');
          if (needleEl) needleEl.style.left = '50%';
        }
        micRaf = requestAnimationFrame(tick);
      };
      tick();
    } catch (_) {
      if (errEl) {
        errEl.textContent = 'Microphone access was denied. You can still tap any reference button below to hear sustained pitches.';
        errEl.classList.remove('hidden');
      }
      stopMicTuner();
    }
  }

  function mountInstrumentTuner(containerEl, instrument = 'guitar') {
    if (!containerEl) return;
    if (activeTunerContainer !== containerEl || activeTunerInstrument !== instrument) {
      stopAllTuners();
    }
    activeTunerContainer = containerEl;
    activeTunerInstrument = instrument;

    const instTitle = instrument === 'violin' ? 'Violin' : (instrument === 'piano' ? 'Keys / Piano' : 'Guitar');
    let refSectionHtml = '';

    if (instrument === 'violin') {
      const strs = getViolinTargetStrings();
      const saList = (tunerState.useFlats ? FLAT_NOTES : SHARP_NOTES);
      const pads = strs.map(([lbl, midi, indianTag], i) => {
        const hz = midiToFreq(midi, tunerState.a4).toFixed(1);
        const key = `violin-${tunerState.violinMode}-${tunerState.violinSaPc}-${i}`;
        return `
          <button type="button" class="pt-pad ${tunerState.activePadKey === key ? 'active' : ''}" data-midi="${midi}" data-pkey="${key}">
            <span class="pt-pad-num">${indianTag ? `${indianTag} · ` : ''}String ${4 - i}</span>
            <strong class="pt-pad-note">${escHtml(lbl)}</strong>
            <span class="pt-pad-hz">${hz} Hz</span>
            <span class="pt-pad-wave" aria-hidden="true"><i></i><i></i><i></i></span>
          </button>`;
      }).join('');
      refSectionHtml = `
        <div class="pt-ref-head">
          <div class="pt-ref-group">
            <div class="seg-group">
              <button type="button" class="seg-btn ${tunerState.violinMode === 'western' ? 'active' : ''}" data-vmode="western">Western (G-D-A-E)</button>
              <button type="button" class="seg-btn ${tunerState.violinMode === 'carnatic' ? 'active' : ''}" data-vmode="carnatic">Carnatic (Sa-Pa-Sa-Pa)</button>
            </div>
            ${tunerState.violinMode === 'carnatic' ? `<select id="pt-violin-sa" class="select-ctrl compact">${saList.map((n, pc) => `<option value="${pc}" ${tunerState.violinSaPc === pc ? 'selected' : ''}>Shruti ${n}</option>`).join('')}</select>` : ''}
          </div>
          <div class="pt-ref-actions">
            <div class="seg-group">
              <button type="button" class="seg-btn ${!tunerState.useFlats ? 'active' : ''}" data-spell="sharp">#</button>
              <button type="button" class="seg-btn ${tunerState.useFlats ? 'active' : ''}" data-spell="flat">b</button>
            </div>
            <button type="button" class="btn btn-secondary btn-sm ${tunerState.activePadKey ? '' : 'hidden'}" id="pt-stop-tone">Stop</button>
          </div>
        </div>
        <div class="pt-pads-grid cols-4">${pads}</div>
      `;
    } else if (instrument === 'guitar') {
      const strs = getGuitarTargetStrings();
      const presetOpts = Object.entries(GUITAR_TUNINGS).map(([k, v]) => `<option value="${k}" ${k === tunerState.guitarPreset ? 'selected' : ''}>${escHtml(v.label)}</option>`).join('');
      const pads = strs.map(([lbl, midi], i) => {
        const hz = midiToFreq(midi, tunerState.a4).toFixed(1);
        const key = `guitar-${tunerState.guitarPreset}-${tunerState.guitarShift}-${i}`;
        return `
          <button type="button" class="pt-pad ${tunerState.activePadKey === key ? 'active' : ''}" data-midi="${midi}" data-pkey="${key}">
            <span class="pt-pad-num">String ${6 - i}</span>
            <strong class="pt-pad-note">${escHtml(lbl)}</strong>
            <span class="pt-pad-hz">${hz} Hz</span>
            <span class="pt-pad-wave" aria-hidden="true"><i></i><i></i><i></i></span>
          </button>`;
      }).join('');
      const shiftLbl = tunerState.guitarShift === 0 ? 'Standard' : (tunerState.guitarShift > 0 ? `+${tunerState.guitarShift}#` : `${tunerState.guitarShift}b`);
      refSectionHtml = `
        <div class="pt-ref-head">
          <div class="pt-ref-group">
            <label for="pt-preset-select">Tuning</label>
            <select id="pt-preset-select" class="select-ctrl compact">${presetOpts}</select>
            <div class="pt-shift-ctrl" title="Shift all strings flat (b) or sharp (#)">
              <button type="button" class="btn-chip" id="pt-shift-down">&minus;b</button>
              <span class="pt-shift-val">${shiftLbl}</span>
              <button type="button" class="btn-chip" id="pt-shift-up">+#</button>
            </div>
          </div>
          <div class="pt-ref-actions">
            <div class="seg-group">
              <button type="button" class="seg-btn ${!tunerState.useFlats ? 'active' : ''}" data-spell="sharp">#</button>
              <button type="button" class="seg-btn ${tunerState.useFlats ? 'active' : ''}" data-spell="flat">b</button>
            </div>
            <button type="button" class="btn btn-secondary btn-sm ${tunerState.activePadKey ? '' : 'hidden'}" id="pt-stop-tone">Stop</button>
          </div>
        </div>
        <div class="pt-pads-grid cols-6">${pads}</div>
      `;
    } else {
      const names = tunerState.useFlats ? FLAT_NOTES : SHARP_NOTES;
      const forks = [['A4', 69], ['C4', 60], ['A3', 57], ['E4', 64]];
      const forkBtns = forks.map(([lbl, m], i) => {
        const key = `piano-fork-${i}`;
        return `<button type="button" class="pt-pad pt-fork ${tunerState.activePadKey === key ? 'active' : ''}" data-midi="${m}" data-pkey="${key}"><span class="pt-pad-num">Reference</span><strong class="pt-pad-note">${lbl}</strong><span class="pt-pad-hz">${midiToFreq(m, tunerState.a4).toFixed(1)} Hz</span><span class="pt-pad-wave" aria-hidden="true"><i></i><i></i><i></i></span></button>`;
      }).join('');
      const base = (tunerState.pianoOctave + 1) * 12;
      const chromBtns = names.map((n, i) => {
        const m = base + i;
        const key = `piano-chr-${m}`;
        const isAcc = SHARP_NOTES[i].includes('#');
        return `<button type="button" class="pt-pad pt-chrom ${isAcc ? 'is-sharp' : ''} ${tunerState.activePadKey === key ? 'active' : ''}" data-midi="${m}" data-pkey="${key}"><strong class="pt-pad-note">${n}${tunerState.pianoOctave}</strong><span class="pt-pad-hz">${midiToFreq(m, tunerState.a4).toFixed(0)} Hz</span><span class="pt-pad-wave" aria-hidden="true"><i></i><i></i><i></i></span></button>`;
      }).join('');
      refSectionHtml = `
        <div class="pt-ref-head">
          <div class="pt-ref-group">
            <label for="pt-piano-oct">Octave</label>
            <select id="pt-piano-oct" class="select-ctrl compact">
              ${[2, 3, 4, 5, 6].map(o => `<option value="${o}" ${tunerState.pianoOctave === o ? 'selected' : ''}>Octave ${o}</option>`).join('')}
            </select>
          </div>
          <div class="pt-ref-actions">
            <div class="seg-group">
              <button type="button" class="seg-btn ${!tunerState.useFlats ? 'active' : ''}" data-spell="sharp">Sharps #</button>
              <button type="button" class="seg-btn ${tunerState.useFlats ? 'active' : ''}" data-spell="flat">Flats b</button>
            </div>
            <button type="button" class="btn btn-secondary btn-sm ${tunerState.activePadKey ? '' : 'hidden'}" id="pt-stop-tone">Stop</button>
          </div>
        </div>
        <div class="pt-pads-grid cols-4">${forkBtns}</div>
        <div class="pt-chrom-row">${chromBtns}</div>
      `;
    }

    containerEl.innerHTML = `
      <div class="pro-tuner-shell">
        <div class="pt-mic-card">
          <div class="pt-mic-top">
            <div>
              <span class="pt-eyebrow">${instTitle} Tuner</span>
              <span class="pt-status-pill ${tunerState.micRunning ? 'listening' : 'idle'}" id="pt-status-pill">${tunerState.micRunning ? 'Listening...' : 'Mic Off'}</span>
            </div>
            <button type="button" class="btn btn-primary btn-sm pt-mic-btn ${tunerState.micRunning ? 'active' : ''}" id="pt-mic-toggle">
              ${tunerState.micRunning ? 'Stop Mic' : 'Start Mic Tuner'}
            </button>
          </div>

          <div class="pt-readout-row">
            <div class="pt-note-big" id="pt-note-readout">--</div>
            <div class="pt-readout-meta">
              <span id="pt-hz-readout">0.0 Hz</span>
              <span id="pt-cents-readout">0¢</span>
              <span class="pt-guide" id="pt-guide-readout">${tunerState.micRunning ? 'Play a note near your mic' : 'Tap Start Mic Tuner or pick a reference note'}</span>
            </div>
          </div>

          <div class="pt-gauge" id="pt-gauge">
            <div class="pt-gauge-zone"></div>
            <div class="pt-gauge-center"></div>
            <div class="pt-needle" id="pt-needle" style="left:50%"></div>
            <div class="pt-gauge-ticks"><span>&minus;50¢ Flat</span><span>&minus;25</span><span>0¢ In Tune</span><span>+25</span><span>+50¢ Sharp</span></div>
          </div>

          <div class="pt-mic-meter-row">
            <span>Mic Signal</span>
            <div class="pt-level-bar"><div class="pt-level-fill" id="pt-level-fill" style="width:0%"></div></div>
            <div class="pt-cal-inline">
              <span>A4</span>
              <button type="button" class="btn-chip" id="pt-a4-down">&minus;</button>
              <strong id="pt-a4-val">${tunerState.a4} Hz</strong>
              <button type="button" class="btn-chip" id="pt-a4-up">+</button>
              ${[432, 440, 442].map(v => `<button type="button" class="btn-chip ${tunerState.a4 === v ? 'active' : ''}" data-a4="${v}">${v}</button>`).join('')}
            </div>
          </div>

          <div class="pt-mic-error hidden" id="pt-mic-error"></div>
        </div>

        <div class="pt-ref-card">
          ${refSectionHtml}
          <p class="hub-hint">Tap any note button to highlight and sustain that pitch. Tap again to stop.</p>
        </div>
      </div>
    `;

    containerEl.querySelector('#pt-mic-toggle')?.addEventListener('click', () => {
      if (tunerState.micRunning) stopMicTuner();
      else startMicTuner(containerEl);
    });

    const rerender = () => {
      const wasMic = tunerState.micRunning;
      mountInstrumentTuner(containerEl, instrument);
      if (wasMic) startMicTuner(containerEl);
    };

    const setA4 = (v) => { tunerState.a4 = Math.max(430, Math.min(450, v)); rerender(); };
    containerEl.querySelector('#pt-a4-down')?.addEventListener('click', () => setA4(tunerState.a4 - 1));
    containerEl.querySelector('#pt-a4-up')?.addEventListener('click', () => setA4(tunerState.a4 + 1));
    containerEl.querySelectorAll('[data-a4]').forEach(b => b.addEventListener('click', () => setA4(parseInt(b.dataset.a4, 10))));

    containerEl.querySelectorAll('[data-spell]').forEach(b => b.addEventListener('click', () => {
      tunerState.useFlats = b.dataset.spell === 'flat';
      rerender();
    }));

    containerEl.querySelectorAll('[data-vmode]').forEach(b => b.addEventListener('click', () => {
      tunerState.violinMode = b.dataset.vmode; stopRefTone(); rerender();
    }));
    containerEl.querySelector('#pt-violin-sa')?.addEventListener('change', e => {
      tunerState.violinSaPc = parseInt(e.target.value, 10) || 0; stopRefTone(); rerender();
    });

    containerEl.querySelector('#pt-preset-select')?.addEventListener('change', e => {
      tunerState.guitarPreset = e.target.value; stopRefTone(); rerender();
    });
    containerEl.querySelector('#pt-shift-down')?.addEventListener('click', () => {
      tunerState.guitarShift = Math.max(-4, tunerState.guitarShift - 1); stopRefTone(); rerender();
    });
    containerEl.querySelector('#pt-shift-up')?.addEventListener('click', () => {
      tunerState.guitarShift = Math.min(4, tunerState.guitarShift + 1); stopRefTone(); rerender();
    });

    containerEl.querySelector('#pt-piano-oct')?.addEventListener('change', e => {
      tunerState.pianoOctave = parseInt(e.target.value, 10) || 4; stopRefTone(); rerender();
    });

    containerEl.querySelector('#pt-stop-tone')?.addEventListener('click', stopRefTone);

    containerEl.querySelectorAll('.pt-pad').forEach(pad => {
      pad.addEventListener('click', () => {
        const midi = parseInt(pad.dataset.midi, 10);
        const key = pad.dataset.pkey;
        if (tunerState.activePadKey === key) {
          stopRefTone();
          return;
        }
        startSustainedRef(midi, instrument);
        tunerState.activePadKey = key;
        containerEl.querySelectorAll('.pt-pad.active').forEach(b => b.classList.remove('active'));
        pad.classList.add('active');
        containerEl.querySelector('#pt-stop-tone')?.classList.remove('hidden');
      });
    });
  }

  window.DotWavStudio = {
    METRO_SOUNDS,
    playMetronomeClick,
    mountMetronomeHub,
    startStudioMetronome,
    stopStudioMetronome,
    nudgeMetronomeBpm,
    isMetronomeRunning: () => metroState.running,
    VIOLIN_TONES,
    getViolinTone,
    setViolinTone,
    playViolinNote,
    waitForViolinSampler,
    preloadViolinSampler: () => ensureViolinSampler(getViolinTone()),
    startViolinDrone,
    stopViolinDrone,
    isViolinDroneActive,
    startSustainedViolinNote,
    stopSustainedViolinNote,
    mountInstrumentTuner,
    stopAllTuners,
    stopMicTuner
  };
})();
