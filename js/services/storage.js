// Preserve the original keys. Preferences remain available if storage is blocked.
const memory = new Map();
export const storage = {
 getItem(key) { try { return localStorage.getItem(key) ?? memory.get(key) ?? null; } catch { return memory.get(key) ?? null; } },
 setItem(key, value) { memory.set(key, String(value)); try { localStorage.setItem(key, value); } catch { /* Session-only fallback. */ } }
};
