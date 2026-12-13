import { registerOffline } from './app/offline';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './app/styles.css';
import Entry from './app/Entry.tsx';
import { applyTheme } from './shared/lib/theme';

applyTheme();

const knownConfig = document.getElementById('service-config')?.textContent;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Entry path={location.pathname} knownConfig={knownConfig ? JSON.parse(knownConfig) : null} />
  </StrictMode>,
);

void registerOffline();
