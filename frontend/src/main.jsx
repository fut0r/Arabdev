import './theme/fonts.css';
import './theme/base.css';
import './theme/prose.css';
import './theme/utilities.css';
import './i18n';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
