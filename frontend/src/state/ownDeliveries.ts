// The deliveries this visitor asked for, remembered for the life of the tab so a refresh keeps them
// highlighted. sessionStorage can be blocked or hold junk, so every trouble means "none remembered".
const STORAGE_KEY = "conduit-own-deliveries";

// delivered ones never come back, so only the newest few are worth keeping
const KEEP = 20;

export function readOwnIds(): Set<string> {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) {
      return new Set();
    }
    return new Set(parsed.filter((item): item is string => typeof item === "string"));
  } catch {
    return new Set();
  }
}

// remembers one more id and returns everything remembered, newest last
export function rememberOwnId(id: string): Set<string> {
  const ids = readOwnIds();
  ids.delete(id);
  ids.add(id);
  const newest = new Set([...ids].slice(-KEEP));
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...newest]));
  } catch {
    // blocked storage only means a refresh forgets the highlight
  }
  return newest;
}