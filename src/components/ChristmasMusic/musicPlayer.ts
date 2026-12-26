/**
 * Plays the Christmas music recording in public/audio, quietly and on loop.
 * One shared player for the whole site, so it keeps going between pages.
 */

const MUSIC_SRC = "/audio/christmas-music.m4a";
/** Low enough to read along with */
const VOLUME = 0.25;
const FADE_IN_MS = 3000;
const FADE_OUT_MS = 400;
/** Where the long track was, so a reload continues instead of restarting */
const POSITION_KEY = "parztech-music-position";
const POSITION_SAVE_EVERY_S = 5;
/** Marks the header button; clicks on it are left to its own handler */
export const TOGGLE_ATTRIBUTE = "data-music-toggle";

/** "blocked": the browser wants a click first; "failed": it can't play at all */
type PlayResult = "playing" | "blocked" | "failed";

type PlayerState = {
  audio: HTMLAudioElement | null;
  /** True while sound is coming out, kept in step with the element itself */
  playing: boolean;
  /** True during the fade-out, while the element itself is still running */
  stopping: boolean;
  autoplayArmed: boolean;
  fadeTimer: number;
  starting: Promise<PlayResult> | null;
  listeners: Set<() => void>;
};

/**
 * Kept on the window rather than in this module, so there is only ever one
 * player per tab: when this file is reloaded (hot reload while developing)
 * the new copy takes over the same audio instead of losing track of it and
 * leaving music that the button can no longer stop.
 */
const shared = globalThis as typeof globalThis & {
  __parztechMusic?: PlayerState;
};
const state = (shared.__parztechMusic ??= {
  audio: null,
  playing: false,
  stopping: false,
  autoplayArmed: false,
  fadeTimer: 0,
  starting: null,
  listeners: new Set(),
});

const notify = () => {
  for (const listener of state.listeners) listener();
};

/** localStorage, or null where the browser blocks it (some private modes) */
function getStorage() {
  try {
    return window.localStorage;
  } catch (error) {
    console.warn("Music position won't be remembered:", error);
    return null;
  }
}

function fadeTo(
  el: HTMLAudioElement,
  target: number,
  ms: number,
  done?: () => void,
) {
  clearInterval(state.fadeTimer);
  const from = el.volume;
  const startedAt = performance.now();
  state.fadeTimer = window.setInterval(() => {
    const t = Math.min(1, (performance.now() - startedAt) / ms);
    el.volume = from + (target - from) * t;
    if (t === 1) {
      clearInterval(state.fadeTimer);
      done?.();
    }
  }, 50);
}

function markPlaying(el: HTMLAudioElement) {
  // A late "playing" event must not undo switching the music off
  if (state.playing || state.stopping) return;
  state.playing = true;
  fadeTo(el, VOLUME, FADE_IN_MS);
  notify();
}

function getAudio() {
  if (state.audio) return state.audio;
  const el = new Audio(MUSIC_SRC);
  el.loop = true;
  el.preload = "none";
  el.volume = 0;

  const storage = getStorage();
  const saved = Number(storage?.getItem(POSITION_KEY));
  if (saved > 0) {
    el.addEventListener(
      "loadedmetadata",
      () => {
        if (saved < el.duration) el.currentTime = saved;
      },
      { once: true },
    );
  }
  let lastSaved = 0;
  el.addEventListener("timeupdate", () => {
    if (Math.abs(el.currentTime - lastSaved) < POSITION_SAVE_EVERY_S) return;
    lastSaved = el.currentTime;
    storage?.setItem(POSITION_KEY, String(Math.floor(el.currentTime)));
  });

  // The button follows what the audio really does, including pauses from
  // keyboard media keys, headphones or the browser's own controls
  el.addEventListener("playing", () => markPlaying(el));
  el.addEventListener("pause", () => {
    if (!state.playing) return;
    state.playing = false;
    notify();
  });

  state.audio = el;
  return el;
}

function play() {
  const el = getAudio();
  state.stopping = false;
  // Several quick gestures shouldn't start it more than once
  state.starting ??= el
    .play()
    .then((): PlayResult => {
      // Covers being turned back on during the fade-out: the audio never
      // paused, so no "playing" event will bring the volume back
      markPlaying(el);
      return "playing";
    })
    .catch((error: unknown): PlayResult => {
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        return "blocked";
      }
      console.warn(`Christmas music couldn't play ${MUSIC_SRC}:`, error);
      return "failed";
    })
    .finally(() => {
      state.starting = null;
    });
  return state.starting;
}

function stop() {
  const el = state.audio;
  if (!el) return;
  // The button turns off at once; the sound fades out quickly behind it
  state.playing = false;
  state.stopping = true;
  notify();
  fadeTo(el, 0, FADE_OUT_MS, () => {
    if (!state.stopping) return;
    state.stopping = false;
    el.pause();
  });
}

export function subscribeMusic(listener: () => void) {
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}

export const isMusicPlaying = () => state.playing;

/** For the header button; the choice lasts for this visit only */
export function toggleMusic() {
  if (state.playing) stop();
  else void play();
}

/**
 * Starts the music by itself on every visit. Browsers only allow sound once
 * the visitor has interacted with the site, so when the first attempt is
 * blocked it starts on their first click, tap or key press. Runs once per
 * tab, so switching it off isn't undone by changing pages.
 */
export function armAutoplay() {
  if (state.autoplayArmed || state.playing) return;
  state.autoplayArmed = true;

  const events = ["pointerdown", "keydown", "touchend"] as const;
  const disarm = () => {
    for (const type of events) {
      window.removeEventListener(type, onGesture, true);
    }
  };
  const tryPlay = () =>
    void play().then((result) => {
      if (result !== "blocked") disarm();
    });
  const onGesture = (event: Event) => {
    const onToggle =
      event.target instanceof Element &&
      event.target.closest(`[${TOGGLE_ATTRIBUTE}]`);
    if (onToggle) disarm();
    else tryPlay();
  };
  for (const type of events) window.addEventListener(type, onGesture, true);
  tryPlay();
}
