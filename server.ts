import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

import {
  UNSAFE_PAYLOAD_ERROR,
  containsUnsafePayload,
  sanitizePlainText,
} from './src/lib/sanitize.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

interface GiftIdeaItem {
  title: string;
  reason: string;
  category?: string;
  priceEstimate?: string;
  wrappingTip?: string;
  searchQuery?: string;
}

const STYLE_CATEGORY_LABELS: Record<string, string> = {
  cozy: 'Sıcak & Ev Keyfi (mum, battaniye, kış dekorasyonu, konfor)',
  'coffee-gourmet': 'Kahve & Gurme (nitelikli kahve, bitki çayı, artizan çikolata, kupa)',
  'books-stationery': 'Kitap & Kırtasiye (kitap, planlayıcı defter, kalem, okuma aksesuarı)',
  'tech-music': 'Teknoloji & Müzik (plak, hoparlör, masaüstü teknoloji aksesuarları)',
  'games-hobby': 'Oyun & Hobi (kutu oyunları, puzzle, yaratıcı hobi kitleri)',
  'outdoor-travel': 'Doğa & Seyahat (termos, kamp, doğa yürüyüşü, seyahat ekipmanı)',
  'handmade-art': 'El Yapımı & Tasarım (seramik, butik tasarım objeler, sanat kitleri)',
};

function sanitizeField(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return sanitizePlainText(value, maxLen, false);
}

function getConfiguredApiKey(): string | null {
  const raw = process.env.GEMINI_API_KEY?.trim();
  if (!raw || raw === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return raw;
}

function parseIdeasJson(rawText: string): GiftIdeaItem[] {
  const parsed: unknown = JSON.parse(rawText);
  const rawList = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { ideas?: unknown }).ideas)
      ? (parsed as { ideas: unknown[] }).ideas
      : [];

  const valid: GiftIdeaItem[] = [];
  for (const entry of rawList) {
    if (typeof entry !== 'object' || entry === null) continue;
    const rec = entry as Record<string, unknown>;
    const title = sanitizeField(rec.title, 90);
    const reason = sanitizeField(rec.reason, 220);
    const category = sanitizeField(rec.category, 50);
    const priceEstimate = sanitizeField(rec.priceEstimate, 50);
    const wrappingTip = sanitizeField(rec.wrappingTip, 180);
    const searchQuery = sanitizeField(rec.searchQuery, 90);
    if (title && reason) {
      valid.push({
        title,
        reason,
        ...(category ? { category } : {}),
        ...(priceEstimate ? { priceEstimate } : {}),
        ...(wrappingTip ? { wrappingTip } : {}),
        ...(searchQuery ? { searchQuery } : {}),
      });
    }
    if (valid.length === 4) break;
  }
  return valid;
}

// ---------------------------------------------------------------------------
// /api/gift-ideas kötüye kullanım koruması
// Gemini çağrıları ücretli/kotalı olduğu için uç nokta hem IP başına hem de
// toplamda sınırlandırılır. Sayaçlar bellektedir (tek sunucu örneği için).
// Sınırlar ortam değişkenleriyle ayarlanabilir.
// ---------------------------------------------------------------------------
const GIFT_IP_WINDOW_MS = 10 * 60 * 1000;
const GIFT_MAX_PER_IP = Number(process.env.GIFT_IDEAS_MAX_PER_IP) || 10;
const GIFT_GLOBAL_WINDOW_MS = 60 * 60 * 1000;
const GIFT_MAX_GLOBAL = Number(process.env.GIFT_IDEAS_MAX_PER_HOUR) || 300;
const giftHitsByIp = new Map<string, number[]>();
let giftGlobalHits: number[] = [];

type GiftRateResult = 'ok' | 'ip' | 'global';

function takeGiftIdeasSlot(ip: string, now: number): GiftRateResult {
  giftGlobalHits = giftGlobalHits.filter((t) => now - t < GIFT_GLOBAL_WINDOW_MS);
  const ipHits = (giftHitsByIp.get(ip) ?? []).filter((t) => now - t < GIFT_IP_WINDOW_MS);
  if (ipHits.length >= GIFT_MAX_PER_IP) {
    giftHitsByIp.set(ip, ipHits);
    return 'ip';
  }
  if (giftGlobalHits.length >= GIFT_MAX_GLOBAL) {
    return 'global';
  }
  ipHits.push(now);
  giftHitsByIp.set(ip, ipHits);
  giftGlobalHits.push(now);

  // Bellek büyümesini önlemek için süresi dolmuş IP kayıtlarını ara ara temizle
  if (giftHitsByIp.size > 5000) {
    for (const [key, hits] of giftHitsByIp) {
      if (hits.every((t) => now - t >= GIFT_IP_WINDOW_MS)) giftHitsByIp.delete(key);
    }
  }
  return 'ok';
}

// Başka sitelerden tarayıcı üzerinden yapılan istekleri reddeder.
function isCrossSiteRequest(req: Request): boolean {
  const fetchSite = req.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return true;
  }
  const origin = req.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host !== req.get('host');
  } catch {
    return true;
  }
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Cloud Run gibi bir vekil sunucunun arkasında gerçek istemci IP'sini almak için
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 1));

  if (IS_PRODUCTION) {
    app.use((_req: Request, res: Response, next: NextFunction) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
      res.setHeader('Strict-Transport-Security', 'max-age=15552000');
      next();
    });
  }

  app.use(express.json({ limit: '8kb' }));

  // Privacy-first AI Gift Advisor proxy — strictly strips all participant names
  app.post('/api/gift-ideas', async (req: Request, res: Response) => {
    if (isCrossSiteRequest(req)) {
      res.status(403).json({ configured: true, error: 'Bu isteğe izin verilmiyor.' });
      return;
    }
    const rate = takeGiftIdeasSlot(req.ip || 'unknown', Date.now());
    if (rate !== 'ok') {
      res.setHeader('Retry-After', rate === 'ip' ? '600' : '3600');
      res.status(429).json({
        configured: true,
        error:
          rate === 'ip'
            ? 'Kısa sürede çok fazla öneri istedin. Lütfen birkaç dakika sonra tekrar dene.'
            : 'Hediye önerileri şu an çok yoğun. Lütfen biraz sonra tekrar dene.',
      });
      return;
    }

    const body = typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const rawValues = [body.budget, body.receiverClue, body.styleCategory, body.customHint];
    if (rawValues.some((v) => typeof v === 'string' && containsUnsafePayload(v))) {
      res.status(400).json({ configured: true, error: UNSAFE_PAYLOAD_ERROR });
      return;
    }

    const budget = sanitizeField(body.budget, 80) || 'Belirtilmedi';
    const receiverClue = sanitizeField(body.receiverClue, 240);
    const styleCategoryKey = sanitizeField(body.styleCategory, 40);
    const styleCategoryDesc = STYLE_CATEGORY_LABELS[styleCategoryKey] || '';
    const customHint = sanitizeField(body.customHint, 140);
    const excludeTitles = Array.isArray(body.excludeTitles)
      ? body.excludeTitles
          .map((item) => sanitizeField(item, 90))
          .filter(Boolean)
          .slice(0, 12)
      : [];

    const apiKey = getConfiguredApiKey();
    if (!apiKey) {
      res.status(200).json({ configured: false });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const clueLine = receiverClue
        ? `Alıcının hediye ipucu / ilgi alanları: "${receiverClue}"`
        : 'Hediye ipucu belirtilmemiş; herkesin sevebileceği zarif ve zamansız kış/yılbaşı hediyeleri seç.';

      const styleLine = styleCategoryDesc
        ? `Tercih edilen hediye kategorisi / tarzı: "${styleCategoryDesc}"`
        : '';

      const customHintLine = customHint
        ? `Hediye alacak kişinin eklediği ekstra not / tarz: "${customHint}"`
        : '';

      const excludeLine =
        excludeTitles.length > 0
          ? `Daha önce önerilen şu başlıkları tekrarlama, tamamen farklı 4 yeni fikir öner: ${excludeTitles.join(', ')}`
          : '';

      const prompt = [
        'Bir yılbaşı çekilişi için tam 4 adet yaratıcı, özenli ve Türkiye’de kolayca bulunabilecek hediye fikri öner.',
        `Bütçe: "${budget}"`,
        clueLine,
        styleLine,
        customHintLine,
        excludeLine,
        'Kurallar:',
        '- Her öneri bütçeye gerçekçi şekilde uysun ve priceEstimate alanında yaklaşık TL aralığı belirtilsin.',
        '- Kesinlikle hiçbir kişi ismi kullanma.',
        '- Başlık kısa ve net olsun (3-7 kelime).',
        '- Gerekçe yalnızca 1 sıcak ve açıklayıcı Türkçe cümle olsun.',
        '- wrappingTip alanında hediyeyi yılbaşı ruhuna uygun paketleme veya sunum için 1 kısa yaratıcı öneri ver.',
        '- searchQuery alanında Türkiye’deki alışveriş sitelerinde aratmak için 3-5 kelimelik net arama terimi ver.',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Sen zarif, yaratıcı ve bütçe bilincine sahip bir Türkçe yılbaşı hediye danışmanısın. Yalnızca bütçe, kategori tercihi ve ilgi alanı ipucuna göre Türkiye’de kolayca temin edilebilecek 4 farklı hediye fikri üretirsin.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              ideas: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: {
                      type: Type.STRING,
                      description: 'Kısa, net Türkçe hediye başlığı.',
                    },
                    reason: {
                      type: Type.STRING,
                      description: 'Hediyenin bütçe ve ipucuyla uyumunu anlatan tek cümlelik gerekçe.',
                    },
                    category: {
                      type: Type.STRING,
                      description: 'Hediyenin kısa kategori etiketi (örn. Kahve & Gurme, Kitap & Kırtasiye).',
                    },
                    priceEstimate: {
                      type: Type.STRING,
                      description: 'Bütçeye uygun tahmini fiyat aralığı (örn. 400 – 500 TL).',
                    },
                    wrappingTip: {
                      type: Type.STRING,
                      description: 'Kısa ve zarif yılbaşı paketleme veya sunum önerisi.',
                    },
                    searchQuery: {
                      type: Type.STRING,
                      description: 'E-ticaret sitelerinde aratmak için kısa Türkçe anahtar kelime.',
                    },
                  },
                  required: ['title', 'reason', 'category', 'priceEstimate', 'wrappingTip', 'searchQuery'],
                },
              },
            },
            required: ['ideas'],
          },
        },
      });

      const jsonText = (response.text ?? '{}').trim();
      const ideas = parseIdeasJson(jsonText);

      if (ideas.length === 0) {
        res.status(502).json({
          configured: true,
          error: 'Yapay zeka yanıtı beklenen biçimde dönmedi. Lütfen tekrar deneyin.',
        });
        return;
      }

      res.status(200).json({
        configured: true,
        source: 'gemini',
        ideas,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : '';
      const isQuota = /RESOURCE_EXHAUSTED|429/i.test(message);
      const isAuth = /API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(message);

      if (isAuth) {
        res.status(403).json({
          configured: true,
          error: 'Gemini API anahtarı doğrulanamadı. Lütfen API anahtarı ayarlarınızı kontrol edin.',
        });
        return;
      }

      if (isQuota) {
        res.status(429).json({
          configured: true,
          error: 'Yapay zeka istek kotasına ulaşıldı. Lütfen kısa bir süre sonra tekrar deneyin.',
        });
        return;
      }

      res.status(502).json({
        configured: true,
        error: 'Hediye fikirleri şu an alınamadı. Lütfen birkaç saniye sonra tekrar deneyin.',
      });
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const hmrEnabled = process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrEnabled,
        watch: hmrEnabled ? {} : null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err: unknown) => {
  console.error('Sunucu başlatılamadı:', err instanceof Error ? err.message : err);
  process.exit(1);
});
