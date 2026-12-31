---
title: Set up your books
description: Group the right wallets together and set up an encrypted local database.
section: Getting started
order: 20
---

A **book** combines transactions from several wallets into one shared history for balances, transfers, and reports. Put your everyday wallet and cold storage in the same book so Kassiber can follow transfers between them.

## Decide which wallets belong together

Each book has its own currency and accounting rules. Depending on those rules, Kassiber can pool the cost of bitcoin across wallets. Give a business its own book to keep personal purchases out of its reports.

A **book set** is a local database. Its books unlock together. Create a separate set when you need a separate passphrase, for example when keeping records for a client.

## Create your first book

1. [Install Kassiber](/download) and choose **Create new books** on the welcome screen. Name the group and its first book.
2. Check your reporting currency and accounting settings. Pick how to connect to Bitcoin, or start offline if you plan to begin by [importing files](/docs/imports/).
3. Choose **No AI** to skip the assistant. Keep encryption enabled and save your passphrase of at least 12 characters somewhere safe. Kassiber can’t recover it.
4. Review your choices and select **Create local books**. In **Overview**, check the book switcher before [connecting a wallet](/docs/wallets/).

## Add another book

Open the book switcher and choose **Manage books**. **Add book** creates another book inside the current database with the same passphrase. **New set** locks the current database and starts setup for a separate one.

Once you have records you want to keep, [export a backup](/docs/backups/).
