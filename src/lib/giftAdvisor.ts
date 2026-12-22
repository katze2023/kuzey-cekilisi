/**
 * Privacy-Preserving AI Gift Advisor Client
 *
 * STRICT PRIVACY CONTRACT:
 * Never accepts, reads, or transmits participant names (giverName / receiverName).
 * Only `budget`, `receiverClue`, optional `styleCategory`, `customHint`, and
 * `excludeTitles` may leave the client to the server-side Gemini API endpoint (/api/gift-ideas).
 */

import { sessionDataCache } from './sessionCache';

export const GIFT_RATE_LIMIT_MAX_PER_HOUR = 10;
export const GIFT_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const GIFT_RATE_LIMIT_STORAGE_PREFIX = 'kuzey_gift_rl_';

export type GiftStyleCategoryId =
  | 'all'
  | 'cozy'
  | 'coffee-gourmet'
  | 'books-stationery'
  | 'tech-music'
  | 'games-hobby'
  | 'outdoor-travel'
  | 'handmade-art';

export interface GiftStyleCategoryOption {
  id: GiftStyleCategoryId;
  label: string;
  emoji: string;
  promptHint: string;
}

export const GIFT_STYLE_CATEGORIES: readonly GiftStyleCategoryOption[] = [
  {
    id: 'all',
    label: 'Tüm Tarzlar',
    emoji: '✨',
    promptHint: 'Farklı kategorilerden dengeli ve yaratıcı seçki',
  },
  {
    id: 'cozy',
    label: 'Sıcak & Ev Keyfi',
    emoji: '🕯️',
    promptHint: 'Ev dekorasyonu, mum, battaniye, kış konforu ve huzurlu yaşam alanı',
  },
  {
    id: 'coffee-gourmet',
    label: 'Kahve & Gurme',
    emoji: '☕',
    promptHint: 'Nitelikli kahve, bitki çayı, artizan çikolata, kupa ve mutfak keyfi',
  },
  {
    id: 'books-stationery',
    label: 'Kitap & Kırtasiye',
    emoji: '📚',
    promptHint: 'Kitap, özel tasarım defter, planlayıcı, kalem ve okuma aksesuarları',
  },
  {
    id: 'tech-music',
    label: 'Teknoloji & Müzik',
    emoji: '🎧',
    promptHint: 'Müzik, plak, masaüstü aksesuarları, akıllı günlük teknoloji ürünleri',
  },
  {
    id: 'games-hobby',
    label: 'Oyun & Hobi',
    emoji: '🎲',
    promptHint: 'Kutu oyunları, puzzle, yaratıcı hobi kitleri ve eğlenceli aktiviteler',
  },
  {
    id: 'outdoor-travel',
    label: 'Doğa & Seyahat',
    emoji: '⛺',
    promptHint: 'Kamp, termos, doğa yürüyüşü, seyahat düzenleyiciler ve spor ekipmanı',
  },
  {
    id: 'handmade-art',
    label: 'El Yapımı & Tasarım',
    emoji: '🎨',
    promptHint: 'El yapımı seramik, butik tasarım objeler, sanatsal ve özgün hediyeler',
  },
] as const;

export interface GiftIdea {
  title: string;
  reason: string;
  category?: string;
  priceEstimate?: string;
  wrappingTip?: string;
  searchQuery?: string;
}

export interface GiftAdviceRequest {
  budget: string;
  receiverClue: string;
  styleCategory?: GiftStyleCategoryId;
  customHint?: string;
  variationIndex?: number;
  excludeTitles?: string[];
  /** Client-only scoping metadata (never sent over the network; stripped by buildPrivacySafePayload) */
  drawId?: string;
  requesterUid?: string;
}

export type GiftAdviceSource = 'gemini' | 'builtin';

export type GiftAdviceErrorCode = 'NOT_SIGNED_IN' | 'GIFT_RATE_LIMIT' | 'GIFT_IDEAS_FAILED';

export type GiftAdviceResult =
  | {
      ok: true;
      source: GiftAdviceSource;
      ideas: GiftIdea[];
      cached?: boolean;
    }
  | {
      ok: false;
      code?: GiftAdviceErrorCode;
      error: string;
    };

export interface FetchGiftIdeasDeps {
  getSignedInUid?: () => string | null;
  now?: () => number;
  fetchImpl?: typeof fetch;
}

const VALID_STYLE_CATEGORIES = new Set<GiftStyleCategoryId>(
  GIFT_STYLE_CATEGORIES.map((c) => c.id),
);

/**
 * Runtime allow-list sanitizer guaranteeing that ONLY privacy-safe gift preference fields
 * (`budget`, `receiverClue`, and optional `styleCategory`, `customHint`, `variationIndex`, `excludeTitles`)
 * can ever be serialized into an outbound API request. Never includes participant names.
 */
export function buildPrivacySafePayload(input: GiftAdviceRequest): GiftAdviceRequest {
  const payload: GiftAdviceRequest = {
    budget: String(input.budget ?? '').trim().slice(0, 80),
    receiverClue: String(input.receiverClue ?? '').trim().slice(0, 240),
  };

  if (
    input.styleCategory &&
    VALID_STYLE_CATEGORIES.has(input.styleCategory) &&
    input.styleCategory !== 'all'
  ) {
    payload.styleCategory = input.styleCategory;
  }

  const trimmedHint = String(input.customHint ?? '').trim().slice(0, 140);
  if (trimmedHint) {
    payload.customHint = trimmedHint;
  }

  if (
    typeof input.variationIndex === 'number' &&
    Number.isFinite(input.variationIndex) &&
    input.variationIndex > 0
  ) {
    payload.variationIndex = Math.floor(input.variationIndex);
  }

  if (Array.isArray(input.excludeTitles) && input.excludeTitles.length > 0) {
    payload.excludeTitles = input.excludeTitles
      .map((t) => String(t ?? '').trim().slice(0, 90))
      .filter(Boolean)
      .slice(0, 12);
  }

  return payload;
}

/**
 * Extracts numeric TL-equivalent budget tier from free-text budget strings
 * (e.g. "500 TL", "1.200₺", "300-400 TL").
 */
export function parseBudgetAmount(budget: string): number | null {
  const normalized = budget.replace(/\./g, '').replace(/,/g, '.');
  const matches = normalized.match(/\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return null;
  const nums = matches.map(Number).filter((n) => Number.isFinite(n) && n > 0);
  if (nums.length === 0) return null;
  return Math.max(...nums);
}

/**
 * Formats an estimated price range aligned with the draw's budget string.
 */
export function formatBudgetRangeEstimate(budget: string, tierRatio = 0.85): string {
  const amount = parseBudgetAmount(budget);
  if (amount === null) {
    return budget.trim() || 'Esnek Bütçe';
  }
  const low = Math.max(50, Math.round((amount * tierRatio) / 25) * 25);
  const high = Math.max(low + 25, Math.round(amount / 25) * 25);
  return `${low.toLocaleString('tr-TR')} – ${high.toLocaleString('tr-TR')} TL`;
}

interface CuratedBucket {
  id: Exclude<GiftStyleCategoryId, 'all'>;
  categoryLabel: string;
  keywords: RegExp;
  ideas: GiftIdea[];
}

const CURATED_BUCKETS: CuratedBucket[] = [
  {
    id: 'coffee-gourmet',
    categoryLabel: 'Kahve & Gurme',
    keywords:
      /kahve|filtre|espresso|latte|kupa|termos|çay|bitki|matcha|çikolata|tatlı|mutfak|yemek|gurme|baharat|kurabiye|peynir/i,
    ideas: [
      {
        title: 'Nitelikli Yöresel Filtre Kahve & Demleme Seti',
        reason:
          'Taze kavrulmuş özel çekirdekler kahve tutkunu alıcı için kış sabahlarını keyfe dönüştürür.',
        category: 'Kahve & Gurme',
        wrappingTip:
          'Kraft hediye paketinin üzerine bir tarçın çubuğu ve kahve çekirdeği kesesi bağlayarak sunabilirsin.',
        searchQuery: 'nitelikli filtre kahve tanışma seti',
      },
      {
        title: 'Çift Cidarlı Borosilikat Cam Kupa & Kış Çayı',
        reason:
          'Sıcak içecekleri uzun süre koruyan zarif tasarımıyla bütçeye uyumlu ve her gün kullanılacak bir parçadır.',
        category: 'Kahve & Gurme',
        wrappingTip:
          'Kupanın içine küçük bir paket kış çayı ve el yazısı yeni yıl notu yerleştirebilirsin.',
        searchQuery: 'çift cidarlı borosilikat cam kupa',
      },
      {
        title: 'El Yapımı Seramik Pour-Over Kahve Demleyici',
        reason:
          'Kahve demleme ritüeline şık bir dokunuş katar ve butik seramik atölyelerinden kolayca temin edilebilir.',
        category: 'Kahve & Gurme',
        wrappingTip:
          'Keten kurdele ve kurutulmuş portakal dilimiyle İskandinav tarzı bir paket hazırlayabilirsin.',
        searchQuery: 'seramik v60 pour over kahve demleyici',
      },
      {
        title: 'El Yapımı Artizan Trüf Çikolata & Gurme Bal Kutusu',
        reason:
          'Özel kakao harmanları ve doğal aromalarıyla yılbaşı sofralarına tatlı ve özenli bir sürpriz katar.',
        category: 'Kahve & Gurme',
        wrappingTip:
          'Altın yaldızlı mühürlü bir zarf içinde tatlı bir yeni yıl dileğiyle birlikte verebilirsin.',
        searchQuery: 'artizan trüf çikolata hediye kutusu',
      },
      {
        title: 'Zeytin Ağacı Peynir & Atıştırmalık Sunum Tahtası',
        reason:
          'Doğal ahşap dokusuyla mutfak ve sunum tutkunlarının misafir ağırlarken keyifle kullanacağı zarif bir parçadır.',
        category: 'Kahve & Gurme',
        wrappingTip:
          'Jüt ip ve taze biberiye dalıyla sararak doğal bir kış sunumu oluşturabilirsin.',
        searchQuery: 'zeytin ağacı ahşap sunum tahtası',
      },
      {
        title: 'Sıcak Çikolata Bombası & Baharatlı Kurabiye Kiti',
        reason:
          'Kış akşamlarında evde hazırlanması keyifli, nostaljik ve bütçe dostu bir lezzet deneyimidir.',
        category: 'Kahve & Gurme',
        wrappingTip:
          'Kavanoz kapağına kırmızı-beyaz pamuk ip bağlayıp mini bir tarif kartı ekleyebilirsin.',
        searchQuery: 'sıcak çikolata bombası hediye seti',
      },
    ],
  },
  {
    id: 'books-stationery',
    categoryLabel: 'Kitap & Kırtasiye',
    keywords:
      /kitap|roman|bilim kurgu|edebiyat|okuma|defter|kalem|ajanda|yazı|çizim|şiir|tarih|kırtasiye/i,
    ideas: [
      {
        title: 'Özel Baskı Ciltli Kitap & Pirinç Ayraç Seti',
        reason:
          'İlgi alanına uygun seçilmiş ciltli bir eser ve şık bir ayraç, uzun süre saklanacak anlamlı bir hediyedir.',
        category: 'Kitap & Kırtasiye',
        wrappingTip:
          'Kitabın ilk sayfasına kurşun kalemle küçük bir yılbaşı hatıra notu düşebilirsin.',
        searchQuery: 'özel baskı ciltli kitap pirinç ayraç',
      },
      {
        title: 'Şarjlı Sıcak Işıklı Klipsli Kitap Okuma Lambası',
        reason:
          'Gece okuma alışkanlığını göz yormadan konforlu hale getiren pratik ve bütçe dostu bir yardımcıdır.',
        category: 'Kitap & Kırtasiye',
        wrappingTip:
          'Yanına el yapımı bir kitap ayracı ekleyerek okuma paketi haline getirebilirsin.',
        searchQuery: 'şarjlı amber ışıklı kitap okuma lambası',
      },
      {
        title: 'Dikişli Keten Kapak 2027 Planlayıcı & Dolma Kalem',
        reason:
          'Yeni yıl hedeflerini, eskizlerini ve notlarını keyifle tutması için zamansız bir kırtasiye klasiğidir.',
        category: 'Kitap & Kırtasiye',
        wrappingTip:
          'Defterin arasına 2027 için ilham verici bir alıntı kartı yerleştirebilirsin.',
        searchQuery: 'keten kapak tarihsiz planlayıcı defter',
      },
      {
        title: 'Kitap Kokulu Soya Mumu & Deri Kalemlik',
        reason:
          'Okuma ve çalışma köşesine sakin, yaratıcı bir kış kütüphanesi atmosferi kazandırır.',
        category: 'Kitap & Kırtasiye',
        wrappingTip:
          'Eski kitap sayfası desenli ambalaj kağıdıyla paketleyerek temayı tamamlayabilirsin.',
        searchQuery: 'deri kalemlik ve doğal soya mumu',
      },
    ],
  },
  {
    id: 'tech-music',
    categoryLabel: 'Teknoloji & Müzik',
    keywords:
      /müzik|plak|pikap|kulaklık|konser|enstrüman|şarkı|podcast|teknoloji|bilgisayar|masaüstü|klavye|şarj/i,
    ideas: [
      {
        title: 'Klasik veya Bağımsız Sanatçı Özel Plak Baskısı',
        reason:
          'Koleksiyon değeri taşıyan şık bir plak, müzik sever alıcıyı gerçekten düşündüğünüzü hissettirir.',
        category: 'Teknoloji & Müzik',
        wrappingTip:
          'Plağın içine o albümle ilgili kısa bir yeni yıl dinleme önerisi notu ekleyebilirsin.',
        searchQuery: 'özel baskı LP plak',
      },
      {
        title: 'Masif Ahşap Masaüstü Kulaklık & Telefon Standı',
        reason:
          'Çalışma masasını düzenli tutarken müzik ve teknoloji ekipmanını zarifçe sergileyen kullanışlı bir aksesuardır.',
        category: 'Teknoloji & Müzik',
        wrappingTip:
          'Minimalist lacivert veya buz mavisi bir hediye kağıdıyla modern bir sunum yapabilirsin.',
        searchQuery: 'ahşap masaüstü kulaklık standı',
      },
      {
        title: 'Kompakt Retro Tasarımlı Bluetooth Hoparlör',
        reason:
          'Evde veya dışarıda her an kaliteli ses deneyimi sunan, dekoratif ve bütçeye uygun bir tercihtir.',
        category: 'Teknoloji & Müzik',
        wrappingTip:
          'Yılbaşı akşamı için hazırladığın bir şarkı listesinin QR kodunu hediye kartına ekleyebilirsin.',
        searchQuery: 'retro mini bluetooth hoparlör',
      },
      {
        title: 'Keçe Masa Matı & Manyetik Kablo Düzenleyici Set',
        reason:
          'Bilgisayar başında vakit geçirenler için masaya hem sıcaklık hem de pratik düzen kazandıran modern bir ikilidir.',
        category: 'Teknoloji & Müzik',
        wrappingTip:
          'Rulo halinde sarıp deri görünümlü bir bantla şık şekilde bağlayabilirsin.',
        searchQuery: 'merinos keçe masa matıデスク pad',
      },
    ],
  },
  {
    id: 'games-hobby',
    categoryLabel: 'Oyun & Hobi',
    keywords:
      /oyun|kutu oyunu|puzzle|yapboz|satranç|lego|konsol|masa oyunu|hobi|maket|boyama/i,
    ideas: [
      {
        title: 'Strateji veya Parti Kutu Oyunu',
        reason:
          'Yılbaşı gecesi arkadaşlarla hemen açılabilecek eğlenceli, sosyal ve uzun ömürlü bir hediye seçeneğidir.',
        category: 'Oyun & Hobi',
        wrappingTip:
          'Paketin üzerine “İlk rövanş benden!” yazılı esprili bir yılbaşı etiketi iliştirebilirsin.',
        searchQuery: 'strateji kutu oyunu Türkçe',
      },
      {
        title: '1000 Parça Kış Kasabası İllüstrasyon Puzzle & Puzzle Halısı',
        reason:
          'Kış akşamlarında keyifle vakit geçirilecek ve bittiğinde çerçevelenebilecek dinlendirici bir aktivitedir.',
        category: 'Oyun & Hobi',
        wrappingTip:
          'Yanına sıcak çikolata poşeti ekleyerek “Kış akşamı keyif kiti” olarak sunabilirsin.',
        searchQuery: '1000 parça kış temalı puzzle',
      },
      {
        title: 'Ahşap Seyahat Satranç & Zeka Oyunu Seti',
        reason:
          'Doğal dokusu ve kompakt boyutuyla her yolculukta eşlik edebilecek kalıcı bir klasiktir.',
        category: 'Oyun & Hobi',
        wrappingTip:
          'Kadife kese veya çam dalı detaylı kraft kutu ile klasik bir görünüm verebilirsin.',
        searchQuery: 'ahşap manyetik seyahat satranç takımı',
      },
      {
        title: 'Kendin Yap (DIY) Minyatür Kış Kulübesi Maket Kiti',
        reason:
          'El becerisi ve detaylarla uğraşmayı sevenler için LED ışıklı büyüleyici bir kitaplık dekoruna dönüşür.',
        category: 'Oyun & Hobi',
        wrappingTip:
          'Kutuyu şeffaf yıldız desenli tülle sararak içindeki ışıklı temayı vurgulayabilirsin.',
        searchQuery: 'DIY minyatür kitaplık maket ev kiti',
      },
    ],
  },
  {
    id: 'cozy',
    categoryLabel: 'Sıcak & Ev Keyfi',
    keywords:
      /mum|ev|dekor|bitki|sukulent|battaniye|örgü|koku|tütsü|spa|bakım|bere|atkı|çorap|kış/i,
    ideas: [
      {
        title: 'Sedir & Vanilya Notlu Doğal Soya Mumu Seti',
        reason:
          'İskandinav kış havasını eve taşıyan sakin kokusuyla her yaşam alanına zarifçe uyum sağlar.',
        category: 'Sıcak & Ev Keyfi',
        wrappingTip:
          'Yanına uzun kibrit kutusu ve kurutulmuş lavanta dalı ekleyerek sunumu zenginleştirebilirsin.',
        searchQuery: 'sedir vanilya doğal soya mumu',
      },
      {
        title: 'Yumuşak Dokulu İskandinav Desenli Kışlık Diz Battaniyesi',
        reason:
          'Soğuk kış akşamlarında film ve kitap keyfini ikiye katlayan sıcak ve konforlu bir hediyedir.',
        category: 'Sıcak & Ev Keyfi',
        wrappingTip:
          'Battaniyeyi rulo yapıp geniş ekose bir kurdele ve çam kozalağı ile bağlayabilirsin.',
        searchQuery: 'iskandinav koltuk şalı diz battaniyesi',
      },
      {
        title: 'Doğal Uçucu Yağlı Çam & Tarçın Oda Difüzörü',
        reason:
          'Kış ormanı ve portakal çiçeği esanslarıyla ev ortamını ferahlatan şık bir dekorasyon parçasıdır.',
        category: 'Sıcak & Ev Keyfi',
        wrappingTip:
          'Kurutulmuş portakal halkası ile süslenmiş keten kese içinde hediye edebilirsin.',
        searchQuery: 'kış kokulu çubuklu oda kokusu difüzör',
      },
      {
        title: 'Yün Karışımlı Kışlık Bere & Dokunmatik Eldiven Takımı',
        reason:
          'Soğuk havalarda hem şık görünen hem de her gün dışarı çıkarken sıcaklık veren zamansız bir kış hediyesidir.',
        category: 'Sıcak & Ev Keyfi',
        wrappingTip:
          'Kutu içine sedir ağacı kokulu kağıt sererek açılış anını özel kılabilirsin.',
        searchQuery: 'yün kışlık bere eldiven seti',
      },
    ],
  },
  {
    id: 'outdoor-travel',
    categoryLabel: 'Doğa & Seyahat',
    keywords:
      /spor|kamp|doğa|yürüyüş|bisiklet|seyahat|gezi|koşu|yoga|pilates|dağ|çadır/i,
    ideas: [
      {
        title: 'Paslanmaz Çelik Vakumlu Kamp & Seyahat Termosu',
        reason:
          'Doğa yürüyüşlerinde ve şehir içi yolculuklarda içecekleri saatlerce sıcak tutan dayanıklı bir yol arkadaşıdır.',
        category: 'Doğa & Seyahat',
        wrappingTip:
          'Termosun etrafına pusula veya dağ figürlü küçük bir bagaj etiketi takabilirsin.',
        searchQuery: 'paslanmaz çelik vakumlu kamp termosu',
      },
      {
        title: 'Katlanabilir Su Geçirmez Seyahat & Yürüyüş Çantası',
        reason:
          'Günübirlik gezilerde ve antrenmanlarda yer kaplamadan taşınabilen son derece pratik bir ekipmandır.',
        category: 'Doğa & Seyahat',
        wrappingTip:
          'Çantanın dış halkasına şık bir karabina anahtarlık takarak teslim edebilirsin.',
        searchQuery: 'katlanabilir hafif doğa yürüyüş sırt çantası',
      },
      {
        title: 'Emaye Kamp Kupası & Kafa Feneri Doğa Kiti',
        reason:
          'Kamp ateşi başında ve açık hava etkinliklerinde hem nostaljik hem de işlevsel bir deneyim sunar.',
        category: 'Doğa & Seyahat',
        wrappingTip:
          'Emaye kupanın içine feneri ve küçük bir paket filtre kahveyi yerleştirip paketleyebilirsin.',
        searchQuery: 'emaye kamp kupası ve şarjlı kafa feneri',
      },
      {
        title: 'Bavul İçi Seyahat Düzenleyici Kese & Pasaport Kılıfı',
        reason:
          'Sık seyahat edenler için yolculuk hazırlığını kolaylaştıran şık ve uzun ömürlü bir settir.',
        category: 'Doğa & Seyahat',
        wrappingTip:
          'Pasaport kılıfının içine “2027’de bol keşifli rotalar!” yazılı bir biniş kartı notu koyabilirsin.',
        searchQuery: 'seyahat bavul düzenleyici organizer set',
      },
    ],
  },
  {
    id: 'handmade-art',
    categoryLabel: 'El Yapımı & Tasarım',
    keywords:
      /seramik|sanat|tasarım|el yapımı|butik|resim|heykel|minimal|estetik|dekoratif|cam|atölye/i,
    ideas: [
      {
        title: 'El Yapımı Benekli Seramik Kupa & Tabak Takımı',
        reason:
          'Her biri tek ve özgün dokuya sahip çömlekçi işi seramikler, günlük kahve molasına sanatsal bir değer katar.',
        category: 'El Yapımı & Tasarım',
        wrappingTip:
          'Petek dokulu koruyucu kraft kağıt ve mühür mumlu zarf ile atölye ruhunu yansıtabilirsin.',
        searchQuery: 'el yapımı seramik kupa tabak seti',
      },
      {
        title: 'Beton & Ahşap Minimalist Masaüstü Sukulent Saksısı',
        reason:
          'Bakımı kolay canlı bir sukulent ile birleştiğinde çalışma masasına modern ve uzun ömürlü bir ferahlık katar.',
        category: 'El Yapımı & Tasarım',
        wrappingTip:
          'Saksının yanına mini bir bitki bakım kartı ve doğal çakıl taşları ekleyebilirsin.',
        searchQuery: 'el yapımı seramik sukulent saksı',
      },
      {
        title: 'Üfleme Cam Kış Küresi & Pirinç Mumluk',
        reason:
          'Mum ışığını kristal gibi kıran el işçiliği cam detaylarıyla yılbaşı gecesi sofrasında büyülü bir ambiyans yaratır.',
        category: 'El Yapımı & Tasarım',
        wrappingTip:
          'Lacivert kadife kurdele ve altın rengi yıldız etiketiyle zarif bir paket hazırlayabilirsin.',
        searchQuery: 'el yapımı cam mumluk tasarım',
      },
      {
        title: 'Sulu Boya Başlangıç & Eskiz Defteri Sanat Kiti',
        reason:
          'Yaratıcı hobilerle ilgilenen veya yeni yılda yeni bir sanatsal uğraş edinmek isteyenler için ilham verici bir settir.',
        category: 'El Yapımı & Tasarım',
        wrappingTip:
          'Kurdeleye gerçek bir sulu boya fırçası sıkıştırarak paketi kişiselleştirebilirsin.',
        searchQuery: 'sulu boya başlangıç seti eskiz defteri',
      },
    ],
  },
];

const UNIVERSAL_WINTER_IDEAS: GiftIdea[] = [
  {
    title: 'Çift Cidarlı Termos Kupa & Kış Çayı Seti',
    reason:
      'Günlük hayatta hemen herkesin keyifle kullanacağı sıcak, zarif ve bütçeye uyumlu bir kış ikilisidir.',
    category: 'Kahve & Gurme',
    wrappingTip:
      'Kupanın içine tarçın çubuğu ve el yazısı bir yeni yıl tebrik kartı yerleştirebilirsin.',
    searchQuery: 'çift cidarlı termos kupa kış çayı',
  },
  {
    title: 'Sedir & Vanilya Doğal Soya Kış Mumu',
    reason:
      'İskandinav kış notalarıyla ev ya da ofis masasına sakin ve huzurlu bir yılbaşı atmosferi taşır.',
    category: 'Sıcak & Ev Keyfi',
    wrappingTip:
      'Kraft kutuyu jüt ip ve küçük bir çam dalıyla bağlayarak doğal bir kış paketi yapabilirsin.',
    searchQuery: 'doğal soya mumu kış kokuları',
  },
  {
    title: 'Keten Kapak 2027 Planlayıcı & Özel Kalem',
    reason:
      'Yeni yıla düzenli ve motive başlamak için zamansız, şık ve kullanışlı bir hediyedir.',
    category: 'Kitap & Kırtasiye',
    wrappingTip:
      'İlk sayfasına 2027 yılı için güzel bir dilek yazarak hediyeyi unutulmaz kılabilirsin.',
    searchQuery: 'keten kapak planlayıcı ajanda kalem seti',
  },
  {
    title: 'El Yapımı Artizan Çikolata & Filtre Kahve Kutusu',
    reason:
      'Kişisel tercih riski taşımadan yılbaşı ruhunu yansıtan lezzetli ve özenli bir seçenektir.',
    category: 'Kahve & Gurme',
    wrappingTip:
      'Kırmızı kurdele ve kurutulmuş portakal dilimiyle klasik bir yılbaşı kutusu hazırlayabilirsin.',
    searchQuery: 'artizan çikolata ve filtre kahve hediye kutusu',
  },
];

/**
 * Smart deterministic built-in curator used gracefully when GEMINI_API_KEY
 * is not configured or when running in a static-only deployment.
 * Supports style category filtering, custom hints, and variation rotation.
 */
export function generateBuiltInGiftIdeas(
  budget: string,
  receiverClue: string,
  options?: {
    styleCategory?: GiftStyleCategoryId;
    customHint?: string;
    variationIndex?: number;
    excludeTitles?: string[];
  },
): GiftIdea[] {
  const combinedClue = [receiverClue.trim(), options?.customHint?.trim() ?? '']
    .filter(Boolean)
    .join(' ');
  const amount = parseBudgetAmount(budget);
  const budgetNote = budget.trim() ? ` (${budget.trim()} bütçesine uygun)` : '';
  const styleCategory = options?.styleCategory ?? 'all';
  const excluded = new Set((options?.excludeTitles ?? []).map((t) => t.toLowerCase()));
  const variationIndex = Math.max(0, options?.variationIndex ?? 0);

  const candidatePool: GiftIdea[] = [];

  const pushUnique = (idea: GiftIdea) => {
    if (!candidatePool.some((m) => m.title === idea.title)) {
      candidatePool.push(idea);
    }
  };

  // 1. If a specific style category is chosen, prioritize that bucket first
  if (styleCategory !== 'all') {
    const selectedBucket = CURATED_BUCKETS.find((b) => b.id === styleCategory);
    if (selectedBucket) {
      for (const idea of selectedBucket.ideas) {
        pushUnique(idea);
      }
    }
  }

  // 2. Match clues/customHint against all curated buckets
  if (combinedClue) {
    for (const bucket of CURATED_BUCKETS) {
      if (bucket.keywords.test(combinedClue)) {
        for (const idea of bucket.ideas) {
          pushUnique(idea);
        }
      }
    }
  }

  // 3. Add universal winter classics and remaining buckets so refresh/variation always has rich options
  for (const fallback of UNIVERSAL_WINTER_IDEAS) {
    pushUnique(fallback);
  }
  for (const bucket of CURATED_BUCKETS) {
    for (const idea of bucket.ideas) {
      pushUnique(idea);
    }
  }

  // Filter out excluded titles if enough candidates remain
  const nonExcluded = candidatePool.filter(
    (idea) => !excluded.has(idea.title.toLowerCase()),
  );
  const activePool = nonExcluded.length >= 4 ? nonExcluded : candidatePool;

  // Rotate by variationIndex so clicking "Yeni Fikirler Öner" cycles fresh ideas
  const offset =
    activePool.length > 4 ? (variationIndex * 2) % activePool.length : 0;
  const rotated = [
    ...activePool.slice(offset),
    ...activePool.slice(0, offset),
  ];

  const tierRatios = [0.85, 0.75, 0.9, 0.8];

  return rotated.slice(0, 4).map((idea, idx) => {
    const priceEstimate =
      idea.priceEstimate || formatBudgetRangeEstimate(budget, tierRatios[idx % tierRatios.length]);
    const isPremium = idx === 0 && amount !== null && amount >= 1200;
    const baseTitle = isPremium && !idea.title.includes('Premium')
      ? `${idea.title} (Premium Seçki)`
      : idea.title;
    const baseReason =
      idx === 0 && budgetNote
        ? `${idea.reason.replace(/\.$/, '')}${budgetNote}.`
        : idea.reason;

    return {
      title: baseTitle,
      reason: baseReason,
      category: idea.category || 'Kış Seçkisi',
      priceEstimate,
      wrappingTip:
        idea.wrappingTip ||
        'Kurutulmuş portakal dilimi ve el yazısı yeni yıl notuyla kraft pakette sunabilirsin.',
      searchQuery: idea.searchQuery || idea.title,
    };
  });
}

const memoryRateLimitBuckets = new Map<string, number[]>();
let inFlightGiftKey: string | null = null;
let inFlightGiftPromise: Promise<GiftAdviceResult> | null = null;

function buildGiftAdviceCacheKey(
  uid: string,
  drawId: string | undefined,
  safePayload: GiftAdviceRequest,
): string {
  return JSON.stringify([
    uid,
    drawId ?? '',
    safePayload.budget,
    safePayload.receiverClue,
    safePayload.styleCategory ?? 'all',
    safePayload.customHint ?? '',
    safePayload.variationIndex ?? 0,
    safePayload.excludeTitles ?? [],
  ]);
}

function readRateLimitTimestamps(uid: string, nowMs: number): number[] {
  const cutoff = nowMs - GIFT_RATE_LIMIT_WINDOW_MS;
  let timestamps = memoryRateLimitBuckets.get(uid);

  if (!timestamps && typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(`${GIFT_RATE_LIMIT_STORAGE_PREFIX}${uid}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          timestamps = parsed.filter(
            (n): n is number => typeof n === 'number' && Number.isFinite(n),
          );
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  const fresh = (timestamps ?? []).filter((ts) => ts > cutoff);
  memoryRateLimitBuckets.set(uid, fresh);
  return fresh;
}

function recordRateLimitHit(uid: string, nowMs: number): void {
  const fresh = readRateLimitTimestamps(uid, nowMs);
  const next = [...fresh, nowMs];
  memoryRateLimitBuckets.set(uid, next);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(
        `${GIFT_RATE_LIMIT_STORAGE_PREFIX}${uid}`,
        JSON.stringify(next),
      );
    } catch {
      // Ignore storage errors
    }
  }
}

export function clearGiftAdviceCache(): void {
  sessionDataCache.clearGiftAdvice();
  inFlightGiftKey = null;
  inFlightGiftPromise = null;
}

export function resetGiftRateLimitForTests(uid?: string): void {
  if (uid) {
    memoryRateLimitBuckets.delete(uid);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(`${GIFT_RATE_LIMIT_STORAGE_PREFIX}${uid}`);
      } catch {
        // Ignore
      }
    }
  } else {
    memoryRateLimitBuckets.clear();
  }
}

/**
 * Fetches 4 privacy-safe gift ideas via server-side Gemini proxy (/api/gift-ideas).
 * Enforces:
 * - Signed-in non-anonymous user guard (0 requests when signed out)
 * - In-memory session cache (cleared on sign-out / UID switch)
 * - Single in-flight request lock (prevents duplicate concurrent calls)
 * - Per-user sliding 1-hour rate limit (10 network calls/hour; cache hits are free)
 * Falls back gracefully to smart built-in Turkish curation if no API key is configured.
 */
export async function fetchGiftIdeas(
  input: GiftAdviceRequest,
  deps?: FetchGiftIdeasDeps,
): Promise<GiftAdviceResult> {
  const activeUid =
    deps?.getSignedInUid !== undefined
      ? deps.getSignedInUid()
      : sessionDataCache.getActiveUid();

  if (!activeUid) {
    return {
      ok: false,
      code: 'NOT_SIGNED_IN',
      error: 'Bu işlem için hesabınla giriş yapmalısın.',
    };
  }

  const safePayload = buildPrivacySafePayload(input);
  const cacheKey = buildGiftAdviceCacheKey(activeUid, input.drawId, safePayload);

  // 1. Return session-cached result immediately without consuming quota or network
  const cached = sessionDataCache.getGiftAdvice<Extract<GiftAdviceResult, { ok: true }>>(
    cacheKey,
  );
  if (cached) {
    return { ...cached, cached: true };
  }

  // 2. Enforce single in-flight request lock
  if (inFlightGiftPromise) {
    if (inFlightGiftKey === cacheKey) {
      return inFlightGiftPromise;
    }
    return inFlightGiftPromise;
  }

  // 3. Enforce per-user sliding 1-hour rate limit before any network request
  const nowMs = deps?.now ? deps.now() : Date.now();
  const recentHits = readRateLimitTimestamps(activeUid, nowMs);
  if (recentHits.length >= GIFT_RATE_LIMIT_MAX_PER_HOUR) {
    return {
      ok: false,
      code: 'GIFT_RATE_LIMIT',
      error: 'Saatlik hediye önerisi sınırına (10) ulaştın. Lütfen biraz sonra tekrar dene.',
    };
  }

  const fallbackOptions = {
    styleCategory: safePayload.styleCategory,
    customHint: safePayload.customHint,
    variationIndex: safePayload.variationIndex,
    excludeTitles: safePayload.excludeTitles,
  };

  recordRateLimitHit(activeUid, nowMs);
  const fetchFn = deps?.fetchImpl ?? fetch;

  const promise = (async (): Promise<GiftAdviceResult> => {
    try {
      const response = await fetchFn('/api/gift-ideas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(safePayload),
      });

      if (response.status === 404 || response.status === 405) {
        const result: Extract<GiftAdviceResult, { ok: true }> = {
          ok: true,
          source: 'builtin',
          ideas: generateBuiltInGiftIdeas(
            safePayload.budget,
            safePayload.receiverClue,
            fallbackOptions,
          ),
        };
        sessionDataCache.setGiftAdvice(cacheKey, result);
        return result;
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        const result: Extract<GiftAdviceResult, { ok: true }> = {
          ok: true,
          source: 'builtin',
          ideas: generateBuiltInGiftIdeas(
            safePayload.budget,
            safePayload.receiverClue,
            fallbackOptions,
          ),
        };
        sessionDataCache.setGiftAdvice(cacheKey, result);
        return result;
      }

      const data = (await response.json()) as {
        configured?: boolean;
        source?: GiftAdviceSource;
        ideas?: GiftIdea[];
        error?: string;
      };

      if (data.configured === false) {
        const result: Extract<GiftAdviceResult, { ok: true }> = {
          ok: true,
          source: 'builtin',
          ideas: generateBuiltInGiftIdeas(
            safePayload.budget,
            safePayload.receiverClue,
            fallbackOptions,
          ),
        };
        sessionDataCache.setGiftAdvice(cacheKey, result);
        return result;
      }

      if (!response.ok || data.error) {
        return {
          ok: false,
          code: 'GIFT_IDEAS_FAILED',
          error: data.error || 'Hediye fikirleri şu an alınamadı. Lütfen tekrar deneyin.',
        };
      }

      if (!Array.isArray(data.ideas) || data.ideas.length === 0) {
        return {
          ok: false,
          code: 'GIFT_IDEAS_FAILED',
          error: 'Öneri listesi oluşturulamadı. Lütfen tekrar deneyin.',
        };
      }

      const enriched = data.ideas.slice(0, 4).map((idea, idx) => ({
        title: idea.title,
        reason: idea.reason,
        category: idea.category || 'Özel Seçki',
        priceEstimate:
          idea.priceEstimate ||
          formatBudgetRangeEstimate(safePayload.budget, 0.8 + (idx % 2) * 0.1),
        wrappingTip:
          idea.wrappingTip ||
          'Çam dalı ve el yazısı yeni yıl kartıyla özenli bir pakette sunabilirsin.',
        searchQuery: idea.searchQuery || idea.title,
      }));

      const result: Extract<GiftAdviceResult, { ok: true }> = {
        ok: true,
        source: data.source === 'gemini' ? 'gemini' : 'builtin',
        ideas: enriched,
      };
      sessionDataCache.setGiftAdvice(cacheKey, result);
      return result;
    } catch {
      const result: Extract<GiftAdviceResult, { ok: true }> = {
        ok: true,
        source: 'builtin',
        ideas: generateBuiltInGiftIdeas(
          safePayload.budget,
          safePayload.receiverClue,
          fallbackOptions,
        ),
      };
      sessionDataCache.setGiftAdvice(cacheKey, result);
      return result;
    }
  })();

  inFlightGiftKey = cacheKey;
  inFlightGiftPromise = promise;

  try {
    return await promise;
  } finally {
    if (inFlightGiftPromise === promise) {
      inFlightGiftPromise = null;
      inFlightGiftKey = null;
    }
  }
}
