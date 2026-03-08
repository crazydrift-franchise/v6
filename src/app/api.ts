// ================================================================
// API CLIENT — talks to Express backend
// Falls back to localStorage if API is unavailable (local dev)
// ================================================================

export interface AppData {
  tasks: unknown[];
  contacts: unknown[];
  touchTasks: unknown[];
  dayWidths: Record<string, number>;
  savedAt?: string;
}

const IS_DEV = import.meta.env.DEV && !import.meta.env.VITE_USE_API;
const LS_KEY = "planner_data_v2";

// ── Load ──────────────────────────────────────────────────────
export async function apiLoad(): Promise<AppData | null> {
  if (IS_DEV) {
    // Local dev: use localStorage
    try {
      const raw = localStorage.getItem(LS_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  try {
    const res = await fetch("/api/data");
    if (!res.ok) throw new Error("API error");
    const data = await res.json();
    // Also mirror to localStorage as cache
    if (data) localStorage.setItem(LS_KEY, JSON.stringify(data));
    return data;
  } catch {
    // Fallback to localStorage cache
    console.warn("API unavailable, using localStorage cache");
    try {
      const raw = localStorage.getItem(LS_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
}

// ── Save (debounced) ──────────────────────────────────────────
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingData: AppData | null = null;
const saveCallbacks: Array<(ok: boolean) => void> = [];

export function apiSave(data: AppData, onDone?: (ok: boolean) => void): void {
  // Always write to localStorage immediately (instant local cache)
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(data));
  } catch {}

  if (IS_DEV) {
    onDone?.(true);
    return;
  }

  // Queue server save, debounce 600ms to avoid flooding on rapid changes
  pendingData = data;
  if (onDone) saveCallbacks.push(onDone);

  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    const payload = pendingData!;
    pendingData = null;
    const cbs = saveCallbacks.splice(0);

    try {
      const res = await fetch("/api/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const ok = res.ok;
      cbs.forEach(cb => cb(ok));
    } catch {
      console.warn("Save failed, data is in localStorage cache");
      cbs.forEach(cb => cb(false));
    }
  }, 600);
}

// ── Immediate save (for critical actions) ─────────────────────
export async function apiSaveNow(data: AppData): Promise<boolean> {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(data));
  } catch {}

  if (IS_DEV) return true;

  try {
    const res = await fetch("/api/data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// ── Backup download ───────────────────────────────────────────
export function downloadBackup(): void {
  if (IS_DEV) {
    const raw = localStorage.getItem(LS_KEY) || "{}";
    const blob = new Blob([raw], { type: "application/json" });
    triggerDownload(blob, `planner_backup_${fmtDate()}.json`);
    return;
  }
  window.open("/api/backup", "_blank");
}

// ── Restore from file ─────────────────────────────────────────
export async function restoreFromFile(file: File): Promise<AppData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string) as AppData;
        if (!data.tasks) throw new Error("Invalid backup");

        if (!IS_DEV) {
          await fetch("/api/restore", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          });
        }
        localStorage.setItem(LS_KEY, JSON.stringify(data));
        resolve(data);
      } catch (e) {
        reject(e);
      }
    };
    reader.onerror = () => reject(new Error("File read error"));
    reader.readAsText(file, "utf-8");
  });
}

function fmtDate() {
  return new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
}

function triggerDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
