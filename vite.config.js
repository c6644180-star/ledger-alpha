import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import quoteHandler from './api/quote.js'
import searchHandler from './api/search.js'
import candlesHandler from './api/candles.js'

const ROUTES = {
  '/api/quote': quoteHandler,
  '/api/search': searchHandler,
  '/api/candles': candlesHandler,
}

function createResponseShim(res) {
  let statusCode = 200
  const shim = {
    status(code) {
      statusCode = code
      return shim
    },
    setHeader(name, value) {
      res.setHeader(name, value)
      return shim
    },
    json(payload) {
      if (!res.headersSent) {
        res.statusCode = statusCode
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
      }
      res.end(JSON.stringify(payload))
      return shim
    },
    send(body) {
      if (!res.headersSent) {
        res.statusCode = statusCode
      }
      res.end(body)
      return shim
    },
  }
  return shim
}

/**
 * Vite dev middleware mounting Vercel /api/*.js handlers locally so `npm run dev`
 * provides working Yahoo Finance quotes, search, and OHLC candles without extra setup.
 */
function localApiPlugin() {
  return {
    name: 'ledger-alpha-local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '/'
        const parsed = new URL(rawUrl, 'http://localhost')
        const handler = ROUTES[parsed.pathname]
        if (!handler) return next()

        const query = {}
        for (const [k, v] of parsed.searchParams.entries()) {
          query[k] = v
        }

        req.query = query
        try {
          await handler(req, createResponseShim(res))
        } catch (err) {
          if (!res.headersSent) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
          }
          res.end(JSON.stringify({ error: err?.message || 'Local API handler error' }))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), localApiPlugin()],
  server: {
    port: 5173,
  },
})
