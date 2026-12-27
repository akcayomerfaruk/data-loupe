# Yayın

Site Netlify'da yayımlanır. Netlify `main` dalını izler ve `netlify.toml` dosyasına göre `frontend/` klasörünü derler. Bu yüzden **`main` dalına gönderilen her değişiklik canlıya çıkar.**

## Yayından önce

1. `npm run check` geçmeli.
2. Dal gönderilir. GitHub Actions (`.github/workflows/frontend.yml`) aynı denetimleri çalıştırır, bağımlılıklarda bilinen açıklara bakar.
3. Netlify'ın o dal için verdiği deneme adresinde şunlara bakılır:
   - `/datasets/demo/overview` ve `/privacy` doğrudan açılıyor, sayfa yenilenince 404 gelmiyor.
   - Yanıtta `Content-Security-Policy` başlığı var, tarayıcı konsolunda güvenlik hatası yok.
   - Dosya açma, not kaydetme ve raporu indirme çalışıyor.
4. Sürüm numarası `frontend/package.json` içindedir, ayarlar sayfasında görünür.

Sorun çıkarsa Netlify'da **Deploys** bölümünden önceki sürüm yeniden yayımlanır.

## Site adresi değişmemeli

Kayıtlar tarayıcıda site adresine bağlı durur. Yeni bir adrese geçilirse kullanıcılar eski veri setlerini ve notlarını göremez, yedek de yoktur. Deneme adresinde yapılan kayıtlar da canlı sitede görünmez.

Adres `frontend/index.html` içindeki paylaşım kartında ve README'de tam yazılıdır. Değişirse ikisi de güncellenir.

## Paylaşım kartı

Bağlantı LinkedIn gibi bir yerde paylaşılınca `frontend/public/cover.png` görünür. Görsel, README görüntüleriyle birlikte `npm run screenshots` ile yenilenir. LinkedIn eski kartı bir süre saklar, [Post Inspector](https://www.linkedin.com/post-inspector/) yeniden okutur.

## Güvenlik kuralları

`frontend/public/_headers` dosyası derlemeyle birlikte yayımlanır, Netlify bu başlıkları her yanıta ekler. İçerik güvenliği kuralı (CSP) yalnızca sitenin kendi dosyalarına izin verir: başka adresten betik, yazı tipi veya resim yüklenmez, başka adrese veri gönderilemez.

- Aynı kurallar `npm run preview` ve uçtan uca testlerde de geçerlidir. `npm run dev` içinde geçerli değildir.
- Dışarıdan bir kaynak eklenecekse önce gizlilik politikası değişir, sonra bu dosya.
- Netlify'ın sayfaya kendiliğinden betik ekleyen özellikleri bu kurala takılır.
- Android uygulamasında Netlify başlıkları yoktur. Aynı kural orada `index.html` içine `<meta http-equiv="Content-Security-Policy">` olarak eklenmelidir. `frame-ancestors` bu yolla çalışmaz.

## Gizlilik politikası

Metin `i18n/tr.json` ve `i18n/en.json` içindeki `privacy` bölümündedir. Saklanan veriler, barındırma veya bağlantılar değişirse iki dildeki metin ve `pages/PrivacyPage.tsx` içindeki tarih birlikte güncellenir.
