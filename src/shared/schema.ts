import { z } from 'zod';

// Contrat d'import : ce que Claude (ou la fixture) fournit pour publier un quiz.
// Le serveur résout lui-même les extraits de preuve à la révision épinglée.

const id = z.string().regex(/^[A-Za-z0-9_.-]{1,40}$/, 'identifiant court [A-Za-z0-9_.-]');
const text = (max: number) => z.string().trim().min(1).max(max);
const choice = z.object({ id, text: text(300) }).strict();

export const EvidenceIn = z
  .object({
    id,
    path: z.string().min(1).max(400),
    startLine: z.number().int().min(1),
    endLine: z.number().int().min(1),
    highlight: z.tuple([z.number().int().min(1), z.number().int().min(1)]).optional(),
    label: z.enum(['observed', 'documented_rationale', 'inference', 'counterfactual']),
  })
  .strict();

export const CorrectionIn = z
  .object({
    expectedAnswer: text(600),
    explanation: text(2500),
    reasoningSteps: z.array(text(400)).max(6).optional(),
    mistakes: z.record(z.string(), text(900)).optional(),
    transferTitle: text(120).optional(),
    transferNote: text(900),
    evidenceIds: z.array(id).min(1).max(4),
  })
  .strict();

const base = {
  id,
  conceptId: id,
  goal: z.enum(['what', 'why']),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  prompt: text(600),
  instructions: text(200).optional(),
  correction: CorrectionIn,
};

export const QuestionIn = z.discriminatedUnion('format', [
  z.object({ ...base, format: z.literal('single'), options: z.array(choice).min(2).max(5), correct: z.array(id).length(1) }).strict(),
  z.object({ ...base, format: z.literal('multi'), options: z.array(choice).min(3).max(6), correct: z.array(id).min(1) }).strict(),
  z.object({ ...base, format: z.literal('order'), items: z.array(choice).min(3).max(7), sequences: z.array(z.array(id)).min(1).max(6) }).strict(),
  z.object({ ...base, format: z.literal('match'), left: z.array(choice).min(2).max(6), right: z.array(choice).min(2).max(8), pairs: z.record(z.string(), id) }).strict(),
  z
    .object({
      ...base,
      format: z.literal('short'),
      criteria: z
        .array(
          z
            .object({
              id,
              idea: text(400),
              accept: z.array(text(300)).max(6).optional(),
              reject: z.array(text(300)).max(6).optional(),
              testPatterns: z.array(z.string().max(200)).max(12).optional(),
            })
            .strict(),
        )
        .min(2)
        .max(4),
    })
    .strict(),
]);

export const QuizIn = z
  .object({
    simple: z.boolean().optional(),
    evidence: z.array(EvidenceIn).min(1).max(40),
    questions: z.array(QuestionIn).min(1).max(20),
  })
  .strict();

export type QuizInT = z.infer<typeof QuizIn>;

export const Submission = z.discriminatedUnion('format', [
  z.object({ format: z.literal('single'), optionId: id }).strict(),
  z.object({ format: z.literal('multi'), optionIds: z.array(id).min(1).max(6) }).strict(),
  z.object({ format: z.literal('order'), itemIds: z.array(id).min(2).max(7) }).strict(),
  z.object({ format: z.literal('match'), pairs: z.record(z.string(), id) }).strict(),
  z.object({ format: z.literal('short'), text: z.string().max(2000) }).strict(),
]);

export const GradingIn = z
  .object({
    attemptId: z.string(),
    questionId: id,
    submissionId: z.string(),
    metCriteria: z.array(id).max(4),
    justification: text(1200),
    evidenceIds: z.array(id).max(4).optional(),
  })
  .strict();
