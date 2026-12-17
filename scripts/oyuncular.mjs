// data/oyuncular.csv → docs/players.json
// Görünüm sütunları (ten…ayakkabi) boş olan satırlar atlanır ve "eksik" olarak raporlanır.
// Kullanım: node scripts/oyuncular.mjs
import fs from 'node:fs';
const R = p => new URL('../' + p, import.meta.url);
export const nk = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/\s+/g, '');
const TA = { PHO: 'PHX', GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS', UTAH: 'UTA', WSH: 'WAS', BRK: 'BKN', CHO: 'CHA' };
const HC = { 1: '#1b1410', 2: '#3b2416', 3: '#6b4226', 4: '#d9b26b', 5: '#a4471f', 6: '#9a9a9a' };
const HAIR = ['afro', 'fade', 'kel', 'kisa', 'orgu', 'topuz', 'uzun'], BEARD = ['yok', 'hafif', 'tam'];
const ACC = { yok: 'yok', kolluk: 'kolluk', sac_bandi: 'bant', ikisi_de: 'ikisi' };
const SHOE = { beyaz: '#f4f4f6', siyah: '#151515', neon: '#c6ff3a', takim_rengi: 'takim' };
export function build() {
  const L = fs.readFileSync(R('data/oyuncular.csv'), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const H = L[0].split(',').map(s => s.trim()), out = {}, eksik = [], hata = [];
  for (const line of L.slice(1)) {
    if (!line.trim()) continue;
    const c = line.split(','), o = Object.fromEntries(H.map((h, i) => [h, (c[i] || '').trim()]));
    if (!o.player_name) continue;
    const look = { skin: 't' + o.ten, hair: o.sac, hc: HC[o.sac_rengi], beard: o.sakal, acc: ACC[o.aksesuar], shoe: SHOE[o.ayakkabi] };
    if (!o.ten && !o.sac) { eksik.push(o.player_name); continue; }
    const bad = [!/^[1-6]$/.test(o.ten) && 'ten', !HAIR.includes(o.sac) && 'sac', !look.hc && 'sac_rengi', !BEARD.includes(o.sakal) && 'sakal', !look.acc && 'aksesuar', !look.shoe && 'ayakkabi'].filter(Boolean);
    if (bad.length) { hata.push(`${o.player_name}: ${bad.join(', ')}`); continue; }
    out[nk(o.player_name)] = { n: o.player_name, t: TA[o.team] || o.team, p: o.pos, num: o.jersey_no || null, h: o.height || null, look };
  }
  fs.writeFileSync(R('docs/players.json'), JSON.stringify(out));
  return { n: Object.keys(out).length, eksik, hata };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const r = build();
  console.log(`players.json: ${r.n} oyuncu`);
  if (r.eksik.length) console.log('Görünümü boş:', r.eksik.join(', '));
  if (r.hata.length) { console.log('Hatalı satır:\n  ' + r.hata.join('\n  ')); }
}
