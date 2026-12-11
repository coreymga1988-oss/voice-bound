import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { initDatabase } from './server/db.ts';
import {
  attachSession,
  enforceCsrfHeader,
  registerAuthRoutes,
  requireVerifiedSession,
} from './server/auth.ts';
import { registerDbRoutes } from './server/dbApi.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const UPLOAD_DIR = '/tmp/pressplay-uploads';
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MIME_TO_EXT: Record<string, string> = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/ogg': '.ogg',
  'audio/mp4': '.m4a',
  'audio/aac': '.aac',
  'audio/webm': '.weba',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
};

function sanitizeFileName(rawName: string, contentType: string): string {
  const base = path.basename(rawName || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = path.extname(base).toLowerCase() || MIME_TO_EXT[contentType] || '';
  const stem = path.basename(base, path.extname(base)).slice(0, 60) || 'asset';
  const id = crypto.randomBytes(6).toString('hex');
  return `${Date.now()}_${id}_${stem}${ext}`;
}

async function startServer() {
  await initDatabase();

  const app = express();
  app.set('trust proxy', 1);

  const jsonParser = express.json({ limit: '512kb' });

  app.use('/api', enforceCsrfHeader, attachSession);

  registerAuthRoutes(app, jsonParser);
  registerDbRoutes(app, jsonParser);

  // Authenticated upload endpoint
  app.post(
    '/api/upload',
    requireVerifiedSession,
    express.raw({ type: '*/*', limit: '50mb' }),
    (req, res) => {
      try {
        const body = req.body as Buffer;
        if (!body || !Buffer.isBuffer(body) || body.length === 0) {
          res.status(400).json({ error: 'Empty upload payload' });
          return;
        }
        const rawName = String(req.headers['x-file-name'] || 'upload.bin');
        const contentType = String(req.headers['content-type'] || 'application/octet-stream')
          .split(';')[0]
          .trim();
        const safeName = sanitizeFileName(rawName, contentType);
        const destPath = path.resolve(UPLOAD_DIR, safeName);
        if (!destPath.startsWith(path.resolve(UPLOAD_DIR) + path.sep)) {
          res.status(400).json({ error: 'Invalid upload filename' });
          return;
        }
        fs.writeFileSync(destPath, body);
        res.json({
          file_url: `/api/uploads/${encodeURIComponent(safeName)}`,
          file_name: path.basename(rawName).slice(0, 200),
          file_size: body.length,
          file_type: contentType.slice(0, 100),
        });
      } catch (err) {
        console.error('Upload error:', err);
        res.status(500).json({ error: 'Failed to store uploaded file' });
      }
    }
  );

  app.get('/api/uploads/:filename', (req, res) => {
    const safe = path.basename(req.params.filename || '');
    const baseDir = path.resolve(UPLOAD_DIR);
    const filePath = path.resolve(baseDir, safe);
    if (!safe || !filePath.startsWith(baseDir + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    res.sendFile(filePath);
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
