# face

`face` is a CLI application that watches local AI usage activity and turns it into a terminal character whose status and facial expression change with usage pressure.

It reads local Codex state from `~/.codex` by default, so after installation anyone can run it on their own machine without editing the source.

## Install

```bash
npm install -g @ippei523/token-usage-face
```

Or from a local directory:

```bash
npm install -g .
```

After install, run:

```bash
face
```

## Usage

```bash
face
face status
face watch
face json
face help
```

`face` without arguments stays resident and refreshes the expression view every 5 seconds.

## Optional environment variables

`CODEX_HOME`
: Override the Codex data directory. Default is `~/.codex`.

`CODEX_PET_USD_PER_1M_TOKENS`
: Optional flat token price used only for estimated cost.

`CODEX_PET_DAILY_BUDGET_USD`
: Optional daily budget. If set together with `CODEX_PET_USD_PER_1M_TOKENS`, the pet reacts more strongly to overspending.

## Notes

- The app uses local Codex session data and requires the `sqlite3` command to be available in your environment.
- If actual billing data is not available locally, the pet falls back to token pressure and activity density.
