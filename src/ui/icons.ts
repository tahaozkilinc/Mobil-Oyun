/**
 * Simple geometric icons drawn for this game (24x24 view box). The main shape is currentColor;
 * inner details carry class "d" (fill) or "ds" (stroke) and take --icon-detail, so a white icon
 * on a coloured button shows its details in the button's deep tone instead of vanishing.
 * Kept as strings so they inline into buttons without extra requests.
 */

const svg = (body: string): string =>
  `<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false" fill="currentColor" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  pause: svg(
    '<rect x="6" y="5" width="4.2" height="14" rx="1.6" stroke="none"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.6" stroke="none"/>',
  ),
  play: svg(
    '<path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" stroke="none"/>',
  ),
  close: svg('<path d="M6 6l12 12M18 6L6 18" fill="none" stroke-width="3.2"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke-width="3.2"/>'),
  next: svg('<path d="M5 12h12M12 6l6 6-6 6" fill="none" stroke-width="3.2"/>'),
  restart: svg(
    '<path d="M5 12a7 7 0 1 0 2.2-5.1" fill="none" stroke-width="2.8"/><path d="M4.2 3.8v4.6h4.6" fill="none" stroke-width="2.8"/>',
  ),
  home: svg('<path d="M3.5 11.2L12 4l8.5 7.2V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1z" stroke="none"/>'),
  settings: svg(
    '<path d="M12 2.8l2 .4.6 2.4 1.7 1 2.4-.7 1.4 1.5-.7 2.4 1 1.7 2.4.6.4 2-.4 2-2.4.6-1 1.7.7 2.4-1.4 1.5-2.4-.7-1.7 1-.6 2.4-2 .4-2-.4-.6-2.4-1.7-1-2.4.7-1.4-1.5.7-2.4-1-1.7L1.2 14l-.4-2 .4-2 2.4-.6 1-1.7-.7-2.4 1.4-1.5 2.4.7 1.7-1 .6-2.4z" stroke="none"/><circle cx="12" cy="12" r="3.4" class="d" fill="#fff" stroke="none"/>',
  ),
  hint: svg(
    '<path d="M12 2.5a6.8 6.8 0 0 0-4 12.3V17h8v-2.2A6.8 6.8 0 0 0 12 2.5z" stroke="none"/><rect x="8.5" y="18.3" width="7" height="2.2" rx="1.1" stroke="none"/>',
  ),
  scrap: svg(
    '<rect x="4" y="5" width="16" height="2.6" rx="1.2" stroke="none"/><path d="M9.5 3.2h5l.6 1.8h-6.2z" stroke="none"/><path d="M5.8 9h12.4l-1.1 11a1.5 1.5 0 0 1-1.5 1.4H8.4A1.5 1.5 0 0 1 6.9 20z" stroke="none"/>',
  ),
  magnet: svg(
    '<path d="M5 3.5h4.2v8.3a2.8 2.8 0 0 0 5.6 0V3.5H19v8.3a7 7 0 0 1-14 0z" stroke="none"/><rect x="5" y="3.5" width="4.2" height="3" class="d" fill="#fff" stroke="none"/><rect x="14.8" y="3.5" width="4.2" height="3" class="d" fill="#fff" stroke="none"/>',
  ),
  glassCutter: svg(
    '<path d="M14.5 3.5l6 6-8.2 8.2-6-6z" stroke="none"/><circle cx="5.2" cy="18.8" r="2.8" fill="none" stroke-width="2.2"/><path d="M6.3 12.7l5 5" fill="none" stroke-width="2.2"/>',
  ),
  wetSaw: svg(
    '<path d="M12 2l1.6 2.6 2.9-1 .2 3 3 .4-1.1 2.8 2.4 1.8-2.4 1.8 1.1 2.8-3 .4-.2 3-2.9-1L12 22l-1.6-2.6-2.9 1-.2-3-3-.4 1.1-2.8L3 12.4l2.4-1.8-1.1-2.8 3-.4.2-3 2.9 1z" stroke="none"/><circle cx="12" cy="12.2" r="3" class="d" fill="#fff" stroke="none"/>',
  ),
  grinder: svg(
    '<circle cx="8" cy="15" r="6" stroke="none"/><circle cx="8" cy="15" r="2" class="d" fill="#fff" stroke="none"/><rect x="11" y="4" width="10" height="5.2" rx="2.4" transform="rotate(-30 16 6.6)" stroke="none"/>',
  ),
  laser: svg(
    '<rect x="2.5" y="8.5" width="8" height="7" rx="2" stroke="none"/><path d="M11 12h10" fill="none" stroke-width="2.4" stroke-dasharray="2.6 2"/><circle cx="21" cy="12" r="1.8" stroke="none"/>',
  ),
  coin: svg(
    '<circle cx="12" cy="12" r="9.5" stroke="none"/><circle cx="12" cy="12" r="6" fill="none" stroke="#fff" stroke-width="1.8" opacity=".6"/>',
  ),
  star: svg(
    '<path d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.3l-5.8 3.1 1.2-6.5-4.8-4.5 6.5-.8z" stroke="none"/>',
  ),
  lock: svg(
    '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.4" stroke="none"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke-width="2.6"/><circle cx="12" cy="14.8" r="1.7" class="d" fill="#fff" stroke="none"/><rect x="11.2" y="15" width="1.6" height="3.4" rx=".8" class="d" fill="#fff" stroke="none"/>',
  ),
  share: svg(
    '<circle cx="18" cy="5.5" r="3" stroke="none"/><circle cx="6" cy="12" r="3" stroke="none"/><circle cx="18" cy="18.5" r="3" stroke="none"/><path d="M8.6 10.6l6.8-3.6M8.6 13.4l6.8 3.6" fill="none" stroke-width="2.2"/>',
  ),
  profile: svg(
    '<circle cx="12" cy="8" r="4.4" stroke="none"/><path d="M3.8 21c.6-4.6 4-7.4 8.2-7.4s7.6 2.8 8.2 7.4z" stroke="none"/>',
  ),
  trophy: svg(
    '<path d="M7 3.5h10v5.2a5 5 0 0 1-10 0z" stroke="none"/><path d="M7 5.5H4.2c0 3.2 1.4 5 3.6 5.4M17 5.5h2.8c0 3.2-1.4 5-3.6 5.4" fill="none" stroke-width="2"/><rect x="10.8" y="13" width="2.4" height="4" stroke="none"/><rect x="7.2" y="17" width="9.6" height="3.6" rx="1.2" stroke="none"/><path d="M12 5.6l.8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.2z" class="d" fill="#fff" stroke="none"/>',
  ),
  gift: svg(
    '<rect x="3.5" y="8" width="17" height="4.2" rx="1.2" stroke="none"/><rect x="5" y="12" width="14" height="9" rx="1.2" stroke="none"/><rect x="10.8" y="8" width="2.4" height="13" class="d" fill="#fff" stroke="none"/><path d="M12 8C10 4 6.5 4.5 7.5 6.6 8.2 8 12 8 12 8zm0 0c2-4 5.5-3.5 4.5-1.4C15.8 8 12 8 12 8z" stroke-width="1.6" fill="none"/>',
  ),
  quest: svg(
    '<rect x="5" y="3.8" width="14" height="17.5" rx="2.2" stroke="none"/><rect x="9" y="2.4" width="6" height="3.4" rx="1.2" class="d" fill="#fff" stroke="none"/><path d="M8.5 11l2 2 4-4M8.5 17h7" class="ds" fill="none" stroke="#fff" stroke-width="2.2"/>',
  ),
  workshop: svg(
    '<g transform="rotate(-38 12 12)" stroke="none"><rect x="10.3" y="8" width="3.4" height="14.5" rx="1.7"/><path d="M4.5 3.2h11.2a3.3 3.3 0 0 1 3.3 3.3v2.3H4.5a1.4 1.4 0 0 1-1.4-1.4V4.6a1.4 1.4 0 0 1 1.4-1.4z"/><rect x="10.3" y="10.2" width="3.4" height="1.8" class="d" fill="#fff"/></g>',
  ),
  myHome: svg(
    '<rect x="15.2" y="4" width="2.8" height="5" rx=".6" stroke="none"/><path d="M2.8 11.6L12 3.6l9.2 8V20a1.3 1.3 0 0 1-1.3 1.3H4.1A1.3 1.3 0 0 1 2.8 20z" stroke="none"/><path d="M12 18.6s-4.4-2.7-4.4-5.6a2.3 2.3 0 0 1 4.4-1 2.3 2.3 0 0 1 4.4 1c0 2.9-4.4 5.6-4.4 5.6z" class="d" fill="#fff" stroke="none"/>',
  ),
  tileDiagonal: svg(
    '<rect x="3.5" y="3.5" width="17" height="17" rx="2" stroke="none"/><path d="M5 19L19 5" class="ds" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="3 2.4"/>',
  ),
  tileOctagon: svg(
    '<path d="M8.2 3h7.6L21 8.2v7.6L15.8 21H8.2L3 15.8V8.2z" stroke="none"/><path d="M7 2.5L2.5 7M17 2.5L21.5 7M21.5 17L17 21.5M7 21.5L2.5 17" class="ds" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="2 1.6"/>',
  ),
  tileRound: svg(
    '<path d="M8 3h8a5 5 0 0 0 5 5v8a5 5 0 0 0-5 5H8a5 5 0 0 0-5-5V8a5 5 0 0 0 5-5z" stroke="none"/><circle cx="12" cy="12" r="2.6" class="d" fill="#fff" stroke="none"/>',
  ),
  palette: svg(
    '<path d="M12 3a9 9 0 0 0 0 18c1.3 0 1.8-1 1.3-2-.6-1.2.2-2.4 1.5-2.4H17a4 4 0 0 0 4-4C21 7 17 3 12 3z" stroke="none"/><circle cx="7.5" cy="11" r="1.6" class="d" fill="#fff" stroke="none"/><circle cx="10.5" cy="7.2" r="1.6" class="d" fill="#fff" stroke="none"/><circle cx="15" cy="7.5" r="1.6" class="d" fill="#fff" stroke="none"/>',
  ),
  cat: svg(
    '<path d="M4 4l4.2 4h7.6L20 4v9.5c0 4.1-3.6 7-8 7s-8-2.9-8-7z" stroke="none"/><circle cx="9" cy="12.5" r="1.3" class="d" fill="#fff" stroke="none"/><circle cx="15" cy="12.5" r="1.3" class="d" fill="#fff" stroke="none"/>',
  ),
  sound: svg(
    '<path d="M3.5 9h4l5-4.5v15l-5-4.5h-4z" stroke="none"/><path d="M16 8.5a5 5 0 0 1 0 7M18.6 6a8.5 8.5 0 0 1 0 12" fill="none" stroke-width="2.2"/>',
  ),
  music: svg(
    '<path d="M9 17.5V5.5l11-2v12" fill="none" stroke-width="2.4"/><circle cx="6.5" cy="17.5" r="3" stroke="none"/><circle cx="17.5" cy="15.5" r="3" stroke="none"/>',
  ),
  vibrate: svg(
    '<rect x="7.5" y="3" width="9" height="18" rx="2.2" stroke="none"/><path d="M3.5 8v8M20.5 8v8" fill="none" stroke-width="2.2"/>',
  ),
  eye: svg(
    '<path d="M1.8 12S5.5 5 12 5s10.2 7 10.2 7-3.7 7-10.2 7S1.8 12 1.8 12z" stroke="none"/><circle cx="12" cy="12" r="3.6" class="d" fill="#fff" stroke="none"/>',
  ),
  motion: svg(
    '<circle cx="15" cy="12" r="5" stroke="none"/><path d="M2.5 8h6M2.5 12h5M2.5 16h6" fill="none" stroke-width="2.2"/>',
  ),
  globe: svg(
    '<circle cx="12" cy="12" r="9" fill="none" stroke-width="2.2"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" fill="none" stroke-width="1.8"/>',
  ),
  ad: svg(
    '<rect x="2.5" y="5" width="19" height="14" rx="3" stroke="none"/><path d="M10 9.2v5.6l4.8-2.8z" class="d" fill="#fff" stroke="none"/>',
  ),
} as const;

export type IconName = keyof typeof ICONS;
