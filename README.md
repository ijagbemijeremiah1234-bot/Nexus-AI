Nexus AI
======

Lightweight Node.js Express app with a dark-themed AI chat UI. The server provides a secure `/api/chat` endpoint that forwards prompts to the Gemini (Generative) API using a private API key.

Requirements
- Node 18+

Setup
1. Install dependencies:

```bash
npm install
```

2. Create `.env` from the example and add your Gemini API key:

```bash
cp .env.example .env
# edit .env and set GEMINI_API_KEY
```

3. Start:

```bash
npm start
```

Open http://localhost:3000

Security
- Do not commit your `.env` file. The server reads `GEMINI_API_KEY` from process.env and never exposes it to the browser.
- If you need a different endpoint, set `GEMINI_API_URL` in your `.env`.
# Nexus AI

A minimal, production-ready Node.js + Express app that hosts a modern dark-themed AI chat interface.

Features

- Dark, responsive chat UI (in `public/`)
- `/api/chat` POST endpoint that proxies prompts to the Gemini API
- Loads `GEMINI_API_KEY` from environment (`.env`)

Prerequisites

- Node.js 18 or newer
- A Gemini API key

Setup

1. Install dependencies

```bash
npm install
```

2. Copy the example environment file and add your Gemini API key

```bash
cp .env.example .env
# then edit .env and set GEMINI_API_KEY
```

3. Run the app

```bash
npm start
```

Development

- Use `npm run dev` (currently same as `start`)—you can replace with `nodemon` if you prefer.

API

- POST /api/chat
	- Body: `{ "prompt": "Tell me a joke" }`
	- Response: `{ "reply": "..." }`

Security

- Never commit your real `.env` file; use environment variables in production (e.g., Docker secrets, cloud env variables).

Notes

- The server uses `GEMINI_API_KEY` from the environment and does not expose it to the client.
- The Gemini request payload and endpoint are implemented as a minimal bridge; adjust the model/params as needed for your account and desired behavior.