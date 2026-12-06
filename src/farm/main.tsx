import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Farm } from './Farm';
import '../overlay/overlay.css';
import './farm.css';

const params = new URLSearchParams(location.search);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Farm demo={params.get('demo') === '1'} myKey={params.get('k')} dock={params.get('dock') === '1'} />
  </StrictMode>,
);
