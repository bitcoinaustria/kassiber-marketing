---
title: Control network access
description: Choose a sync server, inspect outgoing requests, and work offline.
section: Privacy & tools
order: 10
---

Your book lives on your computer. When you sync, a public Bitcoin server can see your IP address and link wallet queries that arrive together.

## Choose a server

Open **Settings → Bitcoin** to review your sync server. If you run your own Bitcoin Core node, Electrum server, or Esplora instance, enter its connection details here. The [backend reference](https://github.com/bitcoinaustria/kassiber/blob/main/docs/reference/backends.md) covers server settings and Tor.

Opening a transaction can also send its ID to a server to fetch missing details. To decide when to look them up, turn off **Settings → Privacy → Load transaction details automatically**.

## Inspect outgoing requests

1. In **Settings → Developer tools**, turn on **Show early-stage features** to reveal Network Monitor.
2. After syncing a wallet or loading prices, open **Extras → Network Monitor**. Compare the destinations and operations shown with the services you chose.

[![Network Monitor with request destinations, operations and sizes](/screens/egress-1512.webp)](/screens/egress.webp)

## Work offline

Turn on **Settings → Privacy → Work offline**. This pauses wallet sync, even with a local node, as well as price downloads, update checks, and remote AI. It also applies to the command line.

You can still review saved records, prepare reports, and use a local AI model. If a connection fails unexpectedly, check this switch first.

## See what the blockchain reveals

Open **Extras → Privacy Mirror**. Select a finding to inspect patterns such as address reuse or inputs spent together. These can suggest links between payments. Check how much history Kassiber could examine before drawing conclusions.

For a closer look, open **Tools** from Privacy Mirror and explore the transaction graph in **Chain Analysis**.
