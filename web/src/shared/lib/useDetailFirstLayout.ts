import { useEffect, useState } from 'react';

const DETAIL_FIRST_QUERY = '(max-width: 1199px)';

/** True on narrow layouts, where a selected detail replaces its list. Starts as a wide layout. */
export function useDetailFirstLayout() {
  const [detailFirst, setDetailFirst] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(DETAIL_FIRST_QUERY);
    const sync = () => setDetailFirst(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  return detailFirst;
}
