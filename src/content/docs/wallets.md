---
title: Connect a wallet
description: Sync balances and transaction history while keeping spending keys in your wallet.
section: Getting started
clip: add
order: 30
---

Kassiber is watch-only. It tracks balances and transactions from public wallet data while your wallet app or hardware device stays in charge of spending.

## Choose a source

In the book you want to update, open **Wallets & sources → Add source**. The **Add connection** dialog lists the supported options.

- **Wallet export** — use a watch-only export, a public descriptor, or an extended public key (`xpub`). Check that the export covers both receiving and change addresses. A single address can miss later deposits and change from earlier payments.
- **Hardware wallet** — choose your model, check the account number and script type, then choose **Read from device**. Compare the fingerprint and first addresses with your device before choosing **Save wallet**.
- **Node or store** — connect a Lightning node or BTCPay Server using credentials with only the read permissions the connection needs.
- **Exchange** — create a read-only API key with trading and withdrawals disabled. For a one-time history import, use a [statement](/docs/imports/) instead.

> Never enter recovery words, spending keys, or a wallet backup file. Keep public descriptors and `xpub` keys private too. They can reveal your balance and payment history.

## Sync and check the balance

1. Give the connection a clear name you will recognize later in reports.
2. Check which server will receive balance queries. You can [use your own server](/docs/privacy/).
3. Save the connection and run a sync. When the balance and a recent transaction match your original wallet, the connection is working.

## If funds seem to be missing

Check the account number and address type against your wallet. If you imported one address, look for a payment that sent change to a different address. Try a watch-only export for the whole account.
