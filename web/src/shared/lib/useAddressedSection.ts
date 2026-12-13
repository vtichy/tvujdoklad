import { useEffect } from 'react';

/**
 * Opens the page at the section its address names. The browser looks for that section before
 * React has rendered it, so a link from another page would otherwise stay at the top.
 */
export function useAddressedSection() {
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;

    const show = () =>
      document.getElementById(id)?.scrollIntoView?.({ behavior: 'instant', block: 'start' });
    show();
    // The web font reflows the text above the section once it arrives.
    void document.fonts?.ready.then(show);
  }, []);
}
