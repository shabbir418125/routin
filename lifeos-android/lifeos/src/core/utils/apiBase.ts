// In the Android (Capacitor) app there is no local Express server, so relative
// calls like fetch('/api/ai/chat') have nowhere to go. If VITE_API_BASE_URL is
// set at build time, route every '/api/...' request to that server instead.
// On the web (no variable set) this does nothing.
const base = ((import.meta as any).env?.VITE_API_BASE_URL as string | undefined)
  ?.trim()
  .replace(/\/+$/, '');

if (base && typeof window !== 'undefined') {
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return originalFetch(base + input, init);
    }
    return originalFetch(input, init);
  };
}
