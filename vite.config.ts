import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function singleFileIndexPlugin(): Plugin {
  const entryHtmlPath = path.resolve(__dirname, 'src/app.html');
  const rootIndexPath = path.resolve(__dirname, 'index.html');

  return {
    name: 'single-file-index',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url || '/').split('?')[0];
        if (url === '/' || url === '/index.html') {
          try {
            const rawHtml = fs.readFileSync(entryHtmlPath, 'utf-8');
            const transformed = await server.transformIndexHtml(req.url || '/', rawHtml);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(transformed);
            return;
          } catch (err) {
            next(err);
            return;
          }
        }
        next();
      });
    },
    generateBundle(_options, bundle) {
      const cssParts: string[] = [];
      let entryJs = '';
      let htmlSource = '';

      for (const [fileName, item] of Object.entries(bundle)) {
        if (item.type === 'asset' && fileName.endsWith('.css')) {
          cssParts.push(typeof item.source === 'string' ? item.source : Buffer.from(item.source).toString('utf-8'));
          delete bundle[fileName];
        } else if (item.type === 'chunk' && item.isEntry) {
          entryJs = item.code;
          delete bundle[fileName];
        } else if (item.type === 'asset' && fileName.endsWith('.html')) {
          htmlSource = typeof item.source === 'string' ? item.source : Buffer.from(item.source).toString('utf-8');
          delete bundle[fileName];
        }
      }

      if (!htmlSource) {
        htmlSource = fs.readFileSync(entryHtmlPath, 'utf-8');
      }

      // Strip local bundled script/stylesheet tags and inline CSS + JS into a single standalone index.html
      let singleHtml = htmlSource
        .replace(/<script\b[^>]*src=["'][^"']+["'][^>]*><\/script>\s*/gi, '')
        .replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](?:\.?\/)?assets\/[^"']+["'][^>]*\/?>\s*/gi, '')
        .replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*\/?>\s*/gi, '');

      const safeCss = cssParts.join('\n').replace(/<\/style>/gi, '<\\/style>');
      const safeJs = entryJs.replace(/<\/(script)/gi, '<\\/$1');

      if (safeCss) {
        singleHtml = singleHtml.replace('</head>', `  <style>\n${safeCss}\n  </style>\n  </head>`);
      }

      singleHtml = singleHtml.replace(
        '</body>',
        `  <script>\n${safeJs}\n  </script>\n  </body>`,
      );

      this.emitFile({
        type: 'asset',
        fileName: 'index.html',
        source: singleHtml,
      });

      fs.writeFileSync(rootIndexPath, singleHtml, 'utf-8');
    },
  };
}

export default defineConfig(({command}) => {
  return {
    base: "/houmeijun020515-collab/",
    plugins: [
      react(),
      tailwind(),
    ],
  }
})
      singleFileIndexPlugin(),
    ],
    build: {
      cssCodeSplit: false,
      assetsInlineLimit: 100_000_000,
      rollupOptions: command === 'build'
        ? {
            input: path.resolve(__dirname, 'src/app.html'),
            output: {
              format: 'iife',
              inlineDynamicImports: true,
            },
          }
        : undefined,
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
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
