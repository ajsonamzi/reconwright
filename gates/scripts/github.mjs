// Reads from GitHub's REST API about one repository. A workflow sets the first two of these variables itself.
import { stop } from "./lib.mjs";

const { GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_TOKEN } = process.env;

/**
 * One answer.
 * @param {string} path what follows the repository, such as "/pulls/7"
 */
export async function get(path) {
  try {
    const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}${path}`, {
      headers: { accept: "application/vnd.github+json", authorization: `Bearer ${GITHUB_TOKEN}` },
    });
    if (!response.ok) stop(`GitHub answered ${response.status} for ${path}`);
    return await response.json();
  } catch {
    return stop(`GitHub gave no answer for ${path}, or one that can't be read`);
  }
}

/**
 * A whole list, which GitHub sends in pages.
 * @param {string} path
 */
export async function getAll(path) {
  const all = [];
  for (let page = 1, size = 100; size === 100; page++) {
    const batch = await get(`${path}?per_page=100&page=${page}`);
    all.push(...batch);
    size = batch.length;
  }
  return all;
}
