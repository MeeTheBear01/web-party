import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root')

const path = window.location.pathname.replace(/\/+$/, '') || '/'

if (path === '/character-preview') {
  void import('./character-preview/page').then(({ CharacterPreviewPage }) => {
    createRoot(root).render(
      <StrictMode>
        <CharacterPreviewPage />
      </StrictMode>,
    )
  })
} else {
  void import('./App').then(({ default: App }) => {
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  })
}