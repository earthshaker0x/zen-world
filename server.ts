import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Modality, ThinkingLevel, Type } from '@google/genai';
import { WebSocketServer } from 'ws';
import { createServer as createViteServer } from 'vite';
import { AuthRequest, requireAuth } from './src/middleware/auth.ts';
import {
  createLanternWish,
  getSanctuaryState,
  updatePractitionerProgress,
} from './src/db/sanctuary.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ZEN_MASTER_SYSTEM_INSTRUCTION = `你是「栖云禅院」的住持栖云禅师。你通晓中国禅宗公案、二十四节气、古刹建筑山水园林以及现代正念心理学。
你的语言风格温润、克制、富有诗意而不玄虚，常以山风、青苔、茶烟、四季流转比喻心境，帮助压力沉重的现代年轻人安顿情绪、看清执念。
回答控制在 120 至 260 字之间，分段落清晰呈现。若启用了联网检索，请结合真实可靠的现实世界古刹、文化与科学资料作答。`;

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/live' });

  app.use(express.json({ limit: '15mb' }));

  // ---- Protected Cloud SQL Sanctuary Persistence Routes ----
  app.get('/api/sanctuary/state', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@zen.local`;
      const state = await getSanctuaryState(uid, email);
      res.json(state);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Database error';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sanctuary/progress', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@zen.local`;
      const {
        dharmaName,
        woodfishTotal,
        meditatedSeconds,
        preferredSeason,
        logEntry,
      } = req.body ?? {};
      const result = await updatePractitionerProgress({
        uid,
        email,
        dharmaName,
        woodfishTotal,
        meditatedSeconds,
        preferredSeason,
        logEntry,
      });
      res.json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Database error';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sanctuary/lantern', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@zen.local`;
      const { dharmaName, wishText, season, posX, posZ } = req.body ?? {};
      if (!wishText || typeof wishText !== 'string' || !wishText.trim()) {
        return res.status(400).json({ error: '请填写莲灯寄语' });
      }
      const row = await createLanternWish({
        uid,
        email,
        dharmaName: String(dharmaName || '栖云行者'),
        wishText: wishText.trim(),
        season: String(season || 'autumn'),
        posX: typeof posX === 'number' ? posX : 16,
        posZ: typeof posZ === 'number' ? posZ : 14,
      });
      res.json({ lantern: row });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Database error';
      res.status(500).json({ error: message });
    }
  });

  // ---- Gemini Helper with Retry & Timeout ----
  async function generateWithTimeoutAndRetry(
    params: Parameters<typeof ai.models.generateContent>[0],
    timeoutMs = 28000,
    maxRetries = 1
  ) {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await Promise.race([
          ai.models.generateContent(params),
          new Promise<never>((_, reject) =>
            setTimeout(
              () => reject(new Error('禅院灵感连接超时，请稍后再试')),
              timeoutMs
            )
          ),
        ]);
      } catch (err: unknown) {
        lastError = err;
        const status = (err as { status?: number })?.status;
        const isClientFatal = status === 400 || status === 401 || status === 403 || status === 404 || status === 429;
        if (isClientFatal || attempt >= maxRetries) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
    throw lastError;
  }

  // ---- Gemini Multi-Turn Chat & Search Grounding (Free-tier models) ----
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const { message, history = [], useSearch = false, fastMode = false, contextSummary = '' } =
        req.body ?? {};
      if (!message || typeof message !== 'string') {
        return res.status(400).json({ error: 'Missing chat message' });
      }

      const primaryModel = useSearch ? 'gemini-4-hydrogen' : 'gemini-3.1-flash-lite';
      const systemText = contextSummary
        ? `${ZEN_MASTER_SYSTEM_INSTRUCTION}\n\n当前来访客僧的实时庭院境况：${contextSummary}`
        : ZEN_MASTER_SYSTEM_INSTRUCTION;

      const contents = [
        ...history
          .filter(
            (m: { role?: string; text?: string }) =>
              (m.role === 'user' || m.role === 'model') && typeof m.text === 'string'
          )
          .slice(-14)
          .map((m: { role: string; text: string }) => ({
            role: m.role,
            parts: [{ text: m.text }],
          })),
        { role: 'user', parts: [{ text: message }] },
      ];

      let modelUsed = primaryModel;
      let response;
      try {
        response = await generateWithTimeoutAndRetry(
          {
            model: primaryModel,
            contents,
            config: {
              thinkingConfig: {
                thinkingLevel:
                  primaryModel === 'gemini-3.1-flash-lite'
                    ? ThinkingLevel.MINIMAL
                    : ThinkingLevel.LOW,
              },
              systemInstruction: systemText,
              ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
            },
          },
          useSearch ? 18000 : 28000,
          useSearch ? 0 : 1
        );
      } catch (primaryErr: unknown) {
        const status = (primaryErr as { status?: number })?.status;
        const isClientFatal = status === 400 || status === 401 || status === 403;
        if (isClientFatal || primaryModel === 'gemini-3.1-flash-lite') {
          throw primaryErr;
        }
        modelUsed = 'gemini-3.1-flash-lite';
        response = await generateWithTimeoutAndRetry(
          {
            model: 'gemini-3.1-flash-lite',
            contents,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              systemInstruction: systemText,
              ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
            },
          },
          22000,
          0
        );
      }

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const groundingSources = chunks
        .filter((c) => c.web?.uri)
        .map((c) => ({
          title: c.web?.title || c.web?.uri || '参考资料',
          uri: c.web!.uri!,
        }));

      res.json({
        reply: response.text ?? '山风微起，老僧正在沉思。',
        groundingSources,
        modelUsed,
      });
    } catch (error: unknown) {
      console.error('Gemini chat error:', error);
      const status = (error as { status?: number })?.status;
      const message = error instanceof Error ? error.message : 'Gemini chat failed';
      res.status(status && status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  // ---- Gemini NPC Contextual Consultation ("请教" Zen Maxim & Temple Guidance) ----
  app.post('/api/ai/npc-consult', async (req, res) => {
    try {
      const {
        npcName = '山中行者',
        npcTitle = '云游行者',
        npcBehavior = 'stroll',
        templeName = '栖云古刹',
        templeSubtitle = '',
        templeDescription = '',
        seasonLabel = '秋枫',
        solarTerm = '霜降',
        weatherLabel = '晴朗',
        shichen = '酉时',
        clockStr = '16:30',
        playerName = '栖云行者',
        question = '',
      } = req.body ?? {};

      const systemInstruction = `你正在扮演中国深山古刹「${templeName}」里的一位修行者「${npcName}」（身份：${npcTitle}，当前状态：${npcBehavior === 'meditate' ? '蒲团静坐中' : npcBehavior === 'contemplate' ? '池畔远眺沉思' : '庭院漫步巡游'}）。
请严格结合访客当下所处的真实环境参数，给出一段既贴合你身份口吻、又切合眼前风物的应景禅意箴言，以及一条亲切具体的本寺导游/修行指引。
寺院背景：${templeName}（${templeSubtitle}）—— ${templeDescription}
院内可推荐前往体验的景致与法器包括：大雄宝殿木鱼（敲木鱼）、大殿蒲团（去静坐）、枯山水沙庭（理沙庭）、放生荷塘（放莲灯）、古刹铜钟（鸣古钟）、观云颂钵（叩颂钵），以及东侧高台的本寺地标（古塔/茶亭/石塔林）。
要求：语气自然温润、有画面感，不堆砌生僻术语；maxim 控制在 24 至 65 字，guidance 控制在 18 至 45 字。`;

      const userPrompt = question
        ? `来访行者「${playerName}」向你合十请教：「${String(question).slice(0, 80)}」。此时正是${seasonLabel}${solarTerm}、${shichen}（${clockStr}）、天象${weatherLabel}。请回应一句应景禅意箴言与本寺导游指引。`
        : `来访行者「${playerName}」在庭院中与你相遇并合十请教。此时正是${templeName}的${seasonLabel}${solarTerm}、${shichen}（${clockStr}）、天象${weatherLabel}。请赠一句应景禅意箴言，并推荐一处此刻最宜前往的本寺景致或修行方式。`;

      const response = await generateWithTimeoutAndRetry(
        {
          model: 'gemini-3.1-flash-lite',
          contents: userPrompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                maxim: {
                  type: Type.STRING,
                  description: '应景的禅意箴言（24至65字中文）',
                },
                guidance: {
                  type: Type.STRING,
                  description: '结合当前禅院、季节与时辰的导游或修行指引（18至45字中文）',
                },
                suggestedAction: {
                  type: Type.STRING,
                  enum: ['woodfish', 'meditate', 'garden', 'lantern', 'bell', 'bowl'],
                  description: '最契合当前指引的院内互动项',
                },
              },
              required: ['maxim', 'guidance', 'suggestedAction'],
            },
          },
        },
        28000,
        1
      );

      const rawText = (response.text ?? '{}')
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      let parsed: {
        maxim?: string;
        guidance?: string;
        suggestedAction?: string;
      } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = {
          maxim: rawText && !rawText.startsWith('{') ? rawText.slice(0, 80) : undefined,
        };
      }

      const validActions = new Set(['woodfish', 'meditate', 'garden', 'lantern', 'bell', 'bowl']);
      const suggestedAction =
        parsed.suggestedAction && validActions.has(parsed.suggestedAction)
          ? parsed.suggestedAction
          : 'meditate';

      res.json({
        maxim: parsed.maxim || '山风过耳不停留，此刻清凉即是归处。',
        guidance: parsed.guidance || `不妨趁着${shichen}${weatherLabel}天色，去庭院蒲团静坐片刻。`,
        suggestedAction,
      });
    } catch (error: unknown) {
      console.error('Gemini NPC consult error:', error);
      const status = (error as { status?: number })?.status;
      const message = error instanceof Error ? error.message : '请教未能连通禅师灵感';
      res.status(status && status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  // ---- Gemini Audio Transcription (gemini-3.5-transcribe) ----
  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType = 'audio/webm' } = req.body ?? {};
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        return res.status(400).json({ error: 'Missing audio data' });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text: '请准确转写这段语音内容，保留自然标点。若为中文请输出简体中文。仅返回转写文本本身。',
            },
          ],
        },
      });

      res.json({ transcript: (response.text ?? '').trim() });
    } catch (error: unknown) {
      console.error('Gemini transcribe error:', error);
      const message = error instanceof Error ? error.message : 'Transcription failed';
      res.status(500).json({ error: message });
    }
  });

  // ---- Gemini Live API WebSocket Bridge (gemini-3.8-live) ----
  wss.on('connection', async (clientWs) => {
    let liveSession: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
    try {
      liveSession = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction:
            '你是栖云禅院的住持栖云禅师。请用平和、从容、简练且有温度的中文与来访者进行实时语音茶谈与呼吸正念引导，每次回应控制在两三句话内，给予安定的陪伴感。',
        },
        callbacks: {
          onopen: () => {
            if (clientWs.readyState === clientWs.OPEN) {
              clientWs.send(JSON.stringify({ ready: true }));
            }
          },
          onmessage: (message) => {
            if (clientWs.readyState !== clientWs.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ inputTranscript: content.inputTranscription.text })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ outputTranscript: content.outputTranscription.text })
              );
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
          },
          onerror: (err) => {
            console.error('Gemini Live error:', err);
            if (clientWs.readyState === clientWs.OPEN) {
              clientWs.send(JSON.stringify({ error: '实时语音连接中断' }));
            }
          },
        },
      });
    } catch (error: unknown) {
      console.error('Failed to connect Gemini Live API:', error);
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(
          JSON.stringify({
            error: error instanceof Error ? error.message : '无法开启实时语音',
          })
        );
      }
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.audio && liveSession) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.text && liveSession) {
          liveSession.sendRealtimeInput({ text: msg.text });
        }
      } catch {
        // ignore malformed frames
      }
    });

    clientWs.on('close', () => {
      try {
        liveSession?.close();
      } catch {
        // ignore
      }
    });
  });

  // ---- Vite Dev Middleware / Production Static Serve ----
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Pinewind Zen Temple server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
