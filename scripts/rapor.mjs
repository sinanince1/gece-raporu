// Gece Raporu: her sabah dün gecenin verisini Yahoo + NBA'den çeker, yorumları yazar, docs/data.json'u günceller.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { login, y, m, list } from './yahoo.mjs';
import { yorumla } from './yorum.mjs';
// Kayıt: son çalışmanın özeti state/son-calisma.log'a yazılır (anahtar içermez)

const ROOT = new URL('../', import.meta.url);
const P = f => new URL(f, ROOT);
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(P(f), 'utf8')); } catch { return d; } };
const writeJ = (f, o) => fs.writeFileSync(P(f), JSON.stringify(o, null, 1) + '\n');
const CFG = readJ('config.json', {});
// Takım: TAKIM ortam değişkeni (slug). Yoksa ilk takım (Adana Heat). Her takımın sayfası docs/<dir> altında.
const TEAMS = CFG.teams || [{ slug: 'adana-heat', no: CFG.team, name: CFG.teamName, dir: '', favorite: CFG.favorite }];
const T = TEAMS.find(t => t.slug === (process.env.TAKIM || TEAMS[0].slug));
if (!T) { console.error('Takım bulunamadı:', process.env.TAKIM); process.exit(1); }
const cfg = { ...CFG, team: T.no, teamName: T.name, favorite: T.favorite };
const OUT = 'docs/' + (T.dir || ''), SUF = T.dir ? '-' + T.slug : '';
// Kayıt: son çalışmanın özeti state/son-calisma<-takım>.log'a yazılır (anahtar içermez)
const LOG = []; for (const k of ['log', 'warn']) { const f = console[k]; console[k] = (...a) => { LOG.push(a.map(String).join(' ')); f(...a); }; }
process.on('exit', () => { try { fs.writeFileSync(P(`state/son-calisma${SUF}.log`), new Date().toISOString() + ' · ' + T.name + '\n' + LOG.join('\n') + '\n'); } catch {} });
let LK = `nba.l.${cfg.league}`, TK = `${LK}.t.${cfg.team}`;

// ---------- tarihler (Türkiye günü; ABD'de gece = TR'de dün) ----------
const trDate = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(d);
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const today = process.env.REPORT_DATE || trDate(new Date());
// Köprü modu: Yahoo API onayı gelene kadar bilgisayardaki Chrome'un okuduğu veri (state/girdi.json)
// girdi.json: {night, free, teams: {"<takım no>": {...}}}; eski biçimde (teams yok) sadece Adana Heat'in verisi
const GRAW = (g => { // v2 kısa biçimi eski yapıya aç
  if (!g || g.v !== 2) return g;
  const L = a => a ? { fgm: a[0], fga: a[1], ftm: a[2], fta: a[3], tpm: a[4], pts: a[5], reb: a[6], ast: a[7], st: a[8], blk: a[9], to: a[10] } : null;
  const ros = (no, d) => (g.rosters[no + d] || []).map(a => d === '_n' ? { name: a[0], nba: a[1], pos: a[2], slot: a[3], status: a[4], min: a[5], line: L(a[6]) } : { name: a[0], nba: a[1], pos: a[2], slot: a[3], status: a[4] });
  const teams = {}; for (const [no, t] of Object.entries(g.teams || {})) teams[no] = { team: t.team, week: t.week, weekStart: t.weekStart, weekEnd: t.weekEnd, opponent: t.opponent,
    meTotals: L(t.me), oppTotals: L(t.op), mine: ros(no, '_n'), theirs: t.opponentNo ? ros(t.opponentNo, '_n') : [], tonight: ros(no, '_t'),
    weekly: t.weekly && { record: t.weekly.record, rank: t.weekly.rank, players: (t.weekly.players || []).map(a => ({ name: a[0], nba: a[1], line: L(a[2]) })) } };
  return { night: g.night, teams, standings: g.standings || null, free: (g.free || []).map(a => ({ name: a[0], nba: a[1], pos: a[2], own: a[3], min: a[4], line: L(a[5]) })) };
})(readJ('state/girdi.json', null));
const GIRDI = !GRAW ? null : GRAW.teams ? (GRAW.teams[String(T.no)] ? { ...GRAW.teams[String(T.no)], night: GRAW.night, free: GRAW.free || [], standings: GRAW.standings || null } : null) : (T.no === 4 ? GRAW : null);
const night = process.env.NIGHT_DATE || (GRAW && process.env.GITHUB_EVENT_NAME === 'push' ? GRAW.night : addDays(today, -1));
const useGirdi = !!(GIRDI && GIRDI.night === night);
const tonight = addDays(night, 1);
console.log(T.name, '· rapor', today, '· gece', night, useGirdi ? '· kaynak: bilgisayar (girdi.json)' : '· kaynak: Yahoo API');

// ---------- yardımcılar ----------
const NB = { GS: 'GSW', NY: 'NYK', SA: 'SAS', NO: 'NOP', PHO: 'PHX', UTAH: 'UTA', UTH: 'UTA', WSH: 'WAS', BRK: 'BKN', CHO: 'CHA', NJ: 'BKN', OKL: 'OKC' };
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', Referer: 'https://www.nba.com/', Origin: 'https://www.nba.com', Accept: 'application/json' };
const nba = a => { const u = String(a || '').toUpperCase(); return NB[u] || u; };
const nk = n => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/\s+/g, '');
const num = v => (v === '-' || v === '' || v == null ? null : +v);
const score = l => l.pts / 10 + l.reb / 5 + l.ast / 4 + l.tpm / 1.5 + l.st + l.blk - l.to / 1.5 + (l.fgm - .47 * l.fga) / 2 + (l.ftm - .78 * l.fta) / 2;
const grade = s => s >= 10 ? 'A+' : s >= 7 ? 'A' : s >= 4 ? 'B' : s >= 2 ? 'C' : s >= 0 ? 'D' : 'F';
const sleep = ms => new Promise(z => setTimeout(z, ms));

function statMap(stats) { const o = {}; (stats || []).forEach(x => { const s = x.stat || x; o[s.stat_id] = s.value; }); return o; }
function lineOf(st) {
  const fg = String(st['9004003'] ?? '').split('/'), ft = String(st['9007006'] ?? '').split('/');
  const fgm = num(fg[0] ?? st['4']), fga = num(fg[1] ?? st['3']);
  if (fgm == null || fga == null) return null; // maç yok
  return { pts: num(st['12']) || 0, reb: num(st['15']) || 0, ast: num(st['16']) || 0, st: num(st['17']) || 0, blk: num(st['18']) || 0, tpm: num(st['10']) || 0, to: num(st['19']) || 0,
    fgm, fga, ftm: num(ft[0] ?? st['7']) || 0, fta: num(ft[1] ?? st['6']) || 0, min: null };
}
function parsePlayers(team) {
  const t1 = team[1] || {}, roster = t1.roster || {}, ps = (roster['0'] || roster).players || roster.players;
  return list(ps, 'player').map(pl => {
    const meta = m(pl[0]), rest = Object.assign({}, ...pl.slice(1));
    const sp = rest.selected_position ? m(rest.selected_position).position : '';
    const st = rest.player_stats ? statMap(rest.player_stats.stats) : {};
    return { name: meta.name?.full, nba: nba(meta.editorial_team_abbr), pos: meta.display_position || '', status: meta.status || '', slot: sp, stats: st };
  });
}
const teamName = t => m(t[0]).name;

// ---------- NBA takvimi ve kutu skorları ----------
let GAMES = {}, SRC = 'nba';
try {
  const r = await fetch('https://cdn.nba.com/static/json/staticData/scheduleLeagueV2.json', { headers: UA });
  const j = await r.json();
  for (const gd of j.leagueSchedule.gameDates) for (const g of gd.games) {
    const d = String(g.gameDateEst || '').slice(0, 10); if (!d) continue;
    (GAMES[d] = GAMES[d] || []).push({ id: g.gameId, home: g.homeTeam.teamTricode, away: g.awayTeam.teamTricode, utc: g.gameDateTimeUTC });
  }
} catch (e) { console.warn('NBA takvimi alınamadı, ESPN deneniyor:', e.message); SRC = 'espn'; }
if (SRC === 'espn') for (const d of [night, tonight]) {
  try {
    const j = await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${d.replace(/-/g, '')}`)).json();
    GAMES[d] = (j.events || []).map(ev => { const c = ev.competitions[0].competitors; const h = c.find(x => x.homeAway === 'home'), a = c.find(x => x.homeAway === 'away');
      return { id: ev.id, home: nba(h.team.abbreviation), away: nba(a.team.abbreviation), utc: ev.date }; });
  } catch (e) { console.warn('ESPN takvimi alınamadı', d, e.message); }
}
console.log('Takvim kaynağı', SRC, '· dün', (GAMES[night] || []).length, 'maç · bu gece', (GAMES[tonight] || []).length, 'maç');
const gameOf = (d, t) => (GAMES[d] || []).find(g => g.home === t || g.away === t);
const vsOf = (d, t) => { const g = gameOf(d, t); return g ? (g.home === t ? 'vs ' + g.away : '@' + g.home) : ''; };
const MIN = {};
async function boxMinutes(teams) {
  const ids = [...new Set(teams.map(t => gameOf(night, t)?.id).filter(Boolean))];
  for (const id of ids) {
    try {
      if (SRC === 'nba') {
        const j = await (await fetch(`https://cdn.nba.com/static/json/liveData/boxscore/boxscore_${id}.json`, { headers: UA })).json();
        for (const side of [j.game.homeTeam, j.game.awayTeam]) for (const p of side.players || []) {
          const mm = String(p.statistics?.minutes || '').match(/PT(\d+)M/); MIN[nk(p.name)] = mm ? +mm[1] : 0;
        }
      } else {
        const j = await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${id}`)).json();
        for (const tm of j.boxscore?.players || []) for (const st of tm.statistics || []) {
          const mi = (st.names || st.labels || []).indexOf('MIN');
          for (const a of st.athletes || []) { const v = mi >= 0 ? parseInt(a.stats?.[mi]) : NaN; MIN[nk(a.athlete?.displayName)] = a.didNotPlay ? 0 : (isNaN(v) ? null : v); }
        }
      }
    } catch (e) { console.warn('Kutu skoru alınamadı', id, e.message); }
  }
}

// ---------- sakatlıklar (ESPN) ----------
const INJ = {};
try {
  const j = await (await fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries')).json();
  for (const t of j.injuries || []) for (const i of t.injuries || []) INJ[nk(i.athlete?.displayName)] = { status: i.status, ret: i.details?.returnDate || null, type: i.details?.type || '', detail: i.details?.detail || '', side: i.details?.side || '', comment: i.shortComment || i.longComment || '' };
  console.log('Sakatlık listesi (ESPN):', Object.keys(INJ).length, 'oyuncu');
} catch (e) { console.warn('Sakatlık listesi alınamadı:', e.message); }
const BODY = { Knee: 'diz', Ankle: 'ayak bileği', Hamstring: 'arka adale', Calf: 'baldır', Foot: 'ayak', Toe: 'ayak parmağı', Back: 'sırt', Shoulder: 'omuz', Wrist: 'bilek', Hand: 'el', Finger: 'parmak', Thumb: 'başparmak', Hip: 'kalça', Groin: 'kasık', Quad: 'uyluk', Quadriceps: 'uyluk', Thigh: 'uyluk', Elbow: 'dirsek', Illness: 'hastalık', Concussion: 'sarsıntı', Personal: 'kişisel', Rest: 'dinlenme', Achilles: 'aşil', Neck: 'boyun', Rib: 'kaburga', Ribs: 'kaburga', Head: 'baş', Face: 'yüz', Nose: 'burun', Eye: 'göz', Abdominal: 'karın', Oblique: 'karın', Heel: 'topuk', Shin: 'kaval', Leg: 'bacak', Arm: 'kol', Chest: 'göğüs', Undisclosed: '', Suspension: 'ceza', Adductor: 'kasık', Pectoral: 'göğüs', Lumbar: 'bel', Spine: 'bel' };

// ---------- Yahoo ----------
async function yahooApi() {
await login();
try {
  const u = await y('users;use_login=1/games;game_codes=nba/leagues');
  const keys = JSON.stringify(u).match(/"league_key":"[^"]+"/g) || [];
  const hit = keys.map(k => k.split('"')[3]).find(k => k.endsWith('.l.' + cfg.league));
  console.log('Hesaptaki NBA ligleri:', keys.length, hit ? '· bulundu ' + hit : '· ' + cfg.league + ' bulunamadı');
  if (hit) { LK = hit; TK = `${LK}.t.${cfg.team}`; }
} catch (e) { console.warn('Lig listesi alınamadı:', e.message); }
league = m(( await y(`league/${LK}`) ).league);
week = +league.current_week;
async function matchupFor(w) {
  const lg = (await y(`league/${LK}/scoreboard;week=${w}`)).league;
  const sb = lg[1].scoreboard, ms = list((sb['0'] || sb).matchups, 'matchup');
  for (const mt of ms) {
    const ts = list(mt['0'].teams, 'team');
    const i = ts.findIndex(t => m(t[0]).team_key === TK);
    if (i < 0) continue;
    const me = ts[i], op = ts[1 - i];
    return { week: +mt.week, start: mt.week_start, end: mt.week_end, me, op, opKey: m(op[0]).team_key, opName: teamName(op),
      meSt: statMap(me[1].team_stats.stats), opSt: statMap(op[1].team_stats.stats) };
  }
  throw new Error('Eşleşme bulunamadı, hafta ' + w);
}
MU = await matchupFor(week);
if (MU.start > night && week > 1) { week--; MU = await matchupFor(week); }
await sleep(1500);
mine = parsePlayers((await y(`team/${TK}/roster;date=${night}/players/stats;type=date;date=${night}`)).team);
await sleep(1500);
theirs = parsePlayers((await y(`team/${MU.opKey}/roster;date=${night}/players/stats;type=date;date=${night}`)).team);
await sleep(1500);
nextRoster = parsePlayers((await y(`team/${TK}/roster;date=${tonight}`)).team);
  try { await sleep(1500); const fp = (await y(`league/${LK}/players;status=A;sort=12;sort_type=date;sort_date=${night};count=40/stats;type=date;date=${night}`)).league[1].players;
    FREE = list(fp, 'player').map(pl => { const meta = m(pl[0]), rest = Object.assign({}, ...pl.slice(1)); return { name: meta.name?.full, nba: nba(meta.editorial_team_abbr), pos: meta.display_position || '', own: 'FA/W', line: lineOf(statMap(rest.player_stats?.stats)) }; }).filter(p => p.line);
  } catch (e) { console.warn('Boştaki oyuncular alınamadı:', e.message); }
}


// ---------- köprü: girdi.json → aynı yapı ----------
const toStats = l => l ? { '9004003': `${l.fgm}/${l.fga}`, '9007006': `${l.ftm}/${l.fta}`, '10': l.tpm, '12': l.pts, '15': l.reb, '16': l.ast, '17': l.st, '18': l.blk, '19': l.to }
  : { '9004003': '-/-', '9007006': '-/-' };
const gp = p => ({ name: p.name, nba: nba(p.nba), pos: p.pos || '', status: p.status || '', slot: p.slot || '', stats: toStats(p.line) });
function girdiApi() {
  const G = GIRDI;
  MU = { week: +G.week, start: G.weekStart, end: G.weekEnd, opName: G.opponent, meSt: toStats(G.meTotals), opSt: toStats(G.oppTotals), me: [[{ name: G.team }]] };
  FREE = (G.free || []).filter(p => p.line).map(p => ({ name: p.name, nba: nba(p.nba), pos: p.pos || '', own: p.own || 'FA', min: p.min, line: p.line }));
  mine = (G.mine || []).map(gp); theirs = (G.theirs || []).map(gp); nextRoster = (G.tonight || []).map(gp);
  for (const p of [...(G.mine || []), ...(G.theirs || [])]) { const mm = String(p.min || '').match(/^(\d+)(:|$)/); if (mm) MIN[nk(p.name)] = +mm[1]; else if (p.line) MIN[nk(p.name)] = null; }
}
let league, week, MU, mine, theirs, nextRoster, FREE = [];
if (useGirdi) girdiApi(); else { await yahooApi(); await boxMinutes([...mine, ...theirs].map(p => p.nba)); }

const OUTSLOT = s => /^IL/.test(s);
function played(p) {
  const l = lineOf(p.stats); if (!l) return null;
  const mn = MIN[nk(p.name)]; if (mn != null) { if (mn === 0 && l.fga + l.fta === 0) return null; l.min = mn; }
  return l;
}

// ---------- önceki rapor ve arşiv ----------
const prev = readJ(OUT + 'data.json', {});
const sameNight = prev.nightDate === night && !prev.sample;
const prevAfter = sameNight ? prev.score?.before : (prev.week === MU.week && !prev.sample ? prev.score?.after : [0, 0]);
const prevCats = sameNight ? prev.prevCats : (prev.week === MU.week && !prev.sample ? prev.cats : null);
const archIx = readJ(OUT + 'archive/index.json', []).filter(x => !x.sample && x.date !== night);
const hist = archIx.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8).map(x => readJ(`${OUT}archive/${x.date}.json`, null)).filter(d => d && !d.sample);
const prevNum = {}; [...(prev.players || []), ...((prev.tonight || {}).games || [])].forEach(p => { if (p.num != null) prevNum[p.name] = p.num; });
const PL = readJ('docs/players.json', {});
const jersey = n => prevNum[n] ?? PL[nk(n)]?.num ?? null;
{ // görünümü olmayan oyuncular (bizim + rakip kadro): data/oyuncular.csv'ye eklenecekler
  const eks = [...new Set([...mine, ...theirs, ...(nextRoster || [])].map(p => p.name).filter(n => n && !PL[nk(n)]))];
  fs.writeFileSync(P(`state/eksik-gorunum${SUF}.txt`), eks.join('\n') + (eks.length ? '\n' : ''));
  if (eks.length) console.log('Görünümü eksik oyuncular:', eks.join(', '));
}

// ---------- oyuncular ----------
const players = [], idle = [];
for (const p of mine) {
  const l = played(p);
  if (OUTSLOT(p.slot)) { idle.push(`${p.name} (IL)`); continue; }
  if (!l) { idle.push(`${p.name} (${gameOf(night, p.nba) ? 'oynamadı' : 'maçı yoktu'})`); continue; }
  const s = score(l);
  players.push({ name: p.name, nba: p.nba, vs: vsOf(night, p.nba), num: jersey(p.name), pos: p.pos, grade: grade(s), bench: p.slot === 'BN' || undefined, line: l, _s: s });
}
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
// revir: sakat (O/INJ ya da IL) ve şüpheli (Q/D/GTD) oyuncular
const injured = (nextRoster.length ? nextRoster : mine).filter(p => OUTSLOT(p.slot) || /^(O|INJ|Q|D|GTD|SUSP)$/.test(p.status)).map(p => {
  const i = INJ[nk(p.name)] || {}, q = /^(Q|D|GTD)$/.test(p.status) && !OUTSLOT(p.slot);
  const days = i.ret ? Math.round((new Date(i.ret + 'T12:00:00Z') - new Date(tonight + 'T12:00:00Z')) / 864e5) : null;
  return { name: p.name, nba: p.nba, num: jersey(p.name), kind: q ? 'Q' : 'O', status: p.status || (OUTSLOT(p.slot) ? 'IL' : ''), body: BODY[i.type] ?? (i.type ? i.type.toLowerCase() : ''), ret: i.ret, days, comment: i.comment ? i.comment.slice(0, 220) : '' };
}).sort((a, b) => (a.kind > b.kind ? -1 : a.kind < b.kind ? 1 : (b.days ?? 999) - (a.days ?? 999)));
for (const p of players) {
  const l = p.line, b = [];
  if (l.tpm >= 4) b.push(`🔥 ${l.tpm} üçlük`);
  if (l.ast >= 9) b.push(`🧠 ${l.ast} asist`);
  if (l.reb >= 12) b.push(`🧱 ${l.reb} ribaund`);
  if (l.blk >= 3) b.push(`🚫 ${l.blk} blok`);
  if (l.st >= 3) b.push(`🧤 ${l.st} top çalma`);
  if (l.fga >= 12 && l.fgm / l.fga >= .6) b.push(`🎯 %${pct(l.fgm, l.fga)} FG`);
  if (l.fga >= 10 && l.fgm / l.fga < .35) b.push(`🥶 ${l.fgm}/${l.fga} FG`);
  if (l.to >= 5) b.push(`🗑️ ${l.to} top kaybı`);
  if (p.bench) b.unshift('🪑 yedekteydi');
  p.badges = b.slice(0, 2);
  // seri rozetleri: oynadığı son maçlar (bu gece dahil)
  const lines = [l, ...hist.map(d => (d.players || []).find(x => x.name === p.name)?.line).filter(Boolean)];
  const run = f => { let n = 0; for (const x of lines) { if (f(x)) n++; else break; } return n; };
  const R = [[x => x.pts >= 30, n => `🔥 ${n} gecedir 30+ sayı`, 'hot'], [x => x.reb >= 10, n => `🔥 ${n} maçtır 10+ ribaund`, 'hot'], [x => x.tpm >= 3, n => `🔥 ${n} maçtır 3+ üçlük`, 'hot'],
    [x => x.ast >= 8, n => `🔥 ${n} maçtır 8+ asist`, 'hot'], [x => x.fga >= 8 && x.fgm / x.fga < .4, n => `🥶 ${n} maçtır FG% .40 altı`, 'cold'], [x => x.to >= 4, n => `🥶 ${n} maçtır 4+ top kaybı`, 'cold']];
  p.streaks = []; for (const [f, t, k] of R) { const n = run(f); if (n >= 3) { p.streaks.push({ text: t(n), kind: k }); break; } }
}
players.sort((a, b) => b._s - a._s);
const starters = players.filter(p => !p.bench), bench = players.filter(p => p.bench);
const mvpP = starters[0] || players[0], flopP = starters.length > 1 ? starters[starters.length - 1] : null;
const benchP = bench.find(b => flopP && b._s > flopP._s) || null;
const rivalAll = theirs.filter(p => p.slot !== 'BN' && !OUTSLOT(p.slot)).map(p => ({ p, l: played(p) })).filter(x => x.l).sort((a, b) => score(b.l) - score(a.l));
const rivalX = rivalAll[0];
const myNames = new Set(mine.map(p => nk(p.name)));
const free = FREE.filter(p => !myNames.has(nk(p.name))).map(p => ({ ...p, s: score(p.line) })).filter(p => p.s >= 5).sort((a, b) => b.s - a.s).slice(0, 3)
  .map(({ s, ...p }) => { const mm = String(p.min || '').match(/^(\d+)(:|$)/); return { name: p.name, nba: p.nba, pos: p.pos, own: /^W/.test(p.own) ? p.own.replace(/^W\s*\((.*)\)/, 'Waiver · $1') : p.own === 'FA/W' ? 'Boşta' : 'FA', grade: grade(s), num: jersey(p.name), tonight: vsOf(tonight, p.nba) || null, line: { ...p.line, min: mm ? +mm[1] : null } }; });

// ---------- kategoriler ----------
function cats(a, b) {
  const fr = (s, k) => String(s[k] || '0/0').split('/').map(Number);
  const [am, aa] = fr(a, '9004003'), [bm, ba] = fr(b, '9004003'), [afm, afa] = fr(a, '9007006'), [bfm, bfa] = fr(b, '9007006');
  const rows = [['FG%', aa ? am / aa : 0, ba ? bm / ba : 0], ['FT%', afa ? afm / afa : 0, bfa ? bfm / bfa : 0],
    ['3PTM', +a['10'] || 0, +b['10'] || 0], ['PTS', +a['12'] || 0, +b['12'] || 0], ['REB', +a['15'] || 0, +b['15'] || 0],
    ['AST', +a['16'] || 0, +b['16'] || 0], ['ST', +a['17'] || 0, +b['17'] || 0], ['BLK', +a['18'] || 0, +b['18'] || 0], ['TO', +a['19'] || 0, +b['19'] || 0]];
  return rows.map(([k, me, opp]) => {
    const d = k === 'TO' ? opp - me : me - opp, lead = Math.abs(d) < 1e-9 ? 'tie' : d > 0 ? 'me' : 'opp';
    const close = /%/.test(k) ? Math.abs(me - opp) < .01 : Math.abs(me - opp) <= Math.max(me, opp) * .05;
    return { k, me: /%/.test(k) ? +me.toFixed(3) : me, opp: /%/.test(k) ? +opp.toFixed(3) : opp, lead, ...(close && lead !== 'tie' ? { close: true } : {}) };
  });
}
const C = cats(MU.meSt, MU.opSt);
if (prevCats) C.forEach(c => { const o = prevCats.find(x => x.k === c.k); if (o && o.lead !== 'me' && c.lead === 'me') { c.flipped = true; delete c.close; } });
const after = [C.filter(c => c.lead === 'me').length, C.filter(c => c.lead === 'opp').length];

// ---------- bu gece ----------
const trTime = u => u ? new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }).format(new Date(u)) : '';
const tg = nextRoster.filter(p => !OUTSLOT(p.slot) && !/^(O|INJ|SUSP)$/.test(p.status)).map(p => ({ p, g: gameOf(tonight, p.nba) })).filter(x => x.g)
  .sort((a, b) => String(a.g.utc).localeCompare(String(b.g.utc))).map(({ p, g }) => ({ name: p.name, nba: p.nba, num: jersey(p.name), vs: vsOf(tonight, p.nba), time: trTime(g.utc) }));
const slots = 10, tip = tg.length > slots ? `Bu gece ${tg.length} oyuncunun maçı var; ${tg.length - slots} kişi yedekte kalacak, dizilişe bak.` :
  tg.length < slots ? `Bu gece ${tg.length} oyuncunun maçı var, ${slots - tg.length} yer boş kalıyor.` : 'Bu gece tam kadro sahada.';

// ---------- haftalık final ----------
let weekly = null;
if (night === MU.end && useGirdi && GIRDI.weekly) {
  const W = GIRDI.weekly, top = (W.players || []).map(x => ({ x, s: score({ fgm: 0, fga: 0, ftm: 0, fta: 0, ...x.line }) })).sort((a, b) => b.s - a.s)[0];
  const wkNights = [...hist.filter(d => d.week === MU.week), { players }];
  let best = null; for (const d of wkNights) for (const x of d.players || []) { const sc = score(x.line); if (!best || sc > best.s) best = { s: sc, t: `${x.name} ${x.line.pts} sayı`, d: d.nightDate || night }; }
  weekly = { week: MU.week, opponent: MU.opName, final: after.slice(), record: W.record || '', rank: W.rank ?? null, cats: C.map(({ k, me, opp, lead }) => ({ k, me, opp, lead })),
    mvp: top ? { name: top.x.name, nba: nba(top.x.nba), totals: { games: top.x.games ?? wkNights.filter(d => (d.players || []).some(p => p.name === top.x.name)).length, pts: top.x.line.pts, reb: top.x.line.reb, ast: top.x.line.ast, tpm: top.x.line.tpm, st: top.x.line.st, blk: top.x.line.blk } } : null,
    best: best ? `${new Date(best.d + 'T12:00:00Z').toLocaleDateString('tr-TR', { weekday: 'long' })}, ${best.t}` : '' };
} else if (night === MU.end && !useGirdi) {
  try {
    await sleep(1500);
    const st = (await y(`league/${LK}/standings`)).league[1].standings;
    const ts = list((st['0'] || st).teams, 'team'); let rec = '', rank = null;
    for (const t of ts) { if (m(t[0]).team_key !== TK) continue; const s = Object.assign({}, ...t.slice(1)).team_standings; rank = +s.rank; const o = s.outcome_totals; rec = `${o.wins}-${o.losses}-${o.ties}`; }
    await sleep(1500);
    const wk = parsePlayers((await y(`team/${TK}/roster;week=${MU.week}/players/stats;type=week;week=${MU.week}`)).team).map(p => ({ p, l: lineOf(p.stats) })).filter(x => x.l && x.l.fga + x.l.fta > 0);
    wk.sort((a, b) => score(b.l) - score(a.l));
    const top = wk[0];
    const wkNights = [...hist.filter(d => d.week === MU.week), { players }];
    const games = top ? wkNights.filter(d => (d.players || []).some(x => x.name === top.p.name)).length : 0;
    let best = null; for (const d of wkNights) for (const x of d.players || []) { const s = score(x.line); if (!best || s > best.s) best = { s, t: `${x.name} ${x.line.pts} sayı`, d: d.nightDate || night }; }
    weekly = { week: MU.week, opponent: MU.opName, final: after.slice(), record: rec, rank, cats: C.map(({ k, me, opp, lead }) => ({ k, me, opp, lead })),
      mvp: top ? { name: top.p.name, nba: top.p.nba, totals: { games, pts: top.l.pts, reb: top.l.reb, ast: top.l.ast, tpm: top.l.tpm, st: top.l.st, blk: top.l.blk } } : null,
      best: best ? `${new Date(best.d + 'T12:00:00Z').toLocaleDateString('tr-TR', { weekday: 'long' })}, ${best.t}` : '' };
  } catch (e) { console.warn('Haftalık final hazırlanamadı:', e.message); }
}

// haftanın mizahi ödülleri (bu haftanın arşivindeki geceler + dün gece)
if (weekly) {
  const A = {}; for (const d of [...hist.filter(d => d.week === MU.week), { players }]) for (const x of d.players || []) { const l = x.line, a = A[x.name] = A[x.name] || { name: x.name, nba: x.nba, g: 0, s: 0, fgm: 0, fga: 0, to: 0, st: 0, bn: 0 };
    a.g++; a.s += score(l); a.fgm += l.fgm; a.fga += l.fga; a.to += l.to; a.st += l.st; if (x.bench && score(l) >= 4) a.bn++; }
  const L = Object.values(A), aw = [], top = (f, ok = () => true) => L.filter(ok).sort((a, b) => f(b) - f(a))[0];
  const kz = top(a => -a.s / a.g, a => a.g >= 2); if (kz) aw.push({ icon: '⛏️', title: 'Haftanın kazması', name: kz.name, nba: kz.nba, text: `${kz.g} maçta ${kz.fgm}/${kz.fga} şut, ${kz.to} top kaybı` });
  const de = top(a => -a.fgm / a.fga, a => a.fga >= 15 && a !== kz); if (de && de.fgm / de.fga < .45) aw.push({ icon: '🧱', title: 'Haftanın demir eli', name: de.name, nba: de.nba, text: `${de.fgm}/${de.fga} şut, %${pct(de.fgm, de.fga)}` });
  const bn = top(a => a.bn, a => a.bn >= 1); if (bn) aw.push({ icon: '🪑', title: 'Yedekte en çok unutulan', name: bn.name, nba: bn.nba, text: `${bn.bn} gece yedekte iyi oynadı` });
  const tk = top(a => a.to, a => a.to >= 6); if (tk) aw.push({ icon: '🎁', title: 'Haftanın cömerdi', name: tk.name, nba: tk.nba, text: `${tk.to} top kaybı dağıttı` });
  const hs = top(a => a.st, a => a.st >= 4); if (hs) aw.push({ icon: '🧤', title: 'Haftanın hırsızı', name: hs.name, nba: hs.nba, text: `${hs.st} top çaldı` });
  weekly.awards = aw.map(a => ({ ...a, num: jersey(a.name) }));
}
// bu gece boş yer varsa: maçı olan boştakilerden (dün geceki performansa göre) en iyi 3
const stream = tg.length < slots ? FREE.filter(p => !myNames.has(nk(p.name)) && gameOf(tonight, p.nba)).map(p => ({ p, s: score(p.line) })).filter(x => x.s >= 3).sort((a, b) => b.s - a.s).slice(0, 3)
  .map(({ p, s }) => ({ name: p.name, nba: p.nba, pos: p.pos, num: jersey(p.name), own: /^W/.test(p.own) ? 'Waiver' : 'FA', grade: grade(s), vs: vsOf(tonight, p.nba), time: trTime(gameOf(tonight, p.nba).utc), pts: p.line.pts, reb: p.line.reb, ast: p.line.ast })) : [];

if (!players.length && !weekly) { console.log('Dün gece maç yoktu; rapor güncellenmedi.'); process.exit(0); }

// ---------- rapor ----------
const pick = p => p ? { name: p.name, nba: p.nba, line: p.line } : null;
const D = {
  sample: false, nightDate: night, reportDate: today, team: cfg.teamName || (useGirdi ? GIRDI.team : teamName(MU.me)), week: MU.week, opponent: MU.opName,
  score: { before: prevAfter || [0, 0], after }, players: players.map(({ _s, ...p }) => p), idle,
  mvp: pick(mvpP), flop: pick(flopP), bench: pick(benchP),
  rival: rivalX ? { name: rivalX.p.name, nba: rivalX.p.nba, pos: rivalX.p.pos, num: jersey(rivalX.p.name), vs: vsOf(night, rivalX.p.nba), grade: grade(score(rivalX.l)), team: MU.opName, line: rivalX.l } : null,
  roster: (nextRoster.length ? nextRoster : mine).map(p => { const cur = players.find(x => x.name === p.name);
    const h = [cur && { d: night, g: cur.grade, l: cur.line }, ...hist.map(d => { const x = (d.players || []).find(q => q.name === p.name); return x && { d: d.nightDate, g: x.grade, l: x.line }; })].filter(Boolean).slice(0, 7)
      .map(x => ({ d: x.d, g: x.g, pts: x.l.pts, reb: x.l.reb, ast: x.l.ast }));
    return { name: p.name, nba: p.nba, pos: p.pos, num: jersey(p.name), slot: p.slot, status: p.status || '', hist: h }; }),
  league: useGirdi && GIRDI.standings ? GIRDI.standings.map(([no, name, record, rank]) => ({ no, name, record, rank, me: no === T.no || undefined })) : (prev.league || null),
  cats: C, prevCats: prevCats || null, free, injured: injured.map(({ comment, ...p }) => p), tonight: { games: tg, tip, pick: null, stream, empty: Math.max(0, slots - tg.length) }, weekly, looks: prev.looks || {}
};

// aynı gece ve aynı veri ise tekrar yazma (öğle kontrolü)
const sig = crypto.createHash('sha1').update(JSON.stringify(['v4', D.players, D.cats, D.tonight.games, !!weekly, free, D.injured, D.roster, D.league])).digest('hex');
D._injComments = Object.fromEntries(injured.map(p => [p.name, p.comment]));
if (sameNight && prev.sig === sig && prev.yorumKaynak === 'claude') { console.log('Veri değişmemiş; güncelleme yok.'); process.exit(0); }
D.sig = sig;

if (D.weekly && D.league) D.weekly.table = D.league;
await yorumla(D, cfg);
delete D._injComments;
fs.mkdirSync(P(OUT + 'archive'), { recursive: true });
writeJ(OUT + 'data.json', D);
writeJ(`${OUT}archive/${night}.json`, D);
const ix = [{ date: night, headline: D.headline, score: after, opponent: MU.opName, weekly: !!weekly }, ...archIx].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60);
writeJ(OUT + 'archive/index.json', ix);
console.log(`${D.headline} · ${after[0]}–${after[1]}`);

// ---------- bildirim ----------
if (process.env.NTFY_TOPIC && !sameNight) {
  const url = process.env.PAGES_URL || `https://${(process.env.GITHUB_REPOSITORY || '/').split('/')[0]}.github.io/${(process.env.GITHUB_REPOSITORY || '/').split('/')[1]}/${T.dir || ''}`;
  // konu: Adana Heat için NTFY_TOPIC, diğer takımlar için NTFY_TOPIC-<takım>
  const topic = process.env.NTFY_TOPIC + (T.dir ? '-' + T.slug : ''), pu = D.push || {};
  await fetch('https://ntfy.sh/', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ topic, title: pu.title || `${T.name} · ${after[0]}–${after[1]}`, message: pu.body || D.headline, click: url, tags: ['basketball'] }) })
    .then(r => console.log('Bildirim:', r.status)).catch(e => console.warn('Bildirim gitmedi', e.message));
}
