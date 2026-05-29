import { createRoot } from 'react-dom/client';
import App from './App';

// Note: intentionally NOT wrapped in <React.StrictMode>. Strict mode's dev-only
// double-mount would boot Phaser twice and re-run the GSAP/R3F setup.
createRoot(document.getElementById('root')!).render(<App />);
