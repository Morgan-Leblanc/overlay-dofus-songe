import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Multi } from './Multi';
import '../overlay/overlay.css';
import '../forge/forge.css';
import '../farm/farm.css';
import './multi.css';

const params = new URLSearchParams(location.search);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Multi myKey={params.get('k')} />
  </StrictMode>,
);
