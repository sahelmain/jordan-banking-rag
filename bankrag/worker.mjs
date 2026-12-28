import { createGenerator } from './generator.mjs';
import kernel from './matrix.wat';

export function init(bytes) {
  return createGenerator(bytes, kernel);
}

// The same bundle can run in a tab if worker creation is blocked.
if (typeof self !== 'undefined' && typeof document === 'undefined') {
  let model;
  self.onmessage = async ({ data }) => {
    try {
      if (data.bytes) {
        model = await init(data.bytes);
        self.postMessage({ serial: data.serial, ready: true, backend: model.backend });
      } else {
        const result = model.generate(data.request);
        self.postMessage({ serial: data.serial, result });
      }
    } catch {
      self.postMessage({ failed: true, serial: data.serial });
    }
  };
}
