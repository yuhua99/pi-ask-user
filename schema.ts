import { Type, type Static } from "typebox";

export const MAX_QUESTIONS = 5;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 5;
export const TYPE_SOMETHING_LABEL = "Type something.";
export const RESERVED_LABELS = ["Other", "Type something", "Type something."] as const;

const OptionSchema = Type.Object({
  label: Type.String({ description: "Short label." }),
  description: Type.String({ description: "Choice description." }),
});

const QuestionSchema = Type.Object({
  question: Type.String({ description: "The question to ask." }),
  options: Type.Array(OptionSchema, {
    minItems: MIN_OPTIONS,
    maxItems: MAX_OPTIONS,
    description: "2-5 choices.",
  }),
  multiSelect: Type.Optional(
    Type.Boolean({
      default: false,
      description: "Whether multiple answers are valid.",
    }),
  ),
});

export const AskUserParamsSchema = Type.Object({
  questions: Type.Array(QuestionSchema, {
    minItems: 1,
    maxItems: MAX_QUESTIONS,
    description: "Questions to ask.",
  }),
});

export type QuestionData = Static<typeof QuestionSchema>;
export type AskUserParams = Static<typeof AskUserParamsSchema>;

export type QuestionAnswer = {
  question: string;
  selected?: string[];
  custom?: string;
};

export type AskUserDetails = {
  cancelled: boolean;
  answers: QuestionAnswer[];
};

export function validateAskUser(params: AskUserParams): QuestionData[] {
  const questions: QuestionData[] = [];

  for (const q of params.questions) {
    const question = q.question.trim();
    const options = q.options.map((option) => ({
      label: option.label.trim(),
      description: option.description.trim(),
    }));

    if (!question || options.some((option) => !option.label || !option.description)) {
      throw new Error("Error: question, label, and description must be non-empty.");
    }

    if (
      options.some((option) =>
        RESERVED_LABELS.some((reserved) => option.label.toLowerCase() === reserved.toLowerCase()),
      )
    ) {
      throw new Error("Error: Option label is reserved (Other, Type something, Type something.)");
    }

    if (new Set(options.map((option) => option.label)).size !== options.length) {
      throw new Error("Error: Option labels must be unique within a question.");
    }

    questions.push({
      question,
      options,
      multiSelect: q.multiSelect === true,
    });
  }

  return questions;
}
