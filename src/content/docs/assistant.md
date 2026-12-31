---
title: Use the assistant
description: Ask questions about your book and choose where the model runs.
section: Privacy & tools
clip: ask
order: 30
---

The assistant is optional. You can sync wallets, match transfers, calculate gains, and export reports with it switched off. To try it with fictional records, open the [demo](/docs/demo/) first.

## Choose where to run it

- **On this computer** — start Ollama, oMLX, LM Studio, vLLM, or llama.cpp with a local model that supports tools.
- **Through your subscription** — connect the signed-in command-line app for Claude Code, Codex, GitHub Copilot, or OpenCode. For Maple, enable **Settings → API → Local API** in Maple Work and enter its API key in Kassiber.
- **With an API key** — choose Maple, OpenAI, OpenRouter, or another OpenAI-compatible service.

A local app can still forward prompts and book details to a remote provider. Maple’s Local API does this too. To keep prompts on your computer, check that the model itself runs there.

## Connect a model

1. Open **Settings → Assistant**, enable **Use the assistant**, and select **Add provider**.
2. Check the server address. For a remote provider, **Restrict what the assistant can use** limits tools and hides some details from results.
3. For an API connection, select **Test connection**. Kassiber checks available models and can send a short test prompt without book data. Choose a default model and save.
4. Set **New chats start in** to **Approval** if you want to review every change.

## Ask about a transfer

Try “Which withdrawals from my exchange are still missing a match?” Compare the answer with **Transactions → Matches**. Check the wallet names, amounts, and fees before approving a change.

External agents have separate [MCP access settings](https://github.com/bitcoinaustria/kassiber/blob/main/docs/reference/mcp.md). A cloud agent can pass what it reads to its provider.
