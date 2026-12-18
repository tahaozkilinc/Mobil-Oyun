import './ui/styles/base.css';
import './ui/styles/components.css';
import './ui/styles/screens.css';
import './ui/styles/meta.css';
import { App } from './app/App';

/**
 * Shown when the game cannot start at all. It runs before i18n is ready, so it carries its own two
 * languages. The usual cause on desktop is WebGL being off (no hardware acceleration).
 */
function showBootError(root: HTMLElement, error: unknown): void {
  console.error(error);
  const tr = (navigator.language || '').toLowerCase().startsWith('tr');
  const webgl = error instanceof Error && /webgl/i.test(error.message);
  const title = tr ? 'Oyun başlatılamadı' : 'The game could not start';
  const body = webgl
    ? tr
      ? "Bu tarayıcıda 3D grafik (WebGL) açılamadı. Chrome, Edge veya Firefox'un güncel sürümünü deneyin ve tarayıcı ayarlarında donanım hızlandırmanın açık olduğundan emin olun."
      : '3D graphics (WebGL) could not be turned on in this browser. Try a recent Chrome, Edge or Firefox and make sure hardware acceleration is on in the browser settings.'
    : tr
      ? 'Sayfayı yenilemeyi deneyin.'
      : 'Try reloading the page.';
  const card = document.createElement('div');
  card.className = 'boot-error';
  card.setAttribute('role', 'alert');
  const h = document.createElement('h1');
  h.textContent = title;
  const p = document.createElement('p');
  p.textContent = body;
  card.append(h, p);
  root.replaceChildren(card);
}

const root = document.getElementById('app');
if (root) {
  try {
    new App(root).boot().catch((error: unknown) => showBootError(root, error));
  } catch (error) {
    showBootError(root, error);
  }
}
