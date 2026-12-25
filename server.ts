// Liga o app no seu computador: site + servidor juntos. (Na Vercel quem faz isso é api/index.ts.)
import path from "path";
import express from "express";
import { Agent, setGlobalDispatcher } from "undici";
import app from "./server/app.js";

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 8083;

// A IA pode demorar para responder: aumenta o tempo de espera das conexões.
setGlobalDispatcher(
  new Agent({ headersTimeout: 120000, bodyTimeout: 120000, connectTimeout: 60000, keepAliveTimeout: 60000 })
);

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer } = await import("vite");
    const vite = await createServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`NutriClinical Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
