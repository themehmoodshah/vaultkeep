import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function addDaysISO(dateStr: string, days: number): string {
  const base = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + days);
    return fallback.toISOString().slice(0, 10);
  }
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}

function addMonthsISO(dateStr: string, months: number): string {
  const base = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setMonth(fallback.getMonth() + months);
    return fallback.toISOString().slice(0, 10);
  }
  base.setMonth(base.getMonth() + months);
  return base.toISOString().slice(0, 10);
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/scan-receipt', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Please check Settings > Secrets.',
      });
      return;
    }

    const {
      imageBase64,
      mimeType,
      defaultWarrantyMonths = 12,
      defaultReturnDays = 30,
    } = req.body ?? {};

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Receipt image data is required.' });
      return;
    }

    const safeMime = typeof mimeType === 'string' && mimeType.startsWith('image/')
      ? mimeType
      : 'image/jpeg';

    const cleanBase64 = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;

    const todayISO = new Date().toISOString().slice(0, 10);

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `Analyse this receipt or invoice image and extract structured purchase details for a personal finance and warranty vault.
Today's date is ${todayISO}.
If the receipt explicitly mentions a warranty period (e.g., "2-Year Guarantee" or "24 Month Warranty"), extract warrantyMonths; otherwise use ${defaultWarrantyMonths}.
If the receipt explicitly mentions a return policy window (e.g., "Valid for 35 days" or "30 Days"), extract returnDays; otherwise use ${defaultReturnDays}.
Pick the best itemType: "warranty" for electronics, appliances, or durable goods; "return" if a short return deadline is the main concern or clothing/retail; "subscription" if it is a recurring SaaS/media/gym invoice.
Return clean values with purchaseDate in YYYY-MM-DD format.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: safeMime,
                data: cleanBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              merchantName: {
                type: Type.STRING,
                description: 'Retailer or merchant name, e.g. John Lewis & Partners',
              },
              itemName: {
                type: Type.STRING,
                description: 'Primary purchased item or service title',
              },
              totalAmount: {
                type: Type.NUMBER,
                description: 'Total numeric amount paid',
              },
              currency: {
                type: Type.STRING,
                description: '3-letter currency code such as GBP, USD, EUR, CAD, AUD',
              },
              purchaseDate: {
                type: Type.STRING,
                description: 'Purchase date formatted as YYYY-MM-DD',
              },
              category: {
                type: Type.STRING,
                description:
                  'One of: Electronics, Home & Appliances, Entertainment, Productivity, Fitness & Health, Cloud & Storage, Retail & Fashion, Other',
              },
              itemType: {
                type: Type.STRING,
                description: 'One of: warranty, return, subscription',
              },
              serialNumber: {
                type: Type.STRING,
                description: 'Serial number, auth code, or receipt reference if visible, else empty string',
              },
              warrantyMonths: {
                type: Type.INTEGER,
                description: 'Warranty coverage length in months',
              },
              returnDays: {
                type: Type.INTEGER,
                description: 'Return window length in days',
              },
              confidenceNote: {
                type: Type.STRING,
                description: 'Brief summary of what was detected on the receipt',
              },
            },
            required: [
              'merchantName',
              'itemName',
              'totalAmount',
              'purchaseDate',
              'category',
              'itemType',
              'warrantyMonths',
              'returnDays',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty response from receipt scanner.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const purchaseDate =
        typeof parsed.purchaseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.purchaseDate)
          ? parsed.purchaseDate
          : todayISO;
      const warrantyMonths =
        typeof parsed.warrantyMonths === 'number' && parsed.warrantyMonths > 0
          ? Math.round(parsed.warrantyMonths)
          : Number(defaultWarrantyMonths) || 12;
      const returnDays =
        typeof parsed.returnDays === 'number' && parsed.returnDays > 0
          ? Math.round(parsed.returnDays)
          : Number(defaultReturnDays) || 30;

      res.json({
        merchantName: String(parsed.merchantName || 'Unknown Merchant'),
        itemName: String(parsed.itemName || 'Purchased Item'),
        totalAmount: Number(parsed.totalAmount) || 0,
        currency: String(parsed.currency || 'GBP').toUpperCase(),
        purchaseDate,
        category: String(parsed.category || 'Electronics'),
        itemType:
          parsed.itemType === 'subscription' ||
          parsed.itemType === 'return' ||
          parsed.itemType === 'warranty'
            ? parsed.itemType
            : 'warranty',
        serialNumber: String(parsed.serialNumber || ''),
        warrantyMonths,
        returnDays,
        suggestedReturnDeadline: addDaysISO(purchaseDate, returnDays),
        suggestedWarrantyExpiry: addMonthsISO(purchaseDate, warrantyMonths),
        confidenceNote: String(parsed.confidenceNote || 'Receipt fields extracted via Gemini.'),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to scan receipt.';
      console.error('Receipt scan error:', err);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        ...(process.env.DISABLE_HMR === 'true' ? { hmr: false } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`VaultKeep server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
