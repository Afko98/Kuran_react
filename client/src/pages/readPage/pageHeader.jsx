import React, { useState, memo } from 'react';
import { TextAlignJustify, Settings, Bookmark } from 'lucide-react';
import { useNavigate, useParams } from "react-router-dom";
import UserSettings from '../../userSettings';

function PageHeader({ booked, addPage, removePage, audioEdition, setAudioEdition }) {
  const navigate = useNavigate();
  const { page_id } = useParams();
  const [showSettings, setShowSettings] = useState(false);

  const handleKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    const page = parseInt(e.currentTarget.value, 10);
    // clamp between 1 and 604
    if (!isNaN(page)) navigate(`/page/${Math.min(604, Math.max(1, page))}`);
  };

  const handleBookmarkClick = () => {
    if (booked) removePage(page_id);
    else addPage(page_id);
  };

  return (
    <>
      {showSettings && (
        <UserSettings
          showSettings={showSettings}
          setShowSettings={setShowSettings}
          page={false}
          audioEdition={audioEdition}
          setAudioEdition={setAudioEdition}
        />
      )}
      <header className="chapter_header_page">
        <TextAlignJustify
          className='header_icon_border padding_2_4'
          size={30}
          style={{ cursor: 'pointer' }}
          onClick={() => navigate(`/`)}
        />

        {/* uncontrolled: typing does not re-render anything */}
        <input
          key={page_id}
          type="number"
          defaultValue={page_id}
          onKeyDown={handleKeyDown}
          placeholder="Strana"
          min={1}
          max={604}
          inputMode="numeric"
          className="page-input"
        />

        <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
          <Bookmark
            style={{ cursor: 'pointer' }}
            onClick={handleBookmarkClick}
            strokeWidth={booked ? 2.6 : 1.6}
            color={booked ? 'var(--color-bookmark)' : 'currentColor'}
            opacity={booked ? 1 : 0.4}
          />
          <Settings
            className='header_icon_border padding_2_4'
            style={{ cursor: 'pointer' }}
            size={30}
            onClick={() => setShowSettings(true)}
          />
        </div>
      </header>
    </>
  );
}

export default memo(PageHeader);
