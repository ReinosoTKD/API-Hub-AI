import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import pg from "pg";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const { Pool } = pg;
const app = express();

const PORT = process.env.PORT || 3001;
const HUB_API_KEY = process.env.HUB_API_KEY;
const DATABASE_URL = process.env.DATABASE_URL;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

if (!DATABASE_URL) {
  throw new Error("Falta configurar DATABASE_URL para consultar Supabase Vault");
}
if (!HUB_API_KEY) {
  throw new Error("Falta configurar HUB_API_KEY");
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 5,
  connectionTimeoutMillis: 10000
});

async function loadGeminiKeyFromVault() {
  const result = await pool.query(
    `SELECT decrypted_secret
     FROM vault.decrypted_secrets
     WHERE name = $1
     LIMIT 1`,
    ["GEMINI_API_KEY"]
  );

  const key = result.rows[0]?.decrypted_secret;
  if (!key) throw new Error("No se encontró GEMINI_API_KEY en Supabase Vault");
  return key;
}

const GEMINI_API_KEY = await loadGeminiKeyFromVault();
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

app.use(cors());
app.use(express.json({ limit: "1mb" }));

function authenticate(req, res, next) {
  if (req.headers.authorization !== `Bearer ${HUB_API_KEY}`) {
    return res.status(401).json({ success: false, error: "API key inválida" });
  }
  next();
}

app.get("/", (req, res) => {
  res.json({ name: "AI HUB", status: "online", version: "1.0.0" });
});

app.get("/api/health", authenticate, (req, res) => {
  res.json({
    success: true,
    server: "online",
    vault: "connected",
    provider: "Google Gemini",
    model: GEMINI_MODEL
  });
});

app.post("/api/chat", authenticate, async (req, res) => {
  try {
    const { message } = req.body;
    if (typeof message !== "string" || !message.trim() || message.length > 20000) {
      return res.status(400).json({
        success: false,
        error: "El mensaje debe ser texto y tener entre 1 y 20000 caracteres"
      });
    }

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: message.trim()
    });

    return res.json({
      success: true,
      provider: "google",
      model: GEMINI_MODEL,
      response: response.text || ""
    });
  } catch (error) {
    console.error("Error en AI HUB:", error.message);
    return res.status(502).json({
      success: false,
      error: "No se pudo obtener una respuesta del proveedor de IA"
    });
  }
});

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`AI HUB funcionando en el puerto ${PORT}`);
});

async function shutdown() {
  server.close();
  await pool.end();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
