import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { answeredResult, declinedResult, formatAnswerParts } from "./result.ts";
import {
  type AskUserDetails,
  AskUserParamsSchema,
  MAX_OPTIONS,
  MAX_QUESTIONS,
  MIN_OPTIONS,
  validateAskUser,
} from "./schema.ts";
import { runAskUserUi } from "./ui.ts";

const ASK_TOOL_DESCRIPTION = `Clarify ambiguous requirements with 1-${MAX_QUESTIONS} questions and ${MIN_OPTIONS}-${MAX_OPTIONS} options each.`;

export default function (pi: ExtensionAPI) {
  pi.on("session_start", (_event, ctx) => {
    if (ctx.mode !== "tui") return;

    pi.registerTool({
      name: "ask_user",
      label: "Ask User",
      description: ASK_TOOL_DESCRIPTION,
      promptSnippet: ASK_TOOL_DESCRIPTION,
      promptGuidelines: [
        "Give each option a short label and description.",
        'Do not author "Other" or "Type something." options; "Type something." is appended automatically.',
        "Set multiSelect: true when multiple answers are valid.",
        'Put a recommended option first and append "(Recommended)" to its label.',
        "Group questions into one call instead of stacking calls.",
      ],
      parameters: AskUserParamsSchema,
      executionMode: "sequential",

      async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
        const questions = validateAskUser(params);

        const result = await runAskUserUi(ctx, questions);
        if (result.cancelled) return declinedResult();
        return answeredResult(result.answers);
      },

      renderCall(args, theme) {
        const questions = Array.isArray(args.questions) ? args.questions : [];
        const count = questions.length;
        return new Text(
          theme.fg("toolTitle", theme.bold("ask_user ")) +
            theme.fg("muted", `${count} question${count === 1 ? "" : "s"}`),
          0,
          0,
        );
      },

      renderResult(result, _options, theme) {
        const details = result.details as AskUserDetails | undefined;
        if (!details) {
          const first = result.content[0];
          return new Text(first?.type === "text" ? first.text : "", 0, 0);
        }
        if (details.cancelled) {
          return new Text(theme.fg("warning", "Cancelled"), 0, 0);
        }
        const lines = details.answers.map(
          (answer) =>
            `${theme.fg("success", "✓ ")}${theme.fg("accent", answer.question)}: ${formatAnswerParts(answer)}`,
        );
        return new Text(lines.join("\n"), 0, 0);
      },
    });
  });
}
