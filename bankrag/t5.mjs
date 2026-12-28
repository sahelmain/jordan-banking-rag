// Inference for the adapted T5-Efficient-Tiny checkpoint in model/.
// This module accepts model bytes from the verified loader. It never fetches
// resources, persists text, or executes code from a weight file.
const WIDTH = 128,
  HEADS = 4,
  CHANNELS = 32,
  ENCODER_LAYERS = 2,
  DECODER_LAYERS = 2;
const HIDDEN = 256,
  PARAMETERS = 952064,
  LIMIT = 192;
const FLOAT_BYTES = 4;
const rowSpace = HIDDEN * LIMIT * FLOAT_BYTES;
const inputOffset = PARAMETERS * FLOAT_BYTES;
const outputOffset = inputOffset + rowSpace;
const memoryBytes = outputOffset + rowSpace;
const floats = (n) => new Float32Array(n);

function tokenizer(vocabulary) {
  const pieces = new Map(vocabulary.map(([p, score], index) => [p, { index, score }]));
  const longest = Math.max(...vocabulary.map(([p]) => p.length));
  function word(value, result) {
    const s = '▁' + value;
    const scores = new Float64Array(s.length + 1).fill(-Infinity);
    scores[0] = 0;
    const ids = new Uint16Array(s.length + 1),
      prev = new Uint16Array(s.length + 1);
    for (let i = 0; i < s.length; i++) {
      const end = Math.min(i + longest, s.length);
      for (let j = i + 1; j <= end; j++) {
        const piece = pieces.get(s.slice(i, j));
        if (piece && scores[i] + piece.score > scores[j]) {
          scores[j] = scores[i] + piece.score;
          ids[j] = piece.index;
          prev[j] = i;
        }
      }
    }
    const chain = [];
    for (let i = s.length; i > 0; i = prev[i]) chain.push(ids[i]);
    for (let k = chain.length - 1; k >= 0; k--) result.push(chain[k]);
  }
  return (text) => {
    const words =
      text
        .normalize('NFKD')
        .toLowerCase()
        .replace(/['’‘ʼʻ]/g, '')
        .match(/[a-z0-9]+/g) || [];
    const tokens = [];
    for (const part of words) {
      word(part, tokens);
      if (tokens.length >= LIMIT) break;
    }
    return [...tokens.slice(0, LIMIT - 1), 1];
  };
}

// All scales are finite positive binary16 values. The packed format stores
// one scale per group and two unsigned four-bit weights per byte for Q4.
function scale(bits) {
  const exponent = (bits >> 10) & 31;
  if (bits >= 31744) throw Error('Invalid model scale');
  const fraction = bits & 1023;
  return exponent === 0 ? fraction * 2 ** -24 : (1024 + fraction) * 2 ** (exponent - 25);
}
function unpack(bytes, buffer) {
  const view = new DataView(bytes);
  if (view.getUint32(0, false) !== 0x4a504731) throw Error('Invalid model file');
  const header = view.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, header)));
  const { group, weights, vocab, phrases, support } = meta;
  if (meta.version !== 1 || vocab.length !== 2304 || ![16, 32, 64, 128].includes(group))
    throw Error('Invalid model parameters');
  const tensors = Object.create(null);
  let offset = header + 8,
    cursor = 0;
  for (const [key, [bits, count]] of Object.entries(weights)) {
    const out = new Float32Array(buffer, cursor * 4, count);
    if (bits === 32) {
      out.set(new Float32Array(bytes, offset, count));
      offset += count * 4;
    } else {
      if (![4, 8].includes(bits) || count % group !== 0) throw Error('Invalid model matrix');
      const scales = new Uint16Array(bytes, offset, count / group);
      offset += scales.byteLength;
      const data = new Uint8Array(bytes, offset, (count * bits) / 8);
      for (let g = 0, i = 0; g < scales.length; g++) {
        const v = scale(scales[g]),
          end = i + group;
        if (bits === 4) {
          for (; i < end; i += 2) {
            const b = data[i >> 1];
            out[i] = ((b & 15) - 7) * v;
            out[i + 1] = ((b >> 4) - 7) * v;
          }
        } else {
          for (; i < end; i++) out[i] = (data[i] - 127) * v;
        }
      }
      offset += data.byteLength;
    }
    cursor += count;
    tensors[key] = out;
  }
  if (cursor !== PARAMETERS || offset !== bytes.byteLength) throw Error('Incomplete weights');
  return { tensors, vocab, phrases, support };
}

// SIMD is an acceleration, not a device requirement. The same weights
// and T5 layers also work in a worker with standard typed arrays.
async function matrix(wasm) {
  if (wasm && typeof WebAssembly !== 'undefined') {
    try {
      const memory = new WebAssembly.Memory({ initial: Math.ceil(memoryBytes / 65536) });
      const { instance } = await WebAssembly.instantiate(wasm, { env: { memory } });
      const input = new Float32Array(memory.buffer, inputOffset, rowSpace / 4);
      const output = new Float32Array(memory.buffer, outputOffset, rowSpace / 4);
      return {
        buffer: memory.buffer,
        backend: 'simd',
        project(x, w, width = WIDTH) {
          const rows = x.length / width,
            cols = w.length / width;
          input.set(x);
          instance.exports.project(inputOffset, w.byteOffset, outputOffset, rows, cols, width);
          return output.slice(0, rows * cols);
        },
      };
    } catch {
      /* SIMD or WebAssembly is unavailable. */
    }
  }
  return {
    buffer: new ArrayBuffer(inputOffset),
    backend: 'js',
    project(x, w, width = WIDTH) {
      const rows = x.length / width,
        cols = w.length / width;
      const dst = floats(rows * cols);
      for (let c = 0; c < cols; c++)
        for (let i = 0; i < rows; i++) {
          let sum = 0;
          for (let j = 0, k = c * width, p = i * width; j < width; j++) sum += x[p + j] * w[k + j];
          dst[i * cols + c] = sum;
        }
      return dst;
    },
  };
}

function norm(x, gain) {
  const dst = floats(x.length);
  for (let i = 0; i < x.length; i += WIDTH) {
    let ss = 0;
    for (let k = i; k < i + WIDTH; k++) ss += x[k] * x[k];
    const factor = 1 / Math.sqrt(ss / WIDTH + 1e-6);
    for (let d = 0; d < WIDTH; d++) dst[i + d] = gain[d] * x[i + d] * factor;
  }
  return dst;
}
function add(x, delta) {
  for (let i = 0; i < x.length; i++) x[i] += delta[i];
}
// T5 learns a different bias for each distance bucket. The second
// half of the bidirectional encoder's table represents future tokens.
function distances(bidirectional) {
  const count = bidirectional ? 16 : 32;
  const half = count / 2;
  const buckets = new Uint8Array(2 * LIMIT);
  for (let d = -LIMIT; d < LIMIT; d++) {
    const n = bidirectional ? Math.abs(d) : Math.max(-d, 0);
    const bucket =
      n < half
        ? n
        : Math.min(
            count - 1,
            half + Math.floor((Math.log(n / half) / Math.log(128 / half)) * half),
          );
    buckets[d + LIMIT] = HEADS * (bucket + (bidirectional && d > 0 ? count : 0));
  }
  return buckets;
}
const twoWay = distances(true),
  past = distances(false);
function attend(q, k, v, len, bias = null, at = 0, offsets = twoWay) {
  const dst = floats(q.length),
    scores = floats(len);
  for (let row = 0; row < q.length / WIDTH; row++)
    for (let head = 0; head < HEADS; head++) {
      const i = row * WIDTH + head * CHANNELS;
      let peak = -Infinity;
      for (let j = 0; j < len; j++) {
        const start = j * WIDTH + head * CHANNELS;
        let value = bias ? bias[offsets[LIMIT + j - row - at] + head] : 0;
        for (let d = 0; d < CHANNELS; d++) value += q[i + d] * k[start + d];
        scores[j] = value;
        peak = Math.max(peak, value);
      }
      let total = 0;
      for (let j = 0; j < len; j++) total += scores[j] = Math.exp(scores[j] - peak);
      for (let j = 0; j < len; j++) {
        const weight = scores[j] / total,
          start = j * WIDTH + head * CHANNELS;
        for (let d = 0; d < CHANNELS; d++) dst[i + d] += weight * v[start + d];
      }
    }
  return dst;
}

export async function createEngine(bytes, wasm) {
  const { project, buffer, backend } = await matrix(wasm);
  const { tensors: w, vocab, phrases, support } = unpack(bytes, buffer);
  const encode = tokenizer(vocab);
  const embedding = w.shared;
  function embed(ids) {
    const result = floats(ids.length * WIDTH);
    ids.forEach((id, i) => result.set(embedding.subarray(id * WIDTH, (id + 1) * WIDTH), i * WIDTH));
    return result;
  }
  function feedForward(x, path) {
    const u = project(norm(x, w[path + 'layer_norm']), w[path + 'DenseReluDense.wi']);
    for (let i = 0; i < u.length; i++) if (u[i] < 0) u[i] = 0;
    add(x, project(u, w[path + 'DenseReluDense.wo'], HIDDEN));
  }
  function encoder(ids) {
    const x = embed(ids);
    const bias = w['encoder.block.0.layer.0.SelfAttention.relative_attention_bias'];
    for (let i = 0; i < ENCODER_LAYERS; i++) {
      const path = 'encoder.block.' + i + '.layer.';
      const key = path + '0.SelfAttention.';
      const z = norm(x, w[path + '0.layer_norm']);
      const a = attend(
        project(z, w[key + 'q']),
        project(z, w[key + 'k']),
        project(z, w[key + 'v']),
        ids.length,
        bias,
      );
      add(x, project(a, w[key + 'o']));
      feedForward(x, path + '1.');
    }
    return norm(x, w['encoder.final_layer_norm']);
  }
  // The decoder reuses keys and values within one generation. No question,
  // prompt or attention state survives in the model's cache between requests.
  function decoder(ids) {
    if (!ids.length || ids.length > LIMIT) throw Error('Invalid sequence length');
    const context = encoder(ids);
    const cache = Array.from({ length: DECODER_LAYERS }, (_, i) => {
      const key = 'decoder.block.' + i + '.layer.1.EncDecAttention.';
      return {
        keys: floats(LIMIT * WIDTH),
        values: floats(LIMIT * WIDTH),
        k: project(context, w[key + 'k']),
        v: project(context, w[key + 'v']),
      };
    });
    let at = 0;
    return (token) => {
      if (at >= LIMIT) throw Error('Decoder limit');
      const x = embed([token]);
      for (let i = 0; i < DECODER_LAYERS; i++) {
        const path = 'decoder.block.' + i + '.layer.';
        const c = cache[i],
          self = path + '0.SelfAttention.',
          cross = path + '1.EncDecAttention.';
        const z = norm(x, w[path + '0.layer_norm']);
        c.keys.set(project(z, w[self + 'k']), at * WIDTH);
        c.values.set(project(z, w[self + 'v']), at * WIDTH);
        const a = attend(
          project(z, w[self + 'q']),
          c.keys,
          c.values,
          at + 1,
          w['decoder.block.0.layer.0.SelfAttention.relative_attention_bias'],
          at,
          past,
        );
        add(x, project(a, w[self + 'o']));
        const query = project(norm(x, w[path + '1.layer_norm']), w[cross + 'q']);
        add(x, project(attend(query, c.k, c.v, ids.length), w[cross + 'o']));
        feedForward(x, path + '2.');
      }
      at++;
      const scores = project(norm(x, w['decoder.final_layer_norm']), embedding);
      for (let i = 0; i < scores.length; i++) scores[i] /= Math.sqrt(WIDTH);
      return scores;
    };
  }
  return { backend, encode, decoder, phrases, support };
}
