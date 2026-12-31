# How Payout Check works

[Walkthrough](https://sahelmain.github.io/jordan-banking-rag/#payout-check) · [Sample files](../tests/payout-records) · [Source](../docs/payout)

A courier may send one transfer for multiple cash-on-delivery parcels. An amount alone can fit several groups. Payout Check separates the seller’s expected proceeds, the courier’s breakdown and the credit the seller saw in their own account.

## The four lists

| List | CSV headings | Interpretation |
| --- | --- | --- |
| Deliveries | `courier,parcel,zone,delivered,due,gross,fee,outcome` | Attempt date, original due date, cash collected and agreed fee. Use `delivered`, `failed` or `returned`. Record unsuccessful attempts with zero cash and fee. |
| Statements | `courier,ref,parcel,gross,fee` | One parcel per line. Repeat the same reference on every line included in a transfer. An optional `net` column is checked against gross less fee. |
| Credits | `courier,ref,date,amount,status` | One current bank entry per reference, marked `posted`, `pending` or `reversed`. Edit the original when its status changes. |
| Promises | `courier,parcel,promised` | One current replacement date for a delivered parcel. The tracker preserves the original due date. |

The [input rules](../docs/payout/records.mjs) convert JD into integer fils. Dates use YYYY-MM-DD. Arabic-Indic, Persian and Western digits are accepted. Codes are 1–24 Latin letters, digits, underscores or dashes. Start with a letter or digit. Replace personal or long numerical identifiers with short aliases before import. Codes are uppercased. Courier and area comparisons ignore letter case. Use consistent spellings across languages.

Use one record type per import. Each list holds up to 2,000 rows. Review up to 800 new rows at once. Import a new batch by appending, or deliberately replace an entire list. Each change supports one undo. A full ledger switch clears undo.

## From document to fields

The [reader](../docs/payout/documents.mjs) loads first-party hosted copies of [PDF.js](https://mozilla.github.io/pdf.js/examples/) and [Tesseract.js](https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md) on demand. Only the public software and model files are eligible for the [reader cache](../scripts/return-worker.js). Public files use content fingerprints. PDF and photo imports require the website or a local server. The single-file review copy accepts text, CSV, TSV, typed entries and saved ledgers.

1. Start with a masked PDF, photo, plain-text list or spreadsheet export. Limits are 8 MB per document, eight PDF pages, 25 megapixels per image or page and 160,000 characters of extracted text. UTF-8 text files have an additional 520,000-byte limit. Use simple columns without quoted delimiters or embedded newlines.
2. Read selectable PDF text in line order. For scanned pages or photos, run the Arabic and English recognition models locally. A scan setting can force the image pass for out-of-order PDF text. The [digit check](../docs/payout/digits.mjs) compares isolated printed Arabic digit shapes on labelled lines and shows any proposed corrections.
3. Match headings to a [bilingual field vocabulary](../docs/payout/reader.mjs). Exact names take priority. A nearest-neighbour classifier compares weighted two- and three-character sequences. A suggestion must score at least 0.58 and lead the next field by at least 0.115. These thresholds are heuristics. The score is not a probability of correctness.
4. Review the extracted text, proposed headings, skipped lines and typed fields. Expand the original page for a local image preview. Check the reference, status, page, amounts and date against the original. A changed field clears approval. Records enter the ledger only after an explicit confirmation.

Unclear layouts, handwritten notes, difficult scans, unfamiliar words and currencies can produce wrong suggestions. Use JD only. Correct or skip unreliable rows. The examples exercise a controlled range of layouts and do not measure real-world recognition accuracy.

## What clears a payout

The [ledger](../docs/payout/ledger.mjs) joins a delivery and statement by courier plus parcel code. It then checks every line against the corresponding delivery and groups the statement by payout reference. Each reference must identify one courier and one posted credit. The amount must match the sum of the statement lines to the last fils. A conflict holds the whole payout. An unmatched statement or late payment remains open.

For one posted transfer without a statement, the guide can try combinations of up to 18 eligible whole parcels. It includes only outstanding parcels from that courier due by the credit date and small enough to fit. It counts all possible sets and displays up to six. Even a unique combination remains unconfirmed. Potentially covered unlinked deliveries are withheld from the forecast until the credit is explained.

**Open parcel value** is the full expected net of unresolved deliveries. Some money may already have arrived. Repeated deliveries are excluded from net totals. Repeated credit references are excluded from unallocated-credit totals. Several flags can describe one payout, so adding flagged amounts together can overstate the discrepancy. The app has no bank connection or authority to verify, collect, reverse or send money.

## Which courier fits?

For one area, the comparison uses attempts from the last 90 days that have had the full selected payment window of 1, 3, 7 or 14 calendar days. For every matched parcel paid within the window, subtract its actual fee from the proposed new parcel value. Divide the sum by **all** mature attempts, including late, failed and returned attempts. The result estimates cash per attempt by the chosen deadline. Delivery rate, average fee, typical delay and sample counts are shown separately.

A recommendation needs at least two eligible couriers. Each needs five attempts, three distinct matched payout references, no unresolved conflicts in the sample and fees below the proposed value. A tie produces no winner. This comparison depends on recording failures as well as successes. It excludes return charges, route differences and new fee arrangements. It is not a national courier ranking.

## Seven-day forecast

Tomorrow through the seventh day follows Amman dates. For each courier, look at matched deliveries in the past 90 days, excluding deferred promises. For each payout, find the median difference between posting day and original due day among its parcels. Then take the median across payouts, round to whole days and floor the result at zero. This gives a large batch the same weight as a small one.

With fewer than three eligible payouts, use the due date alone. A current promise takes precedence over a learned delay. The what-if control adds a further delay without writing to any list. The chart shows both scheduled and estimated amounts. Select a day to see the underlying parcels. Today’s amounts, overdue items, pending payments, unresolved records and dates beyond the week are shown separately. Future sales and additional expenses are outside the estimate.

## Verification

Run `node --test tests/payout*.test.mjs` and then `npm run build` and `npm run test:site`. The tests cover the [walkthrough](../tests/payout-example.test.mjs), [ledger](../tests/payout-ledger.test.mjs), [document fields](../tests/payout-reader.test.mjs) and [estimates](../tests/payout-insights.test.mjs). They check all 36 walkthrough variations and 100 generated shops, including whether matched and open amounts sum to expected proceeds, every projected parcel appears once and additional delays cannot increase the seven-day total.

For a manual repeat, [use the sample files](../tests/payout-records/README.md). Try a repeated statement, a one-fils discrepancy and a pending credit. Save and reopen the ledger, then switch to a shared activity and confirm that private rows are gone. Clearing a tab does not delete files downloaded to a device.
