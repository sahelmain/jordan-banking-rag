import { readWeights, startAI } from './local-ai.mjs';

// Digest and length come from the static build. Launch on page open,
// independently of the form, fonts, notes and location index.
const asset = {
  url: new URL('./guide.bin?v=' + MODEL_HASH, import.meta.url),
  digest: MODEL_HASH,
  size: MODEL_SIZE,
};

function launchWorker() {
  let worker;
  try {
    worker = new Worker(new URL('./worker.mjs', import.meta.url), {
      type: 'module',
      name: 'Pay Guide',
    });
  } catch {
    return null;
  }
  let sequence = 0,
    failed = false,
    job;
  function close() {
    failed = true;
    worker.terminate();
    if (job) {
      clearTimeout(job.timer);
      job.reject(Error('Model worker interrupted'));
      job = null;
    }
  }
  worker.onerror = (event) => {
    event.preventDefault();
    close();
  };
  worker.onmessageerror = close;
  worker.onmessage = ({ data }) => {
    if (!job || data.serial !== job.serial) return;
    if (data.failed) return close();
    clearTimeout(job.timer);
    job.resolve(data.ready ? data.backend : data.result);
    job = null;
  };
  function send(data) {
    return new Promise((resolve, reject) => {
      if (failed || job) return reject(Error('Worker not available'));
      job = { resolve, reject, serial: ++sequence, timer: setTimeout(close, 15000) };
      try {
        worker.postMessage({ ...data, serial: sequence });
      } catch {
        close();
      }
    });
  }
  return { load: (bytes) => send({ bytes }), generate: (request) => send({ request }), close };
}

async function load(signal) {
  const worker = launchWorker();
  const abort = () => worker?.close();
  signal.addEventListener('abort', abort, { once: true });
  try {
    const bytes = await readWeights(asset, signal);
    if (signal.aborted) throw Error('Startup interrupted');
    if (worker) {
      try {
        await worker.load(bytes);
        return worker;
      } catch {
        worker.close();
      }
    }
    if (signal.aborted) throw Error('Startup interrupted');
    // Worker policy can be stricter than the policy for same-origin scripts.
    const { init } = await import('./worker.mjs');
    const model = await init(bytes);
    return {
      async generate(request) {
        // Let the answer paint before using the main thread.
        await new Promise((resolve) => setTimeout(resolve, 32));
        return model.generate(request);
      },
    };
  } catch (error) {
    worker?.close();
    throw error;
  } finally {
    signal.removeEventListener('abort', abort);
  }
}

export const localAI = startAI(load);
window.addEventListener('online', () => localAI.recover());
window.addEventListener('pageshow', (e) => {
  if (e.persisted) localAI.recover();
});
