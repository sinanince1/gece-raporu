// Yahoo Fantasy API: token yenileme ve basit JSON yardımcıları.
// Refresh token repo'da state/token.enc dosyasında, YAHOO_CLIENT_SECRET'tan türetilen anahtarla AES-256-GCM şifreli durur.
import fs from 'node:fs';
import crypto from 'node:crypto';
const TOKEN_FILE = new URL('../state/token.enc', import.meta.url);
const key = () => crypto.createHash('sha256').update('gece-raporu:' + process.env.YAHOO_CLIENT_SECRET).digest();
export function saveRefresh(rt) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(rt, 'utf8'), c.final()]);
  fs.mkdirSync(new URL('../state/', import.meta.url), { recursive: true });
  fs.writeFileSync(TOKEN_FILE, Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64') + '\n');
}
function loadRefresh() {
  if (!fs.existsSync(TOKEN_FILE)) throw new Error('state/token.enc yok: önce "Yahoo bağla" iş akışını çalıştır.');
  const b = Buffer.from(fs.readFileSync(TOKEN_FILE, 'utf8').trim(), 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
export async function tokenRequest(params) {
  const auth = Buffer.from(process.env.YAHOO_CLIENT_ID + ':' + process.env.YAHOO_CLIENT_SECRET).toString('base64');
  const r = await fetch('https://api.login.yahoo.com/oauth2/get_token', {
    method: 'POST', headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error('Yahoo token hatası: ' + r.status + ' ' + (j.error_description || j.error || ''));
  return j;
}
let ACCESS = null;
export async function login() {
  const rt = loadRefresh();
  const j = await tokenRequest({ grant_type: 'refresh_token', refresh_token: rt, redirect_uri: process.env.YAHOO_REDIRECT || 'https://localhost/' });
  ACCESS = j.access_token;
  if (j.refresh_token && j.refresh_token !== rt) saveRefresh(j.refresh_token); // Yahoo değiştirirse sakla
}
export async function y(path) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch('https://fantasysports.yahooapis.com/fantasy/v2/' + path + (path.includes('?') ? '&' : '?') + 'format=json', { headers: { Authorization: 'Bearer ' + ACCESS } });
    if (r.ok) return (await r.json()).fantasy_content;
    if (r.status === 999 || r.status === 429) { await new Promise(z => setTimeout(z, 20000)); continue; }
    const body = await r.text();
    if (r.status === 403 && /not authorized/i.test(body)) {
      console.log('::warning::Yahoo Fantasy API erişimi henüz onaylanmadı (403). Onay gelince rapor kendiliğinden çalışmaya başlar.');
      process.exit(0);
    }
    throw new Error('Yahoo ' + r.status + ' ' + path + ' ' + body.slice(0, 300));
  }
  throw new Error('Yahoo hız sınırı (999): ' + path);
}
// Yahoo JSON'u: [{a},{b},[...]] dizilerini tek nesneye katla
export const m = a => Array.isArray(a) ? a.reduce((o, x) => Object.assign(o, Array.isArray(x) ? m(x) : x), {}) : (a || {});
// {"0":{x},"1":{x},"count":2} → [x,x]
export const list = (o, k) => o ? Object.keys(o).filter(i => /^\d+$/.test(i)).map(i => o[i][k]) : [];
