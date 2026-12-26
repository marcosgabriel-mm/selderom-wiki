import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './styles/global.css';
import { startFpsMeter } from './lib/fps';
import { Rastro } from './lib/rota';

const Landing = lazy(() => import('./landing/Landing'));
const WikiApp = lazy(() => import('./wiki/WikiApp'));
const MapPage = lazy(() => import('./map/MapPage'));
const TimelinePage = lazy(() => import('./timeline/TimelinePage'));
const ElencoPage = lazy(() => import('./elenco/ElencoPage'));
const PersonagemPage = lazy(() => import('./elenco/PersonagemPage'));
const LugarPage = lazy(() => import('./lugares/LugarPage'));
const ArtesPage = lazy(() => import('./artes/ArtesPage'));
const RelicarioPage = lazy(() => import('./relicario/RelicarioPage'));
const OpenRouterCallback = lazy(() => import('./ai/OpenRouterCallback'));

startFpsMeter();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Rastro />
      <Suspense fallback={<div style={{ position: 'fixed', inset: 0, background: '#050506' }} />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/wiki/*" element={<WikiApp />} />
          <Route path="/mapa" element={<MapPage />} />
          <Route path="/linha-do-tempo" element={<TimelinePage />} />
          <Route path="/personagens" element={<ElencoPage />} />
          <Route path="/personagens/:id" element={<PersonagemPage />} />
          <Route path="/lugares/:id" element={<LugarPage />} />
          <Route path="/artes" element={<ArtesPage />} />
          <Route path="/relicario/:id?" element={<RelicarioPage />} />
          <Route path="/ia/callback" element={<OpenRouterCallback />} />
          <Route path="*" element={<Landing />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
);
