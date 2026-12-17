// Spiker yorumları: Claude API (ANTHROPIC_API_KEY varsa), yoksa ya da hata olursa hazır kalıplar.
const fmtL = l => l ? `${l.pts} sayı, ${l.reb} ribaund, ${l.ast} asist, ${l.tpm} üçlük, ${l.st} top çalma, ${l.blk} blok, ${l.to} top kaybı, ${l.fgm}/${l.fga} FG, ${l.ftm}/${l.fta} FT${l.min != null ? ', ' + l.min + ' dk' : ''}` : '';

function kalip(D, cfg) {
  const [a, b] = D.score.after, m = D.mvp, fav = cfg.favorite;
  const r = arr => arr[Math.floor(Math.random() * arr.length)];
  D.headline = m ? (m.name === fav && m.line.pts >= 25 ? r([`Gece ${m.name.split(' ').pop()}'ındı`, 'Bel kemiği yine ayakta']) : r([`${m.name.split(' ').pop()} şov yaptı`, 'Gecenin yıldızı belli', 'Sahada ateş vardı'])) : 'Haftanın finali';
  D.intro = `${D.opponent} karşısında tabela ${a}–${b}. ${a > b ? 'Öndeyiz, devam.' : a < b ? 'Geriden geliyoruz, daha hafta bitmedi.' : 'Kafa kafayayız.'}`;
  const flip = D.cats.filter(c => c.flipped).map(c => c.k), close = D.cats.filter(c => c.close).map(c => c.k);
  D.catsSay = `${a}–${b} ${a > b ? 'öndeyiz' : a < b ? 'gerideyiz' : 'berabereyiz'}.${flip.length ? ' Dün gece ' + flip.join(', ') + ' bize döndü.' : ''}${close.length ? ' ' + close.join(', ') + ' pamuk ipliğinde.' : ''}`;
  D.outro = r(['Yarın sabah yine buradayız.', 'Kahveni al, maç bitmedi.', 'Bir sonraki gecede görüşürüz.']);
  if (m) { m.note = `${m.line.pts} sayı, ${m.line.reb} ribaund, ${m.line.ast} asist. Gecenin adamı.`; m.say = `Gecenin yıldızı ${m.name}! ${m.line.pts} sayı.`; }
  if (D.flop) { D.flop.note = `${D.flop.line.fgm}/${D.flop.line.fga} şutla zor bir gece.`; D.flop.say = `Gecenin hayal kırıklığı ${D.flop.name}.`; }
  if (D.bench) { D.bench.note = `Kenarda ${D.bench.line.pts} sayı attı. Sahada olsaydı fark ederdi.`; D.bench.say = `Yedek pişmanlığı: ${D.bench.name}.`; }
  if (D.rival) { D.rival.note = `Rakibin silahı oydu: ${D.rival.line.pts} sayı.`; D.rival.say = `Rakibin yıldızı ${D.rival.name}.`; }
  const mn = m ? m.name.split(' ').pop() : '';
  D.push = a > b ? { title: `${D.team} önde: ${a}–${b} 🔥`, body: r([`${mn} döktürdü, rakip hâlâ ne olduğunu arıyor. Rapor hazır.`, `Kahveni al, keyfini çıkar: ${mn} gecenin adamı.`]) }
    : a < b ? { title: `${D.team} geride: ${a}–${b} 😬`, body: r([`${mn} elinden geleni yaptı, gerisi dağlara taşlara. Rapor hazır.`, `Panik yok, hafta bitmedi. Ama raporu oturarak oku.`]) }
    : { title: `${D.team} kafa kafaya: ${a}–${b} 🤝`, body: `Terazi ortada, ${mn} iyi oynadı. Rapor hazır.` };
  if (D.weekly) D.push = { title: `Hafta bitti: ${D.weekly.final[0]}–${D.weekly.final[1]} ${D.weekly.final[0] > D.weekly.final[1] ? '🏆' : D.weekly.final[0] < D.weekly.final[1] ? '🌧️' : '🤝'}`, body: 'Haftanın finali ve lig tablosu hazır.' };
  D.tonight.say = `Bu gece ${D.tonight.games.length} oyuncumuz sahada.`;
  if (D.free?.length) D.freeSay = `${D.free[0].name} dün gece boştaydı ama ${D.free[0].line.pts} sayı attı. Tek gecelik patlama mı, kalıcı mı, takipte kal.`;
  for (const p of D.injured || []) p.note = p.kind === 'Q' ? 'Bu gece oynar mı, maça yakın belli olur.' : p.days != null ? (p.days <= 1 ? 'Dönüşü yakın, belki yarın.' : `Tahmini dönüş ${p.days} gün sonra.`) : 'Dönüş tarihi belli değil.';
  if (D.injured?.length) D.injSay = `Revirde ${D.injured.length} oyuncumuz var.`;
  if (D.weekly) { D.weekly.note = `Hafta ${D.weekly.final[0]}–${D.weekly.final[1]} bitti.`; D.weekly.say = `Haftanın finali: ${D.weekly.final[0]}–${D.weekly.final[1]}.`;
    if (D.weekly.mvp) { D.weekly.mvp.note = `${D.weekly.mvp.totals.pts} sayıyla haftanın adamı.`; D.weekly.mvp.say = `Haftanın en değerlisi ${D.weekly.mvp.name}.`; } }
}

export async function yorumla(D, cfg) {
  kalip(D, cfg); // önce kalıplar: API düşerse boş kalmasın
  D.yorumKaynak = 'kalip';
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) { console.log('ANTHROPIC_API_KEY yok, kalıp yorumlar kullanıldı.'); return; }
  const facts = {
    takim: D.team, rakip: D.opponent, hafta: D.week, favori_oyuncu: cfg.favorite,
    skor_once: D.score.before, skor_simdi: D.score.after,
    kategoriler: D.cats.map(c => `${c.k}: biz ${c.me} - rakip ${c.opp} (${c.lead === 'me' ? 'öndeyiz' : c.lead === 'opp' ? 'gerideyiz' : 'eşit'}${c.flipped ? ', dün gece bize döndü' : ''}${c.close ? ', çok yakın' : ''})`),
    oyuncular: D.players.map(p => `${p.name} (${p.nba} ${p.vs}${p.bench ? ', YEDEKTEYDİ' : ''}, not ${p.grade}): ${fmtL(p.line)}${p.streaks?.length ? ' · seri: ' + p.streaks[0].text : ''}`),
    mvp: D.mvp?.name, hayal_kirikligi: D.flop?.name, yedek_pismanligi: D.bench?.name,
    rakip_yildiz: D.rival ? `${D.rival.name}: ${fmtL(D.rival.line)}` : null,
    bostaki_parlayanlar: (D.free || []).map(p => `${p.name} (${p.nba}, ${p.pos}, ${p.own}${p.tonight ? ', bu gece ' + p.tonight : ', bu gece maçı yok'}): ${fmtL(p.line)}`),
    revir: (D.injured || []).map(p => `${p.name} (${p.nba}, durum ${p.kind === 'Q' ? 'şüpheli (Q), bu gece belirsiz' : 'sakat/oynamıyor'}${p.body ? ', ' + p.body : ''}${p.ret ? ', tahmini dönüş ' + p.ret + (p.days != null ? ' (' + p.days + ' gün)' : '') : ''}): ${(D._injComments || {})[p.name] || ''}`),
    bu_gece: D.tonight.games.map(g => `${g.name} ${g.vs} ${g.time}`), bu_gece_not: D.tonight.tip,
    hafta_durumu: D.weekly ? "hafta bitti, final skoru yukarıda" : "hafta devam ediyor", haftalik_final: D.weekly ? { sonuc: D.weekly.final, rekor: D.weekly.record, sira: D.weekly.rank, mvp: D.weekly.mvp ? `${D.weekly.mvp.name} ${JSON.stringify(D.weekly.mvp.totals)}` : null, en_iyi_gece: D.weekly.best } : null
  };
  const prompt = `Sen bir fantasy basketbol ligi için esprili, sıcak bir Türk spikersin. Aşağıdaki gerçek verilerle "${D.team}" takımının sahibine sabah özeti yazacaksın.
Kurallar: Türkçe. Kısa cümleler. Sayıları verideki gibi kullan, ASLA sayı uydurma.
Oyuncu istatistikleri TEK BİR GECEYE (dün geceki maça) aittir; "hafta boyunca" deme. Kategori skoru ise haftalık eşleşmenin şu anki durumudur; hafta devam ediyor (haftalık final verisi yoksa "bitti" deme).
Double-double: sayı, ribaund, asist, top çalma, bloktan ikisi 10 ve üstü; triple-double: üçü. Bunu yalnızca gerçekten öyleyse söyle.
Takım adı ve rakip adını verideki gibi yaz. Abartılı ama samimi, hakaret yok. Favori oyuncu iyi oynadıysa coşkuyla kutla.
"say" alanları sesli okunacak: sayıları yazıyla yaz, en fazla 2 kısa cümle. "note" alanları 1-2 cümle: istatistikleri TEKRAR ETME (ekranda zaten kutucuklarda yazıyor). Onun yerine o performansa esprili, yaratıcı bir yorum ya da benzetme yaz; en fazla tek bir sayı geçebilir. Kötü oynayana tatlı tatlı takıl, iyi oynayanı göklere çıkar; her nota farklı bir espri.
Metinlerin içinde çift tırnak (") KULLANMA; gerekiyorsa tek tırnak kullan. Sadece şu geçerli JSON'u döndür, başka hiçbir şey yazma:
{"headline":"2-5 kelime başlık","push":{"title":"telefon bildirimi başlığı: en fazla 40 karakter, skor geçsin, 1 emoji","body":"en fazla 110 karakter, gecenin sonucuna göre esprili tek cümle (iyi geceyse hava at, kötü geceyse tatlı tatlı dalga geç), gecenin yıldızı ya da kazması geçebilir"},"intro":"2 cümle","catsSay":"kategori durumunu 1 cümlede özetle","outro":"kısa kapanış","tonightSay":"bu gece için 1 cümle","freeSay":"boşta parlayanlar için 1-2 cümle, sayılar RAKAMLA, okura \"sen\" diye hitap et: kim dikkat çekti, tek gecelik patlama olabileceğini de hatırlat (veri yoksa null)",
"mvp":{"note":"","say":""},"flop":{"note":"","say":""},"bench":{"note":"","say":""},"rival":{"note":"","say":""},
"players":{"Oyuncu Adı":{"note":"","say":""}},"injSay":"revir için 1-2 cümle, esprili ama şefkatli (revir boşsa null)","injured":{"Oyuncu Adı":"sakatlık durumu ve dönüşü Türkçe tek kısa cümle, İngilizce yorumu çevir; tarih varsa gün olarak söyle"}${D.weekly ? ',"weekly":{"note":"2 cümle hafta özeti","say":""},"weeklyMvp":{"note":"","say":""}' : ''}}
Verisi olmayan alanlar (ör. bench yoksa) için null yaz. "players" içinde her oyuncu için kısa not yaz.

VERİ:
${JSON.stringify(facts, null, 1)}`;
  for (let dene = 1; dene <= 2; dene++) try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: cfg.model || 'claude-haiku-5-5', max_tokens: 8000, messages: [{ role: 'user', content: prompt }] }) });
    const raw = await r.text(); let j; try { j = JSON.parse(raw); } catch { throw new Error('API yanıtı okunamadı (' + r.status + '): ' + raw.slice(0, 200)); }
    if (!r.ok) throw new Error(r.status + ' ' + (j.error?.message || ''));
    const txt = (j.content || []).map(c => c.text || '').join('').replace(/^```(json)?|```$/gm, '').trim();
    console.log('Claude yanıtı: stop_reason=' + j.stop_reason + ', metin ' + txt.length + ' karakter, bloklar: ' + (j.content || []).map(c => c.type).join(','));
    const o = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
    const str = v => typeof v === 'string' && v.trim() ? v.trim() : null;
    const ns = (dst, src) => { if (dst && src) { if (str(src.note)) dst.note = str(src.note); if (str(src.say)) dst.say = str(src.say); } };
    for (const k of ['headline', 'intro', 'catsSay', 'outro']) if (str(o[k])) D[k] = str(o[k]);
    if (o.push && str(o.push.title) && str(o.push.body)) D.push = { title: str(o.push.title).slice(0, 60), body: str(o.push.body).slice(0, 160) };
    if (str(o.tonightSay)) D.tonight.say = str(o.tonightSay);
    if (str(o.freeSay)) D.freeSay = str(o.freeSay);
    ns(D.mvp, o.mvp); ns(D.flop, o.flop); ns(D.bench, o.bench); ns(D.rival, o.rival);
    for (const p of D.players) ns(p, (o.players || {})[p.name]);
    if (str(o.injSay)) D.injSay = str(o.injSay);
    for (const p of D.injured || []) if (str((o.injured || {})[p.name])) p.note = str(o.injured[p.name]);
    if (D.weekly) { ns(D.weekly, o.weekly); ns(D.weekly.mvp, o.weeklyMvp); }
    D.yorumKaynak = 'claude';
    const u = j.usage || {}; console.log(`Yorumlar Claude ile yazıldı (${u.input_tokens} girdi, ${u.output_tokens} çıktı token).`);
    break;
  } catch (e) { if (dene < 2 && /JSON|position/.test(String(e.message))) { console.warn('Yanıt JSON olarak okunamadı, bir kez daha deneniyor.'); continue; } console.warn('Claude yorumu alınamadı, kalıplar kullanıldı:', String(e.message).replace(/sk-ant-[\w-]+/g, '***').slice(0, 400)); }
}
