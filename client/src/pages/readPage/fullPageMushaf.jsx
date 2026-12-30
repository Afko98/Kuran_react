import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSwipeable } from 'react-swipeable';
import { api_git } from '../../api';
import { loadQuranFont } from '../../quranFont';
import PageHeader from './pageHeader';
import VersePage from './versePage';
import './fullPageMushaf.css';

const TOTAL_PAGES = 604;
const MAX_CACHED = 30;
const pageCache = new Map(); // page number -> { lines, chapter }
const pending = new Map();

const wrap = (n) => ((n - 1 + TOTAL_PAGES) % TOTAL_PAGES) + 1;

function parsePage(page) {
  const linesMap = new Map();

  page.chapters.forEach(chapter => {
    if (chapter.beginning_of_surah) {
      const lineNumber = chapter.verses[0]?.words?.[0]?.line_number;
      const noBismillah = chapter.chapter_id == 1 || chapter.chapter_id == 9;
      const offset = noBismillah ? 1 : 2;

      linesMap.set(lineNumber - offset, {
        line_number: lineNumber - offset,
        words: [{ text: 'surah' + String(chapter.chapter_id).padStart(3, '0') + String.fromCharCode(0xe000) }],
        surah_name: true,
      });
      if (!noBismillah) {
        linesMap.set(lineNumber - 1, {
          line_number: lineNumber - 1,
          words: [{ text: String.fromCharCode(0xfc21) }],
          bismillah: true,
        });
      }
    }

    chapter.verses.forEach(verse => {
      verse.words.forEach(word => {
        const lineNumber = word.line_number;
        if (!linesMap.has(lineNumber)) {
          linesMap.set(lineNumber, { line_number: lineNumber, words: [] });
        }
        linesMap.get(lineNumber).words.push({
          text: word.text,
          text_uthmani: word.text_uthmani,
          verse_id: verse.id,
        });
      });
    });
  });

  return {
    lines: Array.from(linesMap.values()).sort((a, b) => a.line_number - b.line_number),
    chapter: page.chapters[0].chapter_id,
  };
}

// Cached, and never requested twice at the same time.
function loadPage(number) {
  if (pageCache.has(number)) return Promise.resolve(pageCache.get(number));

  if (!pending.has(number)) {
    const request = api_git.get(`/pages/${number}.json`)
      .then(({ data }) => {
        if (!data?.chapters) throw new Error(`Page ${number} has no data`);
        const parsed = parsePage(data);
        pageCache.set(number, parsed);
        if (pageCache.size > MAX_CACHED) pageCache.delete(pageCache.keys().next().value);
        return parsed;
      })
      .finally(() => pending.delete(number));
    pending.set(number, request);
  }
  return pending.get(number);
}

function FullPageMushaf() {
  const navigate = useNavigate();
  const { page_id } = useParams();
  const pageNumber = Number(page_id);

  const [loaded, setLoaded] = useState({ page: null, data: null, error: false });
  const [attempt, setAttempt] = useState(0);
  const [pages_l, setPages_l] = useState(
    () => JSON.parse(localStorage.getItem('bookmarkPages')) || []
  );
  const [audioEdition, setAudioEdition] = useState(
    () => localStorage.getItem('audioEdition') || 'ar.alafasy'
  );
  const directionRef = useRef(0); // -1 = next page, 1 = previous page
  const slideRef = useRef(null);

  // Never show one page's text with another page's font.
  const data = pageCache.get(pageNumber) || (loaded.page === pageNumber ? loaded.data : null);
  const failed = !data && loaded.page === pageNumber && loaded.error;

  useEffect(() => {
    let active = true;
    let timer;
    setLoaded((s) => (s.error ? { page: null, data: null, error: false } : s)); // for retry
    loadQuranFont(pageNumber); // downloads alongside the page data

    loadPage(pageNumber)
      .then((result) => {
        if (!active) return;
        setLoaded({ page: pageNumber, data: result, error: false });
        localStorage.setItem('prevReadPage', pageNumber);
        localStorage.setItem('lastReadChapter', result.chapter);

        // Get the neighbours ready, so the next swipe is instant.
        timer = setTimeout(() => {
          [wrap(pageNumber + 1), wrap(pageNumber - 1)].forEach((neighbour) => {
            loadPage(neighbour).catch(() => {});
            loadQuranFont(neighbour, 'low');
          });
        }, 250);
      })
      .catch((err) => {
        console.error(err);
        if (active) setLoaded({ page: pageNumber, data: null, error: true });
      });

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pageNumber, attempt]);

  // Short GPU-only slide, no animation library needed.
  useLayoutEffect(() => {
    if (!directionRef.current) return;
    const from = directionRef.current > 0 ? 300 : -300;
    slideRef.current?.animate?.(
      [{ transform: `translateX(${from}px)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }],
      { duration: 150, easing: 'ease-out' }
    );
  }, [pageNumber]);

  const savePages = useCallback((change) => {
    setPages_l((list) => {
      const next = change(list);
      localStorage.setItem('bookmarkPages', JSON.stringify(next));
      return next;
    });
  }, []);

  const addPage = useCallback(
    (page) => savePages((list) => (list.includes(page) ? list : [...list, page])),
    [savePages]
  );

  const removePage = useCallback(
    (page) => savePages((list) => list.filter(p => p !== page)),
    [savePages]
  );

  const goToNextPage = () => {
    directionRef.current = -1;
    navigate(`/page/${wrap(pageNumber + 1)}`);
  };

  const goToPrevPage = () => {
    directionRef.current = 1;
    navigate(`/page/${wrap(pageNumber - 1)}`);
  };

  // RTL: swipe right = next, swipe left = previous
  const swipeHandlers = useSwipeable({
    onSwipedLeft: goToPrevPage,
    onSwipedRight: goToNextPage,
    preventScrollOnSwipe: false,
    trackTouch: true,
    trackMouse: false,
    delta: 50,
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '12px' }}>
      <PageHeader
        booked={pages_l.includes(page_id)}
        addPage={addPage}
        removePage={removePage}
        audioEdition={audioEdition}
        setAudioEdition={setAudioEdition}
      />

      <div {...swipeHandlers} style={{ flex: 1, position: 'relative', minHeight: 0 }}>
        <div
          ref={slideRef}
          style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}
        >
          <div className="chapter_page_container_page">
            {failed ? (
              <button type="button" onClick={() => setAttempt(n => n + 1)}>
                Stranica se nije učitala. Pokušaj ponovo.
              </button>
            ) : (
              <VersePage key={page_id} verse={data?.lines} pageNumber={page_id} audioEdition={audioEdition} />
            )}
          </div>

          <div>
            <div className="h_line" style={{ width: '86%', margin: 'auto' }}></div>
            <div className="full_page_footer_buttons_container">
              <button className="btn" onClick={goToNextPage}>
                <ChevronLeft />
              </button>

              <span>{page_id}</span>

              <button className="btn" onClick={goToPrevPage}>
                <ChevronRight />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default FullPageMushaf;
