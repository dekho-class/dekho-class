// Every stop rule for the agent lives here. Each one has a test in src/agent/loop.test.ts.
export const LIMITS = {
  explanations: 2,       // explanations shown to the student in one moment
  modelCalls: 6,         // model calls in one moment
  failedChecks: 2,       // failed checks in a row
  rejections: 2,         // teacher rejections
  callMs: 8_000,         // one AI call
  totalAiMs: 90_000,     // all AI waiting in one moment, in class
  totalAiMsStage: 40_000 // the same, on /stage
};
export type Limits = typeof LIMITS;
