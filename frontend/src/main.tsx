import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { watchKeyboard } from './shared/utils/keyboard';

watchKeyboard(document.documentElement, window.visualViewport);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
