// Lig "Publicly Viewable" olduğu için Yahoo sayfaları giriş yapmadan okunabilir.
// Bu betik (GitHub Actions'ta) beş takımın gece verisini okuyup state/girdi.json'a (v2 biçimi) yazar. Sadece okur.
// Başarısız olursa çıkış kodu 0'dır ve girdi.json'a dokunmaz (PC köprüsünün yazdığı veri varsa o kullanılır).
import fs from 'node:fs';
import { parseHTML } from 'linkedom';
const P = p => new URL('../' + p, import.meta.url);
const CFG = JSON.parse(fs.readFileSync(P('config.json'), 'utf8'));
const LEAGUE = CFG.league, TEAMS = CFG.teams.map(t => t.no), BASE = 'https://basketball.fantasysports.yahoo.com';
const LOG = []; const log = (...a) => { LOG.push(a.join(' ')); console.log(...a); };
process.on('exit', () => { try { fs.writeFileSync(P('state/acik-okuma.log'), new Date().toISOString() + '\n' + LOG.join('\n') + '\n'); } catch {} });
const trDate = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(d);
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const today = process.env.REPORT_DATE || trDate(new Date()), night = process.env.NIGHT_DATE || addDays(today, -1);
const sleep = ms => new Promise(z => setTimeout(z, ms));
const T = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim(), H = e => T(e).replace(/[^A-Za-z0-9%/ ]/g, '').trim();
const n = v => { v = String(v).trim(); return v === '-' || v === '' ? null : +v; };
const cells = tr => [...tr.children].filter(c => /^T[DH]$/.test(c.tagName));
let last = 0, count = 0;
async function page(u) {
  const w = 2000 - (Date.now() - last); if (w > 0) await sleep(w);
  const r = await fetch(BASE + u, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'accept-language': 'en-US,en;q=0.9', accept: 'text/html' }, redirect: 'follow' });
  last = Date.now(); count++;
  if (r.status !== 200) throw new Error(`status ${r.status} ${u}`);
  if (/login\.yahoo\.com/.test(r.url)) throw new Error('giriş istiyor (lig herkese açık değil?) ' + u);
  return parseHTML(await r.text()).document;
}
function roster(doc) {
  const t = doc.querySelector('#statTable0'); if (!t) throw new Error('kadro tablosu yok');
  const hr = [...t.querySelectorAll('thead tr')].pop(), HD = cells(hr).map(H), pi = HD.indexOf('Players');
  return [...t.querySelectorAll('tbody tr')].map(r => {
    const c = cells(r), off = c.length - HD.length, ix = k => { const i = HD.indexOf(k); return i > pi ? i + off : i; };
    const pc = c[pi]; if (!pc) return null; const a = pc.querySelector('a.name, a[class*=name]'); if (!a) return null;
    const m = T(pc).match(/\b([A-Z]{2,4}) - ([A-Z,]+)/); const stEl = pc.querySelector('.ysf-player-status, [class*=status]');
    let st = T(stEl); if (/Note/.test(st)) st = '';
    const cell = k => c[ix(k)] ? T(c[ix(k)]) : '';
    const fg = cell('FGM/A').split('/'), ft = cell('FTM/A').split('/'), g = x => n(cell(x));
    const line = n(fg[0]) == null ? null : [n(fg[0]), n(fg[1]), n(ft[0]) || 0, n(ft[1]) || 0, g('3PTM') || 0, g('PTS') || 0, g('REB') || 0, g('AST') || 0, g('ST') || 0, g('BLK') || 0, g('TO') || 0];
    return { name: T(a), nba: m ? m[1] : '', pos: m ? m[2] : '', slot: T(c[0]), status: st, min: cell('MIN'), line };
  }).filter(Boolean);
}
function free(doc) {
  const t = doc.querySelector('#players-table table') || doc.querySelector('table.Table'); if (!t) return [];
  const HD = cells([...t.querySelectorAll('thead tr')].pop()).map(H), ix = k => HD.indexOf(k), pi = ix('Players'), ri = HD.findIndex(h => /Roster Status/.test(h));
  return [...t.querySelectorAll('tbody tr')].map(r => {
    const c = cells(r); if (c.length !== HD.length) return null; const a = c[pi].querySelector('a.name, a[class*=name]'); if (!a) return null;
    const m = T(c[pi]).match(/\b([A-Z]{2,4}) - ([A-Z,]+)/), fg = T(c[ix('FGM/A')]).split('/'), ft = T(c[ix('FTM/A')]).split('/'), g = x => n(T(c[ix(x)]));
    if (n(fg[0]) == null) return null;
    return [T(a), m ? m[1] : '', m ? m[2] : '', T(c[ri]), T(c[ix('MIN')]), [n(fg[0]), n(fg[1]), n(ft[0]) || 0, n(ft[1]) || 0, g('3PTM') || 0, g('PTS') || 0, g('REB') || 0, g('AST') || 0, g('ST') || 0, g('BLK') || 0, g('TO') || 0]];
  }).filter(Boolean);
}
const score = l => l[5] / 10 + l[6] / 5 + l[7] / 4 + l[4] / 1.5 + l[8] + l[9] - l[10] / 1.5 + (l[0] - .47 * l[1]) / 2 + (l[2] - .78 * l[3]) / 2;
const clean = s => s.replace(/\s*\(.*?\)\s*$/, '').trim();
const totals = (row, HD) => { const v = k => row[HD.indexOf(k)] || '', fg = v('FGM/A').split('/'), ft = v('FTM/A').split('/'); return [+fg[0] || 0, +fg[1] || 0, +ft[0] || 0, +ft[1] || 0, +v('3PTM') || 0, +v('PTS') || 0, +v('REB') || 0, +v('AST') || 0, +v('ST') || 0, +v('BLK') || 0, +v('TO') || 0]; };

try {
  const dow = new Date(night + 'T12:00:00Z').getUTCDay(), mon = addDays(night, -((dow + 6) % 7)), sunday = dow === 0;
  const home = await page(`/nba/${LEAGUE}`), names = {}, standing = {}, re = new RegExp(`/nba/${LEAGUE}/(\\d+)/?$`);
  for (const a of home.querySelectorAll('a')) { const m = (a.getAttribute('href') || '').match(re), tx = T(a); if (m && tx && tx !== 'My Team' && !names[m[1]]) names[m[1]] = tx; }
  for (const tr of home.querySelectorAll('table tr')) { const a = [...tr.querySelectorAll('a')].find(a => re.test(a.getAttribute('href') || '')); if (!a) continue; const m = a.getAttribute('href').match(re), c = cells(tr).map(T);
    const rec = c.find(x => /^\d+-\d+-\d+$/.test(x)); if (rec && !standing[m[1]]) standing[m[1]] = { record: rec, rank: parseInt(c[0]) || null }; }
  const byName = Object.fromEntries(Object.entries(names).map(([k, v]) => [clean(v), k]));
  const docs = {}, docOf = async (no, d) => docs[no + '_' + d] || (docs[no + '_' + d] = await page(`/nba/${LEAGUE}/${no}/team?date=${d}`));
  const C = { v: 2, src: 'acik', night, today, rosters: {}, standings: Object.entries(standing).map(([no, x]) => [+no, clean(names[no] || ''), x.record, x.rank]).sort((a, b) => a[3] - b[3]), teams: {}, free: [] };
  for (const no of TEAMS) {
    try {
      const d = await docOf(no, night); roster(d);
      const wk = (T(d.querySelector('#team-card') || d.body).match(/Week (\d+)/) || [])[1]; if (!wk) throw new Error('hafta numarası bulunamadı');
      const mu = await page(`/nba/${LEAGUE}/matchup?week=${wk}&mid1=${no}`);
      const tt = [...mu.querySelectorAll('table')].find(t => { const r = t.querySelector('tr'); return r && /FGM\/A/.test(T(r)) && /Team/.test(T(r)); }); if (!tt) throw new Error('eşleşme tablosu yok');
      const rs = [...tt.querySelectorAll('tr')], HD = cells(rs[0]).map(H), rows = rs.slice(1).map(r => cells(r).map(T));
      const mi = rows.findIndex(r => byName[clean(r[0])] == no), me = rows[mi < 0 ? 0 : mi], op = rows[mi < 0 ? 1 : 1 - mi], opName = clean(op[0]), opNo = byName[opName];
      if (opNo) await docOf(opNo, night); await docOf(no, today);
      const t = { team: clean(names[no] || me[0]), week: +wk, weekStart: mon, weekEnd: addDays(mon, 6), opponent: opName, opponentNo: opNo ? +opNo : null, me: totals(me, HD), op: totals(op, HD), weekly: null };
      if (sunday) { const pt = mu.querySelector('table[id^=statTable]'), players = [];
        if (pt) for (const r of pt.querySelectorAll('tbody tr')) { const c = cells(r), a = c[1] && c[1].querySelector('a.name, a[class*=name]'); if (!a) continue; const g = i => n(T(c[i])) || 0;
          players.push([T(a), (T(c[1]).match(/\b([A-Z]{2,4}) - /) || [])[1] || '', [0, 0, 0, 0, g(4), g(5), g(6), g(7), g(8), g(9), g(10)]]); }
        t.weekly = { record: (standing[no] || {}).record || '', rank: (standing[no] || {}).rank ?? null, players }; }
      C.teams[no] = t; log('tamam', t.team, 'hafta', wk, 'rakip', opName);
    } catch (e) { log('HATA takım', no, e.message); if (/status 999|giriş/.test(e.message)) throw e; }
  }
  for (const [k, d] of Object.entries(docs)) { const [no, day] = k.split('_'); C.rosters[no + (day === night ? '_n' : '_t')] = roster(d).map(p => day === night ? [p.name, p.nba, p.pos, p.slot, p.status, p.min, p.line] : [p.name, p.nba, p.pos, p.slot, p.status]); }
  // boştakiler: liste Yahoo'nun "bugün"ünü gösterir; başlıktaki tarih gece değilse atlanır
  const md = night.slice(5).replace('-', '/'); let fr = [], okFree = true;
  for (const c of [0, 25]) { const d = await page(`/nba/${LEAGUE}/players?status=A&pos=P&stat1=S_L&sort=12&sdir=1&count=${c}`);
    const hd = T(d.querySelector('#players-table table') || d.querySelector('table.Table')).match(/Opp:?\s*(\d+)\/(\d+)/);
    if (!hd || `${hd[1].padStart(2, '0')}/${hd[2].padStart(2, '0')}` !== md) { okFree = false; log('boştakiler atlandı: sayfa', hd ? hd[0] : '?', 'gece', md); break; }
    fr = fr.concat(free(d)); }
  C.free = fr.sort((a, b) => score(b[5]) - score(a[5])).slice(0, 15);
  const old = (() => { try { return JSON.parse(fs.readFileSync(P('state/girdi.json'), 'utf8')); } catch { return null; } })();
  if (!okFree && old && old.v === 2 && old.night === night && old.free?.length) { C.free = old.free; log('boştakiler önceki okumadan korundu'); }
  if (!Object.keys(C.teams).length) throw new Error('hiçbir takım okunamadı');
  if (TEAMS.some(no => !C.teams[no]) && old && old.night === night) throw new Error('eksik takım var, mevcut girdi korunuyor');
  fs.writeFileSync(P('state/girdi.json'), JSON.stringify(C));
  log(`Yahoo açık okuma tamam: gece ${night}, ${Object.keys(C.teams).length} takım, ${C.free.length} boştaki, ${count} sayfa`);
} catch (e) { log('::warning::Yahoo açık okuma başarısız:', e.message, `(${count} sayfa)`); }
