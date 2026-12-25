// This module is dynamically imported only after an explicit opt-in.
import { Wllama } from '@wllama/wllama';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex } from '@noble/hashes/utils';
const URL_MODEL =
  'https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/23749fefcc72300e3a2ad315e1317431b06b590a/Qwen3-0.6B-Q8_0.gguf';
const digest = '9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031';
const size = 639446688;
// Keep weights in a temporary browser Blob. No persistent cache or account required.
async function modelFile(progress, signal) {
  const res = await fetch(URL_MODEL, { credentials: 'omit', referrerPolicy: 'no-referrer', signal });
  if (!res.ok || !res.body) throw Error('Could not download model');
  const hash = sha256.create();
  let done = 0;
  const stream = res.body.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        done += chunk.length;
        if (done > size) throw Error('Unexpected model size');
        hash.update(chunk);
        progress('download', Math.floor((100 * done) / size));
        controller.enqueue(chunk);
      },
    }),
    { signal },
  );
  const file = await new Response(stream).blob();
  if (file.size !== size || bytesToHex(hash.digest()) !== digest)
    throw Error('Unexpected model digest');
  return file;
}

export async function loadGenerator(progress, signal) {
  const file = await modelFile(progress, signal);
  signal.throwIfAborted();
  progress('init', 0);
  const model = new Wllama(
    { 'single-thread/wllama.wasm': new URL('./vendor/wllama.wasm', import.meta.url).href },
    { suppressNativeLog: true },
  );
  try {
    await model.loadModel([file], { n_ctx: 1024, n_threads: 1, n_batch: 128, seed: 42 });
    signal.throwIfAborted();
    return {
      release: () => model.exit(),
      async generate(prompt, abortSignal) {
        const count = (await model.tokenize(prompt, true)).length;
        if (count > 870) throw Error('Question exceeds context');
        return await model.createCompletion(prompt, {
          nPredict: 136,
          sampling: { temp: 0, top_k: 1 },
          abortSignal,
        });
      },
    };
  } catch (e) {
    await model.exit().catch(() => {});
    throw e;
  }
}
