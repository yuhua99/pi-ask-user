import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
  Editor,
  type EditorTheme,
  Key,
  matchesKey,
  visibleWidth,
  wrapTextWithAnsi,
} from "@earendil-works/pi-tui";
import { formatAnswerParts } from "./result.ts";
import type { AskUserDetails, QuestionAnswer, QuestionData } from "./schema.ts";
import { TYPE_SOMETHING_LABEL } from "./schema.ts";

type RenderOption = { label: string; description?: string; isOther?: boolean };

export async function runAskUserUi(
  ctx: Pick<ExtensionContext, "ui">,
  questions: QuestionData[],
): Promise<AskUserDetails> {
  const result = await ctx.ui.custom<AskUserDetails>((tui, theme, _keybindings, done) => {
    const showSubmitTab =
      questions.length > 1 || questions.some((question) => question.multiSelect === true);
    const totalTabs = questions.length + 1;
    let currentTab = 0;
    let optionIndex = 0;
    let editMode = false;
    const answers = new Map<number, QuestionAnswer>();
    const editorTheme: EditorTheme = {
      borderColor: (text) => theme.fg("accent", text),
      selectList: {
        selectedPrefix: (text) => theme.fg("accent", text),
        selectedText: (text) => theme.fg("accent", text),
        description: (text) => theme.fg("muted", text),
        scrollInfo: (text) => theme.fg("dim", text),
        noMatch: (text) => theme.fg("warning", text),
      },
    };
    const editor = new Editor(tui, editorTheme);

    function refresh() {
      tui.requestRender();
    }

    function orderedAnswers(): QuestionAnswer[] {
      return questions
        .map((_, index) => answers.get(index))
        .filter((answer): answer is QuestionAnswer => answer !== undefined);
    }

    function finish(cancelled: boolean) {
      done({ cancelled, answers: cancelled ? [] : orderedAnswers() });
    }

    function currentQuestion(): QuestionData | undefined {
      return questions[currentTab];
    }

    function currentOptions(): RenderOption[] {
      const question = currentQuestion();
      return question ? [...question.options, { label: TYPE_SOMETHING_LABEL, isOther: true }] : [];
    }

    function isAnswered(index: number): boolean {
      const answer = answers.get(index);
      if (!answer) return false;
      return (
        answer.custom !== undefined ||
        (questions[index].multiSelect
          ? (answer.selected?.length ?? 0) >= 1
          : answer.selected?.length === 1)
      );
    }

    function allAnswered(): boolean {
      return questions.every((_, index) => isAnswered(index));
    }

    function saveSingleOption(index: number, label: string) {
      answers.set(index, { question: questions[index].question, selected: [label] });
    }

    function toggleMultiOption(index: number, label: string) {
      const answer = answers.get(index);
      const selected = answer?.selected ?? [];
      const nextSelected = selected.includes(label)
        ? selected.filter((item) => item !== label)
        : [...selected, label];
      const custom = answer?.custom;

      if (nextSelected.length === 0 && !custom) {
        answers.delete(index);
      } else {
        answers.set(index, {
          question: questions[index].question,
          ...(nextSelected.length ? { selected: nextSelected } : {}),
          ...(custom ? { custom } : {}),
        });
      }
    }

    function saveCustom(index: number, custom: string) {
      const question = questions[index];
      const selected = !custom || question.multiSelect ? (answers.get(index)?.selected ?? []) : [];

      if (!custom) {
        if (selected.length) {
          answers.set(index, { question: question.question, selected });
        } else {
          answers.delete(index);
        }
        return;
      }

      answers.set(index, {
        question: question.question,
        ...(selected.length ? { selected } : {}),
        custom,
      });
    }

    function advanceAfterSingleAnswer() {
      if (!showSubmitTab) {
        finish(false);
        return;
      }

      const nextQuestion = currentTab + 1;
      if (nextQuestion < questions.length && !isAnswered(nextQuestion)) {
        currentTab = nextQuestion;
        optionIndex = 0;
      } else if (allAnswered()) {
        currentTab = questions.length;
        optionIndex = 0;
      }
      refresh();
    }

    editor.onSubmit = (value) => {
      const question = currentQuestion();
      if (!question) return;
      saveCustom(currentTab, value.trim());
      editMode = false;
      editor.setText("");
      if (!question.multiSelect && isAnswered(currentTab)) {
        advanceAfterSingleAnswer();
      } else {
        refresh();
      }
    };

    function handleInput(data: string) {
      if (editMode) {
        if (matchesKey(data, Key.escape)) {
          editMode = false;
          editor.setText("");
          refresh();
          return;
        }
        editor.handleInput(data);
        refresh();
        return;
      }

      if (showSubmitTab) {
        if (matchesKey(data, Key.tab) || matchesKey(data, Key.right) || data === "l") {
          currentTab = (currentTab + 1) % totalTabs;
          optionIndex = 0;
          refresh();
          return;
        }
        if (matchesKey(data, Key.shift("tab")) || matchesKey(data, Key.left) || data === "h") {
          currentTab = (currentTab - 1 + totalTabs) % totalTabs;
          optionIndex = 0;
          refresh();
          return;
        }
      }

      if (currentTab === questions.length) {
        if (matchesKey(data, Key.enter) && allAnswered()) {
          finish(false);
        } else if (matchesKey(data, Key.escape)) {
          finish(true);
        }
        return;
      }

      const question = currentQuestion();
      const options = currentOptions();
      if (!question) return;

      if (matchesKey(data, Key.up) || data === "k") {
        optionIndex = Math.max(0, optionIndex - 1);
        refresh();
        return;
      }
      if (matchesKey(data, Key.down) || data === "j") {
        optionIndex = Math.min(options.length - 1, optionIndex + 1);
        refresh();
        return;
      }
      if (
        matchesKey(data, Key.space) &&
        question.multiSelect &&
        optionIndex < question.options.length
      ) {
        toggleMultiOption(currentTab, question.options[optionIndex].label);
        refresh();
        return;
      }
      if (matchesKey(data, Key.enter)) {
        const option = options[optionIndex];
        if (option.isOther) {
          editMode = true;
          editor.setText(answers.get(currentTab)?.custom ?? "");
          refresh();
          return;
        }
        if (question.multiSelect) {
          if (isAnswered(currentTab)) advanceAfterSingleAnswer();
        } else {
          saveSingleOption(currentTab, option.label);
          advanceAfterSingleAnswer();
        }
        return;
      }
      if (matchesKey(data, Key.escape)) {
        finish(true);
      }
    }

    function render(width: number): string[] {
      const lines: string[] = [];
      const renderWidth = Math.max(1, width);
      const question = currentQuestion();
      const options = currentOptions();

      function addWrapped(text: string) {
        lines.push(...wrapTextWithAnsi(text, renderWidth));
      }

      function addWrappedWithPrefix(prefix: string, text: string) {
        const prefixWidth = visibleWidth(prefix);
        if (prefixWidth >= renderWidth) {
          addWrapped(prefix + text);
          return;
        }
        const wrapped = wrapTextWithAnsi(text, renderWidth - prefixWidth);
        const continuationPrefix = " ".repeat(prefixWidth);
        for (let index = 0; index < wrapped.length; index++) {
          lines.push(`${index === 0 ? prefix : continuationPrefix}${wrapped[index]}`);
        }
      }

      function renderOptions() {
        if (!question) return;
        for (let index = 0; index < options.length; index++) {
          const option = options[index];
          const focused = index === optionIndex;
          const prefix = focused ? theme.fg("accent", "> ") : "  ";
          const custom = answers.get(currentTab)?.custom;
          const selected =
            question.multiSelect &&
            (option.isOther
              ? Boolean(editMode ? editor.getText() || custom : custom)
              : (answers.get(currentTab)?.selected ?? []).includes(option.label));
          const marker = question.multiSelect
            ? `${theme.fg(selected ? "success" : "dim", selected ? "[x]" : "[ ]")} `
            : "";
          const label = option.isOther
            ? `${index + 1}. ${custom || TYPE_SOMETHING_LABEL}`
            : `${index + 1}. ${option.label}`;
          const description = option.isOther ? undefined : option.description;
          addWrappedWithPrefix(prefix, `${marker}${theme.fg(focused ? "accent" : "text", label)}`);
          if (description) {
            addWrappedWithPrefix("     ", theme.fg("muted", description));
          }
        }
      }

      lines.push(theme.fg("accent", "─".repeat(renderWidth)));

      if (showSubmitTab) {
        const tabs: string[] = ["← "];
        for (let index = 0; index < questions.length; index++) {
          const answered = isAnswered(index);
          const mark = answered ? "* " : "  ";
          const text = ` ${mark}Q${index + 1} `;
          tabs.push(
            currentTab === index
              ? `${theme.bg("selectedBg", theme.fg("text", text))} `
              : `${theme.fg(answered ? "success" : "muted", text)} `,
          );
        }
        const submitText = " ✓ Submit ";
        tabs.push(
          currentTab === questions.length
            ? theme.bg("selectedBg", theme.fg("text", submitText))
            : theme.fg(allAnswered() ? "success" : "dim", submitText),
        );
        tabs.push(" →");
        addWrappedWithPrefix(" ", tabs.join(""));
        lines.push("");
      }

      if (currentTab === questions.length) {
        for (let index = 0; index < questions.length; index++) {
          const answer = answers.get(index);
          addWrappedWithPrefix(
            " ",
            theme.fg("text", `Q${index + 1}: ${questions[index].question}`),
          );
          if (answer) {
            addWrappedWithPrefix("    ", theme.fg("muted", formatAnswerParts(answer)));
          }
        }
        lines.push("");
        if (allAnswered()) {
          addWrappedWithPrefix(" ", theme.fg("success", "Press Enter to submit"));
        } else {
          const missing = questions
            .map((_, index) => (isAnswered(index) ? undefined : `Q${index + 1}`))
            .filter((label): label is string => label !== undefined)
            .join(", ");
          addWrappedWithPrefix(" ", theme.fg("warning", `Unanswered: ${missing}`));
        }
      } else if (question) {
        addWrappedWithPrefix(" ", theme.fg("text", question.question));
        lines.push("");
        renderOptions();
        if (editMode) {
          lines.push("");
          addWrappedWithPrefix(" ", theme.fg("muted", "Your answer:"));
          for (const line of editor.render(Math.max(1, renderWidth - 2))) {
            lines.push(` ${line}`);
          }
        }
      }

      lines.push("");
      let help: string;
      if (editMode) {
        help = "←/→ move • Backspace delete • Enter submit • Esc back";
      } else if (currentTab === questions.length) {
        help = "Tab/←→/hl navigate • Enter submit • Esc cancel";
      } else if (showSubmitTab) {
        help = `Tab/←→/hl navigate • ↑↓/jk select • ${question?.multiSelect ? "Enter next • Space toggle" : "Enter confirm"} • Esc cancel`;
      } else {
        help = "↑↓/jk navigate • Enter select • Esc cancel";
      }
      addWrappedWithPrefix(" ", theme.fg("dim", help));
      lines.push(theme.fg("accent", "─".repeat(renderWidth)));

      return lines;
    }

    return {
      get focused() {
        return editor.focused;
      },
      set focused(value: boolean) {
        editor.focused = value;
      },
      render,
      invalidate: () => {},
      handleInput,
    };
  });

  return result;
}
