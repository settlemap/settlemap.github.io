// Local preview only (localhost): the glass and the moving background show even when the Mac has
// Reduce Transparency or Reduce Motion on, and a small floating switch shows how the page looks for
// someone who has them on. The real site never runs this: it follows each visitor's own settings.
export const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(globalThis.location?.hostname);

export function startPreview(onChange = () => {}) {
  if (!LOCAL) return;
  const root = document.documentElement;
  const st = JSON.parse(sessionStorage.getItem('preview') || '{"glass":true,"motion":true}');
  const apply = () => {
    root.classList.toggle('force-glass', st.glass); root.classList.toggle('preview-rt', !st.glass);
    root.classList.toggle('force-motion', st.motion);
    sessionStorage.setItem('preview', JSON.stringify(st));
    box.querySelectorAll('button').forEach((b) => { b.setAttribute('aria-pressed', String(st[b.dataset.k])); b.textContent = b.dataset[st[b.dataset.k] ? 'on' : 'off']; });
    onChange();
  };
  const box = document.createElement('div');
  box.className = 'preview-pill';
  const zh = root.lang.startsWith('zh');
  const W = zh ? ['本地预览', '毛玻璃', '不透明（减少透明度）', '动画开', '动画关'] : ['Local preview', 'Glass', 'Opaque (Reduce Transparency)', 'Motion on', 'Motion off'];
  box.innerHTML = `<span>${W[0]}</span><button type="button" data-k="glass" data-on="${W[1]}" data-off="${W[2]}"></button><button type="button" data-k="motion" data-on="${W[3]}" data-off="${W[4]}"></button>`;
  box.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st[b.dataset.k] = !st[b.dataset.k]; apply(); });
  document.body.append(box);
  apply();
}

/** True when the background should hold still: the visitor asked for less motion (or the local switch says so). */
export function stillMotion() {
  const root = document.documentElement;
  if (root.classList.contains('force-motion')) return false;
  return LOCAL ? true : matchMedia('(prefers-reduced-motion: reduce)').matches;
}
