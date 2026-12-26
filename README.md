# Data Atlas

**Data Atlas**, CSV dosyalarını tarayıcının içinde inceleyen bir uygulamadır. Dosyanın neye benzediğini gösterir, sorunlu kayıtları satır numarasıyla bulur ve sonucu PDF rapora dönüştürür. Dosyalar ve notlar cihazda kalır, hiçbir sunucuya gönderilmez.

**Canlı site:** https://veri-atlasi.netlify.app

Denemek için dosya gerekmez: 1.500 satır ve 19 sütunluk kurgusal bir sipariş dosyası (`e_ticaret_2025.csv`) uygulamayla birlikte gelir.

| Genel bakış | Sütunlar |
| :---: | :---: |
| ![Genel bakış](docs/screenshots/01-genel-bakis.png) | ![Sütunlar](docs/screenshots/02-sutunlar.png) |

| Veri bulguları | Notlar |
| :---: | :---: |
| ![Veri bulguları](docs/screenshots/03-veri-bulgulari.png) | ![Notlar](docs/screenshots/04-notlar.png) |

| Rapor |
| :---: |
| ![Rapor](docs/screenshots/05-rapor.png) |

## Özellikler

- **Genel bakış:** Satır, sütun, eksik hücre ve tekrarlanan satır sayıları; önerilen sütunun grafiği; önce bakılması gereken bulgular; aranabilen, filtrelenebilen ve sıralanabilen veri önizleme.
- **Sütunlar:** Türü kendiliğinden bulunur (sayısal, kategorik, tarih, kimlik, metin, boş), elle değiştirilebilir. Histogram (logaritmik, doğrusal, kırpılmış), değer sıklığı, kümülatif dağılım, kutu grafiği ve gruplara göre karşılaştırma.
- **Veri bulguları:** Altı kontrol: tutarsız değerler, eksik değerler, tekrarlanan satırlar, boş ve sabit sütunlar, aykırı değer adayları, aynı içerikli sütunlar. İlgili satırlar listelenir ve kopyalanır, bulgu "İncelendi" veya "Sorun değil" diye işaretlenir.
- **Notlar:** Veri setinin geneline, bir sütuna veya bir kontrole bağlanır.
- **Rapor:** Özet, bulgular, grafikler ve notlardan seçilenler PDF olarak kaydedilir veya paylaşılır.
- Türkçe ve İngilizce, açık ve koyu tema, telefon ve masaüstü düzeni.

Uygulama veriyi gösterir ve açıklar, değiştirmez.

## Çalıştırma

[Node.js 24](https://nodejs.org) veya daha yeni bir sürüm gerekir. Bütün komutlar `frontend/` klasöründe çalışır.

```bash
cd frontend
npm ci
npm run dev
```

Windows'ta `start-data-atlas.bat` dosyasına çift tıklamak da yeter: gerekirse paketleri kurar, uygulamayı başlatır ve tarayıcıda açar.

| Komut | Ne yapar? |
| --- | --- |
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Tür denetimi ve derleme (`frontend/dist/`) |
| `npm run preview` | Derlenen sürümü yerelde açar |
| `npm run check` | Bütün denetimler: biçim, lint, birim testleri, derleme, uçtan uca testler |
| `npm run measure` | 1, 5 ve 15 MB dosyada süre ve bellek ölçümü (önce `npm run build`) |
| `npm run screenshots` | Bu sayfadaki görüntüleri yeniler |

Uçtan uca testler için bir kez `npx playwright install chromium` gerekir.

## Belgeler

- [Mimari](docs/mimari.md): klasörler, katman kuralları, adresler, depolama
- [Test](docs/test.md): test türleri, erişilebilirlik denetimi, hız ve bellek ölçümü
- [Yayın](docs/yayin.md): Netlify ayarları, güvenlik kuralları, yayın adımları

## Analiz yöntemleri

- **CSV okuma:** İlk satır başlıktır. Virgül, noktalı virgül ve sekme ayırıcıları ile UTF-8 ve Windows-1254 desteklenir.
- **Tür bulma:** Değerlerin en az %90'ı aynı biçimde geçerli tarihse sütun tarih sayılır. Öbür türlerde sütun adı, kod desenleri, sayı yazımı (ondalık virgül ve Türkçe binlik ayırıcı dâhil), farklı değer oranı ve metin uzunluğu kullanılır.
- **Aykırı değer adayı:** Alt ve üst çeyrekten `1,5 × IQR` uzakta kalan değer. Hata olduğu anlamına gelmez.
- **Eksik değer:** Boş veya yalnızca boşluk içeren hücre. `N/A`, `null`, `-` gibi işaretler ayrıca bildirilir.
- **Tekrarlanan satır:** Bütün hücreleri birebir aynı olan satırların ilkinden sonrakiler.

## Sınırlar

- Dosya en fazla **15 MB** olabilir. Bir kerede bir `.csv` açılır.
- Güvenli tamsayı aralığını aşan sayılar, yuvarlanmasın diye metin olarak kalır.
- Kayıtlar kullanılan tarayıcı profiline ve site adresine bağlıdır. Yedek yoktur: tarayıcı verileri silinirse kayıtlar geri gelmez.
