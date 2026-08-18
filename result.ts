import type { AskUserDetails, QuestionAnswer } from "./schema.ts";

const DECLINED_TEXT = "User declined to answer.";

type ToolResult = {
  content: [{ type: "text"; text: string }];
  details: AskUserDetails;
};

export function declinedResult(): ToolResult {
  return {
    content: [{ type: "text", text: DECLINED_TEXT }],
    details: { cancelled: true, answers: [] },
  };
}

export function formatAnswerParts(answer: QuestionAnswer): string {
  const parts: string[] = [];
  if (answer.selected?.length) parts.push(answer.selected.join(", "));
  if (answer.custom) parts.push(`custom: ${answer.custom}`);
  return parts.join("; ");
}

export function answeredResult(answers: QuestionAnswer[]): ToolResult {
  const lines = answers.map(
    (answer, index) => `${index + 1}. ${answer.question} → ${formatAnswerParts(answer)}`,
  );
  return {
    content: [{ type: "text", text: ["User answered:", ...lines].join("\n") }],
    details: { cancelled: false, answers },
  };
}
