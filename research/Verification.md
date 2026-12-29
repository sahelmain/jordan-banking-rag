# Verification notes

29 December 2026 · Integrated guide

## Software checks

- A clean installation and rebuild from the archive produced a byte-identical standalone guide. All 514 project tests passed. Use the commands in the [README](../README.md) to run the checks.
- The replay tests check both directions at all 24 selectable amounts and all eight combinations in the Dubai exercise. They also check that the pair’s total balance stays constant, replaying does not double-count a transfer, a return references the original deposit, and the two monthly transfer categories add up.
- In Chromium 159, WebKit 27.2 and Firefox 162, the locally served build passed 66 practice and question checks, 94 shared-device checks and 19 keyboard checks per engine. The 47 preset questions produced their expected answer titles and source links. All 47 question links and eight section or activity links also opened directly. The single-file edition ran all five sections with networking disabled after loading.
- In a local update test from the previous published version, each browser offered a reload, preserved the Lubbock example after the update and removed the old guide cache. A fresh offline reload opened Order Check with the fictional shop.
- Each browser ran 18 layout checks at 53 widths from 320 to 1,536 CSS pixels. Order Check added eight states at 30 widths from 320 to 1,440 pixels. Automated accessibility checks reported no violations across 23 guide views and 10 Order Check views per engine. These are desktop engines with simulated viewports and touch input. Physical devices and assistive technology still need separate evaluation.
- The place-name evaluation passed 177,042 checks. This checks the bundled index and expected behavior, without establishing that every name or spelling in the world is covered.
- Removing each sample phrasing in turn from the search index yielded 185 intended sources, two clarification prompts and zero wrong sources in 187 cases. The two prompts omitted the payment service. They concerned a missing credit and weekend availability. These are development checks. The guide’s language rules have already been informed by these examples.

## Order Check

- [Rule tests](../tests/order-check.test.mjs) cover 10,368 combinations of small inputs, integer fils, Arabic and English digits, invalid entries, reuse and limits on history. A matching total alone never marks an order checked.
- The [two batches](../tests/order-batches) and their [answer key](../tests/order-batches/Organizer-only.csv) are fictional. Without editing references, each should have six eligible and six flagged orders. All 24 order decisions and all 24 packing list lines matched the key in each engine. Loading exported history again prevented a second assignment.
- In each browser, the seller workflow passed 32 interaction checks. Another 39 checked navigation, keyboard access, browser history, private state and offline reopening. The 22 import and editing checks included a 1,000-row file, an intentionally delayed read, malformed input, cancellation, editing and undo. Tests exercised the comparison during a delayed model download. The seller rules do not call the model.
- To reproduce the privacy check, import a fictional batch, review an eligible order and save the packing list. It should omit deposit references and amounts. Visit Ask and return to Order Check to find your batch. Open Study or Split the fare, then go back. The fictional shop should replace your batch, with no prior check marks, draft or undo state.

These checks cover the supplied records. There is no bank integration or validation with live merchant data. Private history only covers the entries explicitly imported by the user.

## Two quick ways to reproduce the exercises

1. In **Split the fare**, if both friends expect their balances to rise, choose 49 and 34. The page should flag a predicted total of 83 JOD even though the two accounts hold 65. Change who makes the request and choose 49 and 16. Both guesses should now agree with the example. All 32 combinations of three balances or “unsure” per player across the two directions were checked in each engine.
2. In the **wording study**, use a throwaway tab. Run four full turns, then leave the fifth before choosing. There should be one choice in each role/label combination, four total. The CSV should have a header and four data rows. Reset, cancel, erase and reload were checked with generated test clicks in each engine. Close the test tab before starting a real pilot.

No volunteer data or study results are included. The examples cannot measure real payment behavior, confirm access at a particular bank or predict fraud losses.
