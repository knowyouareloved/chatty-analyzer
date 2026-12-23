import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// DESIGN's two stylesheets, in their documented order, then the app's own few rules.
import '../../design/tokens.css';
import '../../design/base.css';
import './app.css';
import { App } from './App';
import { download } from './copy/save';
import { startEngine } from './engine';
import { createNarrator, narratorBase } from './narrator/client';
import { shell } from './native/shell';
import type { Services } from './services';
import { createStorage } from './storage';

const root = document.getElementById('root');
if (!root) throw new Error('RUMU: #root is missing from index.html');

// The narrator backend is chosen when the app is built. Unset means there is none.
const api = narratorBase(import.meta.env.VITE_RUMU_API);

const services: Services = {
  // Deleted in another tab means gone here too: start again from what is really stored.
  storage: createStorage(globalThis.indexedDB, {
    onChangedElsewhere: () => window.location.reload(),
    channel: typeof BroadcastChannel === 'function' ? new BroadcastChannel('rumu') : null,
  }),
  engine: startEngine(),
  // The fictional sample chat is a file of the app itself (same origin, cached for offline).
  loadSample: async () => {
    const response = await fetch(new URL('sample_chat.txt', document.baseURI));
    if (!response.ok) throw new Error(`sample chat: HTTP ${response.status}`);
    return response.text();
  },
  saveFile: async (file) => {
    if (!shell.native) {
      download(file);
      return true;
    }
    const saved = await shell.save(file.name, file.blob);
    if (saved === 'failed') throw new Error('the shell could not save the file');
    return saved === 'saved';
  },
  narrator: api ? createNarrator(api) : null,
  shell,
};

// Inside the iPhone app the page reaches under the clock; the styles keep that strip clear.
if (shell.native) document.documentElement.dataset.shell = 'ios';

createRoot(root).render(
  <StrictMode>
    <App services={services} pwa={import.meta.env.PROD && !shell.native} />
  </StrictMode>,
);
