// Gece Raporu köprüsü: Yahoo Fantasy sayfalarından tüm takımların gece verisini okur (sadece okuma).
// Kullanım: basketball.fantasysports.yahoo.com/nba/36608 açıkken bu dosyanın tamamını javascript_tool ile çalıştır.
// Arka planda çalışır; durum: window.__K.done / .err / .log; sonuç: window.__K.json (state/girdi.json içeriği),
// parça parça almak için window.__K.parts[0], [1], ...
// GECE ve BUGUN aşağıda boş bırakılırsa Türkiye saatine göre hesaplanır (gece = TR'de dün).
(() => {
  const LEAGUE = 36608, TEAMS = [4, 1, 2, 3, 8], GECE = '', BUGUN = '';
  const K = window.__K = { done: false, err: null, log: [], G: null };
  const sleep = ms => new Promise(z => setTimeout(z, ms));
  const trDate = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(d);
  const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const today = BUGUN || trDate(new Date()), night = GECE || addDays(today, -1);
  const H = c => c.innerText.replace(/[^A-Za-z0-9%/ ]/g, '').trim();
  const n = v => { v = String(v).trim(); return v === '-' || v === '' ? null : +v; };
  let last = 0;
  async function page(u) { // Yahoo'yu yormamak için istekler arası en az 2 sn
    const w = 2000 - (Date.now() - last); if (w > 0) await sleep(w);
    const r = await fetch(u); last = Date.now();
    if (r.status !== 200) throw new Error('status ' + r.status + ' ' + u + (r.status === 999 ? ' (Yahoo engeli, ~45 dk bekle)' : ''));
    if (/login\.yahoo\.com/.test(r.url)) throw new Error('Yahoo oturumu kapalı');
    K.log.push(u); return new DOMParser().parseFromString(await r.text(), 'text/html');
  }
  function roster(doc) {
    const t = doc.querySelector('#statTable0'); if (!t) throw new Error('kadro tablosu yok');
    const HD = [...[...t.tHead.rows].pop().cells].map(H), pi = HD.indexOf('Players');
    return [...t.tBodies[0].rows].map(r => {
      const c = [...r.cells], off = c.length - HD.length, ix = k => { const i = HD.indexOf(k); return i > pi ? i + off : i; };
      const pc = c[pi]; if (!pc) return null; const a = pc.querySelector('a.name, a[class*=name]'); if (!a) return null;
      const m = pc.innerText.match(/\b([A-Z]{2,4}) - ([A-Z,]+)/); const stEl = pc.querySelector('.ysf-player-status, [class*=status]');
      let st = stEl ? stEl.innerText.trim() : ''; if (/Note/.test(st)) st = '';
      const cell = k => c[ix(k)] ? c[ix(k)].innerText.trim() : '';
      const fg = cell('FGM/A').split('/'), ft = cell('FTM/A').split('/'), g = x => n(cell(x));
      const line = n(fg[0]) == null ? null : { fgm: n(fg[0]), fga: n(fg[1]), ftm: n(ft[0]) || 0, fta: n(ft[1]) || 0, tpm: g('3PTM') || 0, pts: g('PTS') || 0, reb: g('REB') || 0, ast: g('AST') || 0, st: g('ST') || 0, blk: g('BLK') || 0, to: g('TO') || 0 };
      return { name: a.innerText.trim(), nba: m ? m[1] : '', pos: m ? m[2] : '', slot: c[0].innerText.trim(), status: st, opp: cell('Opp'), min: cell('MIN'), line };
    }).filter(Boolean);
  }
  function free(doc) {
    const t = doc.querySelector('#players-table table, table.Table'); if (!t) return [];
    const HD = [...[...t.tHead.rows].pop().cells].map(H), ix = k => HD.indexOf(k), pi = ix('Players'), ri = HD.findIndex(h => /Roster Status/.test(h));
    return [...t.tBodies[0].rows].map(r => {
      const c = [...r.cells]; if (c.length !== HD.length) return null; const a = c[pi].querySelector('a.name, a[class*=name]'); if (!a) return null;
      const m = c[pi].innerText.match(/\b([A-Z]{2,4}) - ([A-Z,]+)/); const fg = c[ix('FGM/A')].innerText.trim().split('/'), ft = c[ix('FTM/A')].innerText.trim().split('/'); const g = x => n(c[ix(x)].innerText);
      if (n(fg[0]) == null) return null;
      return { name: a.innerText.trim(), nba: m ? m[1] : '', pos: m ? m[2] : '', own: c[ri].innerText.trim(), min: c[ix('MIN')].innerText.trim(),
        line: { fgm: n(fg[0]), fga: n(fg[1]), ftm: n(ft[0]) || 0, fta: n(ft[1]) || 0, tpm: g('3PTM') || 0, pts: g('PTS') || 0, reb: g('REB') || 0, ast: g('AST') || 0, st: g('ST') || 0, blk: g('BLK') || 0, to: g('TO') || 0 } };
    }).filter(Boolean);
  }
  const score = l => l.pts / 10 + l.reb / 5 + l.ast / 4 + l.tpm / 1.5 + l.st + l.blk - l.to / 1.5 + (l.fgm - .47 * l.fga) / 2 + (l.ftm - .78 * l.fta) / 2;
  const clean = s => s.replace(/\s*\(.*?\)\s*$/, '').trim(); // "Mamak Boyz (#LastChamp)" → "Mamak Boyz"
  const totalsOf = (row, HD) => { const v = k => row[HD.indexOf(k)] || ''; const fg = v('FGM/A').split('/'), ft = v('FTM/A').split('/');
    return { fgm: +fg[0] || 0, fga: +fg[1] || 0, ftm: +ft[0] || 0, fta: +ft[1] || 0, tpm: +v('3PTM') || 0, pts: +v('PTS') || 0, reb: +v('REB') || 0, ast: +v('AST') || 0, st: +v('ST') || 0, blk: +v('BLK') || 0, to: +v('TO') || 0 }; };
  (async () => {
    const dow = new Date(night + 'T12:00:00Z').getUTCDay(), mon = addDays(night, -((dow + 6) % 7)), sunday = dow === 0;
    // takım adları ve (Pazar ise) sıralama
    const home = await page(`/nba/${LEAGUE}`), names = {}, standing = {};
    for (const a of home.querySelectorAll(`a[href*="/nba/${LEAGUE}/"]`)) { const m = (a.getAttribute('href') || '').match(new RegExp(`/nba/${LEAGUE}/(\\d+)/?$`)); const tx = a.innerText.trim(); if (m && tx && tx !== 'My Team' && !names[m[1]]) names[m[1]] = tx; }
    for (const tr of home.querySelectorAll('table tr')) { const a = tr.querySelector(`a[href*="/nba/${LEAGUE}/"]`); if (!a) continue; const m = (a.getAttribute('href') || '').match(/\/(\d+)\/?$/); const c = [...tr.cells].map(x => x.innerText.trim());
      const rec = c.find(x => /^\d+-\d+-\d+$/.test(x)); if (m && rec && !standing[m[1]]) standing[m[1]] = { record: rec, rank: parseInt(c[0]) || null }; }
    const byName = Object.fromEntries(Object.entries(names).map(([k, v]) => [clean(v), k]));
    const docs = {}; const docOf = async (no, d) => docs[no + '_' + d] || (docs[no + '_' + d] = await page(`/nba/${LEAGUE}/${no}/team?date=${d}`));
    const rosterOf = async (no, d) => roster(await docOf(no, d));
    const G = { night, today, teams: {}, free: [] };
    for (const no of TEAMS) {
      try {
        const mine = await rosterOf(no, night);
        const wk = (await docOf(no, night)).body.innerText.match(/Week (\d+)/); // hafta numarası takım sayfasından
        const week = wk ? +wk[1] : null;
        const mu = await page(`/nba/${LEAGUE}/matchup?week=${week}&mid1=${no}`);
        const tt = [...mu.querySelectorAll('table')].find(t => t.rows[0] && /FGM\/A/.test(t.rows[0].innerText) && /Team/.test(t.rows[0].innerText));
        const HD = [...tt.rows[0].cells].map(H), rows = [...tt.rows].slice(1).map(r => [...r.cells].map(c => c.innerText.trim()));
        const meName = clean(rows[0][0]), opName = clean(rows[1][0]), opNo = byName[opName];
        const t = { team: clean(names[no] || meName), week, weekStart: mon, weekEnd: addDays(mon, 6), opponent: opName, opponentNo: opNo ? +opNo : null,
          meTotals: totalsOf(rows[0], HD), oppTotals: totalsOf(rows[1], HD), mine, theirs: opNo ? await rosterOf(opNo, night) : [],
          tonight: (await rosterOf(no, today)).map(({ name, nba, pos, slot, status }) => ({ name, nba, pos, slot, status })), weekly: null };
        if (sunday) { const pt = mu.querySelector('table[id^=statTable]'); const players = [];
          if (pt) for (const r of pt.tBodies[0].rows) { const c = [...r.cells]; const a = c[1] && c[1].querySelector('a.name, a[class*=name]'); if (!a) continue; const g = i => n(c[i].innerText) || 0;
            players.push({ name: a.innerText.trim(), nba: (c[1].innerText.match(/\b([A-Z]{2,4}) - /) || [])[1] || '', line: { fgm: 0, fga: 0, ftm: 0, fta: 0, tpm: g(4), pts: g(5), reb: g(6), ast: g(7), st: g(8), blk: g(9), to: g(10) } }); }
          t.weekly = { record: (standing[no] || {}).record || '', rank: (standing[no] || {}).rank ?? null, players }; }
        G.teams[no] = t; K.log.push('tamam ' + t.team);
      } catch (e) { K.log.push('HATA takım ' + no + ': ' + e.message); if (/999|oturum/.test(e.message)) throw e; }
    }
    // Boştakiler: Yahoo oyuncu listesi sadece "bugün"ü (Yahoo günü, TR ~11:00'e kadar dün gece) gösterir.
    // Sütun başlığı "Opp AA/GG" gecenin tarihi değilse liste atlanır (yanlış gün verisi yazılmasın).
    const md = night.slice(5).replace('-', '/'); let fr = [];
    for (const c of [0, 25]) { const d = await page(`/nba/${LEAGUE}/players?status=A&pos=P&stat1=S_L&sort=12&sdir=1&count=${c}`);
      const hd = (d.querySelector('#players-table table, table.Table') || { innerText: '' }).innerText.match(/Opp:?\s*(\d+\/\d+)/);
      if (!hd || hd[1].padStart(5, '0') !== md) { K.log.push('boştakiler atlandı: sayfa ' + (hd ? hd[1] : '?') + ', gece ' + md); break; }
      fr = fr.concat(free(d)); }
    G.free = fr.sort((a, b) => score(b.line) - score(a.line)).slice(0, 15);
    // Kısa biçim (v2): oyuncu satırları dizi, kadrolar bir kez (rapor.mjs açar). L = [fgm,fga,ftm,fta,tpm,pts,reb,ast,st,blk,to]
    const L = l => l ? [l.fgm, l.fga, l.ftm, l.fta, l.tpm, l.pts, l.reb, l.ast, l.st, l.blk, l.to] : null;
    const R = {}; for (const [k, d] of Object.entries(docs)) { const [no, day] = k.split('_'); R[no + (day === night ? '_n' : '_t')] = roster(d).map(p => day === night ? [p.name, p.nba, p.pos, p.slot, p.status, p.min, L(p.line)] : [p.name, p.nba, p.pos, p.slot, p.status]); }
    const C = { v: 2, night, today, rosters: R, standings: Object.entries(standing).map(([no, x]) => [+no, clean(names[no] || ''), x.record, x.rank]).sort((a, b) => a[3] - b[3]), teams: {}, free: G.free.map(p => [p.name, p.nba, p.pos, p.own, p.min, L(p.line)]) };
    for (const [no, t] of Object.entries(G.teams)) C.teams[no] = { team: t.team, week: t.week, weekStart: t.weekStart, weekEnd: t.weekEnd, opponent: t.opponent, opponentNo: t.opponentNo, me: L(t.meTotals), op: L(t.oppTotals),
      weekly: t.weekly && { record: t.weekly.record, rank: t.weekly.rank, players: t.weekly.players.map(p => [p.name, p.nba, L(p.line)]) } };
    K.G = C; K.json = JSON.stringify(C); K.parts = K.json.match(/[\s\S]{1,15000}/g);
  })().catch(e => { K.err = String(e.message || e); }).finally(() => { K.done = true; });
  return 'başladı: gece ' + night;
})();
