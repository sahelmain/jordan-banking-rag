# A first payout

These are fictional records for a seller using a courier called Atlas. They contain no customer or bank data.

Open [AI reader](https://sahelmain.github.io/jordan-banking-rag/#payout-reader). Choose the record type, open the corresponding file, review the fields and confirm the import. Return to AI reader for the next file.

| Order | Record type | File | What to check |
| --- | --- | --- | --- |
| 1 | Deliveries | [deliveries.csv](deliveries.csv) | Two parcels collected 50.500 JD in total. The net after fees is 47 JD. |
| 2 | Statements | [statement-ar.pdf](statement-ar.pdf) | The courier lists PK-21 with 19.500 JD collected and a 1.500 JD fee. |
| 3 | Credits | [credit.pdf](credit.pdf) | An 18 JD posted credit matches AT-701. Only PK-21 clears. |
| 4 | Promises | [promise-ar.txt](promise-ar.txt) | The courier moves the 29 JD for PK-22 to 2 January 2027. |

The [English PDF](statement-en.pdf), [photo](statement-en.png) and [scanned Arabic PDF](statement-scan-ar.pdf) are alternate copies of the same statement. Import just one. To see duplicate detection, deliberately add a second copy, look in **Issues**, then select **Undo last change**.

The tracker uses actual Amman dates. After 2 January 2027 the second parcel appears overdue. For a seven-day forecast with dates relative to today, use **Manage → Load fictional shop**. Save any records you want to keep first.

For your own masked lists, choose the type in the reader and use **Download blank CSV**. Save the ledger separately if you want to reopen it. That file is unencrypted.
