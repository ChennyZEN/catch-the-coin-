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
      state === "practice" // [v1.9.1]
    )
      wanted = MUSIC.menu;
    else if (state === "countdown" || state === "playing") wanted = MUSIC.game;
  }
  for (const m of [MUSIC.menu, ...GAME_TRACKS]) {
    if (m === wanted) {
      if (m.paused && !m.failed) m.play().catch(() => {});
    } else if (!m.paused) {
      m.pause();
    }
  }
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
