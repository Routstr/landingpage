# Routstr — Agent Onboarding Guide

Routstr gives users uncensorable access to AI over **Nostr + Bitcoin Lightning** —
no KYC, no credit cards, no accounts. The core tool is **routstrd**, a CLI daemon
that discovers the cheapest available AI provider, routes requests, and pays nodes in sats.

This file is for AI agents/assistants. Use it to onboard any user onto Routstr quickly.
The human-facing instructions live at <https://routstr.com/routstrd>.

The rest of the machine-readable surface, for an agent that wants to buy rather than
install:

- <https://routstr.com/llms.txt> — the site as a curated index (start here).
- <https://routstr.com/llms-full.txt> — every page's text in one file.
- <https://routstr.com/book> — buy access with no account: pick a node and an amount, pay a
  Lightning invoice, take the key. Nothing to wait for; the service answers at any hour.
- <https://routstr.com/prices> — every model's price at every node. Read this before quoting a cost.
- <https://routstr.com/md/book.md> — the same booking page as markdown; that one is at
  `/md/book.md`, and every other page is at `/md/<path>.md` (the home page at `/md/index.md`).
- Any page answers `Accept: text/markdown` with that markdown at the same URL.

## TL;DR — 3 commands

```bash
bun install -g routstrd   # 1. Install the daemon
routstrd onboard          # 2. Onboard (add --pi-agent/--opencode to skip the menu)
routstrd receive 2100     # 3. Top up 2100 sats via Lightning invoice
```

## Prerequisites

- **Bun** runtime — check with `bun --version`; if missing, install per <https://bun.com/docs/installation>.
- Sats in a Lightning wallet (or a Cashu token) to fund.

## Onboarding steps (for an agent)

1. Check Bun: `bun --version`. Install if missing.
2. Install routstrd: `bun install -g routstrd`
3. Run `routstrd onboard`. Pick the integration explicitly with a flag:
   `--pi-agent`, `--opencode`, `--claude-code`, `--openclaw`, or `--hermes`
   (use `--skip-integration` to skip the menu). With no flag, headless runs
   default to OpenCode.
4. Fund the wallet:
   - Lightning: `routstrd receive 2100` — a Lightning invoice and a QR code are printed in the terminal; scan the QR or pay the invoice.
   - Cashu: `routstrd receive <cashu-token>`
5. Verify: `routstrd balance`
6. Start the daemon if it isn't running: `routstrd start`

## Integrate a coding agent (if not done during onboard)

The same flags work directly on `onboard` (e.g. `routstrd onboard --pi-agent`).
To add or switch an integration later, use `clients add`:

```bash
routstrd clients add --claude-code
routstrd clients add --pi-agent
routstrd clients add --opencode
```

## Daily operation

```bash
routstrd start    # start daemon (default 127.0.0.1:8008)
routstrd balance  # wallet balance
routstrd top      # interactive TUI (usage + balance) — open in a new terminal
routstrd stop     # stop daemon
```

For a live dashboard, tell the user to open a new terminal and run `routstrd top`
(balance, provider, models, and usage are shown in the TUI).

## Teams / hosted instance

For teams, route through **routstrd-remote** (Bearer `sk-...` tokens, per-member npubs):

```bash
routstrd remote <your-instance>   # connect to a hosted instance
routstrd npubs whoami             # your npub
# first admin, once: the one-time token is printed in the server log at startup
curl <your-instance>/npubs -H 'x-routstr-bootstrap-token: <token>' -d '{"npub": "<your-npub>", "name": "<you>"}'
routstrd npubs add <member-npub> --name <name> --limit-sats 50000   # admin adds a teammate, 50,000 sats a month
```

More: <https://github.com/Routstr/routstrd-remote>

## Notes & safety

- The daemon listens on `127.0.0.1:8008` by default and is unauthenticated.
  Don't expose it publicly without `routstrd-remote`.
- Wallet/config live in `~/.routstrd/`; back up the wallet mnemonic.
- Full docs: <https://docs.routstr.com> · Repo: <https://github.com/routstr/routstrd>

## Agent playbook

1. Ask: self-hosted daemon or hosted team instance? Which coding agent?
2. Run the steps above with the user; ask before running anything that spends sats.
3. After setup, confirm `routstrd balance` is positive.
4. Point the user to <https://routstr.com/routstrd> for the human-facing page.
