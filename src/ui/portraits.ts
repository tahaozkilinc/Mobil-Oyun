import type { CustomerLook, Expression } from '../meta/customers';

/**
 * Procedural big-face customer portraits drawn as SVG: a round head on a coloured disc with a thick
 * ink outline, glossy eyes and simple shapes, in the same soft cartoon style as the 3D scene.
 * Original artwork; every part is built from circles, ellipses and a few paths.
 */

const INK = '#20263a';
const STROKE = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;

function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (c: number): number => Math.max(0, Math.min(255, Math.round(c + amount * 255)));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function hairBack(l: CustomerLook): string {
  const c = l.hair;
  switch (l.style) {
    case 'long':
      return `<path d="M26 58 Q24 22 60 20 Q96 22 94 58 L98 96 Q60 104 22 96 Z" fill="${c}" ${STROKE}/>`;
    case 'ponytail':
      return `<path d="M88 40 Q110 50 102 82 Q96 70 86 64 Z" fill="${c}" ${STROKE}/>`;
    case 'bun':
      return `<circle cx="60" cy="18" r="12" fill="${c}" ${STROKE}/>`;
    case 'scarf':
      return `<path d="M22 60 Q20 18 60 16 Q100 18 98 60 L100 92 Q60 102 20 92 Z" fill="${c}" ${STROKE}/>`;
    case 'braids': {
      const braid = (x: number): string =>
        `<rect x="${x - 4.5}" y="44" width="9" height="62" rx="4.5" fill="${c}" ${STROKE} stroke-width="2.5"/>
         <path d="M${x - 4} 92 L${x + 4} 92" stroke="${shade(l.shirt, 0.15)}" stroke-width="3"/>`;
      return `<path d="M26 58 Q24 20 60 18 Q96 20 94 58 Z" fill="${c}" ${STROKE}/>${[20, 29, 91, 100].map(braid).join('')}`;
    }
    case 'wavy':
      return `<path d="M24 58 Q22 20 60 18 Q98 20 96 58 Q102 70 96 82 Q102 94 94 104 L26 104 Q18 94 24 82 Q18 70 24 58 Z" fill="${c}" ${STROKE}/>`;
    case 'topknot':
      return `<ellipse cx="60" cy="16" rx="10" ry="8.5" fill="${c}" ${STROKE}/>`;
    case 'sunhat':
      return `<path d="M26 58 Q24 24 60 22 Q96 24 94 58 L96 82 Q60 90 24 82 Z" fill="${c}" ${STROKE}/>`;
    default:
      return '';
  }
}

function hairFront(l: CustomerLook): string {
  const c = l.hair;
  const hi = shade(c, 0.12);
  switch (l.style) {
    case 'short':
    case 'ponytail':
    case 'long':
    case 'bun':
    case 'braids':
    case 'topknot':
      return `<path d="M28 52 Q28 22 60 22 Q92 22 92 52 Q84 38 70 36 Q58 44 40 40 Q32 44 28 52 Z" fill="${c}" ${STROKE}/>
        <path d="M44 30 Q56 26 68 29" stroke="${hi}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'curly': {
      const puffs = [
        [34, 38],
        [44, 28],
        [58, 24],
        [72, 27],
        [84, 36],
        [30, 50],
        [90, 50],
      ];
      return puffs.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="${c}" ${STROKE}/>`).join('');
    }
    case 'scarf':
      return `<path d="M28 56 Q30 26 60 26 Q90 26 92 56 Q80 40 60 40 Q40 40 28 56 Z" fill="${shade(c, 0.1)}" ${STROKE}/>
        <path d="M34 92 Q60 108 86 92" fill="none" ${STROKE}/>`;
    case 'cap':
      return `<path d="M28 44 Q30 18 60 18 Q90 18 92 44 Z" fill="${shade(l.shirt, -0.08)}" ${STROKE}/>
        <path d="M58 38 Q86 32 106 38 Q94 46 58 44 Z" fill="${shade(l.shirt, -0.2)}" ${STROKE}/>
        <circle cx="60" cy="20" r="4" fill="${shade(l.shirt, 0.2)}" ${STROKE}/>`;
    case 'wavy':
      return `<path d="M28 56 Q26 22 60 22 Q94 22 92 54 Q86 36 68 34 Q52 46 28 56 Z" fill="${c}" ${STROKE}/>
        <path d="M66 28 Q78 28 86 36" stroke="${hi}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'sunhat':
      return `<path d="M36 30 Q36 6 60 6 Q84 6 84 30 Z" fill="#f3d27a" ${STROKE}/>
        <ellipse cx="60" cy="30" rx="46" ry="9" fill="#f3d27a" ${STROKE}/>
        <path d="M37 24 Q60 29 83 24 L84 30 Q60 34 36 30 Z" fill="${shade(l.shirt, -0.25)}"/>
        <ellipse cx="50" cy="14" rx="8" ry="3.5" fill="#ffffff" opacity="0.4"/>`;
    case 'bald':
      return `<path d="M28 58 Q26 48 32 44" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round"/>
        <path d="M92 58 Q94 48 88 44" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round"/>
        <ellipse cx="48" cy="32" rx="9" ry="4" fill="#ffffff" opacity="0.35"/>`;
  }
}

function eye(cx: number, cy: number, kind: 'open' | 'closed' | 'big' | 'small' | 'side'): string {
  if (kind === 'closed') {
    return `<path d="M${cx - 7} ${cy + 1} Q${cx} ${cy - 7} ${cx + 7} ${cy + 1}" fill="none" ${STROKE} stroke-width="3.5"/>`;
  }
  const r = kind === 'big' ? 8.5 : kind === 'small' ? 6 : 7;
  const pr = kind === 'small' ? 2.6 : kind === 'big' ? 5.4 : 4.4;
  const px = kind === 'side' ? cx + 2.5 : cx;
  const py = kind === 'side' ? cy - 2 : cy + 0.5;
  return `<ellipse cx="${cx}" cy="${cy}" rx="${r - 1}" ry="${r}" fill="#ffffff" ${STROKE} stroke-width="2.5"/>
    <circle cx="${px}" cy="${py}" r="${pr}" fill="${INK}"/>
    <circle cx="${px - pr * 0.4}" cy="${py - pr * 0.45}" r="${pr * 0.42}" fill="#ffffff"/>
    ${kind === 'big' ? `<circle cx="${px + pr * 0.35}" cy="${py + pr * 0.4}" r="${pr * 0.2}" fill="#ffffff"/>` : ''}`;
}

function brows(expr: Expression): string {
  const b = (x1: number, y1: number, x2: number, y2: number): string =>
    `<path d="M${x1} ${y1} L${x2} ${y2}" ${STROKE} stroke-width="3.5"/>`;
  switch (expr) {
    case 'surprised':
      return b(38, 40, 50, 37) + b(70, 37, 82, 40);
    case 'worried':
      return b(38, 44, 50, 40) + b(70, 40, 82, 44);
    case 'thinking':
      return b(38, 44, 50, 43) + b(70, 39, 82, 42);
    case 'delighted':
    case 'laugh':
      return b(38, 43, 50, 40) + b(70, 40, 82, 43);
    default:
      return b(38, 44, 50, 42) + b(70, 42, 82, 44);
  }
}

function eyes(expr: Expression): string {
  switch (expr) {
    case 'happy':
    case 'laugh':
      return eye(44, 54, 'closed') + eye(76, 54, 'closed');
    case 'delighted':
      return eye(44, 53, 'big') + eye(76, 53, 'big');
    case 'surprised':
      return eye(44, 53, 'big') + eye(76, 53, 'big');
    case 'thinking':
      return eye(44, 54, 'side') + eye(76, 54, 'side');
    case 'worried':
      return eye(44, 54, 'small') + eye(76, 54, 'small');
    case 'wink':
      return eye(44, 54, 'open') + eye(76, 54, 'closed');
    default:
      return eye(44, 54, 'open') + eye(76, 54, 'open');
  }
}

function mouth(expr: Expression): string {
  switch (expr) {
    case 'happy':
    case 'wink':
      return `<path d="M48 76 Q60 86 72 76" fill="none" ${STROKE} stroke-width="3.5"/>`;
    case 'delighted':
      return `<path d="M46 74 Q60 92 74 74 Z" fill="#8f2a36" ${STROKE}/>
        <path d="M52 84 Q60 80 68 84 Q60 89 52 84 Z" fill="#f2777b"/>`;
    case 'laugh':
      return `<path d="M44 72 Q60 98 76 72 Z" fill="#8f2a36" ${STROKE}/>
        <path d="M47 73 L73 73 L71 77 L49 77 Z" fill="#ffffff"/>
        <path d="M52 87 Q60 82 68 87 Q60 92 52 87 Z" fill="#f2777b"/>`;
    case 'surprised':
      return `<ellipse cx="60" cy="80" rx="6" ry="7.5" fill="#8f2a36" ${STROKE}/>`;
    case 'thinking':
      return `<path d="M52 80 Q60 77 70 79" fill="none" ${STROKE} stroke-width="3.5"/>`;
    case 'worried':
      return `<path d="M50 81 Q55 77 60 81 Q65 85 70 80" fill="none" ${STROKE} stroke-width="3.5"/>`;
    default:
      return `<path d="M51 78 Q60 82 69 78" fill="none" ${STROKE} stroke-width="3.5"/>`;
  }
}

function facialHair(l: CustomerLook): string {
  const c = l.hair;
  if (l.facial === 'mustache') {
    return `<path d="M44 72 Q52 64 60 70 Q68 64 76 72 Q68 74 60 72 Q52 74 44 72 Z" fill="${c}" ${STROKE} stroke-width="2.5"/>`;
  }
  if (l.facial === 'beard') {
    return `<path d="M30 64 Q32 98 60 100 Q88 98 90 64 Q84 84 72 86 Q60 90 48 86 Q36 84 30 64 Z" fill="${c}" ${STROKE}/>
      <path d="M46 72 Q53 67 60 71 Q67 67 74 72 Q60 76 46 72 Z" fill="${c}" ${STROKE} stroke-width="2.5"/>`;
  }
  if (l.facial === 'stubble') {
    return `<path d="M33 68 Q36 92 60 94 Q84 92 87 68 Q80 86 60 88 Q40 86 33 68 Z" fill="${c}" opacity="0.45"/>`;
  }
  return '';
}

/** Ear-level extras drawn over the ears (earrings). */
function earAccessory(l: CustomerLook): string {
  if (l.accessory !== 'hoops') return '';
  const hoop = (x: number): string =>
    `<circle cx="${x}" cy="73" r="6" fill="none" stroke="${INK}" stroke-width="5"/>
     <circle cx="${x}" cy="73" r="6" fill="none" stroke="#f5b82e" stroke-width="2.5"/>`;
  return hoop(27) + hoop(93);
}

/** Extras drawn over the hair (flower clip, headphones) or the skin (freckles). */
function headAccessory(l: CustomerLook): string {
  switch (l.accessory) {
    case 'flower': {
      const petals = [0, 72, 144, 216, 288]
        .map((a) => {
          const r = (a * Math.PI) / 180;
          const x = 88 + Math.cos(r) * 6;
          const y = 34 + Math.sin(r) * 6;
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#f2777b" ${STROKE} stroke-width="2"/>`;
        })
        .join('');
      return `${petals}<circle cx="88" cy="34" r="3.5" fill="#f5b82e" ${STROKE} stroke-width="2"/>`;
    }
    case 'headphones':
      return `<path d="M24 58 Q22 14 60 14 Q98 14 96 58" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
        <path d="M24 58 Q22 14 60 14 Q98 14 96 58" fill="none" stroke="#2457c5" stroke-width="4.5" stroke-linecap="round"/>
        <rect x="16" y="50" width="15" height="22" rx="7" fill="#2457c5" ${STROKE}/>
        <rect x="89" y="50" width="15" height="22" rx="7" fill="#2457c5" ${STROKE}/>`;
    default:
      return '';
  }
}

function freckles(l: CustomerLook): string {
  if (l.accessory !== 'freckles') return '';
  const dots: [number, number][] = [
    [34, 63],
    [39, 66],
    [35, 69],
    [86, 63],
    [81, 66],
    [85, 69],
  ];
  return dots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.5" fill="#b8693f" opacity="0.75"/>`).join('');
}

let clipSerial = 0;

/** SVG markup for a portrait; `size` is the rendered width and height in px. */
export function portraitMarkup(l: CustomerLook, expr: Expression, size = 72, label = ''): string {
  const clip = `pc${++clipSerial}`;
  const skinShade = shade(l.skin, -0.1);
  const aria = label ? `role="img" aria-label="${label.replace(/"/g, '')}"` : 'aria-hidden="true"';
  const elderLines = l.elder
    ? `<path d="M30 56 L26 54 M30 60 L26 61 M90 56 L94 54 M90 60 L94 61" stroke="${skinShade}" stroke-width="2" stroke-linecap="round"/>`
    : '';
  const glasses = l.glasses
    ? `<circle cx="44" cy="54" r="11" fill="#ffffff" fill-opacity="0.18" ${STROKE}/>
       <circle cx="76" cy="54" r="11" fill="#ffffff" fill-opacity="0.18" ${STROKE}/>
       <path d="M55 53 Q60 50 65 53" fill="none" ${STROKE}/>`
    : '';
  const cheeks =
    expr === 'worried'
      ? ''
      : `<ellipse cx="36" cy="68" rx="7" ry="4.5" fill="#f2777b" opacity="0.45"/>
         <ellipse cx="84" cy="68" rx="7" ry="4.5" fill="#f2777b" opacity="0.45"/>`;
  const sweat =
    expr === 'worried'
      ? `<path d="M92 34 Q97 42 92 46 Q87 42 92 34 Z" fill="#8be8df" ${STROKE} stroke-width="2"/>`
      : '';
  const thought =
    expr === 'thinking' ? `<circle cx="100" cy="24" r="4" fill="#ffffff" ${STROKE} stroke-width="2"/>` : '';
  return `<svg class="portrait" viewBox="0 0 120 120" width="${size}" height="${size}" ${aria} xmlns="http://www.w3.org/2000/svg">
  <defs><clipPath id="${clip}"><circle cx="60" cy="60" r="55"/></clipPath></defs>
  <circle cx="60" cy="60" r="56" fill="${l.backdrop}"/>
  <g clip-path="url(#${clip})">
    <circle cx="60" cy="40" r="40" fill="#ffffff" opacity="0.18"/>
    ${hairBack(l)}
    <path d="M18 122 Q20 96 60 94 Q100 96 102 122 Z" fill="${l.shirt}" ${STROKE}/>
    <path d="M50 86 L50 98 Q60 104 70 98 L70 86 Z" fill="${skinShade}" ${STROKE}/>
  </g>
  <circle cx="27" cy="60" r="7" fill="${l.skin}" ${STROKE}/>
  <circle cx="93" cy="60" r="7" fill="${l.skin}" ${STROKE}/>
  ${earAccessory(l)}
  <ellipse cx="60" cy="58" rx="33" ry="34" fill="${l.skin}" ${STROKE}/>
  <ellipse cx="50" cy="40" rx="14" ry="7" fill="#ffffff" opacity="0.22"/>
  ${elderLines}
  ${cheeks}
  ${freckles(l)}
  ${hairFront(l)}
  ${headAccessory(l)}
  ${brows(expr)}
  ${eyes(expr)}
  <path d="M58 60 Q55 68 60 69" fill="none" stroke="${skinShade}" stroke-width="3" stroke-linecap="round"/>
  ${facialHair(l)}
  ${mouth(expr)}
  ${glasses}
  ${sweat}
  ${thought}
  <circle cx="60" cy="60" r="56" fill="none" stroke="#b97c0c" stroke-width="4"/>
</svg>`;
}

export function portrait(l: CustomerLook, expr: Expression, size = 72, label = ''): Element {
  const holder = document.createElement('div');
  holder.innerHTML = portraitMarkup(l, expr, size, label);
  const svg = holder.firstElementChild;
  if (!svg) throw new Error('portrait markup is empty');
  return svg;
}
