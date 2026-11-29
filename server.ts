import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI, Type } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface PromptVariation {
  title: string;
  styleTag: string;
  preservedConstraints: string;
  prompt: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/prompt-variations', async (req, res) => {
    try {
      const { promptText, title, category, aspectRatio, model } = req.body ?? {};

      if (typeof promptText !== 'string' || !promptText.trim()) {
        res.status(400).json({ error: 'A valid promptText is required.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'Gemini API key is not configured on the server. Please configure GEMINI_API_KEY in Secrets.',
        });
        return;
      }

      const trimmedPrompt = promptText.trim().slice(0, 8000);
      const safeTitle = typeof title === 'string' ? title.trim().slice(0, 200) : 'Untitled Prompt';
      const safeCategory = typeof category === 'string' ? category.trim().slice(0, 100) : 'Portrait';
      const safeAspectRatio = typeof aspectRatio === 'string' ? aspectRatio.trim().slice(0, 40) : '3:4';
      const safeModel = typeof model === 'string' ? model.trim().slice(0, 100) : 'ChatGPT / Gemini';

      const userMessage = `Original Prompt Title: ${safeTitle}
Category: ${safeCategory}
Target Aspect Ratio: ${safeAspectRatio}
Target AI Generators: ${safeModel}

Original Prompt:
"""
${trimmedPrompt}
"""

Generate exactly 3 creative variations of this prompt. Each variation must explore a meaningfully different visual direction (e.g., lighting, environment mood, time of day, outfit palette, or cinematic camera framing) while strictly preserving ALL core constraints of the original prompt—especially face identity & natural facial hair preservation rules, aspect ratio/orientation, subject count/relationship, and negative constraints (no watermarks, no distortion, no unwanted alterations).`;

      const callGeminiWithRetry = async () => {
        const maxAttempts = 3;
        let lastError: unknown;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            return await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: userMessage,
              config: {
                systemInstruction:
                  'You are an expert AI image-generation prompt engineer. Always return valid JSON matching the schema with exactly 3 creative, distinct, production-ready prompt variations that preserve every core subject, identity, facial hair, aspect ratio, and safety/quality constraint from the source prompt.',
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    variations: {
                      type: Type.ARRAY,
                      description: 'Exactly 3 creative variations of the prompt.',
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          title: {
                            type: Type.STRING,
                            description: 'Short catchy name for this variation (4-8 words).',
                          },
                          styleTag: {
                            type: Type.STRING,
                            description: '2-4 word style badge label (e.g. Neon Night Mood).',
                          },
                          preservedConstraints: {
                            type: Type.STRING,
                            description: 'Brief 1-sentence note explaining which core constraints are maintained.',
                          },
                          prompt: {
                            type: Type.STRING,
                            description: 'Complete ready-to-copy AI image prompt preserving all core constraints.',
                          },
                        },
                        required: ['title', 'styleTag', 'preservedConstraints', 'prompt'],
                      },
                    },
                  },
                  required: ['variations'],
                },
              },
            });
          } catch (err) {
            lastError = err;
            const errStr = err instanceof Error ? err.message : String(err);
            const isTransient = errStr.includes('503') || errStr.includes('UNAVAILABLE');
            if (!isTransient || attempt === maxAttempts) {
              throw err;
            }
            await new Promise((resolve) => setTimeout(resolve, attempt * 800));
          }
        }
        throw lastError;
      };

      const response = await callGeminiWithRetry();

      const rawText = (response?.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawText) as { variations?: PromptVariation[] };
      const variations = Array.isArray(parsed.variations)
        ? parsed.variations
            .filter(
              (v) =>
                v &&
                typeof v.title === 'string' &&
                typeof v.styleTag === 'string' &&
                typeof v.preservedConstraints === 'string' &&
                typeof v.prompt === 'string' &&
                v.prompt.trim().length > 0
            )
            .slice(0, 3)
        : [];

      if (variations.length === 0) {
        res.status(502).json({ error: 'Could not parse prompt variations from Gemini response.' });
        return;
      }

      res.json({ variations });
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : 'Failed to generate prompt variations.';
      let cleanMessage = rawMessage;
      try {
        const parsedErr = JSON.parse(rawMessage);
        if (parsedErr?.error?.message) {
          cleanMessage = parsedErr.error.message;
        }
      } catch {
        // Keep rawMessage when not JSON
      }
      console.error('[Gemini API Error /api/prompt-variations]:', error);
      const statusCode =
        rawMessage.includes('403') || rawMessage.includes('PERMISSION_DENIED')
          ? 403
          : rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')
          ? 429
          : rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')
          ? 503
          : 500;
      res.status(statusCode).json({ error: cleanMessage });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      const candidateHtml = path.join(distDir, req.path, 'index.html');
      if (fs.existsSync(candidateHtml)) {
        res.sendFile(candidateHtml);
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
