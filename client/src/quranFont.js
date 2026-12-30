import { useEffect, useSyncExternalStore } from 'react';

// Tried in order. For the fastest first load, copy the .woff2 files to
// public/fonts/mushaf-woff2 and uncomment the first line.
const FONT_BASES = [
  // '/fonts/mushaf-woff2',
  'https://raw.githubusercontent.com/mustafa0x/qpc-fonts/f93bf5f3/mushaf-woff2',
];
const TOTAL_PAGES = 604;
const MAX_FONTS = 12; // page fonts kept in memory
const ATTEMPTS = 3;
const TIMEOUT_MS = 15000;

const faces = new Map(); // page -> FontFace, least recently used first
const requests = new Map(); // page -> promise
const statuses = new Map(); // page -> 'loading' | 'ready' | 'error'
const users = new Map(); // page -> number of mounted components showing it
const listeners = new Set();

export const fontFamily = (page) => `QuranPage${page}`;

const setStatus = (page, status) => {
  statuses.set(page, status);
  listeners.forEach((listener) => listener());
};

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Free memory on weak phones: drop old fonts that nothing on screen is using.
function trim() {
  for (const [page, face] of faces) {
    if (faces.size <= MAX_FONTS) return;
    if (users.get(page)) continue;
    document.fonts.delete(face);
    faces.delete(page);
    requests.delete(page);
    statuses.delete(page);
  }
}

// Download the whole file first, then register the font from memory.
async function download(page, priority) {
  const file = `QCF_P${String(page).padStart(3, '0')}.woff2`;
  let lastError;

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (attempt) await wait(1000 * attempt);

    for (const base of FONT_BASES) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

      try {
        const response = await fetch(`${base}/${file}`, {
          cache: attempt ? 'reload' : 'force-cache',
          signal: controller.signal,
          priority,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const face = new FontFace(fontFamily(page), await response.arrayBuffer());
        await face.load();
        return face;
      } catch (err) {
        lastError = err;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  throw lastError;
}

// priority 'low' is for preloading pages the user has not reached yet
export function loadQuranFont(page, priority = 'auto') {
  if (!(page >= 1 && page <= TOTAL_PAGES)) return Promise.resolve();

  const face = faces.get(page);
  if (face) {
    faces.delete(page);
    faces.set(page, face); // mark as recently used
  }
  if (requests.has(page)) return requests.get(page);

  setStatus(page, 'loading');

  const request = download(page, priority)
    .then((loaded) => {
      document.fonts.add(loaded);
      faces.set(page, loaded);
      setStatus(page, 'ready');
      trim();
    })
    .catch((err) => {
      console.error(`Failed to load font for page ${page}:`, err);
      requests.delete(page); // allow a retry
      setStatus(page, 'error');
    });

  requests.set(page, request);
  return request;
}

export function useQuranFont(page) {
  const status = useSyncExternalStore(subscribe, () => statuses.get(page) || 'loading');

  useEffect(() => {
    users.set(page, (users.get(page) || 0) + 1);
    loadQuranFont(page);
    return () => users.set(page, users.get(page) - 1);
  }, [page]);

  return status;
}
