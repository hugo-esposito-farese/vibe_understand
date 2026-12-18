import { z } from "zod";

/** A place in the repo that proves an answer. */
export const Evidence = z.object({
  path: z.string().describe('Repo-relative path, e.g. "src/server/store.ts". Use "" for the repo root.'),
  lines: z.string().optional().describe('Optional line range, e.g. "12-30". Only if stable and useful.'),
});

export const Choice = z.object({
  id: z.string().describe('Short id, e.g. "a"'),
  text: z.string(),
});

export const Question = z.object({
  id: z.string().optional().describe("Optional; assigned by the server if missing."),
  angle: z.enum(["what", "why"]).describe('"what": what it is and does. "why": what the choice changes.'),
  prompt: z.string(),
  choices: z.array(Choice).min(2).max(5),
  answer: z.string().describe("Id of the correct choice."),
  explanation: z.string().describe("Why the answer is right, shown after the user answers."),
  evidence: z.array(Evidence).min(1).describe("Where in the repo this can be verified."),
  basis: z
    .enum(["code", "documented", "inferred"])
    .describe('"code": the code itself shows it. "documented": a doc/PR/comment states it. "inferred": deduced, not stated anywhere.'),
});

export const QuizInput = z.object({
  repo_id: z.string(),
  path: z.string().describe('The item the quiz is about: "" for the repo root, a folder path, or a file path.'),
  commit: z.string().describe("Commit the quiz was written from (git rev-parse HEAD)."),
  title: z.string().optional(),
  questions: z.array(Question).min(1).max(10),
});

export type EvidenceT = z.infer<typeof Evidence>;
export type QuestionT = z.infer<typeof Question> & { id: string };
export type QuizInputT = z.infer<typeof QuizInput>;
