# Jordan Pay Guide

[Open the live assistant](https://sahelmain.github.io/jordan-banking-rag/) · [Inspect the source notes](docs/knowledge.json) · [Run the evaluation](eval/run.mjs)

**What happens if a CliQ transfer goes to the wrong person?** That question needs a different answer from “What if the transfer never arrived?” This English-language assistant matches each question to a specific note about payments in Jordan and links to the original JoPACC guidance.

![Jordan Pay Guide with the Amman skyline, search field and four payment categories](assets/preview.png)

## Try it

- **CliQ** — What happens if I send money to the wrong person?
- **Mobile wallets** — I lost my phone. How do I freeze my wallet?
- **Bill payments** — Can I check a bill amount before paying?
- **IBAN** — How many characters are in a Jordanian IBAN?
- **Compare services** — What is the difference between CliQ and JoMoPay?

The guide starts in retrieval mode, with no model download. To try retrieval-augmented generation (RAG), select **On-device AI** and **Download and run Qwen3**. Use a recent desktop version of Chrome with enough memory and bandwidth for approximately 640 MB per session. Questions and model inference stay in the tab. The hosting services see normal page and model download requests.

## How an answer is produced

1. [Input handling](docs/retrieval.mjs) screens for account actions, common private data patterns and unsupported financial questions. Avoid sharing any real identifiers. Pattern checks cannot recognize everything.
2. The browser searches 41 English notes on CliQ, JoMoPay, eFAWATEERcom and IBANs. An exact FAQ lookup handles the examples. Other questions use normalized phrases, domain synonyms, document-frequency weighting and character trigrams. Low scores or near ties can trigger abstention. A comparison can retrieve two notes.
3. In AI mode the [generator](bankrag/generator.mjs) checks the downloaded model against a pinned SHA-256 digest and runs [Qwen3 0.6B Q8](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF) with [wllama](https://github.com/ngxson/wllama) in a WebAssembly worker. The [prompt](docs/grounding.mjs) includes the question and only the retrieved evidence.
4. Generation is **extractive**. Qwen3 selects the shortest relevant sentences and the app checks them against the retrieved notes. The app accepts complete sentences in source order, checks for missing conditions and requires evidence from each source in a comparison. It uses the original wording and adds links directly from the index. If the check fails, the reader sees the full notes. A matching sentence can still be irrelevant or incomplete.

## Run locally

Use Node.js 20 or newer, npm and Python 3 for the local static file server.

```sh
git clone https://github.com/sahelmain/jordan-banking-rag.git
cd jordan-banking-rag
npm ci --ignore-scripts
npm start
```

Open [localhost on port 8080](http://127.0.0.1:8080). No API key is needed. To inspect retrieval and see the exact model prompt without downloading the model, run the CLI.

```sh
npm run ask -- "Can I use CliQ abroad?" --prompt
npm test
npm run eval -- --check
npm run eval:holdback -- --check --verbose
```

Use only fictional examples in the CLI. Shells may retain typed commands.

## Evaluation and limits

The [regression set](eval/regression.json) contains 40 questions with a target document and 12 requests that should be declined or clarified. The initial English search selected the expected source for 21 of 40 questions and abstained correctly on 10 of 12. Refining the domain vocabulary, ranking and thresholds improved those counts to **40 of 40** and **12 of 12**. These examples informed the changes. They measure retrieval on known cases and cannot establish accuracy on new questions or the factual quality of generated answers.

The [leave-one-out diagnostic](eval/leave-one-out.mjs) removes each example from the index before asking it, then rebuilds term weights. Of 167 questions, **154** retrieved the intended note first (92.2%), **9** produced no answer and **4** retrieved another note. This is a development diagnostic on the same topic collection. The vocabulary and ranking have been tuned using its results. Run with `--verbose` to see every miss.

A separate browser check ran Qwen3 on ten questions. It returned two shorter excerpts and seven full notes that passed the sentence check. One paraphrase was discarded. These observations check the local generation path and do not measure general accuracy.

The [checks](tests/guide.test.mjs) also cover source URLs, privacy handling, comparisons, model prompts and draft rejection. The [Pages workflow](.github/workflows/pages.yml) runs the checks and publishes the static build. It does not download weights or test a browser LLM.

## Sources and scope

The data is a curated snapshot of [JoPACC’s CliQ FAQs](https://www.jopacc.com/faqs/cliq-faqs?page=0), [mobile wallet services](https://www.jopacc.com/what-we-do/services-products/mobile-wallets), [bill payment channels](https://www.jopacc.com/what-we-do/systems-platforms/bill-payment-system-efawateercom/efawateercom-payment-channels), [IBAN confirmation](https://www.jopacc.com/what-we-do/services-products/iban-confirmation) and additional public pages and handbook sections listed in the source library. Each note is an English paraphrase. Reference links can be temporarily unavailable. Check current terms with the service provider.

Independent portfolio project by [Sahel Azzam](https://github.com/sahelmain). No affiliation with JoPACC, banks or payment providers. This application cannot access accounts, verify a specific transaction or move money.
