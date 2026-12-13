import { Blob } from 'node:buffer';

// Use the browser Blob API that jsdom lacks; fake IndexedDB can clone Node Blobs.
Object.defineProperty(globalThis, 'Blob', { value: Blob, configurable: true, writable: true });

// jsdom has no layout; a tall list pane lets virtualized lists render every test row.
if (typeof HTMLElement !== 'undefined')
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => 10000,
  });
