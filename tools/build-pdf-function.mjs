import { build } from 'vite';

// Deploy native ESM with the shared template bundled; keep Chromium external for binary tracing.
await build({
  configFile: false,
  publicDir: false,
  build: {
    ssr: 'server/quote-pdf.ts',
    target: 'node24',
    outDir: 'api',
    emptyOutDir: false,
    rollupOptions: { output: { entryFileNames: 'generate-lcl-quote-pdf.mjs' } },
  },
});
