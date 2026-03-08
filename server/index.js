import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 10000;

// Data file lives in /data/ — persists on Render disk
// On free Render tier without persistent disk, use /tmp fallback
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const DATA_FILE = path.join(DATA_DIR, "planner.json");

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

app.use(express.json({ limit: "10mb" }));

// Serve built frontend
const distPath = path.join(__dirname, "..", "dist");
app.use(express.static(distPath));

// ── API: load all data ──────────────────────────────────────────
app.get("/api/data", (req, res) => {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf-8");
      res.json(JSON.parse(raw));
    } else {
      res.json(null); // first run — client will use defaults
    }
  } catch (err) {
    console.error("Read error:", err);
    res.status(500).json({ error: "Failed to read data" });
  }
});

// ── API: save all data ──────────────────────────────────────────
app.post("/api/data", (req, res) => {
  try {
    const payload = req.body;
    payload.savedAt = new Date().toISOString();
    fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), "utf-8");
    res.json({ ok: true, savedAt: payload.savedAt });
  } catch (err) {
    console.error("Write error:", err);
    res.status(500).json({ error: "Failed to save data" });
  }
});

// ── API: download backup ────────────────────────────────────────
app.get("/api/backup", (req, res) => {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf-8");
      const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      res.setHeader("Content-Disposition", `attachment; filename="planner_backup_${ts}.json"`);
      res.setHeader("Content-Type", "application/json");
      res.send(raw);
    } else {
      res.status(404).json({ error: "No data yet" });
    }
  } catch (err) {
    res.status(500).json({ error: "Failed to read backup" });
  }
});

// ── API: restore from backup ────────────────────────────────────
app.post("/api/restore", (req, res) => {
  try {
    const payload = req.body;
    if (!payload.tasks) {
      return res.status(400).json({ error: "Invalid backup format" });
    }
    payload.restoredAt = new Date().toISOString();
    fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), "utf-8");
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to restore" });
  }
});

// ── Fallback: SPA routing ──────────────────────────────────────
app.get("*", (req, res) => {
  const indexPath = path.join(distPath, "index.html");
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).send("Not found — run npm run build first");
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ Planner server running on port ${PORT}`);
  console.log(`📁 Data file: ${DATA_FILE}`);
});
