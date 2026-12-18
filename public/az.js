// /vic/: filter the A–Z list as you type (name or postcode). The list itself is plain links and works without this.
const q = document.getElementById('az-q');
const items = [...document.querySelectorAll('.az-g li')];
const groups = [...document.querySelectorAll('.az-g')];
q?.addEventListener('input', () => {
  const t = q.value.trim().toLowerCase();
  for (const li of items) li.hidden = !!t && !li.dataset.q.includes(t);
  let any = false;
  for (const g of groups) { const on = g.querySelector('li:not([hidden])'); g.hidden = !on; any ||= !!on; }
  document.getElementById('az-none').hidden = any;
  document.querySelector('.az-jump').hidden = !!t;
});
