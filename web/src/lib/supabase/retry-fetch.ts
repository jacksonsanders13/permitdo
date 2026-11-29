/**
 * fetch that retries dropped connections (no HTTP response at all) for read-only requests.
 * Writes are never retried, so nothing can be saved twice. Found by the e2e audit: occasional
 * "TypeError: fetch failed" between the server and Supabase turned a page load into an error.
 */
export const retryingFetch: typeof fetch = async (input, init) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const retryable = method === "GET" || method === "HEAD";
  const attempts = retryable ? 3 : 1;
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fetch(input, init);
    } catch (err) {
      lastError = err; // network-level failure (DNS, reset, timeout): no response to inspect
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 250 * (i + 1)));
    }
  }
  throw lastError;
};
