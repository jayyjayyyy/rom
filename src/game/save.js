// Progress is saved only at bonfires (every 5th floor). Quitting mid-floor
// brings you back to the last bonfire you rested at.
const KEY = "ashen-depths-save-v1";
const LOST_KEY = "ashen-depths-lost-embers";

export function saveGame(char) {
  try { localStorage.setItem(KEY, JSON.stringify({ version: 1, savedAt: Date.now(), char })); return true; }
  catch { return false; }
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data?.char ? data : null;
  } catch { return null; }
}

export function clearSave() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } clearLostEmbers(); }

// Embers dropped when you die: { floor, amount }. Only one pile exists; dying again replaces it.
export function saveLostEmbers(pile) { try { localStorage.setItem(LOST_KEY, JSON.stringify(pile)); } catch { /* ignore */ } }
export function loadLostEmbers() { try { return JSON.parse(localStorage.getItem(LOST_KEY) || "null"); } catch { return null; } }
export function clearLostEmbers() { try { localStorage.removeItem(LOST_KEY); } catch { /* ignore */ } }
