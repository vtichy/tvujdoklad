/** Class names of a list and editor split; the detail replaces the list on narrow layouts. */
export function splitLayoutClassName(listCollapsed: boolean, detailActive: boolean): string {
  return [
    'split',
    'split-invoices',
    'split-documents',
    'split-with-handle',
    listCollapsed ? 'split-invoices--editor-focus' : '',
    detailActive ? 'split-documents--detail-active' : '',
  ]
    .filter(Boolean)
    .join(' ');
}
