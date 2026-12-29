import { useEffect, useSyncExternalStore } from 'react';

// The first source is tried first, the next ones are fallbacks.
const FONT_BASES = [
  // '/fonts/mushaf-woff2', // most reliable: copy the .woff2 files to public/fonts/mushaf-woff2 and uncomment
  'https://raw.githubusercontent.com/mustafa0x/qpc-fonts/f93bf5f3/mushaf-woff2',
];
const TOTAL_PAGES = 604;
const ATTEMPTS = 3;
const TIMEOUT_MS = 15000;

const requests = new Map(); // page -> promise
const statuses = new Map(); // page -> 'loading' | 'ready' | 'error'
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

// Download the whole file first, then register the font from memory.
async function downloadFont(page) {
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
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const face = new FontFace(fontFamily(page), await response.arrayBuffer());
        await face.load();
        document.fonts.add(face);
        return;
      } catch (err) {
        lastError = err;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  throw lastError;
}

export function loadQuranFont(page) {
  if (page < 1 || page > TOTAL_PAGES) return Promise.resolve();
  if (requests.has(page)) return requests.get(page);

  setStatus(page, 'loading');

  const request = downloadFont(page)
    .then(() => setStatus(page, 'ready'))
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
    loadQuranFont(page);
  }, [page]);

  return status;
}