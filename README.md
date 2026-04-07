# Shiprocket Tech Support Dashboard — Backend

Express.js proxy server that bridges the frontend dashboard with Shiprocket Helpdesk API and Anthropic Claude API.

## Files

```
backend/
├── server.js           # Express server (all routes)
├── package.json        # Dependencies
├── package-lock.json
├── .env                # API keys (not committed)
└── .gitignore
```

## Setup

```bash
cd backend
npm install
```

## Environment Variables

Create a `.env` file in this directory:

```env
AI_API_KEY=sk-ant-api03-...      # Anthropic API key (required for AI copilot)
SR_TOKEN=eyJhbG...               # Shiprocket bearer token (required for ticket fetching)
PORT=8787                         # Optional, defaults to 8787
AI_API_URL=https://api.anthropic.com/v1/messages  # Optional, override Anthropic endpoint
```

### Getting the Tokens

**SR_TOKEN** — Shiprocket bearer token:
```bash
curl -X POST https://apiv2.shiprocket.in/v1/external/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email": "your@email.com", "password": "your_password"}'
```
The response contains a `token` field. Tokens expire after ~10 days.

**AI_API_KEY** — Get from [Anthropic Console](https://console.anthropic.com/)

## Run

```bash
npm start        # Production
npm run dev      # Development (auto-restart on file changes)
```

Server starts at [http://localhost:8787](http://localhost:8787)

## API Routes

### `GET /`
Serves the frontend dashboard from `../frontend/index.html`.

### `POST /api/tickets`
Proxies ticket requests to the Shiprocket Helpdesk API.

**Request body:**
```json
{
  "url": "https://helpdesk-api.shiprocket.in/v1/nugget/external/list-tickets",
  "token": "any",
  "body": {
    "businessID": 1,
    "clientId": 9,
    "page": 0,
    "pageSize": 50,
    "channelIds": [5],
    "channelType": "ticket",
    "fromTime": 1743465600000,
    "toTime": 1746057599999
  }
}
```

**Response:** Forwards the Shiprocket API JSON response directly.

### `POST /api/ai`
Proxies requests to the Anthropic Claude API for the AI copilot.

**Request body:**
```json
{
  "model": "claude-sonnet-4-20250514",
  "max_tokens": 2000,
  "system": "You are Shiprocket Tech Support Copilot...",
  "messages": [
    { "role": "user", "content": "troubleshoot ticket 2586316" }
  ]
}
```

Supports multimodal content (text + images) for screenshot analysis.

### `POST /api/fetch-image`
Fetches ticket screenshot images from Shiprocket's nugget CDN and returns them as base64 for Claude vision.

**Request body:**
```json
{
  "url": "https://api.nugget.com/gw/ext/one-support/media?t=..."
}
```

**Response:**
```json
{
  "base64": "/9j/4AAQ...",
  "media_type": "image/png"
}
```

## Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| express | ^4.18.2 | HTTP server and routing |
| node-fetch | ^2.7.0 | Server-side HTTP requests to external APIs |
| dotenv | ^17.3.1 | Load environment variables from `.env` |

## Architecture

```
Browser (frontend)
  │
  ├── POST /api/tickets ──→ server.js ──→ helpdesk-api.shiprocket.in
  ├── POST /api/ai ────────→ server.js ──→ api.anthropic.com
  └── POST /api/fetch-image → server.js ──→ api.nugget.com (image CDN)
```

The backend acts as a CORS proxy — the browser cannot call Shiprocket or Anthropic APIs directly due to CORS restrictions. All API keys stay server-side in `.env`.
