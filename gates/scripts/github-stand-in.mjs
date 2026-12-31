// A small stand-in for GitHub's API, for the tests of the scripts that ask it something.
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { withoutGitVariables } from "./lib.mjs";

/**
 * Runs a script against the stand-in.
 * @param {string} script
 * @param {(path: string) => unknown} answer what GitHub knows at this path of the repository, or undefined
 *   for nothing. A list is sent in pages, as GitHub does, and a text as it is.
 * @param {{ env?: Record<string, string>, cwd?: string }} [options] more variables for the script, and the
 *   folder it is started in
 * @returns {Promise<{ code: number, output: string, requests: { path: string, auth: string }[] }>}
 */
export async function runAgainst(script, answer, { env = {}, cwd } = {}) {
  const root = "/repos/owner/repo";
  const requests = [];
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    requests.push({ path: url.pathname, auth: request.headers.authorization });
    const page = Number(url.searchParams.get("page"));
    const perPage = Number(url.searchParams.get("per_page"));
    const whole = answer(url.pathname.slice(root.length));
    const part = Array.isArray(whole) ? whole.slice((page - 1) * perPage, page * perPage) : whole;
    response.writeHead(whole ? 200 : 404, { "content-type": "application/json" }).end(typeof part === "string" ? part : JSON.stringify(part ?? {}));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const api = {
    GITHUB_REPOSITORY: "owner/repo",
    GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`,
    GITHUB_TOKEN: "test-token",
  };
  try {
    return await new Promise((done) => {
      const options = { cwd, env: { ...withoutGitVariables(), ...api, ...env } };
      execFile(process.execPath, [resolve(script)], options, (error, out, err) =>
        done({ code: error ? error.code : 0, output: out + err, requests }),
      );
    });
  } finally {
    server.close();
  }
}
