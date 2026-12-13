import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useVirtualizer, useWindowVirtualizer, type Virtualizer } from '@tanstack/react-virtual';
import { useDetailFirstLayout } from '../lib/useDetailFirstLayout';

/** Spread onto a row's root element so the list measures its real height. */
export interface VirtualRowProps {
  ref: (element: Element | null) => void;
  'data-index': number;
}

interface VirtualRowsProps<T> {
  items: T[];
  itemKey: (item: T) => string;
  className?: string;
  /** The row must use the item key as its React key and spread `row` onto its root. */
  renderRow: (item: T, row: VirtualRowProps) => ReactNode;
  /** Shown above the rows, such as the empty state. */
  children?: ReactNode;
}

const listOptions = { estimateSize: () => 64, overscan: 10 };

/**
 * List rows rendered only around the visible part, so long lists stay quick on slow devices.
 * Wide layouts scroll the list pane itself; narrow ones scroll the page.
 */
export function VirtualRows<T>(props: VirtualRowsProps<T>) {
  return useDetailFirstLayout() ? <PageRows {...props} /> : <PaneRows {...props} />;
}

function PaneRows<T>(props: VirtualRowsProps<T>) {
  const pane = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    ...listOptions,
    count: props.items.length,
    getItemKey: (index) => props.itemKey(props.items[index]),
    getScrollElement: () => pane.current,
  });
  return <Rows {...props} container={pane} virtualizer={virtualizer} />;
}

function PageRows<T>(props: VirtualRowsProps<T>) {
  const list = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(0);
  const virtualizer = useWindowVirtualizer({
    ...listOptions,
    count: props.items.length,
    getItemKey: (index) => props.itemKey(props.items[index]),
    scrollMargin: offset,
  });
  // Rows stay in the page flow, so a later shift above the list only moves the rendered window
  // by less than the overscan; measuring once is enough.
  useLayoutEffect(() => {
    setOffset(Math.round(list.current!.getBoundingClientRect().top + window.scrollY));
  }, []);
  return <Rows {...props} container={list} virtualizer={virtualizer} />;
}

function Rows<T>({
  items,
  className,
  renderRow,
  children,
  container,
  virtualizer,
}: VirtualRowsProps<T> & {
  container: React.RefObject<HTMLDivElement | null>;
  virtualizer: Virtualizer<HTMLDivElement, Element> | Virtualizer<Window, Element>;
}) {
  const rows = virtualizer.getVirtualItems();
  const start = virtualizer.options.scrollMargin;
  const last = rows.at(-1);
  return (
    <div ref={container} className={['list-rows', className].filter(Boolean).join(' ')}>
      {children}
      <div
        style={{
          paddingTop: rows.length ? rows[0].start - start : 0,
          // Without rendered rows the full height still sizes the pane, which reveals the rows.
          paddingBottom: virtualizer.getTotalSize() - (last ? last.end - start : 0),
        }}
      >
        {rows.map((row) =>
          renderRow(items[row.index], { ref: virtualizer.measureElement, 'data-index': row.index }),
        )}
      </div>
    </div>
  );
}
