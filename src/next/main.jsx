import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import DeviceProvider from './state/DeviceProvider.jsx'
import PrefsProvider from './state/PrefsProvider.jsx'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PrefsProvider>
      <DeviceProvider>
        <App />
      </DeviceProvider>
    </PrefsProvider>
  </StrictMode>,
)
