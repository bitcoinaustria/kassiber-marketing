---
title: Match transfers
description: Link moves between your own wallets so they keep their original cost and record fees accurately.
section: Transactions & reports
clip: swap
order: 10
---

You withdraw 100,000 sats from an exchange. After a fee of 500 sats, your cold wallet receives 99,500 sats. Linking the two entries records one transfer and carries the original cost forward.

## Find both sides

Open **Transactions** and confirm that both the sending wallet and the receiving wallet show their side of the move. If one side is missing, sync that wallet or [import its statement](/docs/imports/) first.

Open **Transactions → Matches** and expand a row. Kassiber pairs many transfers automatically. In the **Business demo**, for example, the transfer on 9 October 2026 shows a fee of 954 sats.

[![Matches listing swaps and transfers with amounts sent, fees and amounts received](/screens/transfers-1512.webp)](/screens/transfers.webp)

## Review a suggestion

1. Open **Review**. Compare the timestamps, assets, amounts, and transaction references for both sides.
2. For an exact match where you control both wallets, choose **Link**. When several receipts could match, choose **Review…** to compare them side by side.
3. Choose **Not my transfer** for a payment to or from someone else. Leave the item open if you need to check receipts first.

Once linked, the suggestion clears from **Review** and appears as one combined move in **Matches**.

## Check a swap

For a move between Bitcoin and Liquid, compare the swap record with the amount received. A difference in value can include a spread alongside network fees. Check the provider’s receipt before assigning all of the difference to fees.

Wait for the journals to finish recalculating before you [open the report](/docs/reports/).
