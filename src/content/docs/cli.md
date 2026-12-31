---
title: Use the command line
description: Check your active book, list suggested transfers, and read totals from a terminal.
section: Privacy & tools
order: 40
---

The desktop app includes the `kassiber` command-line tool. Open **Settings → Terminal**, select **Install command**, then open a new terminal. A [standalone CLI](/download) is also available. Both respect your [offline setting](/docs/privacy/#work-offline).

## Check the active book

```sh
kassiber status
kassiber context show
```

Check the data directory in `status` and the names in `context show`. The CLI calls a group of books a **workspace** and a book a **profile**. Make sure the profile is the book you intend to update.

Run `kassiber wallets kinds` to list supported sources.

## Inspect transfers

```sh
kassiber transfers suggest
```

This lists candidate pairs of outgoing and incoming transactions across your wallets without changing the book. Once you spot moves that belong together, [review and link them in the desktop app](/docs/transfers/).

## Refresh the figures

After adding transactions or linking transfers, rebuild the journals. The first command below updates the selected book. The other two read the refreshed totals.

```sh
kassiber journals process
kassiber reports summary
kassiber reports tax-summary
```

For a walkthrough starting with an empty database, see the [CLI quick start](https://github.com/bitcoinaustria/kassiber/blob/main/docs/quickstart.md).
