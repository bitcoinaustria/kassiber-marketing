---
title: Back up your books
description: Save an encrypted archive of your records or move them safely to another computer.
section: Privacy & tools
order: 20
---

A Kassiber backup protects your accounting records. Keep your wallet’s recovery words separately. Kassiber can’t restore spending keys.

## Create an archive

1. Check the name of the open book set, then open **Settings → Data & storage → Backup & restore**. Your book set must be encrypted before exporting an encrypted backup.
2. Select **Export encrypted backup**, choose a separate backup passphrase, and save the `.kassiber` archive. Store a copy on another device or offline drive.
3. Keep both passphrases safe. Restoring needs the backup passphrase and the database passphrase you used when you made the backup.

The archive includes every book in the set, attachments, settings, and possibly saved credentials. Keep exported reports separately. You may need to re-enter credentials stored in your system keychain.

## Move to another computer

Restoring replaces every current book in the destination set. If that computer holds records you want to keep, export a backup of them first.

1. Copy the `.kassiber` archive to the new computer. In **Backup & restore**, select **Restore backup**.
2. Enter both passphrases, then select **Choose file and preview restore**. Open the archive and check the incoming book and attachment counts.
3. Only when you’re ready to replace the destination set, type `RESTORE` and select **Replace and lock**.

> Use file sync only for the finished archive. Syncing a live database folder between computers can corrupt the book or create conflicting copies.

## Check the restored book

Unlock the set with the original database passphrase. Check recent transactions, a familiar transfer, and an attachment before retiring the old copy. Continue editing on one computer.
