// Takım sayfaları: docs/index.html (Adana Heat) şablonundan her takım klasörüne index.html ve manifest üretir.
// Tema renkleri ve metinler config.json → teams[].css / teams[].gr. Logolar klasörde (logo.png, logo-s.png, icon-192/512.png).
// Kullanım: node scripts/sayfalar.mjs
import fs from 'node:fs';
const R = p => new URL('../' + p, import.meta.url);
const CFG = JSON.parse(fs.readFileSync(R('config.json'), 'utf8'));
const tpl = fs.readFileSync(R('docs/index.html'), 'utf8');
const rep = (s, a, b) => { if (!s.includes(a)) throw new Error('Şablonda bulunamadı: ' + a); return s.split(a).join(b); };
for (const t of CFG.teams || []) {
  if (!t.dir) continue;
  const css = Object.entries(t.css || {}).map(([k, v]) => `--${k}:${v}`).join(';');
  const gr = { root: '../', name: t.name, ...(t.gr || {}) };
  let h = tpl;
  h = rep(h, '<title>Gece Raporu</title>', `<title>Gece Raporu · ${t.name}</title>`);
  h = rep(h, '<meta name="theme-color" content="#12060a">', `<meta name="theme-color" content="${t.css?.bg || '#12060a'}">`);
  h = rep(h, '</head>', `<style>:root{${css}}</style>\n<script>window.GR=${JSON.stringify(gr)}</script>\n</head>`);
  h = rep(h, '<strong id="tname">Adana Heat</strong>', `<strong id="tname">${t.name}</strong>`);
  fs.mkdirSync(R('docs/' + t.dir), { recursive: true });
  fs.writeFileSync(R('docs/' + t.dir + 'index.html'), h.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- Bu dosya scripts/sayfalar.mjs ile üretilir; docs/index.html değiştirilmeli. -->'));
  const bg = t.css?.bg || '#12060a';
  fs.writeFileSync(R('docs/' + t.dir + 'manifest.webmanifest'), JSON.stringify({ name: `Gece Raporu · ${t.name}`, short_name: t.name, start_url: './', scope: './', display: 'standalone', orientation: 'portrait', background_color: bg, theme_color: bg,
    icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] }));
  console.log('Sayfa:', t.dir);
}
