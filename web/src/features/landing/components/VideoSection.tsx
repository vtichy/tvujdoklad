import { VideoPlayer } from '../../../shared/ui/VideoPlayer';

export function VideoSection() {
  return (
    <section className="video-section">
      <h2 id="ukazka">Přiznání k DPH a kontrolní hlášení v praxi</h2>
      <p>
        Necelé dvě minuty: faktura s QR platbou, výpočet DPH za období a stažení souborů pro
        finanční úřad. Video ukazuje evidenci se smyšlenými údaji.
      </p>
      <VideoPlayer />
    </section>
  );
}
