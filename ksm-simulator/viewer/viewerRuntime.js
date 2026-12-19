// The same viewer runs at / locally and below /session-viewer/ in the dashboard.
// Keep its API and assets inside that mount, away from the dashboard's own API.
let localViewerAssetUrls = null;

export function installLocalViewerAssetUrls(urls) {
  localViewerAssetUrls = urls;
}

export function resolveViewerUrl(input, moduleUrl = import.meta.url) {
  if (typeof input !== 'string' || !input.startsWith('/') || input.startsWith('//')) return input;
  if (localReplaySource) {
    const embedded = localViewerAssetUrls?.[input.split(/[?#]/, 1)[0]];
    if (embedded) return embedded;
  }
  try {
    return new URL('.' + input, new URL('../', moduleUrl)).href;
  } catch {
    return input;
  }
}

let localReplaySource = null;

// The phone host installs a validated selected-round source BEFORE importing
// app.js. Teardown is fenced so a closing old player cannot detach a new one.
export function installLocalReplaySource(source) {
  if (!source || typeof source.fetch !== 'function' || typeof source.dispose !== 'function')
    throw new Error('A local replay source is required');
  localReplaySource?.dispose();
  localReplaySource = source;
  return () => {
    source.dispose();
    if (localReplaySource === source) localReplaySource = null;
  };
}

export function isReadOnlyViewer(document = globalThis.document) {
  return localReplaySource !== null || document?.documentElement?.dataset?.viewerMode === 'sample';
}

export function isLocalReplayViewer() {
  return localReplaySource !== null;
}

export const viewerUrl = (input) => resolveViewerUrl(input);

export async function viewerFetch(input, options) {
  if (localReplaySource) {
    return localReplaySource.fetch(input, options);
  }
  const method = (
    options?.method ||
    (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')
  ).toUpperCase();
  if (isReadOnlyViewer() && !['GET', 'HEAD'].includes(method)) {
    throw new Error('This example is read-only. Changes are not saved to the shared recording.');
  }
  const url = viewerUrl(input);
  if (
    isReadOnlyViewer() &&
    typeof input === 'string' &&
    /^\/api\/(sessions|session\.json|videos|rider-stance)(?:\?|$)/.test(input)
  ) {
    return fetchDemoResource(url, options);
  }
  return globalThis.fetch(url, options);
}

// Retry only read-only demo downloads; a stalled first connection must not strand Play.
export async function fetchDemoResource(
  input,
  options = {},
  fetcher = globalThis.fetch,
  timeoutMs = 20000,
) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const forwardAbort = () => controller.abort(options.signal.reason);
    if (options.signal?.aborted) throw options.signal.reason;
    options.signal?.addEventListener('abort', forwardAbort, { once: true });
    const timeout = setTimeout(
      () => controller.abort(new Error('Demo request timed out')),
      timeoutMs,
    );
    try {
      const response = await fetcher(input, { ...options, signal: controller.signal });
      clearTimeout(timeout);
      if (![408, 502, 503, 504].includes(response.status) || attempt === 2) return response;
      await response.body?.cancel();
    } catch (error) {
      if (options.signal?.aborted || attempt === 2) throw error;
    } finally {
      clearTimeout(timeout);
      // Keep the caller's abort connected to a successfully streaming response.
      // The once-only listener is released when the next run cancels that request.
    }
    options.signal?.removeEventListener('abort', forwardAbort);
    await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
  }
}
