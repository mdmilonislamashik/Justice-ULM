import React from 'react'
import ReactDOM from 'react-dom/client'
import * as Sentry from '@sentry/react'
import App from './App'
import './style.css'

// Monitoring stays dormant until VITE_SENTRY_DSN is configured in Vercel.
const sentryDsn = import.meta.env.VITE_SENTRY_DSN
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: import.meta.env.MODE,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: 0.05,
    sendDefaultPii: false,
  })
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(error => console.warn('Justice ULM offline shell unavailable:', error))
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Sentry.ErrorBoundary
      fallback={<div role="alert" style={{ padding: 24 }}>অপ্রত্যাশিত সমস্যা হয়েছে। পেজটি রিফ্রেশ করে আবার চেষ্টা করুন।</div>}
    >
      <App />
    </Sentry.ErrorBoundary>
  </React.StrictMode>,
)
