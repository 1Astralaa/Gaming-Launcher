import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './styles/tokens.css';
import './styles/global.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { useAppStore } from './state/appStore';
import { bindDocumentSettings } from './state/documentSettings';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// Apply saved theme, accent and hover setting before the first paint.
bindDocumentSettings(useAppStore);

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
