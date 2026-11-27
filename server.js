import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fetch from 'node-fetch';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 10000);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(cors({ origin: process.env.ALLOWED_ORIGIN || '*', methods: ['GET','POST'], allowedHeaders: ['Content-Type'] }));

app.post('/api/ai', async (req, res) => {
  const prompt = String(req.body?.prompt || '').trim();
  const targetLang = String(req.body?.targetLang || 'English').trim().slice(0,80);
  const apiKey = process.env.OPENAI_API_KEY;
  if (!prompt || prompt.length > 12000) return res.status(400).json({ error: 'Enter a prompt under 12,000 characters.' });
  if (!apiKey) return res.status(503).json({ error: 'OpenAI is not configured. Add OPENAI_API_KEY in Render Environment.' });
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
      body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-4o-mini', messages: [{ role: 'user', content: 'Translate the following text into ' + targetLang + '. Preserve meaning and formatting. Return only the translation.\\n\\n' + prompt }] })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return res.status(502).json({ error: data.error?.message || 'OpenAI request failed.' });
    return res.json({ translation: data.choices?.[0]?.message?.content || 'No translation returned.' });
  } catch (error) {
    console.error('AI request failed:', error.message);
    return res.status(502).json({ error: 'Unable to reach the AI provider.' });
  }
});

const frontendPath = path.join(__dirname, 'frontend');
app.use('/dashboard', express.static(frontendPath));
app.get('/dashboard/*', (_req, res) => res.sendFile(path.join(frontendPath, 'index.html')));
app.get('/', (_req, res) => res.redirect('/dashboard'));
app.get('/health', (_req, res) => res.json({ ok: true, app: 'AI Frontend SaaS V5' }));
app.listen(PORT, '0.0.0.0', () => console.log('AI Frontend SaaS V5 listening on ' + PORT));
