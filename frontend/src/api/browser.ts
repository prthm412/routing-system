// calls back each time the tab becomes visible again; returns a function that stops listening
export function watchTabVisible(callback: () => void): () => void {
  function onChange(): void {
    if (document.visibilityState === "visible") {
      callback();
    }
  }
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}