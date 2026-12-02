# Vault Prompt Eval Runner

Vault Prompt Eval Runner turns your Obsidian prompt notes into a local A/B test suite and deterministic assertion runner. You score AI agent prompt variants right inside your vault with zero cloud eval platforms, zero API bills, and zero telemetry.

<img src="https://raw.githubusercontent.com/theluckystrike/vault-prompt-eval-runner/HEAD/docs/vault-prompt-eval-runner.gif" alt="Vault Prompt Eval Runner cycling through A/B comparison, deterministic assertions, and Pro JSONL export" width="720">

## Features

### Local prompt A/B testing inside your vault

<img src="https://raw.githubusercontent.com/theluckystrike/vault-prompt-eval-runner/HEAD/docs/eval-ab-overview.png" alt="Vault Prompt Eval Runner modal showing pass rate, A/B delta, assertions passed, and variant comparison" width="720">

Prompt tweaks often fix one edge case while quietly breaking three others. Eyeballing outputs in chat transcripts doesn't catch regressions before a prompt ships to production.

Vault Prompt Eval Runner reads prompt eval case notes from your configured folder or tag scope. It compares your baseline variant against your candidate variant across every test case, calculates weighted score deltas, and lists exact improvements and regressions.

The free MIT core evaluates up to 2 prompt variants and 25 test cases, renders live `vault-prompt-eval-runner` code block embeds, and copies Markdown scorecards to your clipboard.

### Deterministic assertion engine with seven check types

<img src="https://raw.githubusercontent.com/theluckystrike/vault-prompt-eval-runner/HEAD/docs/eval-assertions-matrix.png" alt="Vault Prompt Eval Runner deterministic assertion matrix checking contains, regex, word limits, and JSON keys" width="720">

LLM-as-a-judge pipelines are slow, noisy, and expensive when you only need to verify structure, tone guardrails, or JSON schema keys. Deterministic checks run in milliseconds and return the exact same answer every time.

Each eval case note supports `contains`, `not_contains`, `regex`, `max_words`, `min_words`, `json_keys`, and `exact` assertions with optional per-assertion weights. You can define quick frontmatter keys like `expect_json_keys` and `max_words`, or write structured `assertions` lists for weighted scoring.

### Pro multi-variant leaderboards and batch JSONL export

<img src="https://raw.githubusercontent.com/theluckystrike/vault-prompt-eval-runner/HEAD/docs/eval-pro-jsonl.png" alt="Vault Prompt Eval Runner Pro leaderboard ranking multiple prompt variants with batch JSONL dataset export" width="720">

Comparing five or ten system prompt revisions across hundreds of test cases outgrows manual A/B spot checks. Engineering teams also need machine-readable JSONL records to feed into CI checks or fine-tuning scripts.

NoteMods Pro raises your workspace capacity from 2 variants and 25 cases to 20 prompt variants and 2,000 test cases. Pro ranks every variant on a sorted leaderboard and writes batch JSONL evaluation datasets plus Markdown scorecards straight into your vault.

## Install

Install Vault Prompt Eval Runner directly from Obsidian or through BRAT while community directory review completes.

1. Open Settings, go to Community plugins, and turn off Restricted mode if prompted.
2. Search for Vault Prompt Eval Runner, select Install, and toggle Enable.
3. For early access through BRAT, add `theluckystrike/vault-prompt-eval-runner` in BRAT settings and enable the plugin.
4. Check the [NoteMods quick install guide](https://notemods.com/install-now/) for a step-by-step walkthrough.

## Usage

Open the command palette and run `Open prompt eval runner`, or select the flask icon in the left ribbon. The modal displays four KPI cards for overall pass rate, A/B score delta, assertions passed, and winning variant.

Select `Add eval case` to create a starter Markdown note with `case_id`, `expect_contains`, `max_words`, and `outputs` for variants `A` and `B`. Select `Copy scorecard` to copy the Markdown A/B report to your clipboard.

You can also embed a live scorecard inside any project note using a fenced `vault-prompt-eval-runner` code block with `suite_name`, `folder`, `tag`, `baseline`, `candidate`, and `pass_threshold` options.

## Settings

Open Settings and select Vault Prompt Eval Runner to configure your suite defaults. Eval cases folder sets where prompt case notes are scanned and created, while Baseline variant label and Candidate variant label pick the two variants compared head-to-head.

Pass threshold sets the minimum weighted percentage required for a case to pass (0 to 100). Scope tag filter limits scans to notes carrying a specific tag, and Export folder controls where Pro saves batch JSONL files and Markdown scorecards.

## FAQ

### Does Vault Prompt Eval Runner call any external LLM APIs

No. All assertion scoring, word counting, regex checks, and JSON key validation run locally inside Obsidian with zero network requests and zero API keys.

### How do I format an eval case note

Add frontmatter with `case_id`, one or more assertions (such as `expect_contains`, `expect_not_contains`, `expect_regex`, `max_words`, `expect_json_keys`, or an `assertions` array), and an `outputs` map containing each variant's captured text.

### Can I compare more than two prompt versions at once

Yes. NoteMods Pro expands the limit from 2 variants and 25 cases to 20 variants and 2,000 cases and ranks every variant automatically on the Pro leaderboard.

## NoteMods Pro

The free MIT core handles local A/B testing, all seven deterministic assertion types, weighted scoring, and live embeds up to 2 variants and 25 cases with no account required. NoteMods Pro raises capacity to 20 prompt variants and 2,000 test cases, builds sorted multi-variant leaderboards, and exports batch JSONL datasets plus Markdown scorecards into your vault.

NoteMods Pro costs $29 once (Tier 2, next $49, final $79) or $9 a month, and one sponsorship turns on Pro across every NoteMods plugin.

- [Sponsor $29 once on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565) for lifetime Tier 2 Pro access.
- [Sponsor $9 a month on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564) for monthly Pro access.

## Payment, account and network

The core features are free. Pro features need a GitHub Sponsors sponsorship of theluckystrike: $9 a month or more, or $29 once. A total payment of $29 meets the payment requirement for Pro without further payment. Sign-in and the checks below still apply. Your notes stay readable and editable with or without Pro.

[One payment turns on Pro in every NoteMods plugin](https://notemods.com/pro/).

GitHub handles the payment. Sponsor at https://notemods.com/pro/go?p=vault-prompt-eval-runner&s=readme. You need no account for the free features. Pro needs the GitHub account that sponsors.

Until you select "Sign in with GitHub" in the settings, Vault Prompt Eval Runner makes no network requests. Sign in uses the GitHub device flow. Vault Prompt Eval Runner sends its public client ID and the scope `read:user` to `https://github.com/login/device/code` and shows you a code. While you enter the code at https://github.com/login/device, it asks `https://github.com/login/oauth/access_token` every few seconds to check the sign-in status. The scope permits profile reads only. GitHub needs this access to show the sponsorship tier. It grants no repository scope and no write access.

After sign in, Vault Prompt Eval Runner sends one query to `https://api.github.com/graphql`. It checks if the signed-in account sponsors theluckystrike. It asks for the tier and the total payment to theluckystrike. The plugin reuses a successful check for 7 days. Failed checks can retry after 6 hours. Select Refresh to request an earlier check. It sends no note content, file names or other vault data, and it has no telemetry.

After a successful check, Pro can work offline for up to 14 days. Sign out or a negative sponsorship answer turns Pro off. The plugin stores the GitHub token through the secret storage API of Obsidian. It does not put the token in its saved settings or its local sponsorship data. The local storage of this device keeps your GitHub login, the tier and the time of the last check. Sign out clears the token. You can also revoke the access in your GitHub settings, under Applications.

## Support

Report bugs or request assertion types on the [Vault Prompt Eval Runner GitHub repository](https://github.com/theluckystrike/vault-prompt-eval-runner/issues). Browse the full [NoteMods documentation](https://notemods.com/docs/vault-prompt-eval-runner/) and starter vault templates at [notemods.com](https://notemods.com/starter-vault/).
