# Verification notes

29 December 2026 · Integrated guide

## Software checks

- A clean installation and rebuild from the archive produced a byte-identical standalone guide. All 500 project tests passed. Use the commands in the [README](../README.md) to run the checks.
- The replay tests check both directions at all 24 selectable amounts and all eight combinations in the Dubai exercise. They also check that the pair’s total balance stays constant, replaying does not double-count a transfer, a return references the original deposit, and the two monthly transfer categories add up.
- In Chromium 159, WebKit 27.2 and Firefox 162, the standalone guide passed 66 practice and question checks plus 93 shared-device checks per engine. No external requests occurred during the offline exercises. In the locally served build, all 47 buttons led to the intended answer title and source link. A cached reload worked after switching offline in each engine. External reference pages require a connection.
- On a local copy of the previous published version, each browser offered a reload, preserved the Lubbock example after the update, cleared its old site cache and opened the new study offline.
- Each engine ran 18 layout checks at 40 widths from 320 to 1536 CSS pixels. Automated accessibility checks flagged no violations across 23 views in each engine. This is browser emulation. It does not establish accessibility for every reader or performance on physical phones.
- The place-name evaluation passed 177,042 checks. This checks the bundled index and expected behavior, without establishing that every name or spelling in the world is covered.
- Removing each sample phrasing in turn from the search index yielded 185 intended sources, two clarification prompts and zero wrong sources in 187 cases. The two prompts omitted the payment service. They concerned a missing credit and weekend availability. These are development checks. The guide’s language rules have already been informed by these examples.

## Two quick ways to reproduce the exercises

1. In **Split the fare**, if both friends expect their balances to rise, choose 49 and 34. The page should flag a predicted total of 83 JOD even though the two accounts hold 65. Change who makes the request and choose 49 and 16. Both guesses should now agree with the example. All 32 combinations of three balances or “unsure” per player across the two directions were checked in each engine.
2. In the **wording study**, use a throwaway tab. Run four full turns, then leave the fifth before choosing. There should be one choice in each role/label combination, four total. The CSV should have a header and four data rows. Reset, cancel, erase and reload were checked with generated test clicks in each engine. Close the test tab before starting a real pilot.

No volunteer data or study results are included. The examples cannot measure real payment behavior, confirm access at a particular bank or predict fraud losses.
