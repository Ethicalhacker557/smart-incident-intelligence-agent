import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  analyzeIncidentWithGemini,
  chatAboutIncidentWithGemini,
  mapGeminiError,
  type AnalyzeIncidentInput,
  type IncidentChatInput,
} from './server/geminiService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function createApp() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  // Health check without exposing secrets
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      timestamp: new Date().toISOString(),
    });
  });

  // Analyze raw error log + historical memory context using Gemini
  app.post('/api/incidents/analyze', async (req, res) => {
    try {
      const body = req.body as Partial<AnalyzeIncidentInput> | undefined;
      if (!body || typeof body.errorLog !== 'string' || body.errorLog.trim().length < 5) {
        res.status(400).json({
          error: 'Please provide an error log with at least 5 characters for analysis.',
        });
        return;
      }

      if (body.errorLog.length > 50000) {
        res.status(400).json({
          error: 'Error log exceeds the 50,000-character limit. Please trim the log excerpt.',
        });
        return;
      }

      const techStack =
        typeof body.techStack === 'string' && body.techStack.trim()
          ? body.techStack.trim()
          : 'General / Multi-Stack';
      const environment =
        typeof body.environment === 'string' && body.environment.trim()
          ? body.environment.trim()
          : 'Production';

      const result = await analyzeIncidentWithGemini({
        title: typeof body.title === 'string' ? body.title : '',
        errorLog: body.errorLog,
        techStack,
        environment,
        severityHint: typeof body.severityHint === 'string' ? body.severityHint : undefined,
        historicalContext: Array.isArray(body.historicalContext) ? body.historicalContext : [],
      });

      res.json({ analysis: result });
    } catch (error) {
      const mapped = mapGeminiError(error);
      console.error('[POST /api/incidents/analyze] Error:', mapped.message);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // AI Incident Chat grounded in current incident + historical incident memory
  app.post('/api/incidents/chat', async (req, res) => {
    try {
      const body = req.body as Partial<IncidentChatInput> | undefined;
      if (!body || !body.incident || typeof body.question !== 'string' || !body.question.trim()) {
        res.status(400).json({
          error: 'A valid incident payload and question are required.',
        });
        return;
      }

      const answer = await chatAboutIncidentWithGemini({
        incident: body.incident,
        fixes: Array.isArray(body.fixes) ? body.fixes : [],
        similarIncidents: Array.isArray(body.similarIncidents) ? body.similarIncidents : [],
        history: Array.isArray(body.history) ? body.history : [],
        question: body.question,
      });

      res.json({ answer });
    } catch (error) {
      const mapped = mapGeminiError(error);
      console.error('[POST /api/incidents/chat] Error:', mapped.message);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Handle oversized payloads cleanly
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({ error: 'Uploaded payload exceeds the 512KB limit.' });
      return;
    }
    next(err);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Smart Incident Intelligence Agent listening on http://0.0.0.0:${port}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
