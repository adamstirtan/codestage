"use strict";
/* CodeStage: sync a VS Code style typing animation to music, render a 1080x1920
   canvas stage, and export it as a reel with the audio baked in.
   Vanilla JS, no dependencies, works offline. */

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

const DEMO_CODE = `using System;

var stage = new Stage();
var lights = new[] { "pink", "blue", "gold" };

Console.WriteLine("Turn the volume up");

for (int beat = 1; beat <= 8; beat++)
{
    stage.Pulse(beat);
    stage.Laser(lights[beat % 3]);
    Console.WriteLine($"Beat {beat}!");
}

Console.WriteLine("We built this in C#");
stage.Finale();`;

const DEMO_TERMINAL = `Turn the volume up
Beat 1!
Beat 2!
Beat 3!
Beat 4!
Beat 5!
Beat 6!
Beat 7!
Beat 8!
We built this in C#`;

const THEMES = {
  "Dark+": {
    bg1: "#0a0e1a", bg2: "#141a33", chrome: "#323233", titlebar: "#3c3c3c",
    activity: "#333333", sidebar: "#252526", sidebarText: "#cccccc",
    editor: "#1e1e1e", lineNum: "#858585", currentLine: "rgba(255,255,255,0.06)",
    text: "#d4d4d4", keyword: "#569cd6", control: "#c586c0", type: "#4ec9b0",
    string: "#ce9178", comment: "#6a9955", number: "#b5cea8", method: "#dcdcaa",
    punct: "#d4d4d4", accent: "#007acc", status: "#007acc", statusText: "#ffffff",
    tabActive: "#1e1e1e", tabInactive: "#2d2d2d", breadcrumb: "#a9a9a9",
    popup: "#252526", popupBorder: "#454545", cursor: "#aeafad",
    laserA: "#ff5ea8", laserB: "#4fc1ff",
  },
  "Monokai": {
    bg1: "#120d08", bg2: "#241a10", chrome: "#1e1f1c", titlebar: "#272822",
    activity: "#1e1f1c", sidebar: "#1e1f1c", sidebarText: "#f8f8f2",
    editor: "#272822", lineNum: "#90908a", currentLine: "rgba(255,255,255,0.07)",
    text: "#f8f8f2", keyword: "#f92672", control: "#f92672", type: "#66d9ef",
    string: "#e6db74", comment: "#75715e", number: "#ae81ff", method: "#a6e22e",
    punct: "#f8f8f2", accent: "#a6e22e", status: "#414339", statusText: "#f8f8f2",
    tabActive: "#272822", tabInactive: "#34352f", breadcrumb: "#c2c2b8",
    popup: "#1e1f1c", popupBorder: "#49483e", cursor: "#f8f8f0",
    laserA: "#f92672", laserB: "#a6e22e",
  },
  "Dracula": {
    bg1: "#14101f", bg2: "#241b3a", chrome: "#21222c", titlebar: "#282a36",
    activity: "#21222c", sidebar: "#21222c", sidebarText: "#f8f8f2",
    editor: "#282a36", lineNum: "#6272a4", currentLine: "rgba(255,255,255,0.07)",
    text: "#f8f8f2", keyword: "#ff79c6", control: "#ff79c6", type: "#8be9fd",
    string: "#f1fa8c", comment: "#6272a4", number: "#bd93f9", method: "#50fa7b",
    punct: "#f8f8f2", accent: "#bd93f9", status: "#191a21", statusText: "#f8f8f2",
    tabActive: "#282a36", tabInactive: "#21222c", breadcrumb: "#c9cbe0",
    popup: "#21222c", popupBorder: "#44475a", cursor: "#f8f8f2",
    laserA: "#ff79c6", laserB: "#8be9fd",
  },
  "One Dark": {
    bg1: "#0d1117", bg2: "#1a2233", chrome: "#21252b", titlebar: "#282c34",
    activity: "#21252b", sidebar: "#21252b", sidebarText: "#abb2bf",
    editor: "#282c34", lineNum: "#636d83", currentLine: "rgba(255,255,255,0.06)",
    text: "#abb2bf", keyword: "#c678dd", control: "#c678dd", type: "#e5c07b",
    string: "#98c379", comment: "#7f848e", number: "#d19a66", method: "#61afef",
    punct: "#abb2bf", accent: "#61afef", status: "#21252b", statusText: "#abb2bf",
    tabActive: "#282c34", tabInactive: "#21252b", breadcrumb: "#9da5b4",
    popup: "#21252b", popupBorder: "#3a3f4b", cursor: "#528bff",
    laserA: "#e06c75", laserB: "#61afef",
  },
  "Solarized Dark": {
    bg1: "#00141c", bg2: "#073642", chrome: "#073642", titlebar: "#073642",
    activity: "#002b36", sidebar: "#002b36", sidebarText: "#93a1a1",
    editor: "#002b36", lineNum: "#586e75", currentLine: "rgba(255,255,255,0.07)",
    text: "#839496", keyword: "#859900", control: "#859900", type: "#b58900",
    string: "#2aa198", comment: "#586e75", number: "#d33682", method: "#268bd2",
    punct: "#93a1a1", accent: "#268bd2", status: "#073642", statusText: "#93a1a1",
    tabActive: "#002b36", tabInactive: "#073642", breadcrumb: "#93a1a1",
    popup: "#073642", popupBorder: "#0f4c5c", cursor: "#93a1a1",
    laserA: "#d33682", laserB: "#2aa198",
  },
};

const state = {
  filename: "Program.cs",
  code: DEMO_CODE,
  terminalLines: DEMO_TERMINAL,
  theme: "Dark+",
  fontSize: 30,
  fxEnabled: true,
  fxIntensity: 1,
  shakeEnabled: true,
  finaleEnabled: true,
  finaleDelay: 0.6,
  trimStart: 0,
  trimEnd: 0,
  bpm: 120,
  markers: [], // {id, time, pos}
  selectedMarkerId: null,
  tapMode: false,
  tapIndex: 0,
  audioName: "",
};

let audioCtx = null;
let audioBuffer = null;
let peaks = [];
let energy = []; // RMS per 50ms slice, normalized 0..1
const ENERGY_STEP = 0.05;

const player = {
  playing: false,
  source: null,
  gain: null,
  startedAtCtx: 0,
  startedAtOffset: 0,
  rate: 1,
  offset: 0, // current position when paused
  exporting: false,
};

function ensureCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function duration() { return audioBuffer ? audioBuffer.duration : 0; }
function trimStart() { return clamp(state.trimStart || 0, 0, duration()); }
function trimEnd() {
  const d = duration();
  const e = state.trimEnd > 0 ? state.trimEnd : d;
  return clamp(e, trimStart() + 0.1, Math.max(d, trimStart() + 0.1));
}

/* Finale timing: terminal slides up after typing completes. */
function typingDoneTime() {
  if (state.markers.length) {
    const last = [...state.markers].sort((a, b) => a.time - b.time).at(-1);
    if (last.pos >= state.code.length) return last.time;
  }
  return trimEnd();
}
function finaleDuration() {
  if (!state.finaleEnabled) return 0;
  const lines = state.terminalLines.split("\n").filter((l) => l.length);
  return 0.55 + 0.9 + lines.length * 0.35 + 0.8;
}
function playEnd() {
  if (!audioBuffer) return 0;
  const fin = state.finaleEnabled ? typingDoneTime() + state.finaleDelay + finaleDuration() : 0;
  return Math.max(trimEnd(), fin);
}

function currentTime() {
  if (player.playing && audioCtx) {
    return player.startedAtOffset + (audioCtx.currentTime - player.startedAtCtx) * player.rate;
  }
  return player.offset;
}

function stopSource() {
  if (player.source) {
    try { player.source.onended = null; player.source.stop(); } catch (e) { /* already stopped */ }
    try { player.source.disconnect(); } catch (e) { /* noop */ }
    player.source = null;
  }
}

function startPlayback(fromOffset, extraDestination) {
  if (!audioBuffer) { setStatus("Load an MP3 or the demo track first."); return false; }
  const ctx = ensureCtx();
  stopSource();
  const src = ctx.createBufferSource();
  src.buffer = audioBuffer;
  src.playbackRate.value = player.rate;
  const gain = ctx.createGain();
  gain.gain.value = 1;
  src.connect(gain);
  gain.connect(ctx.destination);
  if (extraDestination) gain.connect(extraDestination);
  const start = clamp(fromOffset, 0, duration());
  const audioStopAt = Math.min(trimEnd(), duration());
  src.start(0, start);
  if (audioStopAt > start) src.stop(ctx.currentTime + (audioStopAt - start) / player.rate);
  player.source = src;
  player.gain = gain;
  player.startedAtCtx = ctx.currentTime;
  player.startedAtOffset = start;
  player.offset = start;
  player.playing = true;
  $("playBtn").textContent = "Pause";
  return true;
}

function pausePlayback() {
  player.offset = clamp(currentTime(), 0, playEnd());
  stopSource();
  player.playing = false;
  $("playBtn").textContent = "Play";
}

function seek(t) {
  const target = clamp(t, 0, Math.max(playEnd(), duration()));
  if (player.playing) startPlayback(target);
  else player.offset = target;
  resetFxTracking();
}

function setStatus(msg) { $("statusLine").textContent = msg; }

/* ---------- audio loading and analysis ---------- */

async function loadAudioBuffer(buffer, name) {
  audioBuffer = buffer;
  state.audioName = name;
  $("audioName").textContent = `${name} (${buffer.duration.toFixed(1)}s)`;
  if (!state.trimEnd || state.trimEnd > buffer.duration) state.trimEnd = buffer.duration;
  state.trimStart = clamp(state.trimStart, 0, buffer.duration);
  syncTrimInputs();
  computePeaksAndEnergy();
  player.offset = trimStart();
  pausePlayback();
  player.offset = trimStart();
  resetFxTracking();
  saveLocal();
  drawWaveform();
}

function computePeaksAndEnergy() {
  peaks = [];
  energy = [];
  if (!audioBuffer) return;
  const ch = audioBuffer.getChannelData(0);
  const peakBuckets = 900;
  const per = Math.max(1, Math.floor(ch.length / peakBuckets));
  for (let i = 0; i < peakBuckets; i++) {
    let max = 0;
    const base = i * per;
    for (let j = 0; j < per; j += 16) {
      const v = Math.abs(ch[base + j] || 0);
      if (v > max) max = v;
    }
    peaks.push(max);
  }
  const slice = Math.floor(audioBuffer.sampleRate * ENERGY_STEP);
  let maxRms = 0.0001;
  const raw = [];
  for (let start = 0; start < ch.length; start += slice) {
    let sum = 0, n = 0;
    for (let j = start; j < Math.min(start + slice, ch.length); j += 8) {
      sum += ch[j] * ch[j]; n++;
    }
    const rms = Math.sqrt(sum / Math.max(1, n));
    raw.push(rms);
    if (rms > maxRms) maxRms = rms;
  }
  energy = raw.map((v) => clamp(v / maxRms, 0, 1));
}

function energyAt(t) {
  if (!energy.length) return 0;
  const i = clamp(Math.floor(t / ENERGY_STEP), 0, energy.length - 1);
  return energy[i] || 0;
}

async function handleAudioFile(file) {
  if (!file) return;
  try {
    const ctx = ensureCtx();
    const data = await file.arrayBuffer();
    const buffer = await ctx.decodeAudioData(data);
    await loadAudioBuffer(buffer, file.name);
    setStatus(`Loaded ${file.name}. Set your trim, then tap markers or auto-distribute.`);
  } catch (err) {
    setStatus("Could not decode that audio file. Try an MP3 or WAV.");
  }
}

/* ---------- chunks and markers ---------- */

function computeChunks(code) {
  const chunks = [];
  const re = /[ \t]+|\r?\n|[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|"[^"\n]*"?|\/\/[^\n]*|[^\sA-Za-z0-9_]/g;
  let m;
  while ((m = re.exec(code)) !== null) {
    chunks.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
    if (m[0].length === 0) re.lastIndex++;
  }
  return chunks;
}

let chunks = computeChunks(state.code);
let markerSeq = 1;

function sortedMarkers() {
  return [...state.markers].sort((a, b) => a.time - b.time || a.pos - b.pos);
}

function posAtTime(t) {
  const total = state.code.length;
  const ms = sortedMarkers();
  if (!ms.length) {
    const a = trimStart(), b = trimEnd();
    if (b <= a) return total;
    return Math.floor(clamp((t - a) / (b - a), 0, 1) * total);
  }
  if (t <= ms[0].time) {
    // Flow from trim start into the first marker.
    const a = trimStart();
    if (ms[0].time <= a) return ms[0].pos;
    return Math.floor(clamp((t - a) / (ms[0].time - a), 0, 1) * ms[0].pos);
  }
  for (let i = 0; i < ms.length - 1; i++) {
    const cur = ms[i], next = ms[i + 1];
    if (t >= cur.time && t <= next.time) {
      const span = Math.max(0.001, next.time - cur.time);
      return Math.floor(lerp(cur.pos, next.pos, clamp((t - cur.time) / span, 0, 1)));
    }
  }
  return ms.at(-1).pos;
}

function addMarker(time, pos) {
  pos = clamp(Math.round(pos), 0, state.code.length);
  time = Math.max(0, Math.round(time * 1000) / 1000);
  const existing = state.markers.find((mk) => mk.pos === pos);
  if (existing) { existing.time = time; return existing; }
  const mk = { id: markerSeq++, time, pos };
  state.markers.push(mk);
  return mk;
}

function renderMarkers() {
  const list = $("markerList");
  list.innerHTML = "";
  const ms = sortedMarkers();
  if (!ms.length) {
    list.innerHTML = '<p class="hint">No markers yet. Tap-to-sync, auto-distribute, or use the beat grid.</p>';
  }
  for (const mk of ms) {
    const row = document.createElement("div");
    row.className = "marker-row" + (mk.id === state.selectedMarkerId ? " selected" : "");
    const preview = state.code.slice(Math.max(0, mk.pos - 14), mk.pos).replace(/\n/g, " ");
    row.innerHTML = `
      <input type="number" step="0.05" min="0" value="${mk.time.toFixed(2)}" title="Marker time in seconds. Click row to select, change value to move.">
      <span class="pos">char ${mk.pos}</span>
      <span class="preview" title="Typing has reached here">...${escapeHtml(preview)}</span>
      <span>
        <button type="button" data-act="seek">Seek</button>
        <button type="button" data-act="del">Delete</button>
      </span>`;
    row.addEventListener("click", () => {
      state.selectedMarkerId = mk.id;
      renderMarkers();
    });
    row.querySelector("input").addEventListener("change", (ev) => {
      mk.time = Math.max(0, parseFloat(ev.target.value) || 0);
      state.selectedMarkerId = mk.id;
      afterMarkersChanged();
    });
    row.querySelector('[data-act="seek"]').addEventListener("click", (ev) => {
      ev.stopPropagation();
      state.selectedMarkerId = mk.id;
      seek(mk.time);
      renderMarkers();
    });
    row.querySelector('[data-act="del"]').addEventListener("click", (ev) => {
      ev.stopPropagation();
      state.markers = state.markers.filter((x) => x.id !== mk.id);
      afterMarkersChanged();
    });
    list.appendChild(row);
  }
  $("chunkCount").textContent = String(chunks.length);
  updateTapProgress();
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function afterMarkersChanged() {
  renderMarkers();
  drawWaveform();
  saveLocal();
}

function updateTapProgress() {
  $("tapProgress").textContent = state.tapMode
    ? `chunk ${Math.min(state.tapIndex + 1, chunks.length)}/${chunks.length}`
    : `${state.markers.length} markers`;
}

function tapMarker() {
  if (!audioBuffer) { setStatus("Load audio before tapping markers."); return; }
  if (state.tapIndex >= chunks.length) {
    setStatus("All chunks stamped. Turn tap mode off or reset by starting it again.");
    return;
  }
  const chunk = chunks[state.tapIndex];
  const mk = addMarker(currentTime(), chunk.end);
  state.selectedMarkerId = mk.id;
  state.tapIndex++;
  afterMarkersChanged();
}

function autoDistribute() {
  if (!audioBuffer) { setStatus("Load audio first so the trim range is known."); return; }
  const a = trimStart(), b = trimEnd();
  state.markers = [];
  chunks.forEach((chunk, i) => {
    const t = a + (b - a) * ((i + 1) / chunks.length);
    addMarker(t, chunk.end);
  });
  state.tapIndex = chunks.length;
  afterMarkersChanged();
  setStatus(`Spread ${chunks.length} chunks evenly from ${a.toFixed(1)}s to ${b.toFixed(1)}s. Nudge the important ones.`);
}

function beatGrid() {
  if (!audioBuffer) { setStatus("Load audio first so the trim range is known."); return; }
  const bpm = clamp(state.bpm || 120, 30, 300);
  const beatLen = 60 / bpm;
  const a = trimStart(), b = trimEnd();
  const beats = Math.max(1, Math.floor((b - a) / beatLen));
  state.markers = [];
  for (let i = 1; i <= beats; i++) {
    const chunkIdx = clamp(Math.round((i / beats) * chunks.length) - 1, 0, chunks.length - 1);
    addMarker(a + i * beatLen, chunks[chunkIdx].end);
  }
  // Make sure typing finishes.
  addMarker(b, state.code.length);
  state.tapIndex = chunks.length;
  afterMarkersChanged();
  setStatus(`Placed markers on ${beats} beats at ${bpm} BPM.`);
}

/* ---------- demo track (original synth beat, no file needed) ---------- */

async function makeDemoTrack() {
  const bpm = 120;
  const beatLen = 60 / bpm;
  const bars = 8;
  const total = bars * 4 * beatLen + 1;
  const sr = 44100;
  const off = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const master = off.createGain();
  master.gain.value = 0.9;
  master.connect(off.destination);

  const noiseBuf = off.createBuffer(1, sr * 0.2, sr);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  function kick(t) {
    const osc = off.createOscillator(), g = off.createGain();
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g).connect(master);
    osc.start(t); osc.stop(t + 0.3);
  }
  function hat(t, open) {
    const src = off.createBufferSource(); src.buffer = noiseBuf;
    const f = off.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 7000;
    const g = off.createGain();
    g.gain.setValueAtTime(open ? 0.25 : 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (open ? 0.25 : 0.06));
    src.connect(f).connect(g).connect(master);
    src.start(t); src.stop(t + 0.3);
  }
  function bass(t, freq, len) {
    const osc = off.createOscillator(), g = off.createGain(), f = off.createBiquadFilter();
    osc.type = "sawtooth"; osc.frequency.value = freq;
    f.type = "lowpass"; f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(220, t + len);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    osc.connect(f).connect(g).connect(master);
    osc.start(t); osc.stop(t + len + 0.05);
  }
  function pluck(t, freq) {
    const osc = off.createOscillator(), g = off.createGain();
    osc.type = "triangle"; osc.frequency.value = freq;
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    osc.connect(g).connect(master);
    osc.start(t); osc.stop(t + 0.4);
  }

  const bassLine = [55, 55, 65.41, 49]; // A1 A1 C2 G1 per bar
  const arp = [440, 523.25, 659.25, 880, 659.25, 523.25];
  for (let bar = 0; bar < bars; bar++) {
    const barStart = bar * 4 * beatLen;
    for (let beat = 0; beat < 4; beat++) {
      const t = barStart + beat * beatLen;
      kick(t);
      hat(t + beatLen / 2, beat === 3);
      bass(t, bassLine[bar % 4] * 2, beatLen * 0.9);
      if (bar >= 2) pluck(t + beatLen / 2, arp[(bar * 4 + beat) % arp.length]);
    }
  }
  const buffer = await off.startRendering();
  return { buffer, bpm, total };
}

async function loadDemo() {
  setStatus("Rendering the demo beat track...");
  const { buffer, bpm } = await makeDemoTrack();
  state.code = DEMO_CODE;
  state.terminalLines = DEMO_TERMINAL;
  state.filename = "Program.cs";
  state.bpm = bpm;
  state.trimStart = 0;
  state.trimEnd = buffer.duration;
  chunks = computeChunks(state.code);
  syncControlsFromState();
  await loadAudioBuffer(buffer, "Built-in demo beat (120 BPM)");
  // Pre-set markers across the musical part of the track.
  state.markers = [];
  const a = 0.5, b = buffer.duration - 5.4;
  chunks.forEach((chunk, i) => addMarker(a + (b - a) * ((i + 1) / chunks.length), chunk.end));
  state.tapIndex = chunks.length;
  afterMarkersChanged();
  seek(0);
  setStatus("Demo loaded. Press Play, then try tap-to-sync or export a test video.");
}

/* ---------- C# syntax highlighting (small tokenizer) ---------- */

const CS_KEYWORDS = new Set(("using namespace class struct interface enum public private protected internal static void " +
  "int string bool var new return if else for foreach while do switch case break continue in out ref params " +
  "async await Task true false null this base override virtual abstract sealed readonly const get set").split(" "));
const CS_CONTROL = new Set("if else for foreach while do switch case break continue return await".split(" "));
const CS_TYPES = new Set("Console Stage String Int32 Boolean DateTime List Dictionary Task Math Random".split(" "));

let tokenCache = { code: null, tokens: [] };
function tokenize(code) {
  if (tokenCache.code === code) return tokenCache.tokens;
  const tokens = [];
  const re = /(\/\/[^\n]*)|(\$?"(?:\\.|[^"\\])*")|(@?"(?:[^"]|"")*")|('(?:\\.|[^'\\])')|\b(\d+(?:\.\d+)?)\b|([A-Za-z_][A-Za-z0-9_]*)|(\s+)|(.)/g;
  let m;
  while ((m = re.exec(code)) !== null) {
    const text = m[0];
    let type = "punct";
    if (m[1]) type = "comment";
    else if (m[2] || m[3] || m[4]) type = "string";
    else if (m[5]) type = "number";
    else if (m[6]) {
      if (CS_CONTROL.has(text)) type = "control";
      else if (CS_KEYWORDS.has(text)) type = "keyword";
      else if (CS_TYPES.has(text) || /^[A-Z]/.test(text)) type = "type";
      else {
        // Method call if the next non-space char is an opening paren.
        const rest = code.slice(m.index + text.length);
        type = /^\s*\(/.test(rest) ? "method" : "text";
      }
    } else if (m[7]) type = "text";
    tokens.push({ start: m.index, end: m.index + text.length, text, type });
    if (text.length === 0) re.lastIndex++;
  }
  tokenCache = { code, tokens };
  return tokens;
}

/* ---------- stage rendering (1080x1920 canvas) ---------- */

const stage = $("stage");
const sctx = stage.getContext("2d");
const W = 1080, H = 1920;

const fx = {
  particles: [],
  rings: [],
  lastPos: 0,
  lastLine: 0,
  lastFrameAt: 0,
  flash: 0,
  scrollY: 0,
  scrollX: 0,
  cursorXY: { x: 400, y: 400 },
  lastDotAt: -10,
  laserCooldownUntil: 0,
  beams: [],
};

function resetFxTracking() {
  fx.particles = [];
  fx.rings = [];
  fx.beams = [];
  fx.flash = 0;
  fx.lastPos = posAtTime(currentTime());
  fx.lastLine = state.code.slice(0, fx.lastPos).split("\n").length - 1;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function spawnSparks(x, y, count, colour, power) {
  if (!state.fxEnabled) return;
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const speed = (40 + Math.random() * 260) * power;
    fx.particles.push({
      x, y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed - 90,
      life: 0.35 + Math.random() * 0.4,
      age: 0,
      size: 1.4 + Math.random() * 2.8,
      colour,
    });
  }
  if (fx.particles.length > 900) fx.particles.splice(0, fx.particles.length - 900);
}

function drawStage(nowMs) {
  const t = currentTime();
  const theme = THEMES[state.theme] || THEMES["Dark+"];
  const ctx = sctx;
  const dt = clamp((nowMs - fx.lastFrameAt) / 1000, 0, 0.05);
  fx.lastFrameAt = nowMs;

  const pos = posAtTime(t);
  const energyNow = state.fxEnabled ? energyAt(t) : 0;
  const intensity = state.fxEnabled ? state.fxIntensity : 0;

  /* Screen shake on big hits, deterministic from time so preview matches export. */
  let shakeX = 0, shakeY = 0;
  if (state.shakeEnabled && intensity > 0 && energyNow > 0.78) {
    const amp = (energyNow - 0.78) * 46 * intensity;
    const q = Math.floor(t * 30);
    shakeX = Math.sin(q * 127.1) * amp;
    shakeY = Math.cos(q * 311.7) * amp * 0.7;
  }

  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.translate(shakeX, shakeY);

  /* Background wash and moving light sweeps. */
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, theme.bg2);
  bg.addColorStop(0.55, theme.bg1);
  bg.addColorStop(1, "#05060a");
  ctx.fillStyle = bg;
  ctx.fillRect(-30, -30, W + 60, H + 60);

  if (intensity > 0) {
    for (let i = 0; i < 3; i++) {
      const hue = [theme.laserA, theme.laserB, "#ffd166"][i];
      const cx = W / 2 + Math.sin(t * 0.35 + i * 2.1) * 430;
      const cy = 260 + Math.cos(t * 0.27 + i * 1.7) * 180;
      const r = 520 + energyNow * 260;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, hexA(hue, 0.20 * intensity + energyNow * 0.16 * intensity));
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    // Diagonal sweep band.
    const sweepX = ((t * 190) % (W + 700)) - 350;
    const sg = ctx.createLinearGradient(sweepX - 220, 0, sweepX + 220, H * 0.4);
    sg.addColorStop(0, "rgba(255,255,255,0)");
    sg.addColorStop(0.5, `rgba(255,255,255,${0.05 * intensity + energyNow * 0.05 * intensity})`);
    sg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);
  }

  /* Laser beams on strong beats. */
  if (intensity > 0 && player.playing && energyNow > 0.66 && t > fx.laserCooldownUntil) {
    fx.laserCooldownUntil = t + 0.24;
    fx.beams.push({
      born: t,
      fromLeft: Math.random() < 0.5,
      targetX: 140 + Math.random() * (W - 280),
      colour: Math.random() < 0.5 ? theme.laserA : theme.laserB,
    });
    if (fx.beams.length > 14) fx.beams.shift();
  }
  fx.beams = fx.beams.filter((b) => t - b.born < 0.55);
  if (intensity > 0) {
    for (const b of fx.beams) {
      const age = (t - b.born) / 0.55;
      const alpha = (1 - age) * 0.75 * intensity;
      const sx = b.fromLeft ? 30 : W - 30;
      const sy = 40;
      const tx = b.targetX + Math.sin((t - b.born) * 9) * 60;
      const ty = 1180;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = hexA(b.colour, alpha);
      ctx.lineWidth = 5;
      ctx.shadowColor = b.colour;
      ctx.shadowBlur = 26;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.8})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.restore();
    }
  }

  /* Editor window. */
  const win = { x: 40, y: 104, w: W - 80, h: 1548 };
  ctx.save();
  ctx.shadowColor = hexA(theme.accent, 0.35 + energyNow * 0.45 * intensity);
  ctx.shadowBlur = 34 + energyNow * 70 * intensity;
  ctx.fillStyle = theme.editor;
  roundRect(ctx, win.x, win.y, win.w, win.h, 18);
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, win.x, win.y, win.w, win.h, 18);
  ctx.clip();
  drawEditorChrome(ctx, theme, win, t, pos);
  const cursorInfo = drawCode(ctx, theme, win, t, pos);
  drawMinimap(ctx, theme, win, pos);
  drawAutocomplete(ctx, theme, win, t, pos, cursorInfo);
  drawFinale(ctx, theme, win, t);
  drawStatusBar(ctx, theme, win, cursorInfo);
  ctx.restore();

  // Window border, with chromatic flash on line completion.
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 2;
  roundRect(ctx, win.x, win.y, win.w, win.h, 18);
  ctx.stroke();
  if (fx.flash > 0.02 && intensity > 0) {
    ctx.strokeStyle = `rgba(255,60,90,${fx.flash * 0.8})`;
    ctx.lineWidth = 4;
    roundRect(ctx, win.x - 5, win.y, win.w, win.h, 18); ctx.stroke();
    ctx.strokeStyle = `rgba(60,200,255,${fx.flash * 0.8})`;
    roundRect(ctx, win.x + 5, win.y, win.w, win.h, 18); ctx.stroke();
    fx.flash *= Math.pow(0.02, dt); // fast decay
  }

  /* Particles and rings, spawned from typing progress. */
  updateTypingFx(t, pos, theme, cursorInfo);
  drawParticles(ctx, dt);

  /* Bottom progress strip. */
  drawProgressStrip(ctx, theme, t);

  ctx.restore();
}

function hexA(hex, alpha) {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1)})`;
}

const LAYOUT = { titleH: 62, tabH: 58, crumbH: 46, statusH: 50, activityW: 58, explorerW: 178, gutterW: 68, minimapW: 88 };
function editorArea(win) {
  const x = win.x + LAYOUT.activityW + LAYOUT.explorerW;
  const y = win.y + LAYOUT.titleH + LAYOUT.tabH + LAYOUT.crumbH;
  return {
    x, y,
    w: win.w - LAYOUT.activityW - LAYOUT.explorerW,
    h: win.h - LAYOUT.titleH - LAYOUT.tabH - LAYOUT.crumbH - LAYOUT.statusH,
    codeX: x + LAYOUT.gutterW,
    minimapX: win.x + win.w - LAYOUT.minimapW,
  };
}

function drawEditorChrome(ctx, theme, win, t, pos) {
  const { titleH, tabH, crumbH, activityW, explorerW } = LAYOUT;
  ctx.textBaseline = "middle";

  // Title bar.
  ctx.fillStyle = theme.titlebar;
  ctx.fillRect(win.x, win.y, win.w, titleH);
  const lights = ["#ff5f57", "#febc2e", "#28c840"];
  lights.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(win.x + 34 + i * 36, win.y + titleH / 2, 11, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = theme.sidebarText;
  ctx.font = "26px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${state.filename} - CodeStage`, win.x + win.w / 2, win.y + titleH / 2 + 1);
  ctx.textAlign = "left";

  // Activity bar.
  ctx.fillStyle = theme.activity;
  ctx.fillRect(win.x, win.y + titleH, activityW, win.h - titleH);
  drawActivityIcons(ctx, theme, win);

  // Explorer sidebar.
  const ex = win.x + activityW;
  ctx.fillStyle = theme.sidebar;
  ctx.fillRect(ex, win.y + titleH, explorerW, win.h - titleH);
  ctx.fillStyle = theme.sidebarText;
  ctx.font = "600 19px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("EXPLORER", ex + 16, win.y + titleH + 30);
  ctx.font = "21px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("v  CODESTAGE", ex + 14, win.y + titleH + 72);
  const files = [
    { name: state.filename, badge: "C#", colour: "#9b4f96", active: true },
    { name: "Stage.cs", badge: "C#", colour: "#9b4f96" },
    { name: "Lights.cs", badge: "C#", colour: "#9b4f96" },
    { name: "CodeStage.csproj", badge: "<>", colour: "#e8a33d" },
    { name: "README.md", badge: "M", colour: "#519aba" },
  ];
  files.forEach((f, i) => {
    const fy = win.y + titleH + 112 + i * 44;
    if (f.active) {
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.fillRect(ex, fy - 20, explorerW, 40);
    }
    ctx.fillStyle = f.colour;
    roundRect(ctx, ex + 18, fy - 13, 30, 26, 5); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "700 15px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(f.badge, ex + 33, fy + 1);
    ctx.textAlign = "left";
    ctx.fillStyle = theme.sidebarText;
    ctx.font = "18px 'Segoe UI', system-ui, sans-serif";
    ctx.save();
    ctx.beginPath(); ctx.rect(ex + 52, fy - 16, explorerW - 58, 32); ctx.clip();
    ctx.fillText(f.name, ex + 54, fy + 1);
    ctx.restore();
  });

  // Tab bar.
  const tabY = win.y + titleH;
  const tabX = win.x + activityW + explorerW;
  ctx.fillStyle = theme.chrome;
  ctx.fillRect(tabX, tabY, win.w - activityW - explorerW, tabH);
  const tabW = 300;
  ctx.fillStyle = theme.tabActive;
  ctx.fillRect(tabX, tabY, tabW, tabH);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(tabX, tabY, tabW, 3);
  ctx.fillStyle = "#9b4f96";
  roundRect(ctx, tabX + 20, tabY + tabH / 2 - 15, 34, 30, 6); ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "700 17px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("C#", tabX + 37, tabY + tabH / 2 + 1);
  ctx.textAlign = "left";
  ctx.fillStyle = theme.text;
  ctx.font = "25px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(state.filename, tabX + 68, tabY + tabH / 2 + 1);
  const typing = pos < state.code.length;
  ctx.fillStyle = theme.sidebarText;
  ctx.font = "24px 'Segoe UI', sans-serif";
  ctx.fillText(typing ? "●" : "×", tabX + tabW - 42, tabY + tabH / 2);

  // Breadcrumbs.
  const crumbY = tabY + tabH;
  ctx.fillStyle = theme.editor;
  ctx.fillRect(tabX, crumbY, win.w - activityW - explorerW, crumbH);
  ctx.fillStyle = theme.breadcrumb;
  ctx.font = "22px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(`src  >  ${state.filename}  >  Main`, tabX + 22, crumbY + crumbH / 2 + 1);
}

function drawActivityIcons(ctx, theme, win) {
  const cx = win.x + LAYOUT.activityW / 2;
  let y = win.y + LAYOUT.titleH + 52;
  const gap = 92;
  ctx.strokeStyle = theme.sidebarText;
  ctx.fillStyle = theme.sidebarText;
  ctx.lineWidth = 3;
  // Files (active).
  ctx.fillStyle = theme.accent;
  ctx.fillRect(win.x, y - 30, 4, 60);
  ctx.strokeStyle = "#ffffff";
  ctx.strokeRect(cx - 14, y - 18, 24, 34);
  ctx.beginPath(); ctx.moveTo(cx + 10, y - 18); ctx.lineTo(cx + 18, y - 8); ctx.lineTo(cx + 10, y - 8); ctx.closePath(); ctx.stroke();
  y += gap;
  // Search.
  ctx.strokeStyle = theme.sidebarText;
  ctx.beginPath(); ctx.arc(cx - 4, y - 4, 15, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 7, y + 7); ctx.lineTo(cx + 20, y + 20); ctx.stroke();
  y += gap;
  // Source control (branch).
  ctx.beginPath(); ctx.arc(cx - 12, y - 16, 7, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx - 12, y + 16, 7, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx + 14, y - 16, 7, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 12, y - 9); ctx.lineTo(cx - 12, y + 9); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 14, y - 9); ctx.quadraticCurveTo(cx + 14, y + 8, cx - 5, y + 12); ctx.stroke();
  y += gap;
  // Run and debug (play triangle).
  ctx.beginPath();
  ctx.moveTo(cx - 12, y - 18); ctx.lineTo(cx + 18, y); ctx.lineTo(cx - 12, y + 18); ctx.closePath(); ctx.stroke();
  y += gap;
  // Extensions (squares).
  ctx.strokeRect(cx - 18, y - 18, 16, 16);
  ctx.strokeRect(cx + 4, y - 18, 16, 16);
  ctx.strokeRect(cx - 18, y + 4, 16, 16);
  ctx.beginPath(); ctx.moveTo(cx + 12, y + 4); ctx.lineTo(cx + 20, y + 12); ctx.lineTo(cx + 12, y + 20); ctx.lineTo(cx + 4, y + 12); ctx.closePath(); ctx.stroke();
}

function drawCode(ctx, theme, win, t, pos) {
  const area = editorArea(win);
  const fontSize = state.fontSize;
  const lineH = Math.round(fontSize * 1.5);
  ctx.font = `${fontSize}px Consolas, "Cascadia Code", "SF Mono", monospace`;
  const charW = ctx.measureText("M").width;

  const lines = state.code.split("\n");
  const lineStarts = [];
  let acc = 0;
  for (const line of lines) { lineStarts.push(acc); acc += line.length + 1; }
  let cursorLine = 0;
  for (let i = 0; i < lines.length; i++) {
    if (pos >= lineStarts[i]) cursorLine = i;
  }
  const cursorCol = pos - lineStarts[cursorLine];

  // Smooth auto-scroll keeping the current line comfortably in view.
  const visibleLines = Math.floor(area.h / lineH);
  const targetScrollY = clamp(cursorLine * lineH - area.h * 0.42, 0, Math.max(0, lines.length * lineH - area.h + lineH * 3));
  fx.scrollY = lerp(fx.scrollY, targetScrollY, 0.14);
  const codeVisibleW = area.minimapX - area.codeX - 18;
  const visibleCols = Math.floor(codeVisibleW / charW);
  const targetScrollX = clamp((cursorCol - visibleCols + 6) * charW, 0, Math.max(0, cursorCol * charW));
  fx.scrollX = lerp(fx.scrollX, targetScrollX, 0.2);

  ctx.fillStyle = theme.editor;
  ctx.fillRect(area.x, area.y, area.w, area.h);

  const tokens = tokenize(state.code);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  const firstLine = Math.max(0, Math.floor(fx.scrollY / lineH) - 1);
  const lastLine = Math.min(lines.length - 1, firstLine + visibleLines + 3);

  for (let li = firstLine; li <= lastLine; li++) {
    const ly = area.y + li * lineH - fx.scrollY + lineH / 2 + 8;
    if (li === cursorLine) {
      ctx.fillStyle = theme.currentLine;
      ctx.fillRect(area.x, ly - lineH / 2, area.w, lineH);
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.strokeRect(area.x + 0.5, ly - lineH / 2 + 0.5, area.w - 1, lineH - 1);
    }
    // Line number.
    ctx.fillStyle = li === cursorLine ? theme.text : theme.lineNum;
    ctx.font = `${Math.round(fontSize * 0.82)}px Consolas, monospace`;
    ctx.textAlign = "right";
    ctx.fillText(String(li + 1), area.codeX - 22, ly);
    ctx.textAlign = "left";
    ctx.font = `${fontSize}px Consolas, "Cascadia Code", "SF Mono", monospace`;

    // Syntax-coloured visible text for this line.
    const lineStart = lineStarts[li];
    const lineEnd = lineStart + lines[li].length;
    const visibleEnd = Math.min(pos, lineEnd);
    if (visibleEnd <= lineStart) continue;
    for (const tok of tokens) {
      if (tok.end <= lineStart || tok.start >= visibleEnd) continue;
      const s = Math.max(tok.start, lineStart);
      const e = Math.min(tok.end, visibleEnd);
      if (e <= s) continue;
      const text = state.code.slice(s, e);
      const col = s - lineStart;
      const x = area.codeX + col * charW - fx.scrollX;
      if (x + text.length * charW < area.codeX || x > area.minimapX) continue;
      ctx.fillStyle = theme[tok.type] || theme.text;
      ctx.fillText(text, x, ly);
    }
  }

  // Cursor.
  const cursorX = area.codeX + cursorCol * charW - fx.scrollX;
  const cursorY = area.y + cursorLine * lineH - fx.scrollY + 8;
  const blink = (t % 1.06) < 0.62 || player.playing;
  if (blink) {
    ctx.fillStyle = theme.cursor;
    ctx.fillRect(cursorX + 1, cursorY + 3, 3, lineH - 8);
  }
  fx.cursorXY = { x: cursorX, y: cursorY + lineH / 2 };
  return { line: cursorLine, col: cursorCol, x: cursorX, y: cursorY, lineH, charW, area };
}

function drawMinimap(ctx, theme, win, pos) {
  const area = editorArea(win);
  const x = area.minimapX;
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fillRect(x, area.y, LAYOUT.minimapW, area.h);
  const lines = state.code.split("\n");
  const tokens = tokenize(state.code);
  const scaleY = Math.min(9, area.h / Math.max(1, lines.length));
  const lineStarts = [];
  let acc = 0;
  for (const line of lines) { lineStarts.push(acc); acc += line.length + 1; }
  lines.forEach((line, li) => {
    const y = area.y + 14 + li * scaleY;
    if (y > area.y + area.h - 10) return;
    const lineStart = lineStarts[li];
    const lineEnd = lineStart + line.length;
    for (const tok of tokens) {
      if (tok.end <= lineStart || tok.start >= lineEnd) continue;
      const s = Math.max(tok.start, lineStart);
      const e = Math.min(tok.end, lineEnd, pos);
      if (e <= s) continue;
      const tx = x + 8 + (s - lineStart) * 1.55;
      const tw = Math.max(2, (e - s) * 1.55);
      if (tx > x + LAYOUT.minimapW - 6) continue;
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = theme[tok.type] || theme.text;
      ctx.fillRect(tx, y, Math.min(tw, x + LAYOUT.minimapW - 6 - tx), Math.max(2.5, scaleY * 0.45));
      ctx.globalAlpha = 1;
    }
  });
  // Viewport indicator.
  const totalH = Math.max(1, lines.length * scaleY);
  const viewH = clamp((area.h / (lines.length * state.fontSize * 1.5)) * totalH, 26, totalH);
  const viewY = area.y + 10 + (fx.scrollY / Math.max(1, lines.length * state.fontSize * 1.5)) * totalH;
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.strokeRect(x + 3, viewY, LAYOUT.minimapW - 6, viewH);
}

const COMPLETIONS = ["WriteLine", "Write", "ToString", "Length", "Count", "Add", "Pulse", "Laser", "Finale", "Substring", "Contains"];
function drawAutocomplete(ctx, theme, win, t, pos, cursorInfo) {
  const typed = state.code.slice(0, pos);
  const m = typed.match(/\.([A-Za-z_][A-Za-z0-9_]*)?$/);
  if (!m) return;
  if (t - fx.lastDotAt > 1.6) return;
  const prefix = (m[1] || "").toLowerCase();
  const items = COMPLETIONS.filter((c) => c.toLowerCase().startsWith(prefix)).slice(0, 5);
  if (!items.length) return;
  const w = 330, rowH = 46, h = items.length * rowH + 14;
  let x = cursorInfo.x + 14;
  let y = cursorInfo.y + cursorInfo.lineH + 8;
  x = clamp(x, win.x + 90, win.x + win.w - w - 110);
  y = clamp(y, win.y + 190, win.y + win.h - h - 90);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 24;
  ctx.fillStyle = theme.popup;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = theme.popupBorder;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textBaseline = "middle";
  items.forEach((item, i) => {
    const iy = y + 7 + i * rowH;
    if (i === 0) {
      ctx.fillStyle = hexA(theme.accent, 0.4);
      ctx.fillRect(x + 4, iy, w - 8, rowH);
    }
    ctx.fillStyle = theme.method;
    ctx.font = "700 21px Consolas, monospace";
    ctx.fillText("ƒ", x + 18, iy + rowH / 2);
    ctx.fillStyle = theme.text;
    ctx.font = "24px Consolas, monospace";
    ctx.fillText(item, x + 52, iy + rowH / 2);
  });
}

function drawFinale(ctx, theme, win, t) {
  if (!state.finaleEnabled) return;
  const start = typingDoneTime() + state.finaleDelay;
  if (t < start) return;
  const slide = clamp((t - start) / 0.55, 0, 1);
  const ease = 1 - Math.pow(1 - slide, 3);
  const panelH = 470;
  const area = editorArea(win);
  const x = area.x;
  const w = area.w;
  const targetY = win.y + win.h - LAYOUT.statusH - panelH;
  const y = lerp(win.y + win.h, targetY, ease);
  ctx.fillStyle = theme.sidebar;
  ctx.fillRect(x, y, w, panelH);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(x, y, w, 3);
  ctx.textBaseline = "middle";
  ctx.font = "600 21px 'Segoe UI', system-ui, sans-serif";
  const tabs = ["PROBLEMS", "OUTPUT", "TERMINAL"];
  let tx = x + 26;
  for (const tab of tabs) {
    const active = tab === "TERMINAL";
    ctx.fillStyle = active ? theme.text : theme.breadcrumb;
    ctx.fillText(tab, tx, y + 34);
    if (active) {
      ctx.fillStyle = theme.accent;
      ctx.fillRect(tx, y + 54, ctx.measureText(tab).width, 3);
    }
    tx += ctx.measureText(tab).width + 42;
  }
  ctx.fillStyle = theme.breadcrumb;
  ctx.font = "22px 'Segoe UI', sans-serif";
  ctx.fillText("+   v   x", x + w - 130, y + 34);

  const mono = "29px Consolas, 'Cascadia Code', monospace";
  ctx.font = mono;
  let ly = y + 104;
  const cmd = "dotnet run";
  const cmdStart = start + 0.55;
  const cmdChars = clamp(Math.floor(((t - cmdStart) / 0.9) * cmd.length), 0, cmd.length);
  ctx.fillStyle = theme.method;
  ctx.fillText("PS C:\\CodeStage>", x + 28, ly);
  const promptW = ctx.measureText("PS C:\\CodeStage> ").width;
  ctx.fillStyle = theme.text;
  ctx.fillText(cmd.slice(0, cmdChars), x + 28 + promptW, ly);
  if (cmdChars < cmd.length && (t % 1.06) < 0.62) {
    ctx.fillRect(x + 28 + promptW + ctx.measureText(cmd.slice(0, cmdChars)).width + 3, ly - 15, 14, 30);
  }
  ly += 52;
  const lines = state.terminalLines.split("\n").filter((l) => l.length);
  const outStart = cmdStart + 1.05;
  lines.forEach((line, i) => {
    const lt = outStart + i * 0.35;
    if (t < lt) return;
    const chars = clamp(Math.floor(((t - lt) / 0.3) * line.length), 0, line.length);
    ctx.fillStyle = i === lines.length - 1 ? theme.method : theme.text;
    ctx.fillText(line.slice(0, chars), x + 28, ly);
    ly += 44;
  });
}

function drawStatusBar(ctx, theme, win, cursorInfo) {
  const y = win.y + win.h - LAYOUT.statusH;
  ctx.fillStyle = theme.status;
  ctx.fillRect(win.x, y, win.w, LAYOUT.statusH);
  ctx.fillStyle = theme.statusText;
  ctx.font = "23px 'Segoe UI', system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText("⑂ main", win.x + 24, y + LAYOUT.statusH / 2);
  ctx.fillText("⊗ 0   ⚠ 0", win.x + 150, y + LAYOUT.statusH / 2);
  const right = `Ln ${cursorInfo.line + 1}, Col ${cursorInfo.col + 1}    Spaces: 4    UTF-8    C#`;
  ctx.textAlign = "right";
  ctx.fillText(right, win.x + win.w - 24, y + LAYOUT.statusH / 2);
  ctx.textAlign = "left";
}

function drawProgressStrip(ctx, theme, t) {
  const y = 1696;
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "600 30px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(state.filename, 48, y);
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.font = "24px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("made with CodeStage", W - 48, y);
  ctx.textAlign = "left";
  const barY = y + 52, barW = W - 96;
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  roundRect(ctx, 48, barY, barW, 10, 5); ctx.fill();
  const a = trimStart(), b = Math.max(playEnd(), a + 0.1);
  const frac = clamp((t - a) / (b - a), 0, 1);
  const grad = ctx.createLinearGradient(48, 0, 48 + barW, 0);
  grad.addColorStop(0, theme.laserA);
  grad.addColorStop(1, theme.laserB);
  ctx.fillStyle = grad;
  if (frac > 0.005) { roundRect(ctx, 48, barY, barW * frac, 10, 5); ctx.fill(); }
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(48 + barW * frac, barY + 5, 13, 0, Math.PI * 2);
  ctx.fill();
}

function updateTypingFx(t, pos, theme, cursorInfo) {
  const line = state.code.slice(0, pos).split("\n").length - 1;
  if (pos > fx.lastPos) {
    const gained = pos - fx.lastPos;
    const typedNow = state.code.slice(fx.lastPos, pos);
    if (typedNow.includes(".")) fx.lastDotAt = t;
    if (state.fxEnabled && player.playing) {
      const count = clamp(Math.round(Math.min(gained, 4) * 1.4 * state.fxIntensity), 1, 9);
      spawnSparks(cursorInfo.x, cursorInfo.y + cursorInfo.lineH / 2, count,
        Math.random() < 0.5 ? theme.laserA : theme.laserB, state.fxIntensity);
    }
  }
  if (line > fx.lastLine && state.fxEnabled && player.playing) {
    // Line completion: burst, expanding ring, chromatic flash.
    spawnSparks(cursorInfo.x, cursorInfo.y + cursorInfo.lineH / 2,
      Math.round(30 * state.fxIntensity), "#ffd166", 1.5 * state.fxIntensity);
    fx.rings.push({ x: cursorInfo.x, y: cursorInfo.y + cursorInfo.lineH / 2, born: t, colour: theme.laserB });
    fx.flash = 1;
  }
  fx.lastPos = pos;
  fx.lastLine = line;
}

function drawParticles(ctx, dt) {
  if (!state.fxEnabled) { fx.particles = []; fx.rings = []; return; }
  const t = currentTime();
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  fx.particles = fx.particles.filter((p) => p.age < p.life);
  for (const p of fx.particles) {
    p.age += dt;
    p.vy += 520 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const alpha = clamp(1 - p.age / p.life, 0, 1);
    ctx.fillStyle = hexA(p.colour, alpha);
    ctx.shadowColor = p.colour;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * alpha + 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  fx.rings = fx.rings.filter((r) => t - r.born < 0.7);
  for (const r of fx.rings) {
    const age = (t - r.born) / 0.7;
    ctx.strokeStyle = hexA(r.colour, (1 - age) * 0.85);
    ctx.lineWidth = 4 * (1 - age) + 1;
    ctx.shadowColor = r.colour;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 18 + age * 190, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------- waveform timeline ---------- */

const wave = $("waveform");
const wctx = wave.getContext("2d");

function drawWaveform() {
  // Match the canvas backing store to its displayed size (transport bar stretches it).
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.round(wave.clientWidth * dpr), ch = Math.round(wave.clientHeight * dpr);
  if (cw > 0 && ch > 0 && (wave.width !== cw || wave.height !== ch)) {
    wave.width = cw; wave.height = ch;
  }
  const w = wave.width, h = wave.height;
  wctx.clearRect(0, 0, w, h);
  wctx.fillStyle = "#0d101c";
  wctx.fillRect(0, 0, w, h);
  if (!audioBuffer || !peaks.length) {
    wctx.fillStyle = "#9aa3c0";
    wctx.font = `${Math.max(12, Math.round(h * 0.3))}px 'Segoe UI', sans-serif`;
    wctx.textAlign = "center";
    wctx.fillText("Load an MP3 or the demo track to see the waveform", w / 2, h / 2);
    wctx.textAlign = "left";
    return;
  }
  const d = duration();
  const a = trimStart(), b = trimEnd();
  const xFor = (t) => (t / d) * w;
  // Outside trim shading.
  wctx.fillStyle = "rgba(0,0,0,0.55)";
  wctx.fillRect(0, 0, xFor(a), h);
  wctx.fillRect(xFor(b), 0, w - xFor(b), h);
  // Bars.
  const barW = w / peaks.length;
  peaks.forEach((p, i) => {
    const t = (i / peaks.length) * d;
    const inTrim = t >= a && t <= b;
    wctx.fillStyle = inTrim ? "#4fc1ff" : "#3a4266";
    const bh = Math.max(3, p * (h - 22));
    wctx.fillRect(i * barW, (h - bh) / 2, Math.max(1, barW - 0.6), bh);
  });
  // Marker ticks.
  wctx.fillStyle = "#ff5ea8";
  for (const mk of state.markers) {
    wctx.fillRect(xFor(mk.time) - 1.5, 4, 3, 20);
  }
  // Trim handles.
  wctx.fillStyle = "#ffd166";
  wctx.fillRect(xFor(a) - 2, 0, 4, h);
  wctx.fillRect(xFor(b) - 2, 0, 4, h);
  // Playhead.
  const t = clamp(currentTime(), 0, d);
  wctx.fillStyle = "#ffffff";
  wctx.fillRect(xFor(t) - 1.5, 0, 3, h);
  wctx.beginPath();
  wctx.arc(xFor(t), 12, 7, 0, Math.PI * 2);
  wctx.fill();
}

wave.addEventListener("click", (ev) => {
  if (!audioBuffer) return;
  const rect = wave.getBoundingClientRect();
  const frac = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
  seek(frac * duration());
  drawWaveform();
});

/* ---------- export video ---------- */

async function exportVideo() {
  if (!audioBuffer) { setStatus("Load an MP3 or the demo track before exporting."); return; }
  if (player.exporting) return;
  if (typeof MediaRecorder === "undefined" || !stage.captureStream) {
    setStatus("This browser cannot record canvas video. Try Chrome or Edge.");
    return;
  }
  const ctx = ensureCtx();
  const candidates = [
    "video/mp4;codecs=avc1.640028,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  const mime = candidates.find((c) => MediaRecorder.isTypeSupported(c)) || "";
  const ext = mime.includes("mp4") ? "mp4" : "webm";

  pausePlayback();
  resetFxTracking();
  fx.scrollY = 0; fx.scrollX = 0;

  const audioDest = ctx.createMediaStreamDestination();
  const videoStream = stage.captureStream(30);
  const combined = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);
  const recorder = new MediaRecorder(combined, mime ? { mimeType: mime, videoBitsPerSecond: 12_000_000 } : undefined);
  const chunksOut = [];
  recorder.ondataavailable = (ev) => { if (ev.data.size) chunksOut.push(ev.data); };
  const done = new Promise((resolve) => { recorder.onstop = resolve; });

  player.exporting = true;
  const savedRate = player.rate;
  player.rate = 1;
  $("exportVideoBtn").disabled = true;
  const start = trimStart();
  const end = playEnd();
  const totalSecs = Math.max(0.5, end - start);
  setStatus(`Recording export in real time (${totalSecs.toFixed(1)}s). Keep this tab in front.`);

  recorder.start(250);
  startPlayback(start, audioDest);

  await new Promise((resolve) => {
    const check = () => {
      const t = currentTime();
      $("exportHint").textContent = `Recording... ${clamp(((t - start) / totalSecs) * 100, 0, 100).toFixed(0)}%`;
      if (t >= end || !player.playing) resolve();
      else setTimeout(check, 120);
    };
    check();
  });

  pausePlayback();
  recorder.stop();
  await done;
  player.rate = savedRate;
  player.exporting = false;
  $("exportVideoBtn").disabled = false;
  $("exportHint").textContent = "Export records in real time at 1080x1920.";

  const blob = new Blob(chunksOut, { type: mime || "video/webm" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `codestage-${state.filename.replace(/\.[^.]+$/, "")}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  setStatus(`Exported ${(blob.size / 1024 / 1024).toFixed(1)} MB ${ext.toUpperCase()} at 1080x1920. ` +
    (ext === "webm" ? "Instagram prefers MP4, so convert if the upload is rejected, or export from a browser with MP4 recording." : "Ready for Instagram."));
  seek(start);
}

/* ---------- persistence and project files ---------- */

const LS_KEY = "codestage-project-v1";
function projectData() {
  return {
    app: "codestage", version: 1,
    filename: state.filename, code: state.code, terminalLines: state.terminalLines,
    theme: state.theme, fontSize: state.fontSize,
    fxEnabled: state.fxEnabled, fxIntensity: state.fxIntensity,
    shakeEnabled: state.shakeEnabled, finaleEnabled: state.finaleEnabled,
    finaleDelay: state.finaleDelay, trimStart: state.trimStart, trimEnd: state.trimEnd,
    bpm: state.bpm, markers: state.markers,
  };
}
function applyProject(data) {
  if (!data || typeof data !== "object") return;
  for (const k of ["filename", "code", "terminalLines", "theme", "fontSize", "fxEnabled",
    "fxIntensity", "shakeEnabled", "finaleEnabled", "finaleDelay", "trimStart", "trimEnd", "bpm"]) {
    if (data[k] !== undefined) state[k] = data[k];
  }
  if (Array.isArray(data.markers)) {
    state.markers = data.markers
      .filter((m) => typeof m.time === "number" && typeof m.pos === "number")
      .map((m) => ({ id: markerSeq++, time: m.time, pos: m.pos }));
  }
  chunks = computeChunks(state.code);
  syncControlsFromState();
  afterMarkersChanged();
  resetFxTracking();
}
let saveTimer = null;
function saveLocal() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(LS_KEY, JSON.stringify(projectData())); } catch (e) { /* storage full or blocked */ }
  }, 250);
}
function loadLocal() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) applyProject(JSON.parse(raw));
  } catch (e) { /* ignore corrupt saves */ }
}

function downloadJson() {
  const blob = new Blob([JSON.stringify(projectData(), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "codestage-project.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  setStatus("Project exported. Audio is not included, so re-upload the MP3 after importing.");
}

/* ---------- UI wiring ---------- */

function syncTrimInputs() {
  $("trimStart").value = trimStart().toFixed(2);
  $("trimEnd").value = trimEnd().toFixed(2);
}

function syncControlsFromState() {
  $("filename").value = state.filename;
  $("code").value = state.code;
  $("terminalLines").value = state.terminalLines;
  $("themeSelect").value = state.theme;
  $("fontSize").value = state.fontSize;
  $("fontSizeLabel").textContent = `${state.fontSize}px`;
  $("fxEnabled").checked = state.fxEnabled;
  $("fxIntensity").value = state.fxIntensity;
  $("fxIntensityLabel").textContent = `${Number(state.fxIntensity).toFixed(2)}x`;
  $("shakeEnabled").checked = state.shakeEnabled;
  $("finaleEnabled").checked = state.finaleEnabled;
  $("finaleDelay").value = state.finaleDelay;
  $("bpm").value = state.bpm;
  syncTrimInputs();
}

function wireUi() {
  const drop = $("dropZone");
  drop.addEventListener("click", () => $("audioInput").click());
  drop.addEventListener("keydown", (ev) => { if (ev.key === "Enter") $("audioInput").click(); });
  $("audioInput").addEventListener("change", (ev) => handleAudioFile(ev.target.files[0]));
  ["dragenter", "dragover"].forEach((name) => drop.addEventListener(name, (ev) => {
    ev.preventDefault(); drop.classList.add("drag");
  }));
  ["dragleave", "drop"].forEach((name) => drop.addEventListener(name, (ev) => {
    ev.preventDefault(); drop.classList.remove("drag");
  }));
  drop.addEventListener("drop", (ev) => handleAudioFile(ev.dataTransfer.files[0]));
  document.addEventListener("dragover", (ev) => ev.preventDefault());
  document.addEventListener("drop", (ev) => ev.preventDefault());

  $("playBtn").addEventListener("click", togglePlay);
  $("stopBtn").addEventListener("click", () => { seek(trimStart()); drawWaveform(); });
  $("speedSelect").addEventListener("change", (ev) => {
    const wasPlaying = player.playing;
    const t = currentTime();
    player.rate = parseFloat(ev.target.value) || 1;
    if (wasPlaying) startPlayback(t);
  });
  $("trimStart").addEventListener("change", (ev) => {
    state.trimStart = Math.max(0, parseFloat(ev.target.value) || 0);
    syncTrimInputs(); drawWaveform(); saveLocal();
  });
  $("trimEnd").addEventListener("change", (ev) => {
    state.trimEnd = Math.max(0, parseFloat(ev.target.value) || 0);
    syncTrimInputs(); drawWaveform(); saveLocal();
  });

  $("filename").addEventListener("input", (ev) => { state.filename = ev.target.value || "Program.cs"; saveLocal(); });
  $("code").addEventListener("input", (ev) => {
    state.code = ev.target.value;
    chunks = computeChunks(state.code);
    state.markers = state.markers.filter((m) => m.pos <= state.code.length);
    state.tapIndex = clamp(state.tapIndex, 0, chunks.length);
    renderMarkers();
    resetFxTracking();
    saveLocal();
  });
  $("terminalLines").addEventListener("input", (ev) => { state.terminalLines = ev.target.value; saveLocal(); });
  $("themeSelect").addEventListener("change", (ev) => { state.theme = ev.target.value; saveLocal(); });
  $("fontSize").addEventListener("input", (ev) => {
    state.fontSize = parseInt(ev.target.value, 10);
    $("fontSizeLabel").textContent = `${state.fontSize}px`;
    saveLocal();
  });

  $("tapModeBtn").addEventListener("click", () => {
    state.tapMode = !state.tapMode;
    if (state.tapMode) {
      state.tapIndex = 0;
      setStatus("Tap mode on. Play the song and tap Space or M on each lyric word.");
    } else {
      setStatus("Tap mode off.");
    }
    $("tapModeBtn").textContent = state.tapMode ? "Stop tap-to-sync" : "Start tap-to-sync";
    $("tapModeBtn").classList.toggle("active", state.tapMode);
    updateTapProgress();
  });
  $("tapBtn").addEventListener("click", () => { if (!state.tapMode) $("tapModeBtn").click(); tapMarker(); });
  $("autoDistributeBtn").addEventListener("click", autoDistribute);
  $("clearMarkersBtn").addEventListener("click", () => {
    state.markers = [];
    state.tapIndex = 0;
    state.selectedMarkerId = null;
    afterMarkersChanged();
  });
  $("bpm").addEventListener("change", (ev) => { state.bpm = parseFloat(ev.target.value) || 120; saveLocal(); });
  let tempoTaps = [];
  $("tapTempoBtn").addEventListener("click", () => {
    const now = performance.now();
    tempoTaps = tempoTaps.filter((t) => now - t < 3000);
    tempoTaps.push(now);
    if (tempoTaps.length >= 2) {
      const span = (tempoTaps.at(-1) - tempoTaps[0]) / 1000;
      const bpm = Math.round(((tempoTaps.length - 1) / span) * 60);
      state.bpm = clamp(bpm, 30, 300);
      $("bpm").value = state.bpm;
      saveLocal();
      setStatus(`Tap tempo: ${state.bpm} BPM from ${tempoTaps.length} taps.`);
    } else {
      setStatus("Keep tapping on the beat...");
    }
  });
  $("beatGridBtn").addEventListener("click", beatGrid);

  $("fxEnabled").addEventListener("change", (ev) => { state.fxEnabled = ev.target.checked; saveLocal(); });
  $("fxIntensity").addEventListener("input", (ev) => {
    state.fxIntensity = parseFloat(ev.target.value);
    $("fxIntensityLabel").textContent = `${state.fxIntensity.toFixed(2)}x`;
    saveLocal();
  });
  $("shakeEnabled").addEventListener("change", (ev) => { state.shakeEnabled = ev.target.checked; saveLocal(); });
  $("finaleEnabled").addEventListener("change", (ev) => { state.finaleEnabled = ev.target.checked; saveLocal(); });
  $("finaleDelay").addEventListener("change", (ev) => { state.finaleDelay = parseFloat(ev.target.value) || 0; saveLocal(); });

  $("demoBtn").addEventListener("click", loadDemo);
  $("exportVideoBtn").addEventListener("click", exportVideo);
  $("exportProjectBtn").addEventListener("click", downloadJson);
  $("importProjectInput").addEventListener("change", async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    try {
      applyProject(JSON.parse(await file.text()));
      setStatus("Project imported. Re-upload the MP3 to hear it, markers are already in place.");
    } catch (err) {
      setStatus("That project file could not be read.");
    }
    ev.target.value = "";
  });

  document.addEventListener("keydown", (ev) => {
    const tag = (ev.target.tagName || "").toLowerCase();
    const typing = tag === "input" || tag === "textarea" || tag === "select" || ev.target.isContentEditable;
    if (typing) return;
    if (state.tapMode && (ev.code === "Space" || ev.key.toLowerCase() === "m")) {
      ev.preventDefault();
      tapMarker();
      return;
    }
    if ((ev.key === "ArrowLeft" || ev.key === "ArrowRight") && state.selectedMarkerId !== null) {
      const mk = state.markers.find((m) => m.id === state.selectedMarkerId);
      if (mk) {
        ev.preventDefault();
        mk.time = Math.max(0, Math.round((mk.time + (ev.key === "ArrowRight" ? 0.05 : -0.05)) * 1000) / 1000);
        afterMarkersChanged();
      }
      return;
    }
    if (ev.key.toLowerCase() === "p") togglePlay();
    if (ev.key.toLowerCase() === "r") { seek(trimStart()); drawWaveform(); }
  });
}

function togglePlay() {
  if (!audioBuffer) { setStatus("Load an MP3 or the demo track first."); return; }
  if (player.playing) {
    pausePlayback();
  } else {
    let from = currentTime();
    if (from >= playEnd() - 0.05 || from < trimStart()) from = trimStart();
    resetFxTracking();
    startPlayback(from);
  }
}

/* ---------- main loop ---------- */

function frame(nowMs) {
  if (player.playing && !player.exporting && currentTime() >= playEnd()) {
    pausePlayback();
    player.offset = playEnd();
  }
  drawStage(nowMs);
  drawWaveform();
  const t = currentTime();
  $("timeLabel").textContent = `${t.toFixed(2)} / ${duration().toFixed(2)}s`;
  requestAnimationFrame(frame);
}

wireUi();
loadLocal();
syncControlsFromState();
renderMarkers();
drawWaveform();
requestAnimationFrame(frame);
