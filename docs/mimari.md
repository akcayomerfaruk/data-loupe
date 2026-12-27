# Mimari

Uygulama tamamen tarayıcıda çalışır, sunucu tarafı yoktur. React 19, TypeScript ve Vite kullanılır. Stil için çatı yoktur, düz CSS yazılır.

## Klasörler

```text
.github/workflows/   Otomatik kontroller
docs/                Bu belgeler ve README görüntüleri
frontend/
├── e2e/             Playwright testleri
├── public/          Olduğu gibi yayımlanan dosyalar, güvenlik başlıkları (_headers)
├── licensesFile.ts  Derlemede paketlerin lisans metinlerini licenses.txt dosyasına toplar
├── scripts/         Ölçüm, ekran görüntüsü, yazı tipi ve pandas karşılaştırması
└── src/
    ├── app/         Giriş, yönlendirme, ortak çerçeve, menü
    ├── pages/       Adres yolları ve ekranları birleştiren sayfalar
    ├── features/    datasets, overview, columns, findings, notes, report, settings
    ├── components/  Ortak parçalar: pencere, seçim kutusu, grafikler, tablo
    ├── engine/      CSV ve Excel okuma, tür bulma, istatistik, bulgular, worker'lar
    ├── storage/     IndexedDB ve tercihler
    ├── platform/    Kopyalama, paylaşma, dosya kaydetme
    ├── i18n/        Metinler (tr.json, en.json), sayı ve tarih yazımı
    └── styles/      Renk ve ölçü değişkenleri, ortak stiller
```

## Katman kuralları

Bağımlılık tek yönlüdür. ESLint denetler (`eslint.config.js`).

```text
app → pages → features → components → engine
                  ├────→ storage
                  └────→ platform
```

- Bir özellik başka bir özelliğin dosyasını kullanmaz. Ortak parça `components/` altına alınır.
- `engine/` React, tarayıcı deposu ve arayüz metni bilmez. Cümle değil kod ve sayı döndürür, cümleyi arayüz kurar.
- Tarayıcı deposuna yalnızca `storage/` erişir, öbür katmanlar `storage/index.ts` dosyasını kullanır.
- Arayüz metni koda yazılmaz, iki dil dosyasına aynı anahtarla eklenir. Testler ikisini de denetler.

## Bir dosya açılınca

1. `features/datasets/analysis.ts` dosyayı bir worker'a verir, arayüz kilitlenmez.
2. `engine/analysis.ts` dört adımı yapar: okuma, sütun türleri, istatistikler, bulgular. Her adımı bildirir, yükleme ekranı bunları gösterir.
3. Veri seti ve sütun özetleri IndexedDB'ye yazılır. Yazılamazsa uygulama bellekte çalışmaya devam eder ve uyarır.
4. Genel bakış açılır.

Excel dosyasını `engine/excel.ts` okur. Dolu birden çok sayfa varsa worker önce adlarını döndürür, yükleme ekranı hangisinin açılacağını sorar.

Dosyanın kimliği içeriğinin SHA-256 özetidir. Çok sayfalı Excel dosyasında özete sayfa adı da katılır. Aynı dosya yeniden açılınca notlar ve seçimler yerinde durur.

Hesap kuralları değişirse `engine/profile.ts` içindeki `currentProfileVersion` artırılır. Kayıtlı veri setleri açılınca kendiliğinden yeniden hesaplanır.

## Adresler

| Adres                                                   | Ekran                                                                    |
| ------------------------------------------------------- | ------------------------------------------------------------------------ |
| `/`                                                     | Son veri setine, hiç açılmamışsa `/welcome` adresine yönlendirir         |
| `/welcome`                                              | Açılış, yükleme ve dosya hatası                                          |
| `/datasets`                                             | Dosyalar ve ayarlar                                                      |
| `/datasets/:datasetId/overview`                         | Genel bakış                                                              |
| `/datasets/:datasetId/columns/:columnNumber`            | Sütun ayrıntısı, numara 1'den başlar                                     |
| `/datasets/:datasetId/findings/:check`                  | `inconsistent`, `missing`, `repeat`, `constant`, `outlier`, `equal`      |
| `/datasets/:datasetId/notes`, `/notes/:noteId`          | Not listesi ve okunan not                                                |
| `/datasets/:datasetId/notes/new`, `/notes/:noteId/edit` | Not penceresi. Açıldığı ekranın önünde durur, kapanınca o ekrana dönülür |
| `/datasets/:datasetId/report`                           | Rapor                                                                    |
| `/privacy`                                              | Gizlilik politikası                                                      |
| `/licenses.txt`                                         | Açık kaynak lisansları, düz yazı dosyası                                 |

`datasetId`, dosya kimliğinin ilk 12 karakteridir. **Dosya adı, sütun adı, hücre değeri ve not metni adrese veya sayfa başlığına yazılmaz**, çünkü ikisi de tarayıcı geçmişinde kalır.

## Cihazda saklananlar

| Yer                                    | İçerik                                               |
| -------------------------------------- | ---------------------------------------------------- |
| IndexedDB `veri-atlasi` / `datasets`   | Dosyanın satırları ve sütun özetleri                 |
| IndexedDB `veri-atlasi` / `workspaces` | Notlar, elle seçilen türler, bulgu işaretleri        |
| `localStorage`                         | `veri-atlasi.active.v1`, `.language.v1`, `.theme.v1` |
| `sessionStorage`                       | `veri-atlasi.scroll.v1` (kaydırma konumları)         |

Veritabanının adı veya sürümü değişirse eski kayıtlar görünmez. Yeni bir kayıt eklenirse gizlilik politikası da güncellenir (`privacy.storage`), `e2e/security.spec.ts` bunu denetler.

## Görünüm

Benzer yerler aynı yapıdadır, yeni ekran da bunlara uyar:

- Sütunlar, bulgular, notlar ve rapor: solda liste, sağda ayrıntı (`.detail-layout`). Listenin satırları, üstündeki arama ve seçim kutularıyla aynı genişliktedir.
- Seçili satırın veya sekmenin zemini yeni yerine kayar (`useSlidingIndicator`). Okla açılan bölümler `details` ile yazılır, ortak geçiş `base.css` içindedir.
- Altı bulgu kontrolü aynı yapıdadır: üstte bulgu seçicisi, altında tek kart. Tek bulguda seçici çıkmaz.
- Dosya her yerde aynı pencereden eklenir (`AddFileDialog`).
- Rapor önizlemesi (`ReportPreview`) ile PDF (`reportPdf.ts`) aynı görünür, biri değişince öbürü de değiştirilir.
- Rapora eklenen grafikleri `drawFigure.ts` şekillere çevirir, önizleme ve PDF aynı şekilleri çizer. Çubuklu grafikler ikisinde ayrı çizilir.
- Raporun grafik seçimleri dosyanın kaydında, `report` alanında durur. Eski kayıtlarda bu alan yoktur.
- Grafikler: başlık, tek satır özet, grafik, not. Araç sağ üsttedir (`components/charts/ChartFrame.tsx`).
- Bulgu kartları: ad ve durum, etkisi, kanıt, öneri, düğmeler (`features/findings/FindingCard.tsx`).
- Sütunun bütün grafikleri doğrudan görünür, kapalı bölüme konmaz.
- Onay soruları sayfanın içinde değil, önde açılan pencerede sorulur (`components/Dialog.tsx`).
- Pencerelerde asıl düğme en sağdadır. Uzun listeler `components/ShortList.tsx` ile çizilir: önce başı görünür, "Tümünü göster" deyince liste kendi içinde kayar. Geçici bildirimler hep üst menünün altına, ortaya iner (`components/Toast.tsx`).
- Yeşil normal, turuncu dikkat, kırmızı yalnızca silme ve hatadır.
- Turuncu küçük kalır: nokta (`.attention-dot`), simge veya etiket. Geniş turuncu zemin kullanılmaz.
- Üst ve alt menü sayfanın rengindedir, içerik altlarında çizgiyle kesilmez, yumuşakça kaybolur.
- "Not al" dosyanın her ekranında sol altta sabittir (`.quick-note`). Kapladığı yer `--quick-note` değişkenindedir, ekrana yapışan listeler ona göre kısalır.
- Not paneli "Not al" düğmesinin köşesinden büyüyerek açılır, aynı köşeye küçülerek kapanır (`.note-dialog`).
- Form uyarıları tek biçimdedir: hatalı ilk alanın altında açılan balon (`components/FieldWarning.tsx`). Formda `noValidate` bulunur, tarayıcının balonu çıkmaz. Zorunlu alanın adı `.required` sınıfını alır.
- Bulguların önem sırası tek yerdedir (`engine/priority.ts`), genel bakış ve rapor onu kullanır.

- Renk ve ölçüler `styles/tokens.css` içindedir, bileşenlerde renk kodu yazılmaz.
- Yazı ölçüleri `rem` birimindedir, tarayıcının yazı boyutu ayarına uyar.
- Dokunma alanı telefonda en az 48 px'tir.
- Her animasyonun `prefers-reduced-motion` karşılığı vardır.
