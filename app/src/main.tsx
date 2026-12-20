import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// DESIGN's two stylesheets, in their documented order, then the app's own few rules.
import '../../design/tokens.css';
import '../../design/base.css';
import './app.css';
import { App } from './App';
import { startEngine } from './engine';
import type { Services } from './services';
import { createStorage } from './storage';

const root = document.getElementById('root');
if (!root) throw new Error('RUMU: #root is missing from index.html');

const services: Services = {
  // Deleted in another tab means gone here too: start again from what is really stored.
  storage: createStorage(globalThis.indexedDB, { onChangedElsewhere: () => window.location.reload() }),
  engine: startEngine(),
  // The fictional sample chat is a file of the app itself (same origin, cached for offline).
  loadSample: async () => {
    const response = await fetch(new URL('sample_chat.txt', document.baseURI));
    if (!response.ok) throw new Error(`sample chat: HTTP ${response.status}`);
    return response.text();
  },
};

createRoot(root).render(
  <StrictMode>
    <App services={services} pwa={import.meta.env.PROD} />
  </StrictMode>,
);
