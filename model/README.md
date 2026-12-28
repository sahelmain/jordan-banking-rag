# Jordan Pay Guide model

This English text-to-text transformer runs on the visitor’s device. It is a specialized adaptation of [Google’s T5-Efficient-Tiny](https://huggingface.co/google/t5-efficient-tiny/tree/3441d7e8bf3f89841f366d39452b95200416e4a9), distributed under [Apache 2.0](LICENSE.txt) with a [notice of modifications](NOTICE.txt). The [published file](guide.bin) contains weights, a tokenizer vocabulary, topic phrases and word weights. It contains no executable code.

| Property | Published version |
| --- | --- |
| Parameters | 952,064 with tied embeddings |
| Architecture | Two encoder and two decoder blocks, width 128, four attention heads, feed-forward width 256 |
| Vocabulary | 2,304 pieces selected from the upstream tokenizer |
| Storage | 4-bit matrices in groups of 32 with half-precision scales, small tensors in float32 |
| Size | 615,180 bytes |
| SHA-256 | `d201530621a47011cfdda9532cc6c35a2c3abf8e15609e701a38fdfd5422ce8d` |

## What it does

The page renders cited answers independently of model startup. The [browser model](../bankrag/generator.mjs) handles two tasks.

1. Given `find` and the question, it generates a short search phrase token by token. Only a complete phrase in the topic dictionary is eligible. The model can abstain.
2. When the topic agrees with a retrieved note, the decoder reads that passage and the question. It chooses among the sentence numbers in the note. The [display checks](../docs/grounding.mjs) require topic and position scores of at least 0.60 and 0.70 respectively, plus independent word support. The scores have not been calibrated as probabilities of correctness.

The model can highlight a sentence in the existing answer. It cannot supply its own payment instructions, amounts or links. The complete source text stays visible even when a sentence is highlighted. The guide skips emphasis on travel, fees and limits. Unanswered questions and questions flagged for privacy stay out of the model.

The browser [checks the model digest](../docs/local-ai.mjs) and can keep a single copy in IndexedDB. The cache record holds the weights and their digest. It contains no user input or chat history. If browser storage is blocked, the guide can use the HTTP cache. A worker runs [the engine](../bankrag/t5.mjs) with [WebAssembly SIMD](../bankrag/matrix.wat) or JavaScript. If worker creation fails, inference can run on the page after the answer is shown.

## Training and evaluation

[Preparation](prepare.py) combines the guide’s example queries with [templates](examples.txt), [variations](variations.txt) and [colloquial examples](colloquial.txt). There are 3,255 distinct training examples before augmentation and 48 targets including an out-of-scope label. The training script excludes normalized exact matches from the everyday, follow-up, contrast, boundary, regression and two scenario files. Training uses synthetic examples and public guidance. No customer questions are collected.

[Training](train.py) retains the first and last blocks of each stack, reduces the hidden dimensions and alternates topic generation with passage-conditioned sentence selection for 6,900 steps. Each batch has 24 examples. [Export](pack.py) quantizes matrices and includes [word weights](support.py) computed from the training examples and the source notes.

Run `npm run eval:ai` from the repository root to compare source retrieval, independent topic matches and displayed sentence selections. The development sets informed the retrieval rules and model choices. Similar wording can appear across sets. Use the [reported results](../README.md#on-device-model) as regression checks. They do not predict accuracy on new questions. A highlight can be wrong, so the guide retains the full answer and citations.

## Train and compare a new checkpoint

The website and its normal build use the committed binary. Retraining requires Python and downloads the pinned upstream files once. [The fetch script](fetch.py) verifies their hashes. These commands run from the repository root.

~~~sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r model/requirements.txt
.venv/bin/python model/fetch.py .venv/t5
.venv/bin/python model/prepare.py
.venv/bin/python model/train.py .venv/t5 .venv/out
.venv/bin/python model/pack.py .venv/out/step6900.pt .venv/candidate.bin
npm ci --ignore-scripts
npm run eval:ai
npm run eval:ai -- .venv/candidate.bin
~~~

The released weights came from a CPU run with Python 3.12.7, PyTorch 2.7.1 and Transformers 4.57.1 on Apple Silicon. Two runs with three threads and the default seeds produced identical bytes on that machine. The training requirements now use newer libraries. The exporter still produces the release hash from the original checkpoint, but retraining can produce different weights.

Compare the two evaluation reports before choosing a candidate. Review any change in topic agreement, sentence relevance and file size. If you replace `model/guide.bin`, update the digest and results in the documentation. Run `npm test`, `npm run eval:ai`, `npm run build` and `npm run test:site`. The build computes the size and versioned URL from the binary.
