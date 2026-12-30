/* Catch the Coin - effetti sonori e musica
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- EFFETTI SONORI (generati dal codice) ----
let audioCtx = null;
let audioUnlocked = false;
function unlockAudio() {
  audioUnlocked = true;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}
function beep(freq, duration, type = "square", volume = 0.08) {
  if (!soundOn || !audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume * settings.sfx, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}
// [v1.7.0] rumore filtrato (vento, frantumazione)
function noiseBurst(duration, volume, cutoff) {
  if (!soundOn || !audioCtx) return;
  const len = Math.floor(audioCtx.sampleRate * duration);
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  const gain = audioCtx.createGain();
  gain.gain.value = volume * settings.sfx;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  src.start();
}
const SFX = {
  click: () => beep(520, 0.06),
  collect: (pitch = 1) => beep(880 * pitch, 0.1),
  hit: () => beep(140, 0.3, "sawtooth", 0.12),
  gameover: () => {
    beep(300, 0.2, "triangle");
    setTimeout(() => beep(150, 0.5, "triangle"), 200);
  },
  tick: () => beep(440, 0.08),
  go: () => beep(880, 0.25, "square", 0.1),
  record: () => {
    beep(660, 0.12);
    setTimeout(() => beep(880, 0.12), 120);
    setTimeout(() => beep(1320, 0.3), 240);
  },
  gold: () => {
    beep(1175, 0.08);
    setTimeout(() => beep(1568, 0.14), 70);
  },
  power: () => {
    beep(660, 0.1, "triangle");
    setTimeout(() => beep(990, 0.16, "triangle"), 90);
  },
  shieldBreak: () => beep(240, 0.2, "triangle", 0.12),
  warning: () => {
    beep(600, 0.15, "sawtooth", 0.06);
    setTimeout(() => beep(800, 0.15, "sawtooth", 0.06), 180);
  },
  // [v1.7.0]
  graze: (chain = 1) => beep(1200 + chain * 150, 0.07, "triangle", 0.09),
  // [v1.9.1] Perfect Dodge (solo Allenamento)
  perfect: () => {
    beep(1568, 0.06, "triangle", 0.1);
    setTimeout(() => beep(2093, 0.12, "triangle", 0.1), 60);
  },
  fever: () => {
    [523, 659, 784, 1047].forEach((f, i) =>
      setTimeout(() => beep(f, 0.14, "square", 0.09), i * 70)
    );
  },
  feverEnd: () => beep(330, 0.25, "triangle", 0.08),
  expire: () => beep(520, 0.09, "triangle", 0.05), // [v1.8.3] bonus in scadenza
  dash: () => noiseBurst(0.12, 0.12, 2400), // [v1.9.2]
  wind: () => noiseBurst(1.1, 0.18, 600),
  shatter: () => {
    noiseBurst(0.35, 0.22, 2500);
    beep(180, 0.25, "sawtooth", 0.1);
  },
  // [v2.0.0] Re dei Pipistrelli
  roar: () => {
    noiseBurst(0.9, 0.2, 500);
    beep(110, 0.7, "sawtooth", 0.1);
    setTimeout(() => beep(73, 0.8, "sawtooth", 0.09), 160);
  },
  bossHit: () => beep(196 + Math.random() * 40, 0.07, "square", 0.06),
  dive: () => noiseBurst(0.5, 0.2, 1400),
  bossDie: () => {
    noiseBurst(1.6, 0.25, 900);
    [220, 165, 110, 55].forEach((f, i) => setTimeout(() => beep(f, 0.4, "sawtooth", 0.1), i * 180));
  },
  thunder: () => noiseBurst(1.4, 0.1, 260),
  glitch: () => {
    noiseBurst(0.08, 0.12, 6000);
    beep(60 + Math.random() * 900, 0.05, "square", 0.04);
  }
};

// ---- MUSICA DI SOTTOFONDO (file in Assets/) ----
function makeMusic(src, loop = true) {
  const a = new Audio(src);
  a.loop = loop;
  a.volume = CONFIG.musicVolume;
  a.failed = false;
  a.addEventListener("error", () => {
    a.failed = true;
    console.warn("Musica non caricata: " + src);
    if (GAME_TRACKS.includes(a)) nextGameTrack(a); // [v1.9.1] si passa all'altra traccia
  });
  if (!loop) a.addEventListener("ended", () => nextGameTrack(a)); // [v1.9.1]
  return a;
}
// [v2.0.0] musica del Re dei Pipistrelli: due versioni della stessa composizione, lunghe uguali.
// Fase 1 = "The Hollow Protocol", fase 2 (sotto il 25%) = "The Hollow Protocol (Corrupted)": il passaggio avviene
// nello stesso punto del brano, così la melodia che il giocatore conosce continua.
const BOSS_TRACKS = [
  makeMusic("Assets/music_boss1.mp3", true),
  makeMusic("Assets/music_boss2.mp3", true)
];
// [v1.9.1] due tracce di gioco in alternanza: prima, seconda, di nuovo prima e così via
const GAME_TRACKS = [
  makeMusic("Assets/music_game.mp3", false),
  makeMusic("Assets/music_game2.mp3", false)
];
let gameTrack = 0;
function nextGameTrack(from) {
  if (from !== GAME_TRACKS[gameTrack]) return; // evento di una traccia non più attiva
  const next = (gameTrack + 1) % GAME_TRACKS.length;
  if (!GAME_TRACKS[next].failed) gameTrack = next; // se l'altra manca, si ripete la stessa
  GAME_TRACKS[gameTrack].currentTime = 0;
}
function restartGameMusic() {
  for (const m of GAME_TRACKS) {
    if (!m.paused) m.pause();
    m.currentTime = 0;
  }
  gameTrack = GAME_TRACKS[0].failed && !GAME_TRACKS[1].failed ? 1 : 0;
}
const MUSIC = {
  menu: makeMusic("Assets/music_menu.mp3"),
  get game() {
    return GAME_TRACKS[gameTrack]; // traccia di gioco attuale
  }
};
function syncMusic() {
  let wanted = null;
  if (soundOn && audioUnlocked) {
    if (
      state === "menu" ||
      state === "skins" ||
      state === "howto" ||
      state === "stats" ||
      state === "settings" ||
      state === "progress" || // [audit] anche Progressi ha la musica del menu
      state === "welcome" || // [v1.7.2]
      state === "codex" ||
      state === "access" ||
      state === "data" ||
      state === "social" || // [v1.9.3]
      state === "practice" || // [v1.9.1]
      state === "bosstut" // [v2.0.0]
    )
      wanted = MUSIC.menu;
    else if (state === "countdown" || state === "playing" || state === "expchoice")
      wanted = bossMusicWanted() || MUSIC.game; // [v2.0.0] arena del boss
  }
  const fading = bossMusicFade(wanted); // [v2.0.0] passaggio fase 1 -> fase 2
  for (const m of [MUSIC.menu, ...GAME_TRACKS, ...BOSS_TRACKS]) {
    if (m === wanted || m === fading) {
      if (m.paused && !m.failed) m.play().catch(() => {});
    } else if (!m.paused) {
      m.pause();
    }
  }
  bossMusicGlitch(wanted); // [v2.0.0] la fase 2 corrompe la propria musica
}
// [v1.7.0] la velocità della musica dipende dallo stage e dalla frenesia
function applyMusicRate() {
  const rate =
    Math.min(CONFIG.musicRateMax, 1 + stage * 0.04) + (feverActive() ? CONFIG.feverMusicRate : 0);
  for (const m of GAME_TRACKS) m.playbackRate = rate; // [v1.9.1] stessa velocità per le due tracce
}
function applyVolumes() {
  MUSIC.menu.volume = settings.music;
  for (const m of GAME_TRACKS) m.volume = settings.music; // [v1.9.1]
  for (const m of BOSS_TRACKS) m.volume = settings.music; // [v2.0.0]
  volMusic.forEach((s) => {
    s.value = Math.round(settings.music * 100);
  });
  volSfx.forEach((s) => {
    s.value = Math.round(settings.sfx * 100);
  });
}
volMusic.forEach((s) => {
  s.addEventListener("input", () => {
    settings.music = s.value / 100;
    applyVolumes();
    saveSettings();
  });
});
volSfx.forEach((s) => {
  s.addEventListener("input", () => {
    settings.sfx = s.value / 100;
    applyVolumes();
    saveSettings();
  });
  s.addEventListener("change", () => {
    unlockAudio();
    SFX.click();
  });
});
applyVolumes();

// ---- [v2.0.0] MUSICA DEL BOSS E CORRUZIONE ----
// Solo presentazione: nulla di questo tocca la simulazione o i semi (usa Math.random e l'orologio).
const bossMusic = { phase: 0, from: null, fadeStart: 0, glitchAt: 0, glitchEnd: 0, kind: "", graph: null };
const BOSS_FADE_MS = 1400;
function bossMusicWanted() {
  let ph = 0;
  if (boss.on && !bossIsGuard()) ph = boss.phase; // [v2.2.0] con la Sentinella resta la musica di gioco
  else if (mode === "practice" && practice.boss) ph = practice.boss; // conto alla rovescia
  if (!ph) return null;
  const tr = BOSS_TRACKS[ph - 1];
  return tr.failed ? null : tr;
}
function bossMusicStart(phase) {
  bossMusic.phase = phase;
  bossMusic.from = null;
  for (const m of BOSS_TRACKS) {
    if (m === BOSS_TRACKS[phase - 1] && !m.paused) continue; // già partita nel conto alla rovescia
    if (!m.paused) m.pause();
    m.currentTime = 0;
    m.playbackRate = 1;
    m.volume = settings.music;
  }
}
// fase 2: la seconda traccia riparte dallo stesso punto della prima e la sostituisce in dissolvenza
function bossMusicPhase2() {
  const a = BOSS_TRACKS[0],
    b = BOSS_TRACKS[1];
  bossMusic.phase = 2;
  if (b.failed) return;
  try {
    const dur = b.duration || a.duration || 0;
    b.currentTime = dur ? a.currentTime % dur : a.currentTime;
  } catch (e) {}
  b.volume = 0;
  bossMusic.from = a;
  bossMusic.fadeStart = performance.now();
  bossMusicGraph(b);
}
// restituisce la traccia che sta sfumando (va lasciata suonare) e regola i volumi
function bossMusicFade(wanted) {
  const from = bossMusic.from;
  if (!from) return null;
  const k = Math.min(1, (performance.now() - bossMusic.fadeStart) / BOSS_FADE_MS);
  if (k >= 1 || wanted !== BOSS_TRACKS[1]) {
    bossMusic.from = null;
    from.volume = settings.music;
    BOSS_TRACKS[1].volume = settings.music;
    if (!from.paused) from.pause();
    return null;
  }
  from.volume = settings.music * (1 - k);
  BOSS_TRACKS[1].volume = settings.music * k;
  return from;
}
// Collegamento Web Audio della fase 2 (solo da http/https: con file:// il browser
// renderebbe muta la traccia). Segnale pulito + ramo "rotto" (distorsione e filtro che oscilla)
// il cui volume sale con la corruzione: la melodia resta sempre riconoscibile.
function bossMusicGraph(el) {
  if (bossMusic.graph || !audioCtx || !location.protocol.startsWith("http")) return;
  try {
    const src = audioCtx.createMediaElementSource(el);
    const dry = audioCtx.createGain();
    const wet = audioCtx.createGain();
    const shaper = audioCtx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.round(x * 6) / 6; // pochi livelli: suono "a bit"
    }
    shaper.curve = curve;
    const filt = audioCtx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.value = 1200;
    filt.Q.value = 0.8;
    dry.gain.value = 1;
    wet.gain.value = 0;
    src.connect(dry);
    dry.connect(audioCtx.destination);
    src.connect(shaper);
    shaper.connect(filt);
    filt.connect(wet);
    wet.connect(audioCtx.destination);
    bossMusic.graph = { dry, wet, filt };
  } catch (e) {
    bossMusic.graph = null;
  }
}
// piccoli "guasti" della traccia della fase 2: balbettio (salti indietro di pochi centesimi
// di secondo), nastro che rallenta, buchi di volume. Con effetti del boss ridotti restano
// solo i più leggeri. Mai in pausa, nei menu o con il suono spento.
function bossMusicGlitch(wanted) {
  const tr = BOSS_TRACKS[1];
  const g = bossMusic.graph;
  const now = performance.now();
  const on = wanted === tr && !tr.paused && boss.corrupt > 0 && state === "playing";
  if (g) {
    const base = on ? 0.18 + 0.22 * boss.corrupt : 0;
    const burst = on && now < bossMusic.glitchEnd ? 0.55 : 0;
    g.wet.gain.value = Math.min(0.8, base + burst);
    g.dry.gain.value = on && now < bossMusic.glitchEnd && bossMusic.kind === "drop" ? 0.25 : 1;
    if (on) g.filt.frequency.value = 900 + 700 * Math.sin(now / 310);
  }
  if (!on) {
    if (tr.playbackRate !== 1 && bossMusic.kind === "tape") tr.playbackRate = 1;
    return;
  }
  if (now < bossMusic.glitchEnd) {
    if (bossMusic.kind === "stutter" && now - bossMusic.lastJump > 95 && bossMusic.jumps > 0) {
      bossMusic.lastJump = now;
      bossMusic.jumps--;
      try {
        tr.currentTime = bossMusic.mark;
      } catch (e) {}
    } else if (bossMusic.kind === "tape") {
      const k = (bossMusic.glitchEnd - now) / 320;
      tr.preservesPitch = false;
      tr.playbackRate = Math.max(0.6, 1 - 0.4 * (1 - k));
    }
    return;
  }
  if (bossMusic.kind === "tape") {
    tr.playbackRate = 1;
    bossMusic.kind = "";
  }
  if (!bossMusic.glitchAt) bossMusic.glitchAt = now + 1500;
  if (now < bossMusic.glitchAt) return;
  const full = settings.bossFx && !REDUCED;
  const r = Math.random();
  bossMusic.kind = !full ? "drop" : r < 0.4 ? "stutter" : r < 0.7 ? "tape" : "drop";
  bossMusic.glitchEnd = now + (bossMusic.kind === "stutter" ? 330 : bossMusic.kind === "tape" ? 320 : 140);
  bossMusic.glitchAt = now + (full ? 2200 + Math.random() * 2600 : 5000 + Math.random() * 3000);
  bossMusic.mark = tr.currentTime;
  bossMusic.lastJump = now;
  bossMusic.jumps = 3;
  boss.glitchVis = 0.18; // anche lo schermo "salta" insieme alla musica
  SFX.glitch();
}
