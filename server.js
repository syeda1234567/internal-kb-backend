// Shiprocket Tech Support Dashboard — Backend Proxy Server
const express = require('express');
const fetch = require('node-fetch');
require('dotenv').config({ path: __dirname + '/.env' });
const path = require('path');
const app = express();
const PORT = process.env.PORT || 8787;


app.use((req, res, next) => {
   const timestamp = new Date().toISOString();
   console.log(`[${timestamp}] ${req.method} ${req.originalUrl}`);
   next();
});


app.use((req, res, next) => {
   res.setHeader('Access-Control-Allow-Origin', '*');
   res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
   res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
   if (req.method === 'OPTIONS') return res.sendStatus(204);
   next();
});


app.use(express.json({ limit: '10mb' }));


const ANTHROPIC_URL = process.env.AI_API_URL || 'https://api.anthropic.com/v1/messages';
const AI_API_KEY    = process.env.AI_API_KEY || '';
const SR_TOKEN      = process.env.SR_TOKEN || '';


if (!AI_API_KEY) console.warn('⚠️  AI_API_KEY not set');
if (!SR_TOKEN)   console.warn('⚠️  SR_TOKEN not set');


// ── Serve frontend static files ──────────────────────────────────
app.use(express.static(path.join(__dirname, '..', 'frontend')));

app.get('/', (req, res) => {
   res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});


// ── GET /api/ai → 405 ────────────────────────────────────────────
app.get('/api/ai', (req, res) => {
   res.status(405).json({ error: 'Method Not Allowed. Use POST.' });
});


// ── POST /api/ai → Anthropic proxy ───────────────────────────────
app.post('/api/ai', async (req, res) => {
   try {
       if (!AI_API_KEY) return res.status(500).json({ error: 'AI_API_KEY missing' });

       const payload = req.body;
       if (!payload || !payload.messages) {
           return res.status(400).json({ error: '"messages" field is required.' });
       }

       const response = await fetch(ANTHROPIC_URL, {
           method: 'POST',
           headers: {
               'Content-Type': 'application/json',
               'x-api-key': AI_API_KEY,
               'anthropic-version': '2023-06-01'
           },
           body: JSON.stringify(payload)
       });

       const data = await response.text();
       console.log('🤖 AI response status:', response.status);
       res.status(response.status).send(data);

   } catch (err) {
       console.error('❌ AI proxy error:', err.message);
       res.status(502).json({ error: 'AI proxy error', message: err.message });
   }
});


// ── POST /api/tickets → Shiprocket Helpdesk proxy ────────────────
app.post('/api/tickets', async (req, res) => {
   try {
       const { url, token, body: ticketBody } = req.body;

       if (!url)   return res.status(400).json({ error: 'Missing "url" in request body' });
       if (!token) return res.status(400).json({ error: 'Missing "token" in request body' });

       console.log(`📡 Proxying → ${url}`);
       console.log(`   Page: ${ticketBody?.page ?? 0}, Body: ${JSON.stringify(ticketBody)}`);

       const response = await fetch(url, {
           method: 'POST',
           headers: {
               'Content-Type': 'application/json',
               'Authorization': `Bearer ${SR_TOKEN}`
           },
           body: JSON.stringify(ticketBody)
       });

       const text = await response.text();
       const ct = response.headers.get('content-type') || '';

       console.log(`📦 Response: HTTP ${response.status} | ${text.length} bytes | ${ct}`);

       if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
           console.error(`❌ API returned HTML (${response.status}) — wrong URL or endpoint`);
           return res.status(response.status).json({
               error: 'API returned HTML instead of JSON. Check the URL.',
               hint: `URL used: ${url}`,
               http_status: response.status,
               html_preview: text.slice(0, 300)
           });
       }

       if (response.status !== 200) {
           console.error(`❌ Non-200 response body: ${text.slice(0, 500)}`);
       } else {
           console.log(`✅ Success — first 200 chars: ${text.slice(0, 200)}`);
       }

       res.status(response.status).set('Content-Type', 'application/json').send(text);

   } catch (err) {
       console.error('❌ Tickets proxy error:', err.message);
       res.status(502).json({ error: 'Tickets proxy error', message: err.message });
   }
});


// ── POST /api/fetch-image → Fetch image and return base64 ───────
app.post('/api/fetch-image', async (req, res) => {
   try {
       const { url } = req.body;
       if (!url) return res.status(400).json({ error: 'Missing "url"' });

       console.log(`🖼️  Fetching image: ${url.slice(0, 80)}...`);
       const response = await fetch(url, {
           headers: { 'Accept': 'image/*,*/*' },
           redirect: 'follow'
       });

       if (!response.ok) {
           console.error(`❌ Image fetch failed: HTTP ${response.status}`);
           return res.status(response.status).json({ error: `Image fetch failed: HTTP ${response.status}` });
       }

       const buffer = await response.buffer();
       const ct = response.headers.get('content-type') || 'image/png';
       const media_type = ct.includes('jpeg') || ct.includes('jpg') ? 'image/jpeg'
           : ct.includes('gif') ? 'image/gif'
           : ct.includes('webp') ? 'image/webp'
           : 'image/png';

       const base64 = buffer.toString('base64');
       console.log(`✅ Image fetched: ${media_type}, ${Math.round(base64.length/1024)}KB base64`);
       res.json({ base64, media_type });

   } catch (err) {
       console.error('❌ Image proxy error:', err.message);
       res.status(502).json({ error: 'Image proxy error', message: err.message });
   }
});


process.on('uncaughtException', console.error);
process.on('unhandledRejection', console.error);


app.listen(PORT, () => {
   console.log('\n╔══════════════════════════════════════════╗');
   console.log('║   Shiprocket Tech Support Dashboard       ║');
   console.log('╚══════════════════════════════════════════╝');
   console.log(`\n🚀  http://localhost:${PORT}`);
   console.log('   Routes:');
   console.log('   GET  /               → frontend/index.html');
   console.log('   POST /api/ai         → Anthropic (AI copilot)');
   console.log('   POST /api/tickets    → Shiprocket Helpdesk API');
   console.log('   POST /api/fetch-image → Image proxy (base64)\n');
   if (!AI_API_KEY) {
       console.warn('⚠️  AI_API_KEY not set — Copilot will not work');
       console.warn('   Add AI_API_KEY=sk-ant-xxxx to backend/.env\n');
   } else {
       console.log(`✅  AI_API_KEY loaded (${AI_API_KEY.slice(0,14)}...)`);
   }
   if (!SR_TOKEN) {
       console.warn('⚠️  SR_TOKEN not set — Ticket fetching will fail');
       console.warn('   Add SR_TOKEN=eyJhbG... to backend/.env\n');
   } else {
       console.log(`✅  SR_TOKEN loaded (${SR_TOKEN.slice(0,20)}...)\n`);
   }
});
