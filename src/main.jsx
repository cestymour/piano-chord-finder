import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { migrateLegacyStorage } from './storageMigration.js'

// Anciennes clés `instantchordbt.*` → `pianochordfinder.*`, avant la première lecture des réglages.
migrateLegacyStorage(localStorage)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
