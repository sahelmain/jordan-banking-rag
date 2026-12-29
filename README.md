# Jordan Pay Guide

**Practice edition · independent prototype.** You sold a camera for 85 JOD. A request arrives. Who gets paid if you accept? Watch both balances move, rewind and switch from seller to buyer.

## Start here

Use the extracted project directory for this edition. After installing Node.js 20 or newer, run the following commands.

```sh
npm ci --ignore-scripts
npm run build:preview
```

Open `dist/Jordan-Pay-Guide.html` in your browser. The file works offline, including the English **Ask** mode. Source links open external websites. All balances and participants in Practice are fictional. The guide cannot move money, see an account or verify a transaction.

- **Camera sale** (`#practice-sale`) lets you change the amount, switch roles and compare accepting a request with receiving a separate payment.
- **Mistaken transfer** (`#practice-return`) shows two paths that end at identical balances. Compare their transaction records.
- **Banking abroad** (`#practice-travel`) separates the traveler's connection from the destination account. Dates reflect the 27 December 2026 announcement. Consult the provider for current terms.
- **Ask** (`#questions`) keeps the 47 cited questions and on-device model. Several answers link directly to practice.
- **[Split the fare](research/Pass-the-phone.html)** gives two players the same fictional taxi ride. Pass one phone between them and reveal both predictions together. This standalone exercise stays out of the web build.
- **The wording study** is a separate [offline HTML file](research/Choice-Study.html). Give it to first-time volunteers before showing them either exercise. See [research and pilot instructions](research/Field-notes.md). The study is excluded from the web build.

See the [verification notes](research/Verification.md) for checks and limitations.

The [payment rules](docs/replay.mjs) recompute balances from each scene’s starting values. A [set of tests](tests/replay.test.mjs) checks conservation of funds, replay, return references, travel conditions and historical averages. The language model is used only in Ask. Neither a question nor a model prediction can authorize a payment or change a practice balance.

## English question guide

The public links below open the published question guide. Use the local build above to try the practice edition.

[Open the live assistant](https://sahelmain.github.io/jordan-banking-rag/) · [Inspect the source notes](docs/knowledge.json) · [Run the evaluation](eval/run.mjs)

Jordan Pay Guide answers questions in English about payments in Jordan. Choose a question, describe a problem in your own words or [browse all 47 questions](https://sahelmain.github.io/jordan-banking-rag/#all-questions). Each answer links to its source.

**Ask as soon as the page opens.** The page includes the question picker, the source notes and the answers to all 47 preset questions, plus the travel and CliQ follow-ups. A [compact T5 model](model/README.md) starts automatically in the browser. There is no setup, account or API key. Questions stay in the tab.

[![Jordan Pay Guide with a Petra stamp, a paper plane and six common questions](assets/preview.png)](https://sahelmain.github.io/jordan-banking-rag/)

The Airmail design features an original Petra stamp, an Amman postmark and a folded paper plane. Filter common questions by topic or select **Browse all 47** to search the full list. Selecting a question opens the answer and sources beneath the search field.

## Try it

- [My CliQ transfer hasn’t arrived. What should I do?](https://sahelmain.github.io/jordan-banking-rag/#ask-cliq-missing)
- [What if I sent CliQ to the wrong person?](https://sahelmain.github.io/jordan-banking-rag/#ask-cliq-wrong-recipient)
- [Can I use CliQ while abroad?](https://sahelmain.github.io/jordan-banking-rag/#banking-abroad)
- [How do I open a mobile wallet online?](https://sahelmain.github.io/jordan-banking-rag/#ask-wallet-registration)
- [Can I pay my electricity bill online?](https://sahelmain.github.io/jordan-banking-rag/#ask-bills-categories)
- [What is an IBAN?](https://sahelmain.github.io/jordan-banking-rag/#ask-iban-purpose)
- [Are there fees for sending money with CliQ?](https://sahelmain.github.io/jordan-banking-rag/#ask-cliq-fees)
- [What is the maximum amount per CliQ transfer?](https://sahelmain.github.io/jordan-banking-rag/#ask-cliq-limit)

[All 47 direct links](QUESTIONS.md) · [Can I send money abroad with CliQ?](https://sahelmain.github.io/jordan-banking-rag/#send-abroad)

Typing a few words such as **waiting**, **lost phone** or **electricity** brings up suggestions. Selecting a question runs the same checks as typing it. The guide can explain who to contact about a payment. It cannot see your account or trace a transfer.

Type a location or try one of these examples.

- [“I’m in Lubbock.”](https://sahelmain.github.io/jordan-banking-rag/#lubbock-example) shows **Lubbock, Texas, United States** above the steps for opening a banking app abroad.
- [“I’m in São Paulo, Brazil.”](https://sahelmain.github.io/jordan-banking-rag/#city-example) opens the dated guidance on app access abroad. Three follow-ups are visible immediately. Expand **More about app access and payments** for six more.
- [“I’m in Japan. Can I use CliQ to pay someone in Amman?”](https://sahelmain.github.io/jordan-banking-rag/#country-example) shows separate sources for opening the app and where the money can go.
- [“I’m in Safi.”](https://sahelmain.github.io/jordan-banking-rag/#which-place) asks whether you mean a place in Jordan. Add a country, as in “Safi, Morocco”, to skip that question.

Each button asks a complete question. The guide matches names on your device. It never requests GPS permission or sends a place to a geocoding service. Related travel buttons keep the place visible. Typing a new question clears it.

The first visit fetches about 615 KB of model data from this site. The browser can save the verified model for later visits. Free-text search loads in parallel and can answer while the model starts. If the device blocks the model, the full answers and source links still work. Select **On-device AI** for details.

### Return visits

After startup, the [service worker](scripts/return-worker.js) can save eleven public files for quick reopening, including the guide, the search code and the city index. The model has a separate cache. On a supported browser, once both stores are ready, you can open this page again and ask questions offline. Following a source link still requires an internet connection. Clearing site data, private browsing and browser storage limits can remove saved files.

The [update notice](docs/return-visits.mjs) warns when offline or unable to check for changes. A newer release offers a reload so an update never interrupts the question you are reading. The browser verifies the replacement files before making them active. The cache is scoped to this guide. The guide never saves a visitor’s queries or conversation history.

## How an answer is produced

1. [Input handling](docs/retrieval.mjs) screens for account actions, common private data patterns and unsupported financial questions. Avoid sharing any real identifiers. Pattern checks cannot recognize everything.
2. The [question picker](docs/questions.mjs) ranks existing questions by topic, keywords and partial words. Only predefined links can open a question. The guide keeps typed questions out of the URL.
3. The browser uses 44 payment notes on CliQ, JoMoPay, eFAWATEERcom and IBANs. The [language rules](docs/everyday.mjs) handle everyday phrasing, such as “I cliqed the wrong guy” and “money gone on my end only.” If a delay could involve either CliQ or a wallet, the guide asks which one. Only general pricing and per-transfer questions can retrieve the fee and limit notes. The guide declines requests for a personal limit or a quote from a specific bank. For other questions the guide uses rules for common payment problems, normalized phrases, domain synonyms, document-frequency weighting and character trigrams. Low scores or near ties can trigger abstention. Three additional dated notes cover access from abroad. A separate rule distinguishes the traveler’s location from a payment destination and retrieves both sources when appropriate.
4. The [startup module](docs/start.mjs) loads the model in a worker. It [checks the file size and SHA-256](docs/local-ai.mjs) before inference, including on cached reads. The [browser engine](bankrag/t5.mjs) uses WebAssembly SIMD where available and has a JavaScript implementation for other devices.
5. For eligible questions the [model](bankrag/generator.mjs) generates a short search phrase. When its topic agrees with retrieval, it can select a sentence to highlight. A [separate check](docs/grounding.mjs) requires a confident selection and supporting words. The full note, qualifications and source links stay visible. Try [How long is an IBAN in Jordan?](https://sahelmain.github.io/jordan-banking-rag/#ask-iban-format).

## Run a local server

From this project folder, use Node.js 20 or newer, npm and Python 3 for the local static file server.

```sh
npm ci --ignore-scripts
npm start
```

Open [localhost on port 8080](http://127.0.0.1:8080). The CLI shows the retrieved answer, links, scores and, with `--prompt`, the passage prompt. Run the model evaluation separately to exercise generation.

```sh
npm run ask -- "How long is an IBAN in Jordan?" --prompt
npm test
npm run eval:everyday
npm run eval -- --check
npm run eval:places
npm run eval:holdback -- --check --verbose
npm run eval:ai
npm run build
npm run test:site
```

Use only fictional examples in the CLI. Shells may retain typed commands.

### Build a single-file copy

After installing dependencies, run `npm run build:preview` and open `dist/Jordan-Pay-Guide.html` in a browser. The file includes the notes, place names, fonts, artwork and model. It can answer questions offline. Opening external sources requires an internet connection. To refresh this copy, rebuild it with the latest source files.

## Evaluation and limits

### Everyday English

The [1,000 questions](eval/everyday.json) were written for this evaluation. They include short messages, statements, typos and questions without punctuation. They contain no customer logs. The expected source IDs were set before running the [previous version](https://github.com/sahelmain/jordan-banking-rag/tree/0bf9573f8470f1dd413f2da453b1259ede1e59ef). Every source must match in order, including both notes for a traveler asking about CliQ. A partial match counts as a miss.

| Topic | Questions | Previous match | Different sources | No sourced answer | Updated match |
| --- | ---: | ---: | ---: | ---: | ---: |
| CliQ | 400 | 239 | 67 | 94 | 400 |
| Mobile wallets | 300 | 200 | 56 | 44 | 300 |
| Bills | 110 | 63 | 15 | 32 | 110 |
| IBAN | 80 | 50 | 3 | 27 | 80 |
| Banking abroad | 110 | 82 | 12 | 16 | 110 |
| **Total** | **1,000** | **634** | **153** | **213** | **1,000** |

The 366 misses include 30 questions on two topics that gained new source notes. The guide now explains [general CliQ fees](https://www.jopacc.com/faqs/cliq-faqs) and the [per-transfer ceiling](https://www.jopacc.com/what-we-do/systems-platforms/instant-payment-system-cliq/cliq-features). Your bank may set different fees and lower limits.

A [separate set of 150 phrasings](eval/followup.json) scored 92 on the previous version and 139 on the first revised version. The 11 remaining misses were used for further fixes. All 150 now pass.

A further [59 distinct messages](eval/contrast.json) tested similar situations that require different guidance. For example, receiving money by mistake calls for a different answer from sending it to the wrong person. The [first published revision](https://github.com/sahelmain/jordan-banking-rag/tree/461993de8ad168b6f53da47f29a90a5518b10530) matched 50 of these 59. The nine misses informed further changes and all 59 now match. One repeated question from the main set was excluded from both counts.

The [130 controls](eval/boundaries.json) check private data, requests to act on an account, unsupported topics and ambiguous wording. These controls are scored separately from answerable questions.

Run \`npm run eval:everyday\` to repeat the [checks](tests/everyday.test.mjs). They also exercise spelling and formatting variants. The evaluation files stay outside the production build. These sets were used for tuning. Their results measure retrieval on known cases and cannot establish accuracy on new questions or validate every financial claim.

### Other checks

The [regression set](eval/regression.json) contains 62 cases, including 10 covering the new access rules and their boundaries. The guide retrieved the expected first source on **47 of 47** answerable questions and declined or clarified **15 of 15** unsupported requests. These examples informed development. They cannot establish accuracy on new questions or the factual quality of generated answers.

The [leave-one-out diagnostic](eval/leave-one-out.mjs) removes each example before rebuilding the index. Of 187 questions, **185** retrieved the intended note first (98.9%) and **2** asked for clarification. All 10 travel examples retrieved the intended note. The rules were tuned using these examples and remain active during the diagnostic. Run with `--verbose` to see every miss.

The [question picker tests](tests/questions.test.mjs) check all 47 choices, the six starter buttons and keyword searches. The [short questions](tests/quick-scenarios.json) add 257 regression cases covering informal wording, missing transfers, similar problems and account safety.

The [payment scenarios](tests/payment-scenarios.json) add 150 questions to `npm test`. They cover travelers, overseas recipients, missing SIM cards, basic phones, personal balances and transaction requests. The [tests](tests/intent.test.mjs) check the source IDs in order or the expected refusal. Two local-trip controls only check that the guide avoids foreign-access advice. These questions helped tune the rules. They never enter the search index.

The [location tests](tests/places.test.mjs) cover all country names, listed capitals, alternative spellings, local trips, overseas recipients and the choices shown for ambiguous names. Run [the extended evaluation](eval/places.mjs) with `npm run eval:places` to exercise every stored locality spelling paired with its country. On the December 2026 snapshot, 177,042 of 177,042 checks passed. The test uses templated questions and the same place list as the guide. It checks which sources or prompts appear, whether the label contains the expected city and country, and whether a payment destination stays out of the traveler label. The [location examples](tests/location-labels.test.mjs) also cover state abbreviations and names shared by several places. It cannot establish accuracy on unfamiliar wording, verify the underlying geography or tell you whether your bank will let you sign in.

### On-device model

The [model evaluation](eval/on-device.mjs) reports retrieval, model agreement and highlighting separately. On the 1,000 everyday questions, retrieval selected the expected sources for all 1,000. The model ran on 998 eligible questions, independently matched the expected first topic on 678 and highlighted a sentence on 271. The two remaining questions stayed out of the model because of the input checks. None of the 130 boundary cases went to the model.

On [92 additional sentence checks](eval/sentences.txt), retrieval matched the exact target note on 91. When given the intended note directly, the model and wording checks highlighted 20 sentences. All 20 were among the labeled choices. These are development examples. [Model details and reproduction steps](model/README.md) describe how to interpret the results.

The [Pages workflow](.github/workflows/pages.yml) runs the test suite, retrieval evaluations and model checks. Before publishing, it builds the static site, [checks the production assets](scripts/check-site.mjs) and [tests the return-visit cache](scripts/check-snapshot.mjs). Browser timing and network tests run separately.

## Place names and updates

The [offline index](docs/place-data.mjs) adapts the [GeoNames export](https://download.geonames.org/export/dump/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The 26 December 2026 snapshot covers all 249 ISO 3166-1 countries and territories plus Kosovo. It includes 34,312 usable city and locality records from the worldwide `cities15000` file and supplements them with 1,753 populated-place records from Jordan. Some of those local records overlap. The [compiler](scripts/compile-places.mjs) skips a duplicate marker, normalizes names, selects alternate spellings and removes repeats within each country. This produces 58,520 locality-name and country pairs, including districts and spelling variants. No coordinates or personal data are needed.

The [matcher](docs/places.mjs) looks for the longest name in an English question and distinguishes Jordan from places abroad. It also supports common abbreviations, US states, selected local scripts and country labels from the browser’s language data. A city name alone can refer to the user or to a payment destination. When a place shares its name with a country, the country generally takes precedence. An explicit country qualifier helps resolve ambiguity. Some small places, aliases and misspellings will be missed.

The [display names](docs/place-labels.mjs) preserve spellings and US state information from the same GeoNames snapshot. The guide shows a shared name like Paris without a country unless a qualifier such as France or Texas resolves it. A payment destination does not identify the traveler.

To refresh the index, download `countryInfo.txt`, `cities15000.zip`, `JO.zip` and `alternateNamesV2.zip` from the export above. Extract the text files into one directory, then run the following from the repository root.

```sh
node scripts/compile-places.mjs /path/to/extracted-files
node scripts/compile-labels.mjs /path/to/extracted-files
npm test
npm run eval:places
npm run build
```

The generated header records input hashes. New exports can change coverage or introduce name collisions. Review the diff and rerun the checks before publishing. Visitors and normal builds use the committed snapshot.

## Sources and scope

The Central Bank of Jordan explained the reason for the restrictions and how to get help on [24 December 2026, as reported by Roya News](https://en.royanews.com/The-Central-Bank-of-Jordan-reveals-the-reasons-for-the-restrictions/). Its [27 December update, reported by Petra](https://www.petra.gov.jo/about/index.php/en/news/central-bank-announces-expanded-overseas-access-to-banking-financial-apps-starting-jan-10), specifies the roaming requirement for 1–9 January 2027 and plans wider network access from 10 January, subject to providers completing security upgrades. The guide cannot verify whether a particular provider has completed those steps. Confirm current requirements with your bank or wallet provider.

For missing payments, see [the CliQ handbook, page 23](https://www.jopacc.com/sites/default/files/2023-11/cliq_user_handbook.pdf#page=23) or [the JoMoPay handbook, page 29](https://www.jopacc.com/sites/default/files/2023-11/jomopay_user_handbook.pdf#page=29). Some JoPACC web pages may ask for browser verification.

The data is a curated snapshot of [JoPACC’s CliQ FAQs](https://www.jopacc.com/faqs/cliq-faqs?page=0), [mobile wallet services](https://www.jopacc.com/what-we-do/services-products/mobile-wallets), [bill payment channels](https://www.jopacc.com/what-we-do/systems-platforms/bill-payment-system-efawateercom/efawateercom-payment-channels), [IBAN confirmation](https://www.jopacc.com/what-we-do/services-products/iban-confirmation) and additional public pages and handbook sections listed in the source library. Each note is an English paraphrase. Reference links can be temporarily unavailable. Check current terms with the service provider.

Independent portfolio project by [Sahel Azzam](https://github.com/sahelmain). No affiliation with the Central Bank of Jordan, JoPACC, banks or payment providers. This application cannot access accounts, verify a specific transaction or move money.
