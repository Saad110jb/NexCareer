import { BrowserRouter, Routes, Route } from 'react-router-dom';

function HealthCheck() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold bg-gradient-to-r from-primary-400 to-primary-600 bg-clip-text text-transparent">
          NexCareer
        </h1>
        <p className="text-surface-200 text-lg">
          AI-Powered University Career &amp; Skill Development Platform
        </p>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-green-500/10 text-green-400 text-sm">
          <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
          Frontend running
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HealthCheck />} />
      </Routes>
      <footer className="fixed bottom-0 left-0 right-0 text-center text-xs text-surface-700 py-2">
        NexCareer provides guidance; it does not guarantee job placement or replace human counselors.
      </footer>
    </BrowserRouter>
  );
}
