import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Link previews (LinkedIn, X, Slack) need absolute URLs. When VITE_SITE_URL is
 * set, point the preview image at it and add canonical / og:url tags. Without
 * it the HTML keeps relative paths, which still work for the site itself.
 */
function siteUrl(raw: string | undefined): Plugin {
  const base = raw?.trim().replace(/\/+$/, '')
  return {
    name: 'portfolio-site-url',
    transformIndexHtml(html, ctx) {
      if (!base) return html
      // Each page gets its own canonical URL: /, /me/ or /ride/.
      const page = `${base}${ctx.path.replace(/index\.html$/, '')}`
      return html
        .replace(/content="\/(og-[a-z-]+\.jpg)"/g, `content="${base}/$1"`)
        .replace(
          '</head>',
          `  <link rel="canonical" href="${page}" />\n    <meta property="og:url" content="${page}" />\n  </head>`,
        )
    },
  }
}

export default defineConfig(({ mode }) => {
  // '.' is the project root: Vite runs from it. Avoids needing Node typings here.
  const env = loadEnv(mode, '.', 'VITE_')
  return {
    plugins: [react(), siteUrl(env.VITE_SITE_URL)],
    build: {
      target: 'es2022',
      chunkSizeWarningLimit: 1200,
      // Three pages: the portfolio, the 3D portrait (/me/) and the ride (/ride/).
      rollupOptions: {
        input: {
          main: 'index.html',
          me: 'me/index.html',
          ride: 'ride/index.html',
        },
      },
    },
  }
})
