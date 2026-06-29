import { LynqAuthProvider } from './generated/LynqAuthProvider';
import './generated/LynqRuntimeBridge';
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import 'bootstrap/dist/css/bootstrap.min.css'
import { BrowserRouter as Router } from 'react-router-dom'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <Router>
      <LynqAuthProvider>
    <App />
  </LynqAuthProvider>
    </Router>
  </React.StrictMode>
)
