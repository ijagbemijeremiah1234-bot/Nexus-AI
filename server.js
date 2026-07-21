const express = require('express');
const path = require('path');
const dotenv = require('dotenv');
const compression = require('compression');
const helmet = require('helmet');

dotenv.config();

const app = express();
const DEFAULT_PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.use(helmet());
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: '1d',
  immutable: true,
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html') || filePath.endsWith('.webmanifest')) {
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    }
  }
}));

function buildFallbackReply(prompt) {
  const trimmedPrompt = typeof prompt === 'string' ? prompt.trim() : '';

  if (!trimmedPrompt) {
    return 'I am running in local fallback mode because no Gemini API key is configured. Add GEMINI_API_KEY to your .env file for live responses.';
  }

  return `I am running in local fallback mode because no Gemini API key is configured. Add GEMINI_API_KEY to your .env file for live responses to: "${trimmedPrompt}".`;
}

async function getGeminiReply(prompt) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return { reply: buildFallbackReply(prompt), fallback: true };
  }

  const apiUrl = process.env.GEMINI_API_URL || `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${apiKey}`;

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt.trim() }]
        }
      ]
    })
  });

  let data = {};

  try {
    const rawBody = await response.text();
    data = rawBody ? JSON.parse(rawBody) : {};
  } catch (parseError) {
    throw new Error(`The Gemini API returned invalid JSON: ${parseError.message}`);
  }

  if (!response.ok) {
    const errorMessage = data?.error?.message || 'The Gemini API request failed.';
    throw new Error(errorMessage);
  }

  const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No response was generated.';
  return { reply };
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Nexus AI' });
});

app.post('/api/chat', async (req, res) => {
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';

  if (!prompt) {
    return res.status(400).json({ error: 'A prompt is required.' });
  }

  if (prompt.length > 4000) {
    return res.status(413).json({ error: 'Please keep your message under 4,000 characters.' });
  }

  try {
    const result = await getGeminiReply(prompt);
    return res.json(result);
  } catch (error) {
    console.error('Gemini request failed:', error);
    return res.status(502).json({ error: error.message || 'Unable to reach the Gemini API.' });
  }
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

function startServer(port = DEFAULT_PORT) {
  return app.listen(port, '0.0.0.0', () => {
    console.log(`Nexus AI is running on http://0.0.0.0:${port}`);
  });
}

if (require.main === module) {
  startServer(DEFAULT_PORT);
}

module.exports = {
  app,
  buildFallbackReply,
  getGeminiReply,
  startServer
};
