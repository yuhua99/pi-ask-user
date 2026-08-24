# pi-ask-user

A Pi Coding Agent extension that adds the `ask_user` tool for structured questions in interactive TUI mode. It is unavailable in print, JSON, and RPC modes.

## Features

- Ask 1–5 questions in one call, each with 2–5 authored options.
- Each option has a label and description; a custom-response row is always added.
- Support optional multi-select questions. Every question must be answered before submission; Esc cancels.

## Installation

```bash
pi install git:github.com/yuhua99/pi-ask-user
```

## Parameters

| Parameter                 | Required | Description                          |
| ------------------------- | -------- | ------------------------------------ |
| `questions`               | Yes      | 1–5 items                            |
| `questions[].question`    | Yes      | Question text (string)               |
| `questions[].options`     | Yes      | 2–5 `{ label, description }` options |
| `questions[].multiSelect` | No       | Boolean; defaults to `false`         |

Reserved option labels are rejected: `Other`, `Type something`, and `Type something.`.

## Result

On user cancellation, `content` is `User declined to answer.` and `details` is `{ cancelled: true, answers: [] }`. Validation failures are reported as tool errors.

Otherwise, `content` is formatted like:

```text
User answered:
1. Which cache? → Redis
2. Which features? → auth, billing; custom: also rate-limit
```

`details.answers[]` contains `{ question, selected?: string[], custom?: string }`:

- Single-select: `selected: [label]` or `custom`, never both.
- Multi-select: `selected` may contain many labels and `custom` may also be present.

## Controls

- ↑↓ or 1-9 select; Enter confirms single-select, opens `Type something.`, advances answered multi-select questions, or submits.
- Space toggles multi-select options. Selected labels use success color.
- Tab / Shift+Tab moves between questions.
- h/l and j/k also navigate between questions and options.
- Esc cancels, or keeps the custom-input draft and leaves the editor.
- In `Type something.`, Enter submits, Shift+Enter or `\\`+Enter inserts a newline.
