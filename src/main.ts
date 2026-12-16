import './ui/styles/base.css';
import './ui/styles/components.css';
import './ui/styles/screens.css';
import './ui/styles/meta.css';
import { App } from './app/App';

const root = document.getElementById('app');
if (root) {
  const app = new App(root);
  app.boot().catch((error: unknown) => {
    console.error(error);
    root.textContent = 'Fayans Ustasi could not start.';
  });
}
