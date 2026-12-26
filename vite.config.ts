import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Serves api/generate-template on the dev server, with keys from .env.local (never bundled). */
function devApi(mode: string): Plugin {
  return {
    name: 'merryconnect-dev-api',
    configureServer(server) {
      const env = loadEnv(mode, server.config.root, '');
      server.middlewares.use('/api/generate-template', async (req, res) => {
        try {
          let body = '';
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 10_000) break;
          }
          // loaded on request, so server code is not part of the config and edits apply at once
          const { handleGenerate } = await server.ssrLoadModule('/server/generateTemplate.ts');
          const out: Response = await handleGenerate(new Request('http://localhost/api/generate-template', {
            method: req.method,
            headers: { 'content-type': req.headers['content-type'] ?? '' },
            body: req.method === 'POST' ? body : undefined,
          }), env);
          res.statusCode = out.status;
          out.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await out.text());
        } catch (e) {
          console.error(e);
          res.statusCode = 500;
          res.end();
        }
      });
    },
  };
}

/** With the music hosted elsewhere, the 118 MB copy from public/ is left out of dist/. */
function dropHostedTrack(mode: string): Plugin {
  let outDir = '';
  let hosted = false;
  return {
    name: 'merryconnect-drop-hosted-track',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
      hosted = /^https?:\/\//i.test(loadEnv(mode, config.root).VITE_AUDIO_TRACK_URL ?? '');
    },
    async closeBundle() {
      if (hosted) await rm(resolve(outDir, 'media/holiday-jazz-ambience.mp4'), { force: true });
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), tailwindcss(), devApi(mode), dropHostedTrack(mode)],
  build: { chunkSizeWarningLimit: 1200 },
}));
