import type { ComponentProps } from 'react';
import { VatPanel } from '../features/vat';

export function VatPage(props: ComponentProps<typeof VatPanel>) {
  return <VatPanel {...props} />;
}
