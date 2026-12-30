import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api_git } from '../../api';
import { loadQuranFont } from '../../quranFont';
import { playAyah, stopAudio, onAudioEnded } from '../../quranAudio';
import './fullChapter.css';
import Verse from './verse';
import ChapterHeader from './chapterHeader';

const MAX_PAGES = 6; // pages kept in the DOM

// First mushaf page of every surah, so its font downloads together with the text.
const FIRST_PAGE = [
  1, 2, 50, 77, 106, 128, 151, 177, 187, 208, 221, 235, 249, 255, 262, 267, 282, 293, 305, 312,
  322, 332, 342, 350, 359, 367, 377, 385, 396, 404, 411, 415, 418, 428, 434, 440, 446, 453, 458, 467,
  477, 483, 489, 496, 499, 502, 507, 511, 515, 518, 520, 523, 526, 528, 531, 534, 537, 542, 545, 549,
  551, 553, 554, 556, 558, 560, 562, 564, 566, 568, 570, 572, 574, 575, 577, 578, 580, 582, 583, 585,
  586, 587, 587, 589, 590, 591, 591, 592, 593, 594, 595, 595, 596, 596, 597, 597, 598, 598, 599, 599,
  600, 600, 601, 601, 601, 602, 602, 602, 603, 603, 603, 604, 604, 604,
];

// Kept outside the component, so going back to a surah is instant.
const chapterCache = new Map();

async function loadChapter(id) {
  if (!chapterCache.has(id)) {
    const response = await api_git.get(`/chapters/${id}.json`);
    chapterCache.set(id, response.data.chapter);
  }
  return chapterCache.get(id);
}

function BismillahText() {
  return (
    <span className='arabic' style={{ fontSize: 'min(calc(var(--font-size-arabic, 16px) + 10px), 58px)', fontFamily: 'Bismillah', display: 'flex', justifyContent: 'center', alignContent: 'top' }}>
      {String.fromCharCode(0xfc21)}
    </span>
  );
}

function SurahName({ number }) {
  return (
    <div className='arabic' style={{ fontSize: 'calc(var(--font-size-arabic, 16px) + 10px)', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      <span style={{ fontFamily: 'Bismillah' }}>{String.fromCharCode(0x004f)}</span>
      <span style={{ fontFamily: 'SurahNames' }}>{String.fromCharCode(0xe000)}</span>
      <span style={{ fontFamily: 'SurahNames' }}>surah{String(number).padStart(3, '0')}</span>
      <span style={{ fontFamily: 'Bismillah' }}>{String.fromCharCode(0x004e)}</span>
    </div>
  );
}

function FullChapter() {
  const navigate = useNavigate();
  const { chapter_id } = useParams();
  const number = Number(chapter_id);

  const [view, setView] = useState(null); // { id, chapter, start, end } pages on screen
  const [bookmarks, setBookmarks] = useState(
    () => JSON.parse(localStorage.getItem('bookmarkVerses')) || []
  );
  const [audioEdition, setAudioEdition] = useState(
    () => localStorage.getItem('audioEdition') || 'ar.alafasy'
  );
  const [isAutoplayEnabled, setIsAutoplayEnabled] = useState(false);
  const [showWordTranslation, setShowWordTranslation] = useState(
    () => localStorage.getItem('showWordTranslation') === 'true'
  );

  const containerRef = useRef(null);
  const headerRef = useRef(null);
  const topRef = useRef(null);
  const bottomRef = useRef(null);
  const lastScrollYRef = useRef(0);
  const anchorRef = useRef(null); // verse that must not move when pages change
  const jumpRef = useRef(null); // verse to scroll to after the next render
  const editionRef = useRef(audioEdition);

  const current = view?.id === chapter_id ? view : null;
  const chapter = current?.chapter || null;

  const findVerse = useCallback(
    (id) => containerRef.current?.querySelector(`[data-verse="${id}"]`),
    []
  );

  useLayoutEffect(() => {
    let active = true;
    window.scrollTo(0, 0);
    loadQuranFont(FIRST_PAGE[number - 1]);

    const show = (data) => {
      if (!active || !data.verses.length) return;
      const firstPage = data.verses[0].page_number;
      setView({ id: chapter_id, chapter: data, start: firstPage, end: firstPage });
      localStorage.setItem('lastReadChapter', chapter_id);
      localStorage.setItem('prevReadPage', firstPage);
    };

    if (chapterCache.has(chapter_id)) show(chapterCache.get(chapter_id));
    else loadChapter(chapter_id).then(show).catch((err) => console.error(err));

    return () => { active = false; };
  }, [chapter_id, number]);

  const verses = useMemo(
    () => (current
      ? current.chapter.verses.filter(v => v.page_number >= current.start && v.page_number <= current.end)
      : []),
    [current]
  );

  const firstPage = chapter?.verses[0].page_number;
  const lastPage = chapter?.verses[chapter.verses.length - 1].page_number;
  const hasMoreTop = Boolean(current) && current.start > firstPage;
  const hasMoreBottom = Boolean(current) && current.end < lastPage;

  // Add a page above (-1) or below (+1), dropping far away pages.
  const grow = useCallback((direction) => {
    const rows = containerRef.current.querySelectorAll('[data-verse]');
    const anchor = direction < 0 ? rows[0] : rows[rows.length - 1];
    if (anchor) anchorRef.current = { id: anchor.dataset.verse, top: anchor.getBoundingClientRect().top };

    if (direction > 0) {
      localStorage.setItem('lastReadChapter', chapter_id);
      localStorage.setItem('prevReadPage', current.end + 1);
    }

    setView((v) => {
      if (direction < 0) {
        const start = v.start - 1;
        return { ...v, start, end: Math.min(v.end, start + MAX_PAGES - 1) };
      }
      const end = v.end + 1;
      return { ...v, end, start: end - v.start + 1 > MAX_PAGES ? v.start + 2 : v.start };
    });
  }, [chapter_id, current]);

  // Runs before paint: keep the screen still, or jump to the chosen verse.
  useLayoutEffect(() => {
    if (jumpRef.current) {
      findVerse(jumpRef.current)?.scrollIntoView({ behavior: 'instant', block: 'start' });
      jumpRef.current = null;
    } else if (anchorRef.current) {
      const el = findVerse(anchorRef.current.id);
      const diff = el ? el.getBoundingClientRect().top - anchorRef.current.top : 0;
      if (Math.abs(diff) > 1) window.scrollBy({ top: diff, behavior: 'instant' });
      lastScrollYRef.current = window.scrollY;
    }
    anchorRef.current = null;
  }, [current, findVerse]);

  useEffect(() => {
    if (!current) return;
    const observer = new IntersectionObserver((entries) => {
      const hit = entries.find(entry => entry.isIntersecting);
      if (!hit) return;
      observer.disconnect(); // a new observer is made after the next render
      grow(hit.target === topRef.current ? -1 : 1);
    }, { rootMargin: '600px' });

    if (topRef.current) observer.observe(topRef.current);
    if (bottomRef.current) observer.observe(bottomRef.current);
    return () => observer.disconnect();
  }, [current, grow]);

  // Fonts for neighbouring pages, so they are ready before the user gets there.
  useEffect(() => {
    if (!current) return;
    loadQuranFont(current.end + 1, 'low');
    loadQuranFont(current.start - 1, 'low');
  }, [current]);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    const handleScroll = () => {
      const y = window.scrollY;
      if (y < lastScrollYRef.current) header.style.transform = 'translateY(0)';
      else if (y > lastScrollYRef.current && y > 10) header.style.transform = 'translateY(-100%)';
      lastScrollYRef.current = y;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    localStorage.setItem('showWordTranslation', showWordTranslation);
  }, [showWordTranslation]);

  // Changing the reciter stops the current audio.
  useEffect(() => {
    if (editionRef.current === audioEdition) return;
    editionRef.current = audioEdition;
    stopAudio();
  }, [audioEdition]);

  useEffect(() => onAudioEnded((id) => {
    if (!isAutoplayEnabled) return;
    const next = chapter?.verses.find(v => v.id === id + 1);
    if (!next) return;
    playAyah(next.id, audioEdition, 1);
    findVerse(next.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }), [isAutoplayEnabled, chapter, audioEdition, findVerse]);

  // These stay the same between renders, so unchanged verses are not re-rendered.
  const toggleBookmark = useCallback((key) => {
    setBookmarks((list) => {
      const next = list.includes(key) ? list.filter(k => k !== key) : [...list, key];
      localStorage.setItem('bookmarkVerses', JSON.stringify(next));
      return next;
    });
  }, []);

  const toggleAutoplay = useCallback(() => setIsAutoplayEnabled(value => !value), []);

  const handleNavigate = useCallback((type, value) => {
    if (!chapter || !value) return;
    const key = type === 'page' ? 'page_number' : type === 'juz' ? 'juz_number' : 'verse_number';
    const target = chapter.verses.find(v => v[key] === parseInt(value, 10));
    if (!target) return;

    jumpRef.current = target.id;
    setView((v) => ({ ...v, start: target.page_number, end: target.page_number }));
  }, [chapter]);

  return (
    <>
      <ChapterHeader
        headerRef={headerRef}
        chapter={chapter}
        onNavigate={handleNavigate}
        showWordTranslation={showWordTranslation}
        setShowWordTranslation={setShowWordTranslation}
        audioEdition={audioEdition}
        setAudioEdition={setAudioEdition}
      />

      <div className="chapter_page_container" ref={containerRef}>
        {current ? (
          <>
            <div
              className={`chapter_page_button_container ${number === 114 ? 'reverse' : ''}`}
              style={{ marginTop: '40px' }}
            ></div>

            {current.start === firstPage && (
              <>
                <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button
                    className="btn"
                    onClick={() => navigate(`/chapter/${number + 1}`)}
                    disabled={number === 114}
                    style={{ visibility: number === 114 ? 'hidden' : 'visible' }}
                  >
                    <ChevronLeft />
                  </button>

                  <SurahName number={number} />

                  <button
                    className="btn"
                    onClick={() => navigate(`/chapter/${number - 1}`)}
                    disabled={number === 1}
                    style={{ visibility: number === 1 ? 'hidden' : 'visible' }}
                  >
                    <ChevronRight />
                  </button>
                </div>

                {number !== 1 && number !== 9 && <BismillahText />}
              </>
            )}

            {hasMoreTop && <div ref={topRef} style={{ height: '1px', margin: '10px 0' }} />}

            {verses.map((verse, index) => (
              <React.Fragment key={verse.id}>
                {(index === 0 || verses[index - 1].page_number !== verse.page_number) && (
                  <div className="page_number_label">
                    Page {verse.page_number} / Juz {verse.juz_number}
                  </div>
                )}
                <div data-verse={verse.id}>
                  <Verse
                    verse={verse}
                    booked={bookmarks.includes(verse.verse_key)}
                    showWordTranslation={showWordTranslation}
                    audioEdition={audioEdition}
                    isAutoplayEnabled={isAutoplayEnabled}
                    onToggleAutoplay={toggleAutoplay}
                    onToggleBookmark={toggleBookmark}
                  />
                </div>
                <div className="h_line"></div>
              </React.Fragment>
            ))}

            {hasMoreBottom && <div ref={bottomRef} style={{ height: '1px', margin: '40px 0' }} />}

            <div
              className={`chapter_page_button_container ${number === 114 ? 'reverse' : ''}`}
              style={{ marginTop: '12px' }}
            >
              {number < 114 && (
                <button className='btn' onClick={() => navigate(`/chapter/${number + 1}`)}>
                  <ChevronLeft />
                </button>
              )}
              {number > 1 && (
                <button className='btn' onClick={() => navigate(`/chapter/${number - 1}`)}>
                  <ChevronRight />
                </button>
              )}
            </div>
          </>
        ) : (
          <div>Loading...</div>
        )}
      </div>
    </>
  );
}

export default FullChapter;
