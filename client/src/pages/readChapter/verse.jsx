import React, { memo, useEffect, useState } from 'react';
import './verse.css';
import { Play, Pause, BookType, StepForward, Bookmark } from 'lucide-react';
import { api_git } from '../../api';
import { useQuranFont, loadQuranFont, fontFamily } from '../../quranFont';
import { useAudio, playAyah, seek, formatTime } from '../../quranAudio';

const NO_TEFSIR = 'Tefsir nije dostupan za ovaj ajet.';
const tefsirMaps = new Map(); // surah number -> map, fetched only when tefsir is opened

async function fetchTefsir(verse) {
  const surah = verse.verse_key.split(':')[0];
  if (!tefsirMaps.has(surah)) {
    try {
      const { data } = await api_git.get(`/tefsir/chapters/chapter_${surah}.json`);
      tefsirMaps.set(surah, data);
    } catch (err) {
      console.error(err);
      return NO_TEFSIR;
    }
  }
  const file = tefsirMaps.get(surah)[verse.verse_number];
  if (file == null) return NO_TEFSIR;
  const { data } = await api_git.get(`/tefsir/${file}`);
  return data || NO_TEFSIR;
}

// Readable text_uthmani first, the glyph code only once its page font is loaded.
// Separate from Verse, so play/pause and bookmarks do not re-render the words.
const Words = memo(function Words({ verse, fontReady, showWordTranslation }) {
  const hasWordText = verse.words.some((word) => word.text_uthmani);

  // text_uthmani only on the verse (not on each word): show it as one line while loading
  if (!fontReady && !hasWordText && verse.text_uthmani) {
    return <div className="arabic" dir="rtl" lang="ar">{verse.text_uthmani}</div>;
  }

  const family = fontFamily(verse.page_number);

  return (
    <div className='verse_words_container'>
      {verse.words.map((word) => (
        <div className="word_container" key={word.id}>
          <div className="arabic">
            {/* different keys = new DOM node on swap, so Safari repaints it */}
            {fontReady ? (
              <span key="glyph" style={{ fontFamily: family }}>{word.text}</span>
            ) : (
              <span key="uthmani" lang="ar">{word.text_uthmani}</span>
            )}
          </div>
          {showWordTranslation && (
            <div className="translation">
              {word.char_type_name === 'end'
                ? word.translation_en?.replace(/[()]/g, '') || '\u00A0'
                : word.translation_bh || '\u00A0'}
            </div>
          )}
        </div>
      ))}
    </div>
  );
});

// Only this re-renders while audio is playing.
function AudioProgress() {
  const time = useAudio((s) => s.time);
  const duration = useAudio((s) => s.duration);

  return (
    <div className='audio_progress_container'>
      <span className='audio_time'>{formatTime(time)}</span>
      <input
        type="range"
        min="0"
        max={duration || 0}
        value={time}
        onChange={(e) => seek(parseFloat(e.target.value))}
        className='audio_slider'
        step="0.1"
      />
      <span className='audio_time'>{formatTime(duration)}</span>
    </div>
  );
}

function TefsirModal({ html, onClose }) {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  return (
    <div className="modal_overlay" onClick={onClose}>
      <div className="tefsir_modal_content" onClick={(e) => e.stopPropagation()}>
        <div className="tefsir_modal_header">
          <button className="tefsir_modal_close" onClick={onClose}>×</button>
        </div>
        <div className="tefsir_text" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </div>
  );
}

function Verse({ verse, booked, showWordTranslation, audioEdition, isAutoplayEnabled, onToggleAutoplay, onToggleBookmark }) {
  const [tefsir, setTefsir] = useState(null);
  const isPlaying = useAudio((s) => s.playing && s.id === verse.id);
  const fontStatus = useQuranFont(verse.page_number);

  const openTefsir = () => {
    fetchTefsir(verse).then(setTefsir).catch((err) => console.error(err));
  };

  return (
    <div className="verse_container">
      {fontStatus === 'error' && !verse.text_uthmani && !verse.words.some((w) => w.text_uthmani) && (
        <button type="button" onClick={() => loadQuranFont(verse.page_number)}>
          Font se nije učitao. Pokušaj ponovo.
        </button>
      )}
      <Words verse={verse} fontReady={fontStatus === 'ready'} showWordTranslation={showWordTranslation} />
      <span className='verse_translation'>{verse.translation}</span>
      <div className='verse_footer'>
        <div className='verse_footer_buttons'>
          <div className='verse_tefsir_button' onClick={openTefsir}>
            <BookType size={20} strokeWidth={1.6} />
          </div>

          <div className='verse_tefsir_button' onClick={() => playAyah(verse.id, audioEdition, 1)}>
            {isPlaying ? <Pause size={18} strokeWidth={1.6} /> : <Play size={18} strokeWidth={1.6} />}
          </div>

          <div
            className={`verse_tefsir_button ${isAutoplayEnabled ? 'autoplay_active' : ''}`}
            onClick={onToggleAutoplay}
            title="Autoplay consecutive ayahs"
          >
            <StepForward size={18} strokeWidth={1.5} />
          </div>

          <div className='verse_tefsir_button' onClick={() => onToggleBookmark(verse.verse_key)}>
            <Bookmark color={booked ? 'var(--color-bookmark)' : 'currentColor'} opacity={booked ? 1 : 0.4} size={20} strokeWidth={booked ? 2.6 : 1.6} />
          </div>
          <span className='verse_key'>{verse.verse_key}</span>
        </div>

        {isPlaying && <AudioProgress />}
      </div>

      {tefsir !== null && <TefsirModal html={tefsir} onClose={() => setTefsir(null)} />}
    </div>
  );
}

export default memo(Verse);
