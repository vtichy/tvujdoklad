import { VideoPlayer } from '../../../shared/ui/VideoPlayer';

export function VideoSection() {
  return (
    <section className="video-section" id="ukazka">
      <h2>Podívejte se, jak aplikace funguje</h2>
      <VideoPlayer withChapters />
    </section>
  );
}
