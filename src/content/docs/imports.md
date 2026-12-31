---
title: Import statements
description: Preview CSV and spreadsheet exports, spot duplicates, and check destinations before importing.
section: Getting started
order: 40
---

Use **Smart Import** when you have transaction exports from a wallet or exchange. Kassiber inspects the files locally and shows what would change before adding anything to your book.

## Preview the files

1. Open **Wallets & sources → Smart Import**.
2. Select **Choose files** or **Choose folder**. Put only transaction exports in that folder and keep wallet backups and keys elsewhere.
3. Check each detected source, asset count, and date range. Dates in the preview are in UTC. Expand overlapping files to inspect duplicate rows and omitted entries.

If you expected a full year and the earliest row starts in July, check the export date range at your wallet or exchange and export again before continuing.

## Review the import plan

Choose **Import plan**. Check the destination wallet for each file alongside the counts of new, updated, and skipped transactions. If you already sync the same account through an API, look closely for overlap so you avoid duplicate entries.

If a destination is wrong, go back and set up that source on its own. Otherwise, deselect unwanted files and confirm the import.

## Check the result

In **Transactions**, filter to the wallet and date range. Compare the first and last entries with your statement. If the count differs, check which rows the plan skipped. After an interruption, check the wallet’s import runs under **Details** before retrying.

Folder imports and spreadsheets run once. For ongoing updates, select a supported CSV file directly and check that the plan saves its path, or [connect the account](/docs/wallets/).
