# Yayın öncesi kontrol listesi

Uygulamayı gerçek kullanıcılara açmadan önce yapılması gerekenler. Koddaki maddeler depoda yapıldı; aşağıdaki maddeler Firebase, Google Cloud ve yayın ortamında **proje sahibinin** yapması gereken adımlardır.

## Kodda yapılanlar
- [x] Gerçek Firebase ayarları ve anahtarlar koddan çıkarıldı; yapılandırma yalnızca ortam değişkenlerinden okunuyor.
- [x] Firestore kuralları canlı projedekiyle aynı (`firestore.rules`).
- [x] `/api/gift-ideas` (Gemini) uç noktasına kötüye kullanım koruması eklendi:
  - IP başına 10 dakikada en fazla 10 istek (`GIFT_IDEAS_MAX_PER_IP`)
  - Toplamda saatte en fazla 300 istek (`GIFT_IDEAS_MAX_PER_HOUR`)
  - Başka sitelerden tarayıcı üzerinden gelen istekler reddediliyor
- [x] Üretimde temel güvenlik başlıkları ekleniyor (`nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS).
- [x] Sunucu başlatılamazsa süreç hata koduyla kapanıyor (yayın platformu yeniden başlatabilsin diye).
- [x] `npm install` sırasında çıkan esbuild sürüm çakışması giderildi; `npm test` komutu eklendi.
- [x] Tür denetimi (`npm run lint`), 101 testin tamamı ve üretim derlemesi (`npm run build`) başarılı. Üretim sunucusunda istek sınırı, başka siteden gelen isteklerin reddi ve güvenlik başlıkları elle denendi.

## 1. Firebase Authentication
- [ ] **Authorized domains:** Uygulamanın yayınlanacağı alan adını ekleyin (Authentication → Settings → Authorized domains). Eklenmezse Google ile giriş ve şifre sıfırlama bağlantıları çalışmaz.
- [ ] **Anonymous** sağlayıcısı kapalı kalsın. Kurallar anonim hesapları zaten engelliyor.
- [ ] **Email enumeration protection** açık olsun (Authentication → Settings → User actions). Bu, bir e-postanın kayıtlı olup olmadığının dışarıdan öğrenilmesini zorlaştırır.
- [ ] **E-posta şablonları:** Şifre sıfırlama e-postasının gönderen adını ve Türkçe metnini kontrol edin (Authentication → Templates).
- [ ] İsteğe bağlı: sahte hesapları azaltmak için e-posta doğrulamasını açın. Bunun için `firestore.rules` içindeki `isVerified()` satırı değiştirilmeli ve uygulamaya doğrulama e-postası gönderme adımı eklenmelidir.

## 2. API anahtarları (Google Cloud Console → APIs & Services → Credentials)
- [ ] **Firebase web API anahtarı:** "Application restrictions" bölümünde **HTTP referrers** seçip yalnızca kendi alan adınızı (ve geliştirme için `localhost`) ekleyin. "API restrictions" ile anahtarı Firebase'in kullandığı API'lerle sınırlayın.
- [ ] **Gemini API anahtarı:** Yalnızca sunucuda (`GEMINI_API_KEY`) dursun, hiçbir yerde paylaşılmasın. Anahtarı yalnızca *Generative Language API* ile sınırlayın. Daha önce bir yerde paylaşıldıysa yenisini oluşturup eskisini silin.

## 3. Maliyet ve kota
- [ ] Google Cloud'da bir **bütçe uyarısı** kurun (Billing → Budgets & alerts). Beklenmedik trafikte e-posta gelir.
- [ ] Gemini API için günlük kota sınırını kontrol edin.
- [ ] Firestore ücretsiz planda günde 50.000 okuma ve 20.000 yazma sınırı vardır. Kullanıcı sayısı artacaksa planı ve kullanım grafiğini takip edin.

## 4. Kötüye kullanıma karşı (önerilir)
- [ ] **Firebase App Check** (reCAPTCHA Enterprise ile): Firestore ve Auth isteklerinin yalnızca sizin uygulamanızdan gelmesini sağlar. Etkinleştirmek için Firebase Console'da App Check'i açıp bir site anahtarı oluşturmak ve uygulamaya küçük bir başlatma kodu eklemek gerekir. Önce "izleme" modunda açıp sonra zorunlu hâle getirin.

## 5. Gizlilik ve yasal
- [ ] Uygulama kullanıcıların e-posta adreslerini saklıyor ve (yapılandırmada `measurementId` varsa) Google Analytics yüklüyor. Türkiye'deki kullanıcılar için **KVKK aydınlatma metni / gizlilik bilgilendirmesi** hazırlayıp uygulamada erişilebilir bir yere koyun.
- [ ] Analytics kullanmayacaksanız `VITE_FIREBASE_MEASUREMENT_ID` değerini boş bırakın; o zaman Analytics hiç yüklenmez.

## 6. Yayın ortamı
- [ ] Sunucu ortam değişkenleri: `GEMINI_API_KEY`, `NODE_ENV=production`, isteğe bağlı `GIFT_IDEAS_MAX_PER_IP`, `GIFT_IDEAS_MAX_PER_HOUR`, `TRUST_PROXY_HOPS` (vekil sunucu sayısı, Cloud Run için 1).
- [ ] Derleme sırasında `VITE_FIREBASE_*` değişkenleri tanımlı olmalı (Vite bunları derlenen koda gömer).
- [ ] Sunucu tek örnek (instance) olarak çalışmıyorsa istek sınırları her örnekte ayrı sayılır. Cloud Run'da en fazla örnek sayısını düşük tutun.

## 7. Yayından hemen önce uçtan uca deneme
3-4 test hesabıyla, yayın adresinde:
- [ ] Kayıt ol, çıkış yap, tekrar giriş yap; Google ile giriş; şifre sıfırlama e-postası.
- [ ] Oda oluştur, davet bağlantısıyla diğer hesaplarla katıl, bir hariç tutma kuralı ekle, çekilişi yap.
- [ ] Her hesap yalnızca kendi eşleşmesini görüyor mu? Sonuçlar birbirinden farklı mı?
- [ ] Hediye İlhamı öneri getiriyor mu?
- [ ] Başka bir hesabın ağacına mektup as, düzenle, sil. Ağaç sahibi mektubu açılma saatinden önce göremiyor mu?
- [ ] Bir test hesabını ayarlardan sil; tekrar aynı kullanıcı adıyla kayıt olunabiliyor mu?
- [ ] Telefonda ve masaüstünde arayüzü kontrol et.

## 8. Takvim
- Mektuplar **31 Aralık 2026, 20:00 (TSİ)** açılır, düzenleme **19:00**'da kapanır. Bu tarihler `src/lib/treeLock.ts` ve `firestore.rules` içinde sabittir. Gelecek yıl kullanmak için ikisi birlikte güncellenmelidir.
