// Loaded into every Node program that a gate test starts, by check-gate-breaks.mjs. The test itself sees
// only an exit code and some output. So each program leaves a note when it starts, and takes it back when
// it ends in order. A note that stays behind is of a program that crashed, or was stopped.
import { randomUUID } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isMainThread } from "node:worker_threads";

/** Follows this program to its end. */
function follow() {
  const file = join(process.env.PROGRAM_NOTES, randomUUID());
  // The last folders are enough to know a program by. With "node -e" there is no file.
  const program = process.argv[1]?.split(/[\\/]/).slice(-3).join("/") ?? "a program without a file";
  const note = (end) => writeFileSync(file, `${program} ended ${end}`);
  let inOrder = true; // whatever the exit code
  note("without a word");
  process.on("uncaughtExceptionMonitor", (error) => {
    inOrder = false;
    note(`with the error "${String(error?.message ?? error).split("\n")[0]}"`);
  });
  process.on("exit", (code) => {
    // Node raises no error when a program waits for something that never comes.
    if (code === 13) note("by waiting for nothing");
    else if (inOrder) rmSync(file, { recursive: true, force: true, maxRetries: 5 }); // Node retries only with "recursive"
  });
}

if (isMainThread) follow(); // a worker ends with its program
