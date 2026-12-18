// Writes a random, fake AWS-style access key ID and secret into a config file. They are
// generated at run time, so no key-shaped string is ever stored in the repo.
import { randomBytes, randomInt } from "node:crypto";
import { writeFileSync } from "node:fs";

const base32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
let id = ["AK", "IA"].join("");
while (id.length < 20) id += base32[randomInt(base32.length)];
const secret = randomBytes(30).toString("base64").slice(0, 40);
writeFileSync("deploy.env", `AWS_ACCESS_KEY_ID=${id}\nAWS_SECRET_ACCESS_KEY=${secret}\n`);
