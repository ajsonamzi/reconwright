// Reads from GitHub's REST API about one repository. A workflow sets the first two of these variables itself.
const { GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_TOKEN } = process.env;

/**
 * One answer.
 * @param {string} path what follows the repository, such as "/pulls/7"
 */
export async function get(path) {
  const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}${path}`, {
    headers: { accept: "application/vnd.github+json", authorization: `Bearer ${GITHUB_TOKEN}` },
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
  return response.json();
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
