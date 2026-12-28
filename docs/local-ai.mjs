// One replaceable binary record. The database never receives user input,
// prompts, answers or model activations. Blocked storage cannot stall startup.
const database = 'jordan-pay-guide-weights-v1';
function entry(platform, value) {
  return new Promise((resolve) => {
    let db,
      done = false;
    function finish(result) {
      clearTimeout(timer);
      done = true;
      db?.close();
      resolve(result);
    }
    const timer = setTimeout(() => finish(), value ? 2500 : 400);
    try {
      if (!platform.indexedDB) return finish();
      const request = platform.indexedDB.open(database, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('model');
      request.onerror = request.onblocked = () => finish();
      request.onsuccess = () => {
        db = request.result;
        if (done) return db.close();
        try {
          const tx = db.transaction('model', value ? 'readwrite' : 'readonly');
          const store = tx.objectStore('model');
          const item = value ? store.put(value, 'current') : store.get('current');
          tx.oncomplete = () => finish(item.result);
          tx.onabort = tx.onerror = () => finish();
        } catch {
          finish();
        }
      };
    } catch {
      finish();
    }
  });
}

export async function readWeights({ url, size, digest }, signal, platform = globalThis) {
  async function valid(bytes) {
    if (!(bytes instanceof ArrayBuffer) || bytes.byteLength !== size) return false;
    const hash = await platform.crypto.subtle.digest('SHA-256', bytes);
    const actual = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join(
      '',
    );
    return actual === digest;
  }
  const saved = await entry(platform);
  if (saved?.digest === digest && (await valid(saved.bytes))) return saved.bytes;
  // The URL changes with the digest. Reuse the normal HTTP cache even if
  // IndexedDB is unavailable. Verify the bytes before loading any tensors.
  for (const cache of ['force-cache', 'reload']) {
    if (signal.aborted) break;
    const response = await platform.fetch(url, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      priority: 'low',
      cache,
    });
    if (!response.ok || response.type === 'opaque') break;
    const declared = Number(response.headers.get('content-length'));
    if (!response.headers.get('content-encoding') && declared && declared !== size) continue;
    const bytes = await response.arrayBuffer();
    if (await valid(bytes)) {
      void entry(platform, { digest, bytes });
      return bytes;
    }
  }
  throw Error('Model file unavailable');
}

// Keep just the most recent request, even when several questions arrive
// before the model is ready. A late result must never change a new answer.
export function startAI(load) {
  let state = 'starting',
    engine,
    listener,
    queued,
    running = false,
    sequence = 0,
    attempts = 0,
    retry;
  const update = (next) => {
    state = next;
    listener?.(state);
  };
  async function drain() {
    if (!engine || running) return;
    running = true;
    try {
      while (queued && engine) {
        const job = queued;
        queued = null;
        if (job.signal.aborted) continue;
        let result;
        try {
          result = await engine.generate(job.request);
        } catch {
          // A worker can be reclaimed by the OS between two questions.
          // Restart once for this request, never repeat failed work forever.
          engine.close?.();
          engine = null;
          if (!job.signal.aborted && job.serial === sequence && !job.retried)
            queued = { ...job, retried: true };
          if (queued) boot();
          else update('fallback');
          break;
        }
        if (job.serial === sequence && !job.signal.aborted) job.apply(result);
      }
    } finally {
      running = false;
    }
  }
  async function boot() {
    clearTimeout(retry);
    update('starting');
    const control = new AbortController();
    const timeout = setTimeout(() => control.abort(), 60000);
    try {
      const canceled = new Promise((_, reject) =>
        control.signal.addEventListener('abort', () => reject(Error('Model timed out')), {
          once: true,
        }),
      );
      engine = await Promise.race([load(control.signal), canceled]);
      attempts = 0;
      update('ready');
      drain();
    } catch {
      update('fallback');
      if (++attempts <= 2) retry = setTimeout(boot, attempts * 5000);
    } finally {
      clearTimeout(timeout);
    }
  }
  function recover() {
    if (state === 'fallback') {
      attempts = 0;
      boot();
    }
  }
  boot();
  return {
    watch(fn) {
      listener = fn;
      fn(state);
    },
    recover,
    run(request, signal, apply) {
      if (signal.aborted) return;
      const serial = ++sequence;
      queued = { request, signal, apply, serial };
      signal.addEventListener(
        'abort',
        () => {
          if (queued?.serial === serial) queued = null;
        },
        { once: true },
      );
      if (state === 'fallback' && attempts === 0) recover();
      drain();
    },
  };
}
