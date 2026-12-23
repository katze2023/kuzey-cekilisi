# 🎄 Kuzey Çekilişi

**Kör yılbaşı çekilişi, kişisel yılbaşı ağacı ve yılbaşı gecesine kadar kilitli mektuplar sunan, "kış kar küresi" temalı bir web uygulaması.**

Arkadaş grubu, sınıf ya da ofis için bir çekiliş odası açarsınız; herkes davet bağlantısıyla katılır, çekiliş yapılır ve her kişi yalnızca kendi eşleşmesini görür. Bunun yanında herkesin kendine ait bir yılbaşı ağacı vardır: arkadaşlarınız ağacınıza mektup asar, mektuplar ise yılbaşı gecesine kadar (sunucu saatiyle) açılamaz.

| Giriş | Çekiliş oluşturma | Eşleşme zarfı |
| --- | --- | --- |
| ![Giriş ekranı](docs/screenshots/01-giris.jpg) | ![Çekiliş oluşturma](docs/screenshots/02-cekilis-olustur.jpg) | ![Eşleşme zarfı](docs/screenshots/03-eslesme-zarfi.jpg) |

| Kişisel yılbaşı ağacı | Manzara seçimi | Mobil görünüm |
| --- | --- | --- |
| ![Yılbaşı ağacı](docs/screenshots/04-yilbasi-agaci.jpg) | ![Manzara seçimi](docs/screenshots/05-manzara-secimi.jpg) | ![Mobil](docs/screenshots/06-mobil.jpg) |

> Ekran görüntülerindeki isimler (Ayşe Yılmaz, Can Öztürk vb.) test verisidir.

---

## ✨ Özellikler

### Hesap
- E-posta + şifre ile kayıt ve giriş; kayıtta benzersiz bir `@kullanıcıadı` seçilir
- Google hesabıyla tek tıkla giriş
- Şifremi unuttum (e-posta ile sıfırlama)
- Hesap ayarları: görünen ad, kullanıcı adı, e-posta ve şifre değiştirme, hesabı kalıcı olarak silme

### Çekiliş odaları
- Etkinlik adı, hediye bütçesi ve teslim tarihiyle oda oluşturma
- Davet kodu ve paylaşılabilir `?join=KOD` bağlantısı
- Katılımcıların isteğe bağlı **hediye ipucu** yazabilmesi
- **Hariç tutma kuralları:** belirli iki kişinin birbirini çekmemesi (tek veya çift yönlü)
- **Karşılıklı eşleşme engeli:** A, B'yi çektiyse B, A'yı çekemez
- **Kör ve mühürlü çekiliş:** oda sahibi dahil hiç kimse başkasının kimi çektiğini okuyamaz; herkesin tam bir kez verip aldığı, Firestore güvenlik kurallarında bir "mühür" belgesiyle denetlenir
- Çekilişten sonra oda kilitlenir, kurallar ve katılımcılar değiştirilemez

### Hediye İlhamı (yapay zekâ)
- Gemini API ile bütçeye ve ipucuna göre hediye önerileri
- **Gizlilik:** katılımcı isimleri sunucuya hiç gönderilmez; yalnızca bütçe, ipucu ve tarz bilgisi gider
- API anahtarı tarayıcıya değil, yalnızca Express sunucusuna verilir

### Kişisel yılbaşı ağacı
- Her kullanıcının `?tree=kullaniciadi` bağlantısıyla paylaşılabilen bir ağacı var
- Ziyaretçiler ağaca süs ve mektup asar
- Mektuplar **31 Aralık 2026, 20:00 (TSİ)** öncesinde ağaç sahibi tarafından bile okunamaz; kilit Firestore kurallarında sunucu saatiyle kontrol edilir
- Gönderen kendi mektubunu her zaman görebilir; 31 Aralık 2026, 19:00'a (TSİ) kadar düzenleyip silebilir

### Deneyim
- 4 kış manzarası (Buzdan Şato, Noel Baba Atölyesi, Buz Pateni Meydanı, Şömine ve Çam Ağacı) ve katmanlı hareketli figürler
- Canvas ile kar yağışı, ayarlanabilir kar yoğunluğu
- Harici ses dosyası olmadan **Web Audio API** ile sentezlenen müzik kutusu
- "Küreyi Salla" gizli sürprizi ve manzarayı izleme modu
- 6 dil: Türkçe, İngilizce, Almanca, Fransızca, İspanyolca, Lehçe (Türkçe iyelik ekleri için özel dilbilgisi yardımcıları dahil)
- Mobil, yatay ve masaüstü ekranlara uyumlu arayüz

---

## 🧱 Teknoloji

| Katman | Kullanılan |
| --- | --- |
| Arayüz | React 19, TypeScript, Vite, Tailwind CSS 4, lucide-react |
| Çok dillilik | i18next, react-i18next |
| Kimlik doğrulama | Firebase Authentication (E-posta/Şifre, Google) |
| Veritabanı | Cloud Firestore + özel güvenlik kuralları (`firestore.rules`) |
| Sunucu | Express (`server.ts`): geliştirmede Vite'ı, üretimde `dist/` klasörünü sunar ve `/api/gift-ideas` uç noktasını barındırır |
| Yapay zekâ | Google Gemini (`@google/genai`) |
| Test | `node:test` ile 13 test dosyası |

## 🏗️ Mimari

```
Tarayıcı (React + Vite)
 ├─ Firebase Auth ............ kayıt / giriş / Google
 ├─ Cloud Firestore .......... odalar, katılımcılar, eşleşmeler, ağaçlar, mektuplar
 │    └─ firestore.rules ..... kör eşleşme, zaman kilidi, alan doğrulama
 └─ POST /api/gift-ideas ───► Express sunucusu ───► Gemini API
                               (isimler çıkarılır, girdiler temizlenir)
```

**Firestore koleksiyonları**

| Yol | İçerik | Kim okuyabilir |
| --- | --- | --- |
| `users/{uid}` | Profil ve e-posta | Yalnızca kullanıcının kendisi |
| `usernames/{kullaniciadi}` | Kullanıcı adı → uid eşlemesi | Tekil sorgu (listeleme kapalı) |
| `draws/{drawId}` | Çekiliş odası, kurallar, durum | Giriş yapmış kullanıcılar kimliğiyle açabilir; listeleme yalnızca üyelere |
| `draws/{id}/participants/{uid}` | Katılımcı ve ipucu | Oda üyeleri |
| `draws/{id}/assignments/{uid}` | Kimin kimi çektiği | **Yalnızca çeken kişi** |
| `inviteCodes/{kod}`, `drawInvites/{kod}` | Davet kodu → oda | Giriş yapmış kullanıcılar (listeleme kapalı) |
| `trees/{uid}` ve `ornaments` | Ağaç ve süsler (mektup içeriği değil) | Giriş yapmış kullanıcılar |
| `trees/{uid}/letterSecrets/{id}` | Mektup içeriği | Gönderen; ağaç sahibi yalnızca kilit açıldıktan sonra |

Uygulamanın adım adım nasıl çalıştığı (kayıt, davet, eşleştirme algoritması, kör çekiliş, zaman kilidi, güvenlik kuralları ve bilinen sınırlar) **[docs/CALISMA_MANTIGI.md](docs/CALISMA_MANTIGI.md)** belgesinde anlatılıyor. Veri şeması `firebase-blueprint.json`, saldırı senaryoları `security_spec.md` dosyasındadır.

**Eşleştirme algoritması:** `src/lib/solver.ts`, hariç tutma ve karşılıklı eşleşme kurallarını sağlayan bir eşleşmeyi geri izlemeli (backtracking) arama ile bulur, rastgeleliği `crypto` tabanlı üretir ve sonucu doğrular (kimse kendini çekmez, herkes tam bir kez verir ve alır).

## 📁 Klasör yapısı

```
├── server.ts               Express sunucusu ve Gemini uç noktası
├── firestore.rules         Firestore güvenlik kuralları
├── firebase-blueprint.json Veri şeması
├── security_spec.md        Güvenlik tasarımı
├── docs/CALISMA_MANTIGI.md Uygulamanın çalışma mantığı
├── public/                 Manzara görselleri
├── docs/screenshots/       README görselleri
└── src/
    ├── App.tsx
    ├── components/         Ekranlar (AuthView, DashboardView, DrawRoomView, RevealView, TreeView…)
    ├── lib/                Servisler, çözücü, ses motoru, i18n ve testler
    ├── locales/            6 dilin çeviri dosyaları
    └── types/
```

---

## 🚀 Kendi bilgisayarında çalıştırma

Bu depoda gerçek Firebase projesi ayarları ve API anahtarları **yoktur**. Uygulamayı çalıştırmak için kendi Firebase projenizi kurmanız gerekir.

**Gereksinim:** Node.js 22 veya üstü

### 1. Firebase projesini hazırlayın
1. [Firebase Console](https://console.firebase.google.com/)'da yeni bir proje oluşturun.
2. **Authentication → Sign-in method** bölümünde **Email/Password** ve **Google** sağlayıcılarını açın. **Authorized domains** listesinde `localhost` olduğundan emin olun.
3. **Firestore Database** oluşturun (production mode).
4. **Firestore → Rules** sekmesine bu depodaki `firestore.rules` dosyasının içeriğini yapıştırıp **Publish**'e basın.
5. **Project settings → General → Your apps** bölümünden bir **Web app** ekleyin ve verilen yapılandırma değerlerini not alın.

### 2. Ortam değişkenlerini girin
```bash
cp .env.example .env.local
```
`.env.local` dosyasındaki `VITE_FIREBASE_*` alanlarını kendi değerlerinizle doldurun. Yapay zekâ hediye önerileri için [Google AI Studio](https://aistudio.google.com/apikey)'dan bir Gemini API anahtarı alıp `GEMINI_API_KEY` alanına yazabilirsiniz; boş bırakırsanız uygulama bu özellik kapalı olarak çalışır.

`.env.local` `.gitignore` içinde olduğu için Git'e eklenmez. Ayarlar eksikse uygulama açılışta hangi değişkenlerin eksik olduğunu gösteren bir kurulum kartı gösterir.

### 3. Çalıştırın
```bash
npm install
npm run dev        # http://localhost:3000
```

Üretim için:
```bash
npm run build
NODE_ENV=production npm start
```

Testler:
```bash
npx tsx --test src/lib/*.test.ts
```

Bir sorgu için Firestore bileşik dizin isterse, tarayıcı konsolundaki bağlantıya tıklayarak dizini oluşturabilirsiniz.

---

## 🔐 Güvenlik notları
- Uygulamayı kullanıcılara açmadan önce yapılacaklar için **[docs/YAYIN_KONTROL_LISTESI.md](docs/YAYIN_KONTROL_LISTESI.md)** dosyasına bakın.
- Hediye İlhamı uç noktası IP başına ve toplamda istek sınırıyla korunur (`GIFT_IDEAS_MAX_PER_IP`, `GIFT_IDEAS_MAX_PER_HOUR`).
- Gerçek anahtarlar ve proje ayarları yalnızca `.env.local` dosyasında durur; kaynak kodda varsayılan bir proje yapılandırması yoktur.
- Firebase web API anahtarı tarayıcıya gittiği için tam anlamıyla gizli değildir; asıl korumayı `firestore.rules` sağlar. Yine de Google Cloud Console'da anahtarı kendi alan adınızla sınırlamanız önerilir.
- Kullanıcı girdileri hem arayüzde hem sunucuda temizlenir; HTML veya betik içeren metinler reddedilir, hiçbir yerde `innerHTML` kullanılmaz.

## 🛠️ Geliştirme süreci
Uygulama, Google AI Studio'nun yapay zekâ destekli geliştirme ortamında Gemini ile birlikte geliştirilmiştir. Ürün fikri, özellikler, güvenlik gereksinimleri ve test senaryoları tarafımdan belirlenip yönlendirilmiştir.

## 📄 Lisans
© 2026 Fatih Kaya. Tüm hakları saklıdır. Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.
