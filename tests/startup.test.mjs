import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, webcrypto } from 'node:crypto';
import { test } from 'node:test';
import { setImmediate as turn } from 'node:timers/promises';
import { startAI, readWeights } from '../docs/local-ai.mjs';
import { firstAnswer } from '../docs/first-answer.mjs';
import { publishedExamples } from '../scripts/published.mjs';
import { buildIndex } from '../docs/retrieval.mjs';

const notes = JSON.parse(readFileSync(new URL('../docs/knowledge.json', import.meta.url)));
const search = buildIndex(notes);
const published = publishedExamples(notes);
function gate() {
  let resolve, reject;
  const waiting = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { waiting, resolve, reject };
}

test('Every published button answers immediately, even before search loads', async () => {
  const loading = gate();
  const ask = firstAnswer(notes, published, () => loading.waiting);
  for (const [q] of published) {
    const result = ask(q);
    assert.equal(result.status, search(q).status, q);
    assert.deepEqual(result.choices, search(q).choices);
    for (const [, followup] of result.choices || []) assert(!(ask(followup) instanceof Promise));
    assert.deepEqual(result.sources, search(q).sources);
    assert.equal(result.answer, search(q).answer);
    assert.equal(result.location, search(q).location, q);
  }
  assert.equal(ask('I’m in Safi.').status, 'clarify');
  assert.equal(ask('What if I don’t have roaming?').sources[0].id, 'travel-support');
  const userText = published[0][0] + ' My code is 000000';
  const early = ask(userText);
  assert(early instanceof Promise);
  loading.resolve({ createSearch: () => search });
  assert.equal((await early).status, 'private');
  assert.equal(
    ask('Still waiting for the cliq transaction to arrive').sources[0].id,
    'cliq-missing',
  );
});

test('A missing full index keeps the catalogue usable and never guesses from a partial match', async () => {
  const ask = firstAnswer(notes, published, async () => {
    throw Error('blocked');
  });
  assert.equal(await ask(published[0][0] + ' with an extra condition'), undefined);
  assert.equal(ask(published[0][0]).status, 'answer');
});

test('Startup happens without asking, queues only the latest question, and suppresses a late result', async () => {
  const launch = gate(),
    first = gate(),
    log = [],
    shown = [],
    states = [];
  const signal = new AbortController().signal;
  const ai = startAI(() => {
    log.push('start');
    return launch.waiting;
  });
  ai.watch((state) => states.push(state));
  assert.deepEqual(log, ['start']);
  const ask = (q) => ai.run(q, signal, (value) => shown.push(value));
  ask('old');
  ask('latest');
  launch.resolve({
    generate: (q) => {
      log.push(q);
      return q === 'latest' ? first.waiting : q;
    },
  });
  await turn();
  assert.deepEqual(log, ['start', 'latest']);
  ask('skip');
  ask('final');
  first.resolve('out of date');
  await turn();
  assert.deepEqual(states, ['starting', 'ready']);
  assert.deepEqual(log, ['start', 'latest', 'final']);
  assert.deepEqual(shown, ['final']);
});

test('Reset and typed changes invalidate both queued and in-progress model work', async () => {
  const loading = gate(),
    answer = gate(),
    calls = [],
    shown = [];
  const ai = startAI(() => loading.waiting);
  const old = new AbortController();
  ai.run('old', old.signal, (v) => shown.push(v));
  old.abort();
  loading.resolve({
    generate: (r) => {
      calls.push(r);
      return answer.waiting;
    },
  });
  await turn();
  const pending = new AbortController();
  ai.run('pending', pending.signal, (v) => shown.push(v));
  pending.abort();
  answer.resolve('stale');
  await turn();
  assert.deepEqual(calls, ['pending']);
  assert.deepEqual(shown, []);
});

test('A failed launch can recover automatically and process the original request once', async () => {
  let attempts = 0;
  const states = [],
    shown = [];
  const ai = startAI(async () => {
    if (!attempts++) throw Error('offline');
    return { generate: (r) => r };
  });
  ai.watch((s) => states.push(s));
  ai.run('late', new AbortController().signal, (v) => shown.push(v));
  await turn();
  ai.recover();
  ai.recover();
  await turn();
  assert.deepEqual(states, ['starting', 'fallback', 'starting', 'ready']);
  assert.deepEqual(shown, ['late']);
  assert.equal(attempts, 2);
});

test('OS termination restarts the worker once, without looping when the job keeps failing', async () => {
  let loads = 0;
  const states = [],
    shown = [];
  const ai = startAI(async () => {
    loads++;
    return {
      generate: (r) => {
        if (loads < 2 || r === 'bad') throw Error('worker lost');
        return r;
      },
    };
  });
  ai.watch((state) => states.push(state));
  const submit = (q) => ai.run(q, new AbortController().signal, (v) => shown.push(v));
  submit('one');
  await turn();
  assert.equal(loads, 2);
  submit('bad');
  await turn();
  assert.equal(loads, 3);
  assert.equal(states.at(-1), 'fallback');
  submit('two');
  await turn();
  assert.deepEqual(shown, ['one', 'two']);
  assert.equal(states.at(-1), 'ready');
});

const bytes = Uint8Array.from([5, 6, 7]);
const digest = createHash('sha256').update(bytes).digest('hex');
const asset = {
  size: bytes.length,
  url: new URL('https://example.invalid/guide.bin?v=' + digest),
  digest,
};
test('Without persistent storage, verify a public download and retry a corrupt cached response', async () => {
  const methods = [];
  const platform = {
    crypto: webcrypto,
    get indexedDB() {
      throw Error('disabled');
    },
    async fetch(url, options) {
      assert.equal(url, asset.url);
      assert.equal(options.credentials, 'omit');
      assert.equal(options.referrerPolicy, 'no-referrer');
      assert.equal(options.body, undefined);
      methods.push(options.cache);
      return new Response(methods.length === 1 ? Uint8Array.of(9, 9, 9) : bytes);
    },
  };
  assert.deepEqual(
    new Uint8Array(await readWeights(asset, new AbortController().signal, platform)),
    bytes,
  );
  assert.deepEqual(methods, ['force-cache', 'reload']);
});

test('Truncation, wrong content, failed requests and cancellation never reach inference', async () => {
  for (const build of [
    () => new Response(bytes.slice(1)),
    () => new Response(new Uint8Array(3)),
    () => new Response(null, { status: 403 }),
  ]) {
    await assert.rejects(
      readWeights(asset, new AbortController().signal, { crypto: webcrypto, fetch: build }),
    );
  }
  const abort = new AbortController();
  abort.abort();
  let network = false;
  await assert.rejects(
    readWeights(asset, abort.signal, {
      crypto: webcrypto,
      fetch() {
        network = true;
      },
    }),
  );
  assert(!network);
});
