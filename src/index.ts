import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { config, resolveActiveLlmProvider } from './config.js';
import { getDb } from './db/index.js';
import { ensureSeeded } from './db/seed.js';
import { createMcpExpressHandler } from './mcp/server.js';
import { createApiRouter } from './routes/api.js';
import { startOrderSimulator, stopOrderSimulator } from './services/simulator.js';

export function createApp(dbPathOverride?: string) {
  const db = getDb(dbPathOverride);
  ensureSeeded(db);

  const app = express();
  app.set('trust proxy', 1);
  app.use(
    cors({
      origin: config.corsOrigins === '*' ? true : config.corsOrigins.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({
        error: true,
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
      });
      return;
    }
    next(err);
  });

  // Remote Streamable HTTP MCP endpoint at /mcp (per-user Bearer token auth)
  app.all('/mcp', createMcpExpressHandler(db));

  // REST + SSE API
  app.use('/api', createApiRouter(db));
  app.use('/api/*', (_req, res) => {
    res.status(404).json({
      error: true,
      code: 'NOT_FOUND',
      message: 'API endpoint not found.',
    });
  });

  // Serve built Genie web app in production
  const webDist = path.resolve(process.cwd(), 'dist/web');
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/mcp')) {
        next();
        return;
      }
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }

  return { app, db };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isMain) {
  const { app, db } = createApp();
  startOrderSimulator(db);
  const llm = resolveActiveLlmProvider();

  const server = app.listen(config.port, config.host, () => {
    console.log(
      `[twiggy] Server listening on http://${config.host}:${config.port} (MCP: /mcp, Eval token: /api/eval/token, Agent: ${llm.provider}/${llm.model})`
    );
  });

  const shutdown = () => {
    stopOrderSimulator();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
