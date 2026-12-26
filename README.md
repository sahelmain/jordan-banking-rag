# Jordan Pay Guide

[Open the live assistant](https://sahelmain.github.io/jordan-banking-rag/) · [Inspect the source notes](docs/knowledge.json) · [Run the evaluation](eval/run.mjs)

Jordan Pay Guide answers questions in English about payments in Jordan. Choose a question, describe a problem in your own words or [browse all 45 questions](https://sahelmain.github.io/jordan-banking-rag/#all-questions). Each answer links to its source.

![Jordan Pay Guide with six quick questions below the search box](assets/preview.png)

## Try it

- [My CliQ transfer hasn’t arrived. What should I do?](https://sahelmain.github.io/jordan-banking-rag/#ask-cliq-missing)
- [What if I sent CliQ to the wrong person?](https://sahelmain.github.io/jordan-banking-rag/#ask-cliq-wrong-recipient)
- [Can I use CliQ while abroad?](https://sahelmain.github.io/jordan-banking-rag/#banking-abroad)
- [How do I open a mobile wallet online?](https://sahelmain.github.io/jordan-banking-rag/#ask-wallet-registration)
- [Can I pay my electricity bill online?](https://sahelmain.github.io/jordan-banking-rag/#ask-bills-categories)
- [What is an IBAN?](https://sahelmain.github.io/jordan-banking-rag/#ask-iban-purpose)

[All 45 direct links](QUESTIONS.md) · [Can I send money abroad with CliQ?](https://sahelmain.github.io/jordan-banking-rag/#send-abroad)

Typing a few words such as **waiting**, **lost phone** or **electricity** brings up suggestions. Selecting a question runs the same checks as typing it. The guide can explain who to contact about a payment. It cannot see your account or trace a transfer.

Type a location or try one of these examples.

- [“I’m in São Paulo, Brazil.”](https://sahelmain.github.io/jordan-banking-rag/#city-example) opens the dated guidance on app access abroad. Three follow-ups are visible immediately. Expand **More about app access and payments** for six more.
- [“I’m in Japan. Can I use CliQ to pay someone in Amman?”](https://sahelmain.github.io/jordan-banking-rag/#country-example) shows separate sources for opening the app and where the money can go.
- [“I’m in Safi.”](https://sahelmain.github.io/jordan-banking-rag/#which-place) asks whether you mean a place in Jordan. Add a country, as in “Safi, Morocco”, to skip that question.

Each button asks a complete question. The guide uses only the location you type for the current question. It never requests GPS permission or sends the name to a geocoding service.

The guide starts in retrieval mode, with no model download. To try retrieval-augmented generation (RAG), select **On-device AI** and **Download and run Qwen3**. Use a recent desktop version of Chrome with enough memory and bandwidth for approximately 640 MB per session. Questions and model inference stay in the tab. The hosting services see normal page and model download requests.

## How an answer is produced

1. [Input handling](docs/retrieval.mjs) screens for account actions, common private data patterns and unsupported financial questions. Avoid sharing any real identifiers. Pattern checks cannot recognize everything.
2. The [question picker](docs/questions.mjs) ranks existing questions by topic, keywords and partial words. Only predefined links can open a question. The guide keeps typed questions out of the URL.
3. The browser searches 42 payment notes on CliQ, JoMoPay, eFAWATEERcom and IBANs. An exact FAQ lookup handles the examples. For other questions the guide uses rules for common payment problems, normalized phrases, domain synonyms, document-frequency weighting and character trigrams. Low scores or near ties can trigger abstention. Three additional dated notes cover access from abroad. A separate rule distinguishes the traveler’s location from a payment destination and retrieves both sources when appropriate.
4. In AI mode the [generator](bankrag/generator.mjs) checks the downloaded model against a pinned SHA-256 digest and runs [Qwen3 0.6B Q8](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF) with [wllama](https://github.com/ngxson/wllama) in a WebAssembly worker. The [prompt](docs/grounding.mjs) includes the question and only the retrieved evidence.
5. Generation is **extractive**. Qwen3 selects the shortest relevant sentences and the app checks them against the retrieved notes. The app accepts complete sentences in source order, checks for missing conditions and requires evidence from each source in a comparison. It uses the original wording and adds links directly from the index. If the check fails, the reader sees the full notes. A matching sentence can still be irrelevant or incomplete. For questions about access abroad, the interface always displays the full dated guidance without asking the model to shorten it.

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
npm run eval:places
npm run eval:holdback -- --check --verbose
```

Use only fictional examples in the CLI. Shells may retain typed commands.

## Evaluation and limits

The [regression set](eval/regression.json) contains 62 cases, including 10 covering the new access rules and their boundaries. The guide retrieved the expected first source on **47 of 47** answerable questions and declined or clarified **15 of 15** unsupported requests. These examples informed development. They cannot establish accuracy on new questions or the factual quality of generated answers.

The [leave-one-out diagnostic](eval/leave-one-out.mjs) removes each example before rebuilding the index. Of 181 questions, **179** retrieved the intended note first (98.9%) and **2** asked for clarification. All 10 travel examples retrieved the intended note. The rules were tuned using these examples and remain active during the diagnostic. Run with `--verbose` to see every miss.

The [question picker tests](tests/questions.test.mjs) check all 45 choices, the six starter buttons and keyword searches. The [everyday questions](tests/quick-scenarios.json) add 257 regression cases covering informal wording, missing transfers, similar problems and account safety.

The [payment scenarios](tests/payment-scenarios.json) add 150 questions to `npm test`. They cover travelers, overseas recipients, missing SIM cards, basic phones, personal balances and transaction requests. The [tests](tests/intent.test.mjs) check the source IDs in order or the expected refusal. Two local-trip controls only check that the guide avoids foreign-access advice. These questions helped tune the rules. They never enter the search index.

The [location tests](tests/places.test.mjs) cover all country names, listed capitals, alternative spellings, local trips, overseas recipients and the choices shown for ambiguous names. Run [the extended evaluation](eval/places.mjs) with `npm run eval:places` to exercise every stored locality spelling paired with its country. On the December 2026 snapshot, 177,042 of 177,042 checks passed. The test uses templated questions and the same place list as the guide. It checks which sources or prompts appear. It cannot establish accuracy on unfamiliar wording, verify the underlying geography or tell you whether your bank will let you sign in.

In a Chrome check with on-device AI enabled before the location update, 12 questions reached Qwen3. Two returned shorter excerpts, six kept the full source text and four fell back to the original guidance because the draft failed validation. Nine travel questions kept the complete dated notes. Five questions involving private details, account actions or unsupported topics received no sourced answer.

The [core checks](tests/guide.test.mjs) also cover source URLs, privacy handling, comparisons, model prompts and draft rejection. The [Pages workflow](.github/workflows/pages.yml) runs the tests, checks both evaluations and publishes the static build. Browser and model checks run separately.

## Place names and updates

The [offline index](docs/place-data.mjs) adapts the [GeoNames export](https://download.geonames.org/export/dump/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The 26 December 2026 snapshot covers all 249 ISO 3166-1 countries and territories plus Kosovo. It includes 34,312 usable city and locality records from the worldwide `cities15000` file and supplements them with 1,753 populated-place records from Jordan. Some of those local records overlap. The [compiler](scripts/compile-places.mjs) skips a duplicate marker, normalizes names, selects alternate spellings and removes repeats within each country. This produces 58,520 locality-name and country pairs, including districts and spelling variants. No coordinates or personal data are needed.

The [matcher](docs/places.mjs) looks for the longest name in an English question and distinguishes Jordan from places abroad. It also supports common abbreviations, US states, selected local scripts and country labels from the browser’s language data. A city name alone can refer to the user or to a payment destination. When a place shares its name with a country, the country generally takes precedence. An explicit country qualifier helps resolve ambiguity. Some small places, aliases and misspellings will be missed.

To refresh the index, download `countryInfo.txt`, `cities15000.zip`, `JO.zip` and `alternateNamesV2.zip` from the export above. Extract the text files into one directory, then run the following from the repository root.

```sh
node scripts/compile-places.mjs /path/to/extracted-files
npm test
npm run eval:places
npm run build
```

The generated header records input hashes. New exports can change coverage or introduce name collisions. Review the diff and rerun the checks before publishing. Visitors and normal builds use the committed snapshot.

## Sources and scope

The travel notes reflect the Central Bank of Jordan’s **24 December 2026** explanation of restrictions on app access over foreign networks, as [reported by Roya News](https://en.royanews.com/The-Central-Bank-of-Jordan-reveals-the-reasons-for-the-restrictions/). The explanation described a roaming option for Jordanians abroad and gave no fixed end date. This is a dated summary. Confirm current requirements with your bank or wallet provider.

For missing payments, see [the CliQ handbook, page 23](https://www.jopacc.com/sites/default/files/2023-11/cliq_user_handbook.pdf#page=23) or [the JoMoPay handbook, page 29](https://www.jopacc.com/sites/default/files/2023-11/jomopay_user_handbook.pdf#page=29). Some JoPACC web pages may ask for browser verification.

The data is a curated snapshot of [JoPACC’s CliQ FAQs](https://www.jopacc.com/faqs/cliq-faqs?page=0), [mobile wallet services](https://www.jopacc.com/what-we-do/services-products/mobile-wallets), [bill payment channels](https://www.jopacc.com/what-we-do/systems-platforms/bill-payment-system-efawateercom/efawateercom-payment-channels), [IBAN confirmation](https://www.jopacc.com/what-we-do/services-products/iban-confirmation) and additional public pages and handbook sections listed in the source library. Each note is an English paraphrase. Reference links can be temporarily unavailable. Check current terms with the service provider.

Independent portfolio project by [Sahel Azzam](https://github.com/sahelmain). No affiliation with the Central Bank of Jordan, JoPACC, banks or payment providers. This application cannot access accounts, verify a specific transaction or move money.
