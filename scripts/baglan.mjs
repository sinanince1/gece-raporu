// Bir kerelik: Yahoo izin kodunu refresh token'a çevirip şifreli olarak state/token.enc'e yazar.
import { tokenRequest, saveRefresh } from './yahoo.mjs';
const code = (process.env.YAHOO_CODE || '').trim();
if (!code) { console.error('YAHOO_CODE boş.'); process.exit(1); }
const j = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: process.env.YAHOO_REDIRECT || 'https://localhost/' });
if (!j.refresh_token) { console.error('Refresh token gelmedi.'); process.exit(1); }
saveRefresh(j.refresh_token);
console.log('Yahoo bağlandı. Şifreli token state/token.enc dosyasına yazıldı.');
