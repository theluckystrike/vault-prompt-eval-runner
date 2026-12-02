# Changelog

## 1.0.0

Initial public release of Vault Prompt Eval Runner.

- Runs deterministic local assertions (`contains`, `not_contains`, `regex`, `max_words`, `min_words`, `json_keys`, `exact`) against prompt notes.
- Computes baseline vs candidate A/B score deltas, pass rates, and regression lists with zero external LLM calls.
- Supports live `vault-prompt-eval-runner` code block embeds and clipboard Markdown scorecards.
- Adds NoteMods Pro 20-variant and 2,000-case capacity, multi-variant leaderboards, and batch JSONL dataset export.
