import React, { memo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pause, Play, X } from 'lucide-react';
import { useQuranFont, loadQuranFont, fontFamily } from '../../quranFont';
import { useAudio, playAyah, togglePlay, seek, stopAudio, setRate, formatTime } from '../../quranAudio';
import './versePage.css';

const SPEEDS = [0.8, 0.9, 1, 1.1, 1.2, 1.5];

const NORMAL = { transition: 'color 0.2s ease-in-out' };
const BIG = { ...NORMAL, fontSize: '9vw' }; // pages 1 and 2
const BISMILLAH = { ...NORMAL, fontFamily: 'Bismillah', lineHeight: '1', fontSize: '11vw' };
const SURAH_NAME = { ...NORMAL, fontFamily: 'SurahNames', lineHeight: '1', marginTop: '12px', fontSize: '11vw' };

// Readable text while the page font is still downloading; wraps to fit any screen.
const FALLBACK = { direction: 'rtl', display: 'block', textAlign: 'center', overflowY: 'auto', height: '100%' };

function Controls() {
  const playing = useAudio((s) => s.playing);
  const time = useAudio((s) => s.time);
  const duration = useAudio((s) => s.duration);
  const rate = useAudio((s) => s.rate);

  return (
    <div className="audio_controls_container">
      <button className="audio_control_button" onClick={togglePlay}>
        {playing ? <Pause size={18} /> : <Play size={18} />}
      </button>

      <input
        type="range"
        min="0"
        max={duration || 0}
        value={time}
        onChange={(e) => seek(parseFloat(e.target.value))}
        className="audio_slider"
        step="0.1"
      />

      <span className="audio_time">{formatTime(time)} / {formatTime(duration)}</span>

      <button
        className="audio_control_button rate_button"
        onClick={() => setRate(SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length])}
      >
        {rate}x
      </button>

      <button className="audio_control_button" onClick={stopAudio}>
        <X size={18} />
      </button>
    </div>
  );
}

// One set of controls for the whole page.
function AudioControls() {
  const open = useAudio((s) => s.open);
  return open ? createPortal(<Controls />, document.body) : null;
}

function VersePage({ verse: lines, pageNumber, audioEdition = 'ar.alafasy' }) {
  const [selectedVerse, setSelectedVerse] = useState(null);
  const status = useQuranFont(Number(pageNumber));
  const ready = status === 'ready';
  const big = pageNumber === '1' || pageNumber === '2';
  const hasUthmani = lines?.some((line) => line.words.some((word) => word.text_uthmani));

  // One click handler for the whole page.
  const handleClick = (e) => {
    const id = Number(e.target.dataset.verse);
    if (!id) return;
    playAyah(id, audioEdition);
    setSelectedVerse((prev) => (prev === id ? null : id));
  };

  const renderWord = (line, word, index, text) => {
    const special = line.surah_name || line.bismillah;
    let style = line.bismillah ? BISMILLAH : line.surah_name ? SURAH_NAME : big ? BIG : NORMAL;
    if (selectedVerse && selectedVerse === word.verse_id) {
      style = { ...style, color: 'var(--selected-verse-color)' };
    }
    return (
      <span key={index} data-verse={word.verse_id} style={style} className={`arabic_page ${special ? 'surah_name' : ''}`}>
        {text}
      </span>
    );
  };

  const renderLine = (line) => (
    <div key={line.line_number} className="line">
      {line.words.map((word, index) => renderWord(line, word, index, word.text))}
    </div>
  );

  let content;
  if (lines && ready) {
    content = (
      <div key="page" className="verse_page_container" style={{ fontFamily: fontFamily(pageNumber), direction: 'rtl' }} onClick={handleClick}>
        {lines.map(renderLine)}
      </div>
    );
  } else if (lines && hasUthmani) {
    content = (
      <div key="fallback" className="verse_page_container" style={FALLBACK} lang="ar" onClick={handleClick}>
        {lines.map((line) => (line.surah_name || line.bismillah ? renderLine(line) : (
          <React.Fragment key={line.line_number}>
            {line.words.map((word, index) => (
              <React.Fragment key={index}>{renderWord(line, word, index, word.text_uthmani)} </React.Fragment>
            ))}
          </React.Fragment>
        )))}
      </div>
    );
  } else if (status !== 'error') {
    content = <div key="loading" className="verse_page_container">Učitavanje...</div>;
  }

  return (
    <>
      {status === 'error' && (
        <button type="button" onClick={() => loadQuranFont(Number(pageNumber))}>
          Font se nije učitao. Pokušaj ponovo.
        </button>
      )}
      {content}
      <AudioControls />
    </>
  );
}

export default memo(VersePage);
