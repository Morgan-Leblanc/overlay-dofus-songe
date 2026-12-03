import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Forge } from './Forge';
import '../overlay/overlay.css';
import './forge.css';

const params = new URLSearchParams(location.search);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Forge demo={params.get('demo') === '1'} myKey={params.get('k')} />
  </StrictMode>,
);
