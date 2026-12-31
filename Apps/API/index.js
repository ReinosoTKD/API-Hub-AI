
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();

const PORT = process.env.PORT || 3001;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const HUB_API_KEY = process.env.HUB_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

if (!GEMINI_API_KEY) {
  throw new Error("Falta configurar GEMINI_API_KEY");
}

if (!HUB_API_KEY) {
  throw new Error("Falta configurar HUB_API_KEY");
}

const ai = new GoogleGenAI({
  apiKey: GEMINI_API_KEY
});

// Configuración básica
app.use(cors());
app.use(express.json({ limit: "1mb" }));

// Protección de nuestra API
function authenticate(req, res, next) {
  const authorization = req.headers.authorization;

  if (authorization !== `Bearer ${HUB_API_KEY}`) {
    return res.status(401).json({
      success: false,
      error: "API key inválida"
    });
  }

  next();
}

// Ruta pública para comprobar el estado del servidor
app.get("/", (req, res) => {
  res.json({
    name: "AI HUB",
    status: "online",
    version: "1.0.0"
  });
});

// Ruta para comprobar la conexión con Gemini
app.get("/api/health", authenticate, async (req, res) => {
  res.json({
    success: true,
    server: "online",
    provider: "Google Gemini",
    model: GEMINI_MODEL
  });
});

// Ruta principal de conversación
app.post("/api/chat", authenticate, async (req, res) => {
  try {
    const { message, model } = req.body;

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 20000
    ) {
      return res.status(400).json({
        success: false,
        error: "El mensaje debe ser texto y tener entre 1 y 20000 caracteres"
      });
    }

    // Por ahora Gemini es nuestro único proveedor.
    const selectedModel = model || GEMINI_MODEL;

    const response = await ai.models.generateContent({
      model: selectedModel,
      contents: message.trim()
    });

    return res.json({
      success: true,
      provider: "google",
      model: selectedModel,
      response: response.text || ""
    });

  } catch (error) {
    console.error("Error en AI HUB:", error);

    return res.status(502).json({
      success: false,
      error: "No se pudo obtener una respuesta del proveedor de IA"
    });
  }
});

// Iniciar servidor
app.listen(PORT, "0.0.0.0", () => {
  console.log(`AI HUB funcionando en el puerto ${PORT}`);
});
