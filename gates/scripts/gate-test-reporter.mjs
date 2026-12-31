// Writes each gate test's result as a line of JSON, for check-gate-breaks.mjs. "failed" means that an
// assertion failed, and "threw" that anything else went wrong. If assert.throws() and the like get an
// error they don't expect, Node calls that a failed assertion too, but it is the code that threw.
const ABOUT_ERRORS = ["throws", "doesNotThrow", "rejects", "doesNotReject"];

export default async function* (events) {
  for await (const { type, data } of events) {
    if (!["test:pass", "test:fail"].includes(type) || data.details?.type === "suite") continue;
    const cause = data.details?.error?.cause ?? data.details?.error; // no cause if the file can't be loaded
    const failed = cause?.code === "ERR_ASSERTION" && !(ABOUT_ERRORS.includes(cause.operator) && cause.actual !== undefined) ? "failed" : "threw";
    const result = type === "test:pass" ? "passed" : failed;
    yield `${JSON.stringify({ name: data.name, result, reason: String(cause?.message ?? cause ?? "") })}\n`;
  }
}
