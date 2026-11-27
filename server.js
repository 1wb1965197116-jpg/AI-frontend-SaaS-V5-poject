import express from "express";
import cors from "cors";
import path from "node:path";
import fetch from "node-fetch";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 10000);
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use(cors({
  origin: process.env.ALLOWED_ORIGIN ? process.env.ALLOWED_ORIGIN.split(",").map(value => value.trim()) : false,
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type"]
}));

const buckets = new Map();
function aiRateLimit(max = 10, windowMs = 15 * 60 * 1000) {
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || "unknown";
    let bucket = buckets.get(key);
    if (!bucket || now >= bucket.resetAt) bucket = { count: 0, resetAt: now + windowMs };
    bucket.count += 1;
    buckets.set(key, bucket);
    if (bucket.count > max) return res.status(429).json({ error: "Too many AI requests. Please wait and try again." });
    next();
  };
}

app.post("/api/ai", aiRateLimit(10), async (req, res) => {
  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  const targetLang = typeof req.body?.targetLang === "string" ? req.body.targetLang.trim().slice(0, 80) : "English";
  const apiKey = process.env.OPENAI_API_KEY;
  if (!prompt) return res.status(400).json({ error: "Enter a prompt." });
  if (prompt.length > 12000) return res.status(413).json({ error: "Prompt must be under 12,000 characters." });
  if (!apiKey) return res.status(503).json({ error: "OpenAI is not configured. Add OPENAI_API_KEY in Render Environment." });

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        max_tokens: 1800,
        messages: [{ role: "user", content: "Translate the following text into " + (targetLang || "English") + ". Preserve meaning and formatting. Return only the translation.\n\n" + prompt }]
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return res.status(502).json({ error: data.error?.message || "AI provider request failed." });
    return res.json({ translation: data.choices?.[0]?.message?.content || "No translation returned." });
  } catch (error) {
    console.error("AI request failed:", error.message);
    return res.status(502).json({ error: "Unable to reach the AI provider." });
  }
});

const frontendPath = path.join(__dirname, "frontend");
app.use("/dashboard", express.static(frontendPath));
app.get("/dashboard/*", (_req, res) => res.sendFile(path.join(frontendPath, "index.html")));
app.get("/", (_req, res) => res.redirect("/dashboard"));
app.get("/health", (_req, res) => res.json({ ok: true, app: "AI Frontend SaaS V5" }));
app.listen(PORT, "0.0.0.0", () => console.log("AI Frontend SaaS V5 listening on " + PORT));
