# Test

Komutlar `frontend/` klasöründe çalışır. Hepsi birden: `npm run check`.

| Tür | Araç | Yer | Komut |
| --- | --- | --- | --- |
| Birim ve bileşen | Vitest, Testing Library | Dosyanın yanında, `*.test.ts(x)` | `npm test` |
| Uçtan uca | Playwright (Chromium) | `e2e/*.spec.ts` | `npm run test:e2e` |

- Uçtan uca testler derlenmiş sürümü `127.0.0.1:4237` adresinde ve yayındaki güvenlik kurallarıyla açar.
- Tek dosya: `npm run test:e2e -- notes`. Tek test: `npm run test:e2e -- -g "test adı"`.
- Yeni bir ekran veya pencere `e2e/views.ts` listesine eklenir. Kontrast, etiket, dokunma alanı, büyük yazı, hareket ve güvenlik testleri bu listeyi gezer.
- Bir hata düzeltilmeden önce onu gösteren, başarısız olan bir test yazılır.
- İstatistikler pandas ile üretilmiş sabit değerlerle karşılaştırılır (`scripts/reference-statistics.py`, `scripts/reference-charts.py`).

## Erişilebilirlik

**Otomatik denetlenenler** (`e2e/accessibility.spec.ts`, `e2e/appearance.spec.ts`)

- axe kuralları: etiketler, roller, başlık düzeni ve iki temada yazı kontrastı
- Yalnızca klavyeyle her düğmeye ulaşma, odağın görünmesi ve örtülmemesi
- 360 px genişlikte ve iki kat büyük yazıda taşma olmaması
- "Hareketi azalt" açıkken hiçbir şeyin hareket etmemesi

**Elle denetlenmesi gerekenler.** Otomatik denetim bunların yerini tutmaz, henüz yapılmadı:

- [ ] TalkBack (Android) ile: dosya açma, sütun değiştirme, bulgu işaretleme, not yazma, rapor kaydetme
- [ ] NVDA (Windows) ile aynı işler
- [ ] Android'de yazı boyutu en büyükken bütün ekranlar

## Süre ve bellek

`npm run build`, sonra `npm run measure`. Betik her çalıştırmada aynı 1, 5 ve 15 MB dosyaları üretir, her birini üç kez açar ve ortancayı yazar. Süre, dosyanın seçilmesinden önizleme tablosunun görünmesine kadardır.

26 Aralık 2026, masaüstü bilgisayar (Windows 11), Chromium, 390 px genişlik:

| Dosya | Satır | Açılma | En yüksek bellek |
| --- | --- | --- | --- |
| 1 MB | 18.130 | 0,2 sn | 173 MB |
| 5 MB | 90.703 | 1,4 sn | 385 MB |
| 15 MB | 272.157 | 4,0 sn | 749 MB |

Süre dosya boyutuyla orantılı artıyor. Bilgisayarın o anki yükü sonucu değiştirir: 23 Aralık'ta aynı 15 MB'lik dosya 8,0 saniyede açılmıştı.

**Gerçek telefonda henüz ölçülmedi.** Bu sayılar telefon için geçerli değildir ve 15 MB sınırının telefonda uygun olup olmadığını göstermez. Ölçüm için:

1. Telefonda USB hata ayıklamasını aç, telefonu bilgisayara bağla. Bilgisayarda Android platform araçları (`adb`) kurulu olmalı.
2. Bilgisayarda `npm run build` ve `npm run preview -- --port 4173`, sonra `adb reverse tcp:4173 tcp:4173`.
3. Telefonda Chrome ile `http://localhost:4173` adresini aç. Ağ adresi (`192.168…`) kullanma: dosya kimliğini hesaplayan tarayıcı özelliği yalnızca `localhost` ve HTTPS'te çalışır.
4. 1, 5 ve 15 MB'lik dosyaları aç, süreyi yaz. Belleği `adb shell dumpsys meminfo com.android.chrome` ile oku.
