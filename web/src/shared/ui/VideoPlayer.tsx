import { useState, type MouseEvent } from 'react';
import {
  productVideo,
  videoDurationLabel,
  videoTimeLabel,
  videoWatchUrl,
} from '../lib/productVideo';
import { Icon } from './Icon';

/**
 * The product walkthrough as a local picture. YouTube loads only after the reader starts the
 * video; without JavaScript the picture and the chapters link to the video on YouTube.
 */
export function VideoPlayer({ withChapters = false }: { withChapters?: boolean }) {
  const [startSeconds, setStartSeconds] = useState<number | null>(null);

  const playHere = (seconds: number) => (event: MouseEvent) => {
    const opensElsewhere =
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
    if (opensElsewhere) return;

    event.preventDefault();
    setStartSeconds(seconds);
  };

  return (
    <>
      {startSeconds === null ? (
        <a className="video-player" href={videoWatchUrl()} onClick={playHere(0)}>
          <img src={productVideo.thumbnail} alt="" width="1280" height="720" loading="lazy" />
          <span className="video-play">
            <Icon name="play" size={30} />
            <span className="visually-hidden">Přehrát video z YouTube</span>
          </span>
          <span className="video-duration">YouTube · {videoDurationLabel()}</span>
        </a>
      ) : (
        <div className="video-player">
          <iframe
            key={startSeconds}
            src={`https://www.youtube-nocookie.com/embed/${productVideo.youtubeId}?autoplay=1&rel=0&cc_lang_pref=cs&start=${startSeconds}`}
            title={productVideo.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            // The site sends no referrer, but YouTube refuses to play an embed without one.
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      )}

      {withChapters && (
        <ol className="video-chapters">
          {productVideo.chapters.map((chapter) => (
            <li key={chapter.startSeconds}>
              <a
                href={videoWatchUrl(chapter.startSeconds)}
                onClick={playHere(chapter.startSeconds)}
                aria-current={chapter.startSeconds === startSeconds ? 'true' : undefined}
              >
                <span className="video-chapter-time">{videoTimeLabel(chapter.startSeconds)}</span>
                {chapter.title}
              </a>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
