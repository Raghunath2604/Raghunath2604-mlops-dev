import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/atelier.css';

const rootEl = document.getElementById('root');
const page = rootEl?.dataset?.page || 'landing';

createRoot(rootEl).render(
  <React.StrictMode>
    <App initialPage={page} />
  </React.StrictMode>
);
