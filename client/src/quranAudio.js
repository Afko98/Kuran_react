import { useSyncExternalStore } from 'react';

// One audio player for the whole app. A component reads only the value it needs,
// so playback progress re-renders just the progress bar, not every verse or word.
const audio = new Audio();
const listeners = new Set();
const endedListeners = new Set();
let state = { id: null, playing: false, open: false, time: 0, duration: 0, rate: 1 };
let preferredRate = 1; // chosen in the page view

function update(patch) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

audio.addEventListener('play', () => update({ playing: true, open: true }));
audio.addEventListener('pause', () => update({ playing: false }));
audio.addEventListener('error', () => update({ playing: false }));
audio.addEventListener('timeupdate', () => update({ time: audio.currentTime }));
audio.addEventListener('durationchange', () =>
  update({ duration: Number.isFinite(audio.duration) ? audio.duration : 0 }),
);
audio.addEventListener('ended', () => {
  update({ playing: false, open: false, time: 0 });
  endedListeners.forEach((listener) => listener(state.id));
});

export const useAudio = (select) => useSyncExternalStore(subscribe, () => select(state));

const start = () => audio.play()?.catch(() => {});

// Plays the ayah, or pauses it if it is already playing.
export function playAyah(id, edition, rate = preferredRate) {
  if (state.id === id && !audio.paused) {
    audio.pause();
    return;
  }
  audio.pause();
  audio.src = `https://cdn.islamic.network/quran/audio/64/${edition}/${id}.mp3`;
  audio.defaultPlaybackRate = rate;
  audio.playbackRate = rate;
  update({ id, rate, time: 0, duration: 0 });
  start();
}

export const togglePlay = () => (audio.paused ? start() : audio.pause());

export const seek = (time) => {
  audio.currentTime = time;
  update({ time });
};

export const stopAudio = () => {
  audio.pause();
  update({ open: false, time: 0 });
};

export const setRate = (rate) => {
  preferredRate = rate;
  audio.defaultPlaybackRate = rate;
  audio.playbackRate = rate;
  update({ rate });
};

export const onAudioEnded = (listener) => {
  endedListeners.add(listener);
  return () => endedListeners.delete(listener);
};

export const formatTime = (time) => {
  if (!time || isNaN(time)) return '0:00';
  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};
