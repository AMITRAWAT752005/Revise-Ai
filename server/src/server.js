import dns from "dns";
dns.setServers([
  "8.8.8.8",
  "8.8.4.4"
]);

import './config/env.js';
import app from './app.js';
import connectDB from './config/db.js';

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    console.log(`[AI] Provider mode: ${process.env.AI_PROVIDER || 'fallback'}; Gemini: ${process.env.GEMINI_MODEL || 'gemini-3.8-flash'}; Groq: ${process.env.GROQ_MODEL || 'openai/gpt-oss-20b'}; OpenRouter: ${process.env.OPENROUTER_MODEL || 'openrouter/free'}; Ollama: ${process.env.OLLAMA_MODEL || 'llama3.2:latest'}`);
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch(() => {
    process.exitCode = 1;
  });
