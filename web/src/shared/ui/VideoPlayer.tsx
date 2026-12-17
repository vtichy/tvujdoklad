import { useState } from 'react';
import { productVideo, videoDurationLabel, videoWatchUrl } from '../lib/productVideo';
import { Icon } from './Icon';

/**
 * The product walkthrough as a local picture. YouTube loads only after the reader starts the
 * video; without JavaScript the picture links to the video on YouTube.
 */
export function VideoPlayer() {
  const [playing, setPlaying] = useState(false);

  if (playing)
    return (
      <div className="video-player">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${productVideo.youtubeId}?autoplay=1&rel=0&cc_lang_pref=cs`}
          title={productVideo.title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          // The site sends no referrer, but YouTube refuses to play an embed without one.
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    );

  return (
    <a
      className="video-player"
      href={videoWatchUrl()}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
          return;
        event.preventDefault();
        setPlaying(true);
      }}
    >
      <img src={productVideo.thumbnail} alt="" width="1280" height="720" loading="lazy" />
      <span className="video-play">
        <Icon name="play" size={18} />
        Přehrát z YouTube · {videoDurationLabel()}
      </span>
    </a>
  );
}
