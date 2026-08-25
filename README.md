# pi-ask-user

`ask_user` tool for structured questions in Pi TUI mode. Not available in print, JSON, or RPC.

## Installation

```bash
pi install git:github.com/yuhua99/pi-ask-user
```

## Parameters

| Parameter                 | Required | Description                  |
| ------------------------- | -------- | ---------------------------- |
| `questions`               | Yes      | 1–5 items                    |
| `questions[].question`    | Yes      | Question text                |
| `questions[].options`     | Yes      | 2–5 `{ label, description }` |
| `questions[].multiSelect` | No       | Default `false`              |

Rejected labels: `Other`, `Type something`, `Type something.`. A custom-response row is always appended.

## Result

Cancel: `content` is `User declined to answer.`, `details` is `{ cancelled: true, answers: [] }`. Validation failures are tool errors.

```text
User answered:
1. Which cache? → Redis
2. Which features? → auth, billing; custom: also rate-limit
```

`details.answers[]`: `{ question, selected?: string[], custom?: string }`

- Single-select: `selected: [label]` or `custom`, not both.
- Multi-select: many `selected` labels, `custom` optional.

## Controls

- ↑↓ / jk / 1-9 select. Space toggles multi-select.
- 1 question: no tabs. Single-select submits on pick or custom Enter. Multi-select submits on Enter once answered.
- 2+ questions: Tab / Shift+Tab / ←→ / hl switch Q1..Qn and Submit. Enter on Submit sends. Enter on a question confirms single-select, opens `Type something.`, or advances an answered multi-select.
- Esc cancels, or keeps a custom draft and leaves the editor.
- In `Type something.`: Enter saves, Shift+Enter or `\\`+Enter inserts a newline.
