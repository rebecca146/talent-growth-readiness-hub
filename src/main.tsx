import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './index.css';
import Landing from './Landing.tsx';
import Assessment from './Assessment.tsx';
import LeadershipAssessment from './leadership/LeadershipAssessment.tsx';
import LeadershipAdmin from './leadership/admin/LeadershipAdmin.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/assessment" element={<Assessment />} />
        <Route path="/leadership" element={<LeadershipAssessment />} />
        <Route path="/leadership/admin" element={<LeadershipAdmin />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
