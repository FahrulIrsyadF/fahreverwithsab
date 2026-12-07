import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { initPerf } from './lib/perf';

// tingkat animasi (penuh/ringan) ditentukan sebelum komponen pertama dirender
initPerf();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
