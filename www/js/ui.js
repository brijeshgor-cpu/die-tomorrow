// Shared interface helpers: elements, sheets, motion, theme.
import { prefs, savePrefs } from './store.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const app = $('#app');

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export const say = (text) => { $('#live').textContent = text; };
export const wait = (ms) => new Promise((r) => setTimeout(r, still() ? 0 : ms));

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
export const still = () => prefs.motion === 'off' || (prefs.motion === 'auto' && reduce.matches);

export const animate = (node, frames, opts) => (still() || !node.animate ? null : node.animate(frames, opts));

const dark = matchMedia('(prefers-color-scheme: dark)');
export function applyPrefs() {
  const root = document.documentElement;
  const host = root.dataset.theme;               // set by some hosts that embed the game
  const mode = prefs.theme !== 'auto' ? prefs.theme : host === 'dark' || host === 'light' ? host : dark.matches ? 'dark' : 'light';
  root.dataset.mode = mode;
  root.dataset.dice = prefs.dice;
  root.classList.toggle('still', still());
  tintBar();
}

function tintBar() {
  const sky = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (sky) $('meta[name=theme-color]').content = sky;
}

/** Time of day behind the game: 0 dawn, 1 morning, 2 noon, 3 sunset, 4 dusk. */
export function setSky(n) {
  document.documentElement.dataset.sky = n;
  tintBar();
}

const CONFETTI = ['#FFC93C', '#FF8A6B', '#6FBFE0', '#B49BEA', '#86C96E', '#F48FB6'];
/** Throws coloured pips out of an element. */
export function burst(root, from, count) {
  if (still()) return;
  const o = root.getBoundingClientRect(), r = from.getBoundingClientRect();
  for (let i = 0; i < count; i++) {
    const size = 7 + Math.random() * 8, a = Math.random() * Math.PI * 2, far = 50 + Math.random() * 110;
    const x = r.left - o.left + r.width / 2, y = r.top - o.top + r.height / 2, dx = Math.cos(a) * far * 1.3, dy = Math.sin(a) * far - 40;
    const dot = el(`<i class="dot" style="width:${size}px;height:${size}px;background:${CONFETTI[i % 6]}"></i>`);
    root.append(dot);
    dot.animate([
      { transform: `translate(${x}px,${y}px) scale(.3)` },
      { transform: `translate(${x + dx}px,${y + dy}px) scale(1)`, offset: 0.5, easing: 'ease-in' },
      { transform: `translate(${x + dx * 1.2}px,${y + dy + 130}px) scale(.4)`, opacity: 0 },
    ], { duration: 750 + Math.random() * 350, easing: 'cubic-bezier(.1,.8,.4,1)' }).onfinish = () => dot.remove();
  }
}
dark.addEventListener('change', applyPrefs);
reduce.addEventListener('change', applyPrefs);
new MutationObserver(applyPrefs).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
export function setPref(key, value) { prefs[key] = value; savePrefs(); applyPrefs(); }

/** Opens a modal sheet. Resolves with the value of the button that closed it. */
export function sheet({ title, body = '', actions = [], cls = '', wire }) {
  const d = el(`<dialog class="sheet ${cls}" aria-label="${title}">
    <div class="sheet-in"><header><h2>${title}</h2><button class="icon" data-close="" aria-label="Close">${ICON.close}</button></header>
    ${body}
    ${actions.length ? `<div class="actions">${actions.map((a) => `<button class="btn ${a.kind ?? ''}" data-close="${a.value}">${a.label}</button>`).join('')}</div>` : ''}</div></dialog>`);
  document.body.append(d);
  wire?.(d);
  d.showModal();
  return new Promise((resolve) => {
    d.addEventListener('click', (e) => {
      const b = e.target.closest('[data-close]');
      if (b) d.close(b.dataset.close);
      else if (e.target === d) d.close('');
    });
    d.addEventListener('close', () => { d.remove(); resolve(d.returnValue); });
  });
}

const icon = (path) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
export const ICON = {
  close: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  pause: icon('<path d="M9 6v12M15 6v12"/>'),
  back: icon('<path d="M14 6l-6 6 6 6"/>'),
  settings: icon('<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.6"/><circle cx="8" cy="16" r="2.6"/>'),
  undo: icon('<path d="M8 6L4 10l4 4"/><path d="M4 10h10a5 5 0 010 10h-3"/>'),
  stats: icon('<path d="M5 19v-6M12 19V5M19 19v-9"/>'),
  help: icon('<path d="M9 9.2a3 3 0 115 2.2c-1.1.9-2 1.4-2 2.8"/><path d="M12 18v.01"/>'),
  lock: icon('<rect x="6" y="11" width="12" height="8" rx="2"/><path d="M9 11V8a3 3 0 016 0v3"/>'),
};

// The i in Dicety is a pip sitting above its stem, like a sun over a horizon.
export const wordmark = (tag = 'p', cls = '') =>
  `<${tag} class="mark ${cls}" aria-label="Dicety"><span aria-hidden="true">D<i>ı</i>cety</span></${tag}>`;

export const niceDate = (d, opts = { day: 'numeric', month: 'short' }) => d.toLocaleDateString('en-GB', opts);
export const clock = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const times = (m) => `×${m}`;
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** Shares text, or copies it where there is no share sheet. */
export async function share(text, btn) {
  const label = btn.textContent, touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.share) {
    try { return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Copied';
    setTimeout(() => { btn.textContent = label; }, 1600);
  } catch {
    sheet({ title: 'Share results', body: `<p>Select and copy this text.</p><textarea readonly rows="4" aria-label="Results">${text}</textarea>`, wire: (d) => { const t = $('textarea', d); t.onfocus = () => t.select(); } });
  }
}
