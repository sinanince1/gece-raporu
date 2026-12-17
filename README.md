# Gece Raporu 🏀🔥

Yahoo NBA Fantasy takımın için her sabah dün geceyi animasyonlu hikâye kartlarıyla anlatan telefon uygulaması (PWA).
Her sabah GitHub Actions çalışır: Yahoo'dan istatistikleri, NBA'den takvimi çeker, Claude ile spiker yorumlarını yazar ve `docs/` klasörünü günceller. Bilgisayarın açık olması gerekmez.

## Kurulum (bir kerelik)

### 1. Yahoo uygulaması
1. https://developer.yahoo.com/apps/create/ adresine git.
2. **Application Name:** Gece Raporu · **Application Type:** Installed Application (yoksa Web Application)
3. **Redirect URI(s):** `oob` (kabul etmezse `https://localhost/` yaz)
4. **API Permissions:** Fantasy Sports → **Read**
5. Oluştur. Verdiği **Client ID** ve **Client Secret**'ı bir kenara yaz.

### 2. GitHub gizli anahtarları
Repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Ad | Değer |
|---|---|
| `YAHOO_CLIENT_ID` | Yahoo Client ID |
| `YAHOO_CLIENT_SECRET` | Yahoo Client Secret |
| `YAHOO_REDIRECT` | Sadece 1. adımda `https://localhost/` yazdıysan onu yaz; `oob` ise bu anahtarı ekleme |
| `ANTHROPIC_API_KEY` | Claude API anahtarın (spiker yorumları için) |
| `NTFY_TOPIC` | İsteğe bağlı: bildirim kanalı adı (aşağıda) |

### 3. Yahoo'ya izin ver
Tarayıcıda şu adresi aç (`CLIENT_ID` yerine kendi ID'ni yaz; redirect `https://localhost/` ise `oob` yerine onu yaz):

```
https://api.login.yahoo.com/oauth2/request_auth?client_id=CLIENT_ID&redirect_uri=oob&response_type=code
```

"İzin ver"e bas. Çıkan kodu kopyala (`https://localhost/` kullandıysan kod adres çubuğunda `code=` sonrasında).
Repo → **Actions → Yahoo bağla → Run workflow** → kodu yapıştır → çalıştır. Yeşil tik = bağlandı.
Kod birkaç dakika içinde geçersiz olur; tik kırmızıysa izin adımını tekrarla.

### 4. Siteyi aç
Repo → **Settings → Pages** → Source: **Deploy from a branch** → Branch: **main**, klasör **/docs** → Save.
Birkaç dakika sonra adres: `https://sinanince1.github.io/gece-raporu/`

### 5. Telefona kur
Adresi telefonda Chrome ile aç → menü → **Ana ekrana ekle**. Simgesiyle tam ekran açılır.

### 6. Bildirim (isteğe bağlı)
Telefona **ntfy** uygulamasını kur, tahmin edilmesi zor bir kanal adı uydur (ör. `adana-heat-x7k2q9`), uygulamada o kanala abone ol, aynı adı `NTFY_TOPIC` olarak ekle.

## Çalışma saatleri
- **09:28** sabah raporu, **12:10** geç biten batı yakası maçları için kontrol (veri değişmediyse dokunmaz).
- Elle çalıştırmak: **Actions → Gece Raporu → Run workflow** (istersen gece tarihi gir).

## Başka bir takım için
`config.json` içindeki `league` ve `team` numarasını değiştir (takım sayfası adresindeki `/nba/36608/4` → lig 36608, takım 4).
Oyuncu görünümleri `docs/players.json`'da; yeni oyuncu için satır ekle.

## Güvenlik
- Anahtarlar GitHub Secrets'ta durur, koda ve kayıtlara yazılmaz.
- Yahoo erişim anahtarı `state/token.enc`'te, Client Secret'tan türetilen anahtarla şifreli. Client Secret olmadan çözülemez.
- Anthropic konsolunda aylık harcama limiti koymanı öneririm.

Sinan İnce 2026

## Oyuncu görünümleri

Görünümler `data/oyuncular.csv` dosyasında (ten 1–6, sac: afro/fade/kel/kisa/orgu/topuz/uzun, sac_rengi 1–6, sakal: yok/hafif/tam, aksesuar: yok/kolluk/sac_bandi/ikisi_de, ayakkabi: beyaz/siyah/neon/takim_rengi).
Dosya değişince `docs/players.json` otomatik yeniden üretilir. Görünüm sütunları boş satırlar atlanır.
Kadroda olup listede olmayan oyuncular her raporda `state/eksik-gorunum.txt` dosyasına yazılır.

## Telefon bildirimi (ntfy)

1. Telefona **ntfy** uygulamasını kur (App Store / Google Play, ücretsiz, hesap gerekmez).
2. Tahmin edilmesi zor bir konu adı seç (ör. `gece-raporu-k7x2m9`). GitHub → Settings → Secrets and variables → Actions → `NTFY_TOPIC` adıyla ekle.
3. ntfy uygulamasında "Subscribe to topic" ile aynı adı yaz. Adana Heat bildirimi bu konuya gelir.
4. Diğer takımlar konu adının sonuna takım adını ekler: `<konu>-mamak-boyz`, `<konu>-ankara-brickers`, `<konu>-hattusha-monkeys`, `<konu>-mamak-destroyers`.

Bildirim her sabah rapor ilk hazırlandığında bir kez gider; metni gecenin sonucuna göre Claude yazar.
