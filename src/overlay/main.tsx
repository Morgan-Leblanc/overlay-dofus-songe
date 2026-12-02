import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Overlay } from './Overlay';
import './overlay.css';

const params = new URLSearchParams(location.search);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Overlay demo={params.get('demo') === '1'} myKey={params.get('k')} />
  </StrictMode>,
);
