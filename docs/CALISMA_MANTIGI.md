# Kuzey Çekilişi: Uygulama Nasıl Çalışır?

Bu belge, uygulamanın arka planda adım adım ne yaptığını kaynak koda dayanarak anlatır. Her bölümde ilgili dosyalar belirtilmiştir; ayrıntı için oraya bakabilirsiniz.

İçindekiler

1. [Genel yapı](#1-genel-yapı)
2. [Açılış ve yapılandırma](#2-açılış-ve-yapılandırma)
3. [Hesap: kayıt, giriş, ayarlar, silme](#3-hesap-kayıt-giriş-ayarlar-silme)
4. [Çekiliş odası: oluşturma, davet, katılma](#4-çekiliş-odası-oluşturma-davet-katılma)
5. [Kurallar: hariç tutma ve karşılıklı eşleşme](#5-kurallar-hariç-tutma-ve-karşılıklı-eşleşme)
6. [Çekiliş anı: eşleştirme algoritması](#6-çekiliş-anı-eşleştirme-algoritması)
7. [Sonucu görme: zarf ekranı](#7-sonucu-görme-zarf-ekranı)
8. [Hediye İlhamı (Gemini)](#8-hediye-i̇lhamı-gemini)
9. [Kişisel yılbaşı ağacı ve zaman kilitli mektuplar](#9-kişisel-yılbaşı-ağacı-ve-zaman-kilitli-mektuplar)
10. [Firestore veri modeli](#10-firestore-veri-modeli)
11. [Güvenlik kuralları nasıl düşünülmüş?](#11-güvenlik-kuralları-nasıl-düşünülmüş)
12. [Girdi temizleme ve hata yönetimi](#12-girdi-temizleme-ve-hata-yönetimi)
13. [Arayüz katmanı: sahneler, ses, dil](#13-arayüz-katmanı-sahneler-ses-dil)
14. [Testler](#14-testler)
15. [Bilinen sınırlar ve uyumsuzluklar](#15-bilinen-sınırlar-ve-uyumsuzluklar)

---

## 1. Genel yapı

Uygulama iki parçadan oluşur:

- **Tarayıcı tarafı (React):** Ekranların tamamı, kayıt ve giriş, çekiliş odaları, eşleştirme algoritması ve yılbaşı ağacı burada çalışır. Tarayıcı Firebase Authentication ve Cloud Firestore ile **doğrudan** konuşur. Arada ayrı bir veritabanı sunucusu yoktur; verinin korunmasını Firestore güvenlik kuralları (`firestore.rules`) sağlar.
- **Sunucu tarafı (Express, `server.ts`):** Geliştirme sırasında Vite'ı ara katman olarak çalıştırır, üretimde derlenmiş `dist/` klasörünü sunar. Tek bir API uç noktası vardır: `POST /api/gift-ideas`. Bu uç nokta Gemini API anahtarını tarayıcıdan saklamak için vardır.

```
Kullanıcı ──► React arayüzü ──► Firebase Auth (kimlik)
                    │
                    ├──► Cloud Firestore (veri) ◄── firestore.rules (kim neyi okuyup yazabilir)
                    │
                    └──► Express /api/gift-ideas ──► Gemini API
```

İş mantığının büyük kısmı `src/lib/drawService.ts` dosyasındadır. Eşleştirme `src/lib/solver.ts`, Firebase başlatma ve ortak sabitler `src/lib/firebase.ts`, metin temizleme `src/lib/sanitize.ts` içindedir.

## 2. Açılış ve yapılandırma

`src/lib/firebase.ts` açılışta Firebase ayarlarını `VITE_FIREBASE_*` ortam değişkenlerinden okur (`resolveFirebaseConfig`). Zorunlu altı değerden biri eksikse Firebase hiç başlatılmaz ve `FirebaseSetupCard` bileşeni hangi değişkenlerin eksik olduğunu gösterir. Böylece yanlış yapılandırılmış bir kurulum sessizce bozulmaz.

Ayarlar tamamsa:

- Firebase uygulaması, Auth ve Firestore başlatılır. Firestore için kalıcı (IndexedDB) önbellek açılmaz, yani okunan veriler diske yazılmaz. Bu, ortak bir bilgisayarda oturum kapatıldığında başkasının verisinin cihazda kalmamasını sağlar.
- `src/lib/sessionCache.ts` aynı belgeye ikinci kez dinleyici açılmasını engeller. React'in geliştirme modundaki çift çalıştırmasında bile her belge için en fazla bir `onSnapshot` dinleyicisi açılır; oturum kapanınca hepsi temizlenir.

## 3. Hesap: kayıt, giriş, ayarlar, silme

Kodun yeri: `drawService.ts` (`registerWithEmailAndUsername`, `loginWithEmailOrUsername`, `loginWithGooglePopup`, hesap ayarları fonksiyonları), `AuthView.tsx`, `AccountSettingsModal.tsx`.

### Kayıt
1. Kullanıcı görünen ad, kullanıcı adı, e-posta ve şifre girer. Kullanıcı adı küçük harfe çevrilir ve `^[a-z0-9._-]{3,20}$` kuralına uymalıdır.
2. Önce Firebase Auth hesabı oluşturulur. Giriş yapılmadan kullanıcı adı tablosu okunamadığı için sıralama bilinçli olarak böyledir.
3. Ardından **tek bir toplu yazma (writeBatch)** ile üç belge birlikte oluşturulur:
   - `usernames/{kullaniciadi}`: kullanıcı adının kime ait olduğu (`uid`, görünen ad). **E-posta burada tutulmaz.**
   - `users/{uid}`: profil ve e-posta. Bunu yalnızca kullanıcının kendisi okuyabilir.
   - `trees/{uid}`: kişinin boş yılbaşı ağacı.
4. Kullanıcı adı başkasına aitse kural yazmayı reddeder ve kullanıcıya uygun mesaj gösterilir.

Toplu yazma sayesinde "kullanıcı adı alındı ama profil oluşmadı" gibi yarım kalmış kayıtlar oluşmaz: ya üçü birden yazılır ya hiçbiri.

### Giriş
- **E-posta + şifre:** Giriş alanında `@` yoksa uygulama, kullanıcı adıyla girişi bilinçli olarak reddeder. Sebebi şudur: kullanıcı adını e-postaya çevirmek için giriş yapmadan `usernames` tablosunu okumak gerekirdi, ama kurallar bunu yasaklar. Böylece kullanıcı adlarından e-posta adresi toplanamaz.
- **Google ile giriş:** Açılır pencereyle giriş yapılır. İlk girişte e-postanın `@` öncesinden ve uid'den geçerli bir kullanıcı adı adayı üretilir (`buildGoogleUsernameCandidate`). Ad alınmışsa farklı bir aday denenir. Hatalı alan adı (`auth/unauthorized-domain`) veya kapalı sağlayıcı gibi durumlar kullanıcıya Türkçe ve anlaşılır biçimde açıklanır (`formatGoogleAuthError`). Ham SDK hata metni ekrana basılmaz.
- **Anonim oturum desteklenmez.** Firebase'de anonim giriş açılsa bile kurallar anonim hesapları hiçbir veriye erişemeyen kullanıcı olarak görür (`sign_in_provider != 'anonymous'`).
- **Şifre sıfırlama:** `sendPasswordResetForEmail`, Firebase'in sıfırlama e-postasını kullanıcının seçili dilinde gönderir.

### Davet bağlantısıyla gelen kullanıcı
Bağlantı `?join=KOD` içeriyorsa ve kullanıcı henüz giriş yapmamışsa kod `sessionStorage` ve `localStorage`'a kaydedilir (`savePendingInviteCode`). Kullanıcı giriş yapınca `App.tsx` kodu okuyup odaya otomatik katılır, ardından kodu adres çubuğundan ve depolamadan siler. Kayıt sırasında sayfa yenilense bile davet kaybolmaz.

### Hesap ayarları ve silme
Görünen ad, kullanıcı adı, e-posta (doğrulama e-postasıyla) ve şifre değiştirilebilir. Hesap silme şu sırayla yapılır (`deleteUserAccountCompletely`):

1. Kullanıcıdan şifresiyle ya da Google ile yeniden kimlik doğrulaması istenir. Başarısız olursa işlem durur.
2. Açık tüm Firestore dinleyicileri kapatılır.
3. Kullanıcının odaları taranır. Kendi açtığı ve henüz çekilişi yapılmamış odalar kapatılır, başkasının açık odalarından çıkılır. Çekilişi yapılmış odalara dokunulmaz, çünkü diğer katılımcıların sonuçları bozulmasın.
4. `users`, `trees` ve `usernames` belgeleri tek toplu işlemle silinir. Başkalarının ağaca bıraktığı mektuplara dokunulmaz.
5. Firebase Auth hesabı silinir; başarısız olursa bir kez daha denenir.
6. Tarayıcıdaki uygulama verileri temizlenir, yalnızca dil tercihi korunur.

**Kullanıcı adı değiştirme** de tek toplu yazmayla yapılır: yeni `usernames/{yeniAd}` belgesi oluşturulur, `users/{uid}` yeni ada çevrilir, ağaçtaki kullanıcı adı güncellenir ve eski `usernames/{eskiAd}` belgesi silinir. Kurallar, yeni adın gerçekten bu kullanıcıya rezerve edildiğini ve eski rezervasyonun aynı işlemde bırakıldığını denetler. Böylece bir kişinin elinde iki ad kalmaz, ad da boşa çıkmaz.

## 4. Çekiliş odası: oluşturma, davet, katılma

Kodun yeri: `drawService.ts` (`buildCreateDrawBatchPayloads`, `createDrawRoom`, `joinDrawByInviteCode`, `leaveDrawRoom`, `closeOpenDrawRoom`), `DashboardView.tsx`, `DrawRoomView.tsx`.

### Oda oluşturma
1. Oda sahibi etkinlik adı (en fazla 80 karakter), bütçe ve teslim tarihi (en fazla 40'ar karakter) girer, isterse kendi hediye ipucunu yazar ve "karşılıklı eşleşme olmasın" seçeneğini açar.
2. **Davet kodu** 6 karakterlik rastgele bir koddur. Karışmaması için `0/O` ve `1/I` gibi benzer karakterler alfabeden çıkarılmıştır (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`). Rastgelelik `Math.random` ile değil, `crypto.getRandomValues` ile üretilir.
3. Tek toplu yazmayla şunlar oluşturulur:
   - `draws/{drawId}`: oda belgesi, durumu `open`, katılımcı listesinde yalnızca oda sahibi var.
   - `inviteCodes/{KOD}` ve `drawInvites/{KOD}`: koddan odaya giden kısa kayıtlar. Kurallar iki koleksiyonu birlikte desteklediği için kod ikisine de yazar.
   - Oda sahibi katılıyorsa `draws/{drawId}/participants/{uid}`.
4. Ağ yanıt vermezse işlem 10 saniye sonra zaman aşımına düşer ve kullanıcıya bağlantı hatası gösterilir (`withFirestoreTimeout`).

### Davet etme
Oda ekranı `https://alanadi/?join=KOD` bağlantısını üretir. Kod `encodeURIComponent` ile kodlanır. Bağlantı paylaşılabilir ya da kod elle girilebilir.

### Katılma
1. Kod normalleştirilir (büyük harf, boşluksuz) ve biçimi doğrulanır.
2. Önce `inviteCodes/{KOD}`, bulunamazsa `drawInvites/{KOD}` okunur ve oda kimliği bulunur.
3. Oda okunur. Kullanıcı zaten katılımcıysa hiçbir şey yazılmadan oda açılır. Oda çekilişi yapılmış veya silinmişse uygun mesaj gösterilir.
4. Tek toplu yazmayla oda belgesindeki `participantIds` listesine kullanıcı eklenir (`arrayUnion`) ve `participants/{uid}` belgesi oluşturulur. Kural, kişinin **yalnızca kendini** ekleyip çıkarabildiğini denetler.

### Ayrılma, çıkarma ve kapatma
- Katılımcı, çekiliş yapılmadan önce odadan ayrılabilir (`leaveDrawRoom`).
- Oda sahibi çekilişten önce odayı tamamen kapatabilir; bu sırada davet kodları da silinir (`closeOpenDrawRoom`). Kurallar oda sahibinin bir katılımcıyı listeden çıkarmasına da izin verir.
- Çekiliş yapıldıktan sonra oda **kilitlenir**: kurallar `status == 'drawn'` olan odada hiçbir güncellemeye izin vermez.

Bir odada en fazla 50 katılımcı olabilir (kural sınırı).

## 5. Kurallar: hariç tutma ve karşılıklı eşleşme

Kodun yeri: `drawService.ts` (`encodeExclusion`, `decodeExclusion`, `updateDrawRulesConfig`, `prepareActiveDrawInputs`).

- **Hariç tutma:** "A, B'yi çekmesin" kuralıdır. Kural tek yönlü olabilir (yalnızca A → B yasak) ya da çift yönlü (A ile B birbirini çekemez). Kurallar oda belgesindeki `exclusions` dizisinde kısa metinler olarak saklanır; içlerinde isim değil kullanıcı kimlikleri (uid) vardır. Bir odada en fazla 100 kural olabilir.
- **Karşılıklı eşleşme engeli (`noMutual`):** Herkes için geçerlidir. A, B'yi çektiyse B, A'yı çekemez; yani ikili kapalı döngüler oluşmaz. Bu seçenek açıkken çekiliş için en az 3 kişi gerekir, kapalıyken 2 kişi yeterlidir.
- **Odadan ayrılanlar:** Çekiliş öncesinde `prepareActiveDrawInputs`, yalnızca hâlâ odada olan katılımcıları alır ve ayrılmış kişilere ait eski hariç tutma kurallarını otomatik olarak atar. Katılımcı listesinde olup profil belgesi henüz eşitlenmemiş biri varsa çekiliş başlatılmaz ve kullanıcıdan birkaç saniye beklemesi istenir.

## 6. Çekiliş anı: eşleştirme algoritması

Kodun yeri: `solver.ts` (`solveSecretSantaById`, `runMrvBacktrackingCore`, `validateDrawResult`), `drawService.ts` (`buildValidatedBlindDrawAssignments`, `executeBlindDrawBatch`).

Çekiliş, oda sahibi "Çekilişi Başlat"a bastığında **oda sahibinin tarayıcısında** hesaplanır.

### Problem
Her katılımcı tam olarak bir kişiye hediye almalı ve tam olarak bir kişiden hediye almalıdır. Kimse kendini çekmemeli, hariç tutma kuralları ve (açıksa) karşılıklı eşleşme engeli sağlanmalıdır. Bu, kısıtlı bir **eşleştirme (permütasyon) problemidir**. Kurallar çoğaldıkça basit "karıştır ve tekrar dene" yöntemi çözüm bulamayabilir ya da çok yavaşlayabilir.

### Çözüm: MRV + ileri kontrol + rastgele geri izleme
1. Her veren için, kurallara göre çekebileceği alıcıların listesi çıkarılır (alan).
2. Her adımda **seçeneği en az kalan veren** seçilir (MRV: Minimum Remaining Values). Zor durumdakiler önce yerleştirildiği için çıkmaza girme olasılığı azalır.
3. **İleri kontrol:** Bir atama yapıldıktan sonra diğer verenlerin seçenekleri güncellenir. Birinin hiç seçeneği kalmadıysa bu yol hemen bırakılır.
4. Çıkmaza girilirse son karar geri alınır ve başka bir alıcı denenir (geri izleme).
5. Eşitlikler ve deneme sırası `crypto.getRandomValues` ile karıştırılır (Fisher-Yates). Böylece her geçerli eşleşmenin çıkma şansı vardır ve sonuç tahmin edilemez. Rastgele sayılarda mod yanlılığı (modulo bias) reddetme örneklemesiyle önlenir (`cryptoRandomInt`).
6. Arama 250.000 adımla sınırlıdır. Kurallar çözümü imkânsız kılıyorsa (örneğin herkes birbirini hariç tutmuşsa) tarayıcı donmaz; kullanıcıya kuralları gevşetmesini söyleyen bir hata gösterilir.

### Yazmadan önce doğrulama
Sonuç Firestore'a yazılmadan önce iki kez denetlenir:
- `validateDrawResult`: herkes tam bir kez veriyor ve alıyor mu, kimse kendini çekmiyor mu, tüm hariç tutma kurallarına ve karşılıklı eşleşme engeline uyuluyor mu?
- `buildValidatedBlindDrawAssignments`: her eşleşmedeki iki kişi de aktif katılımcı mı, aynı kişi iki kez veren ya da alan olmuş mu?

Herhangi bir denetim başarısız olursa hiçbir şey yazılmaz.

### Atomik yazma
`executeBlindDrawBatch` tek bir Firestore **işlemi (transaction)** içinde:
1. Oda belgesini ve tüm katılımcı belgelerini sunucudaki en güncel hâliyle yeniden okur. Bu sırada biri katılır, ayrılır ya da ipucunu değiştirirse işlem otomatik olarak yeniden denenir. Böylece eski bir listeyle çekiliş yapılamaz.
2. Oda hâlâ `open` değilse ("başka bir sekmede zaten çekildi" durumu) işlemi durdurur.
3. `draws/{id}/private/seal` belgesine yalnızca `alıcı → veren` eşlemesini yazar. Bu belge yalnızca kural tarafında doğrulama içindir, uygulama onu hiç okumaz.
4. Her veren için `draws/{id}/assignments/{verenUid}` belgesini yazar. İçinde alıcının adı, kullanıcı adı, hediye ipucu, bütçe ve teslim tarihi bulunur.
5. Oda durumunu `open` → `drawn` yapar ve çekiliş zamanını kaydeder.

Bu adımların hepsi ya birlikte gerçekleşir ya hiçbiri gerçekleşmez. İşlem bitince eşleşme listesi bellekten de silinir.

## 7. Sonucu görme: zarf ekranı

Kodun yeri: `fetchMyDrawAssignment`, `validateAssignmentOwnership`, `RevealView.tsx`.

Her katılımcı yalnızca `assignments/{kendi uid'si}` belgesini okuyabilir. Kural `request.auth.uid == giverId` koşulunu arar; bu nedenle **oda sahibi de dahil** kimse başkasının belgesini okuyamaz, listeleme ise tamamen kapalıdır. Uygulama gelen belgenin gerçekten bu kullanıcıya ait olduğunu bir kez daha denetler (`validateAssignmentOwnership`).

Zarf ekranı alıcının adını, hediye ipucunu, bütçeyi ve teslim tarihini gösterir. Buradan "Hediye İlhamı" açılabilir.

## 8. Hediye İlhamı (Gemini)

Kodun yeri: `src/lib/giftAdvisor.ts`, `GiftAdvisorPanel.tsx`, `server.ts`.

1. Tarayıcı `POST /api/gift-ideas` isteğine yalnızca **bütçe, alıcının ipucu, isteğe bağlı tarz ve ek not** ile daha önce önerilmiş başlıkları koyar. Veren ve alıcının isimleri istemci kodunda bu isteğe hiç eklenmez.
2. Sunucu gövdeyi en fazla 8 KB kabul eder. HTML ya da betik içeren alanları 400 hatasıyla reddeder, diğer alanları kısaltıp temizler.
3. `GEMINI_API_KEY` tanımlı değilse sunucu `{ configured: false }` döner ve arayüz bu özelliği kapalı gösterir. Uygulamanın geri kalanı etkilenmez.
4. Gemini'ye Türkçe bir sistem talimatıyla ve **JSON şemasıyla** istek gönderilir. Böylece yanıt her zaman `başlık, gerekçe, kategori, tahmini fiyat` alanlarına sahip bir liste olur.
5. Sunucu yanıtı ayrıştırır, alanları yeniden temizler ve en fazla 4 öneri döndürür. "Başka öneriler" denince önceki başlıklar dışlanarak yeni öneriler istenir.

API anahtarı yalnızca sunucu ortam değişkenindedir ve tarayıcıya gönderilmez.

## 9. Kişisel yılbaşı ağacı ve zaman kilitli mektuplar

Kodun yeri: `src/lib/treeLock.ts`, `drawService.ts` (`fetchTreeByUsernameOrUid`, `hangLetterOnTreeBatch`, `subscribeToTreeOrnaments`, `subscribeToUnlockedLetterSecrets`), `TreeView.tsx`, `TreeCountdownBanner.tsx`.

- Her kullanıcının kayıtta oluşturulmuş bir ağacı vardır. Ağaç `?tree=kullaniciadi` bağlantısıyla paylaşılır. Bağlantı açılınca kullanıcı adı `usernames` tablosundan uid'ye çevrilir ve `trees/{uid}` okunur.
- Ağaç sahibi bir karşılama notu (en fazla 200 karakter), kar yoğunluğu ve müzik sesi ayarlayabilir.

### Mektup asma
Ziyaretçi bir süs stili seçip en fazla 1000 karakterlik bir mektup yazar. **Her kişi bir ağaca yalnızca bir mektup asabilir**, çünkü mektubun kimliği gönderenin uid'sidir. Tek toplu yazmayla iki belge oluşur:

| Belge | İçerik | Amaç |
| --- | --- | --- |
| `trees/{sahip}/ornaments/{gönderen}` | Yalnızca `style` ve `createdAt` | Ağaçta görünen süs. Kimin yazdığı ve ne yazdığı burada **yoktur**. |
| `trees/{sahip}/letterSecrets/{gönderen}` | Gönderen bilgisi ve mektup metni | Asıl mektup, kilitli. |

Kural iki belgenin birlikte oluşturulmasını şart koşar (`existsAfter`). Böylece mektupsuz süs ya da süssüz mektup oluşamaz. Kişi kendi ağacına mektup asamaz.

### Zaman kilidi
- Açılma anı: **31 Aralık 2026, 20:00 (TSİ) = 17:00 UTC**. Bu tarih istemcide `treeLock.ts`, sunucu tarafında `firestore.rules` içindeki `isLetterUnlocked()` ile tanımlıdır.
- Kilit **sunucu saatiyle** (`request.time`) kontrol edilir. Bilgisayarın saatini ileri almak işe yaramaz; o andan önce ağaç sahibi mektup belgelerini okumaya çalışırsa Firestore isteği reddeder.
- İstemci de kilit açılmadan bu belgelere dinleyici açmaz. Ekranda geri sayım gösterilir.
- Gönderen kendi mektubunu her zaman okuyabilir.
- **Düzenleme penceresi:** Gönderen, kilit açılmadan bir saat öncesine kadar, yani **31 Aralık 2026, 19:00 (TSİ) = 16:00 UTC** öncesinde mektubunun metnini ve süs stilini değiştirebilir ya da mektubu tamamen silebilir. Stil değişirse süs belgesi aynı işlemde güncellenmelidir; silmede süs ile mektup birlikte silinmelidir. Bu da sunucu saatiyle denetlenir (`isLetterEditable()`). İstemci de aynı tarihi `treeLock.ts` içinde tutar ve saat farklarına karşı küçük bir pay bırakır.
- Açılan mektupların okunup okunmadığı tarayıcıda yerel olarak tutulur (`markLetterAsRead`).

## 10. Firestore veri modeli

```
usernames/{kullaniciadi}           uid, username, displayName, createdAt
users/{uid}                        username, displayName, email, createdAt
inviteCodes/{KOD}                  drawId, inviteCode, title, creatorId
drawInvites/{KOD}                  (inviteCodes ile aynı)
draws/{drawId}                     title, budget, deliveryDate, inviteCode,
                                   creatorId, creatorName, creatorUsername,
                                   status: open | drawn, noMutual,
                                   participantIds[], exclusions[], drawnAt
  ├─ participants/{uid}            drawId, uid, username, displayName, clue
  ├─ assignments/{verenUid}        giverId, receiverId, alıcının adı ve ipucu,
  │                                etkinlik adı, bütçe, teslim tarihi
  └─ private/seal                  pairs: { alıcıUid: verenUid }
trees/{uid}                        ownerId, ownerUsername, ownerDisplayName,
                                   greeting, snowDensity, musicVolume
  ├─ ornaments/{gönderenUid}       style, createdAt
  └─ letterSecrets/{gönderenUid}   senderId, senderDisplayName, senderUsername,
                                   message, style, createdAt
```

Ayrıntılı şema ve alan sınırları `firebase-blueprint.json` dosyasındadır.

## 11. Güvenlik kuralları nasıl düşünülmüş?

Tarayıcı veritabanıyla doğrudan konuştuğu için asıl güvenlik `firestore.rules` dosyasındadır. Temel ilkeler:

1. **Önce kimlik:** Hemen her işlem giriş yapmış ve **anonim olmayan** bir hesap gerektirir (e-posta/şifre ya da Google). E-posta doğrulaması şu an kapalıdır; `isVerified()` fonksiyonundaki tek satır değiştirilerek açılabilir.
2. **Kişisel veri izolasyonu:** `users/{uid}` (e-posta burada) yalnızca sahibine açıktır. `usernames` tek tek okunabilir ama **listelenemez**, yani kullanıcı adları toplu olarak çekilemez.
3. **Herkes yalnızca kendini ekler:** Bir odaya katılırken ya da ayrılırken `participantIds` listesinde yalnızca bir kişilik değişiklik yapılabilir, o kişi de isteği yapanın kendisi olmalıdır (`isSelfJoiningOrLeaving`). Oda sahibi listeye başkasını ekleyemez, sahipliği devredemez.
4. **Mühürlü çekiliş:** Oda `drawn` durumuna ancak en az 2 katılımcı varsa ve aynı işlemde `private/seal` mührü yazılmışsa geçebilir. Mühür `{ alıcıUid: verenUid }` biçiminde bir haritadır ve kurallar şunları denetler:
   - Haritadaki kayıt sayısı katılımcı sayısına eşittir.
   - Anahtarlar (alıcılar) ve değerler (verenler) yalnızca bu odanın katılımcılarıdır.
   - Değerler birbirinden farklıdır. Harita anahtarları zaten tekil olduğu için sonuç şudur: **herkes tam bir kez verir ve tam bir kez alır.**
   - Mühür hiç kimse tarafından okunamaz, değiştirilemez ya da silinemez.
5. **Kör eşleşme:** `assignments` belgeleri yalnızca oda sahibi tarafından, yalnızca odanın `open` → `drawn` geçtiği aynı işlemde yazılabilir. Veren ve alıcı aynı kişi olamaz, ikisi de katılımcı olmalıdır ve her eşleşme mühürle **birebir** uyuşmalıdır. Odada "karşılıklı eşleşme olmasın" açıksa, alıcı bu verene hediye veren kişi olamaz; bu da sunucu tarafında denetlenir. Okuma yalnızca verenin kendisine açıktır.
6. **Son durum kilidi:** `drawn` durumundaki oda bir daha güncellenemez ya da silinemez.
7. **Zaman kilidi:** Mektup içeriği ağaç sahibine yalnızca sunucu saati açılma anını geçince açılır. Gönderenin düzenleme ve silme hakkı bundan bir saat önce kapanır.
8. **Hesap kapatma:** Kullanıcı yalnızca kendi `users` ve `trees` belgesini silebilir. Kullanıcı adı rezervasyonunu da yalnızca sahibi, profil artık o adı göstermiyorsa (hesap aynı işlemde silindiğinde ya da ad değiştiğinde) bırakabilir.
9. **Alan doğrulama:** Her metin alanı için tür, en az ve en fazla uzunluk kontrolü vardır. Tehlikeli HTML etiketleri, `javascript:` ve `data:` adresleri ile `onerror=` gibi olay öznitelikleri kural düzeyinde de reddedilir. Ad ve başlık gibi tek satırlık alanlarda `<`, `>` ve satır sonu yasaktır. `usernames`, `ornaments`, `letterSecrets` ve mühür belgelerinde tanımsız ek alan eklenmesi engellenir (`hasOnly`), bu belgelerdeki `createdAt` zaman damgası da sunucu saatine eşit olmak zorundadır. Mektup güncellemesinde yalnızca metin, stil ve `updatedAt` değişebilir.

`security_spec.md` dosyası ilk tasarım aşamasında yazılmış 12 saldırı senaryosunu ("Dirty Dozen") anlatır. Bu belgedeki bazı alan adları ve maddeler güncel kurallarla birebir örtüşmez (15. bölüm).

## 12. Girdi temizleme ve hata yönetimi

### Temizleme (`src/lib/sanitize.ts`)
- `sanitizePlainText`: NULL ve kontrol karakterlerini, sahte yazı yönü karakterlerini (Unicode Bidi, örneğin `\u202E`) siler, boşlukları düzenler ve uzunluğu sınırlar. Tek satırlık alanlarda `<` ve `>` karakterlerini de siler.
- `containsUnsafePayload`: HTML etiketi, tehlikeli adres şeması ve satır içi olay özniteliği içeren metni yakalar. Böyle bir metin ağa gitmeden reddedilir ve kullanıcıya "Metin alanlarına HTML veya kod eklenemez." mesajı gösterilir.
- Aynı kontroller üç katmanda tekrarlanır: form, servis katmanı ve Firestore kuralları. Sunucu uç noktası da kendi temizliğini yapar.
- Kullanıcı metinleri yalnızca React'in `{değer}` bağlamasıyla ekrana basılır. Kodda `innerHTML` ve `dangerouslySetInnerHTML` yoktur.

### Hata yönetimi
- Servis fonksiyonları ham Firebase hatası yerine kodlu bir `ServiceError` fırlatır (örneğin `ROOM_ALREADY_DRAWN`, `INVITE_NOT_FOUND`, `CLUE_TOO_LONG`). Arayüz bu kodları seçili dilde anlaşılır mesajlara çevirir.
- Yetki hataları (`permission-denied`) ayrıca tanınır ve "bu işlemi yapamazsın" türünden açıklamalarla gösterilir (`isPermissionDeniedError`, `formatFirestoreUserError`).
- Ağ istekleri zaman aşımıyla sarılıdır; bağlantı yoksa kullanıcıya "sunucuya ulaşılamıyor" mesajı gösterilir.
- `ErrorBoundary` bileşeni beklenmeyen bir arayüz hatasında bütün sayfanın beyaz ekrana düşmesini önler.
- Hesap silme sırasında tüm dinleyiciler önceden kapatılır. Böylece silinen belgeler yüzünden yetki hatası yağmuru oluşmaz.

## 13. Arayüz katmanı: sahneler, ses, dil

- **Sahneler (`scenes.ts`, `SnowGlobeStage.tsx`):** Dört kış manzarası vardır. Her manzaranın masaüstü, mobil ve küçük önizleme görseli ile kendi renk teması bulunur. Görsel yüklenemezse yedek görsel gösterilir.
- **Hareketli figürler (`livingFigures.ts`):** Figürler uzak, orta ve yakın olmak üzere üç derinlik katmanına yerleştirilir; kar ve sis katmanlarının arasına girerek derinlik hissi verir. Hesaplama DOM'dan bağımsızdır, bu yüzden test edilebilir.
- **Kar (`SnowCanvas.tsx`):** Canvas üzerinde çizilir; yoğunluk ayarlanabilir.
- **Müzik kutusu (`audioEngine.ts`):** Hiç ses dosyası kullanılmaz. Melodiler Web Audio API ile sinüs ve üçgen dalgalardan, kızak çanı sesi ise filtrelenmiş gürültüden üretilir.
- **"Küreyi Salla" (`shakeEasterEgg.ts`):** Düğmeye arka arkaya 10 kez basılınca kuzey ışıkları sürprizi açılır. Bu davranış saf bir durum makinesiyle yazılmıştır.
- **Dil (`i18n.ts`, `locales/`):** Türkçe, İngilizce, Lehçe, Almanca, Fransızca ve İspanyolca desteklenir. Tarayıcı dili otomatik algılanır. Türkçe iyelik ekleri (Fatih'**in**, Ayşe'**nin** Ağacı) ünlü uyumuna göre `utils.ts` ve `turkishGrammar.ts` içinde hesaplanır; sayıyla biten adlar da doğru okunur (`fatih2` → "'nin").

## 14. Testler

`src/lib/` altında `node:test` ile yazılmış 13 test dosyası vardır. Öne çıkanlar:

| Dosya | Neyi test eder |
| --- | --- |
| `solver.test.ts`, `drawBijection.test.ts` | Eşleştirmenin geçerliliği, hariç tutma ve karşılıklı eşleşme kuralları, imkânsız durumlar |
| `firestore.rules.test.ts` | Kural dosyasında beklenen koruma bloklarının bulunması |
| `sanitize.test.ts` | XSS ve kontrol karakteri temizliği |
| `firebase.test.ts` | Yapılandırma, kullanıcı adı ve davet kodu kuralları, Google hata mesajları |
| `treeLock.test.ts` | Mektup kilidi zamanları |
| `i18n.test.ts`, `utils.test.ts` | Çeviri anahtarları, Türkçe ek kuralları |

Çalıştırmak için: `npx tsx --test src/lib/*.test.ts`

## 15. Bilinen sınırlar ve uyumsuzluklar

Kod ve güncel kurallar incelenirken bulunan, dürüstçe belirtilmesi gereken noktalar:

1. **Eşleşmeler oda sahibinin tarayıcısında hesaplanır.** Kurallar, sonuçların depolandıktan sonra kimse tarafından okunamamasını sağlar. Ancak hesaplama anında tüm eşleşmeler oda sahibinin tarayıcı belleğindedir (işlem bitince silinir). Değiştirilmiş bir istemci kullanan bir oda sahibi bu anda sonuçları görebilir. Tam körlük için çekilişin bir Cloud Function gibi sunucu tarafında yapılması gerekir.
2. **Hariç tutma kuralları yalnızca istemcide denetlenir.** Mühür sayesinde sunucu "herkes tam bir kez verir ve alır", "kimse kendini çekmez" ve (açıksa) "karşılıklı eşleşme yok" koşullarını denetler. "A, B'yi çekmesin" türündeki hariç tutma kurallarına uyulup uyulmadığını ise sunucu kontrol etmez; bu denetim oda sahibinin tarayıcısında yapılır (6. bölüm).
3. **Oda belgesi kimliğiyle okunabilir.** `draws/{drawId}` belgesini oda kimliğini bilen her üye okuyabilir; listeleme ise yalnızca odanın üyelerine açıktır. Oda kimlikleri rastgele ve tahmin edilmesi zor olduğu için pratikte risk düşüktür. Belgede eşleşme bilgisi yoktur.
4. **`security_spec.md` bir tasarım taslağıdır.** Bazı alan adları güncel koddan farklıdır (`memberUids` yerine `participantIds` gibi). Ayrıca 4, 5 ve 6 numaralı senaryolar güncel kurallarda tam olarak uygulanmaz: profil oluşturulurken ağaç belgesinin aynı işlemde yazılması şart koşulmaz, `trees` ve `draws` belgelerine ek alan eklenmesi engellenmez ve oda oluştururken `createdAt` sunucu saatiyle karşılaştırılmaz.
5. **Görünen ad değişikliği her yere yansımaz.** Ad değişince `users` ve `trees` güncellenir. Ancak `usernames` belgesindeki ad (kurallar bu belgenin güncellenmesine izin vermez) ve daha önce katılınan odalardaki katılımcı kayıtları eski adla kalır.
6. **Kilit tarihi koda gömülüdür.** Sonraki yıllarda kullanmak için `treeLock.ts` ve `firestore.rules` içindeki iki tarih (açılma ve düzenleme sonu) birlikte güncellenmelidir.
7. **E-posta doğrulaması kapalıdır.** Doğrulanmamış adreslerle de hesap açılabilir.
