import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

const SERVER_AI_ENV_KEYS = [
  'AI_PROVIDER',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'GROQ_API_KEY',
  'GROQ_MODEL',
  'OPENROUTER_API_KEY',
  'OPENROUTER_MODEL',
  'OLLAMA_BASE_URL',
  'OLLAMA_MODEL',
  'APP_URL',
  'DATABASE_URL',
  'DIRECT_URL',
  'ADMIN_EMAIL',
  'SESSION_SECRET',
  'RAZORPAY_KEY_ID',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
] as const;

const API_ROUTERS: Array<{ prefix: string; modulePath: string }> = [
  { prefix: '/api/account/', modulePath: './api/account/[...route].ts' },
  { prefix: '/api/admin/', modulePath: './api/admin/[...route].ts' },
  { prefix: '/api/ai/', modulePath: './api/ai/[...route].ts' },
  { prefix: '/api/billing/', modulePath: './api/billing/[...route].ts' },
];

export default defineConfig(({mode}) => {
  // Load .env and .env.local into Node's process.env for local /api/ai/* dev middleware only.
  // Never pass these keys into Vite `define` or expose them with VITE_* prefixes.
  const loadedEnv = loadEnv(mode, process.cwd(), '');
  for (const key of SERVER_AI_ENV_KEYS) {
    if (!process.env[key] && loadedEnv[key]) {
      process.env[key] = loadedEnv[key];
    }
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      // Local dev middleware for /api/ai/* endpoints so the Vite dev server mirrors Vercel Serverless Functions.
      {
        name: 'local-ai-api-middleware',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            const matchedRouter = API_ROUTERS.find((entry) => urlPath.startsWith(entry.prefix));
            if (!matchedRouter) {
              next();
              return;
            }
            const targetModule = matchedRouter.modulePath;
            server
              .ssrLoadModule(targetModule)
              .then((mod) => {
                const handler = mod.default;
                if (typeof handler !== 'function') {
                  res.statusCode = 500;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({error: 'Invalid API handler configuration.'}));
                  return;
                }
                return handler(req, res);
              })
              .catch((err) => {
                console.error('[vite-api-middleware] failed to load', urlPath, err?.message || err);
                if (!res.headersSent) {
                  res.statusCode = 500;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({error: 'Local API middleware failed to load handler.'}));
                }
              });
          });
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
