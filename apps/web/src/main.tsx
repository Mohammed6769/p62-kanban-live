import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './styles/tokens.css';
import './styles/app.css';
import { applyStoredTheme } from './components/ThemeToggle.tsx';

applyStoredTheme();

createRoot(document.getElementById('root')!).render(<App />);
