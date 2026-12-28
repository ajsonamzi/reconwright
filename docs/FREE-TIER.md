# Free-tier facts this project relies on

Free tiers change without warning. GitHub Models, GitHub's free inference API, was retired on 30 July 2026, and everything built on it broke. So every fact below was checked against the provider's own documentation, with the URL, the date and the exact wording. Re-check a fact before building anything new on it. If a fact stops holding, the work stops until the owner decides what to do.

All facts checked on **10 December 2026**, except where a date is given. Quotes are copied from the pages as they read that day.

## Summary

| # | Fact | Status |
| --- | --- | --- |
| 1 | GitHub Actions: standard runners free on public repos; larger runners billed; 20 concurrent jobs and a 4 CPU, 16 GB Linux runner on Free | Holds |
| 2 | Public repos on GitHub Free get environments with required reviewers and branch rules, rulesets, CodeQL, secret scanning with push protection, Dependabot, artifact attestations and free public GHCR packages | Holds |
| 3 | GitHub's terms limit Actions to developing and testing the software, so T0 runs tests and benchmarks only | Holds |
| 4 | GitHub Pages: free for public repos, 1 GB site, soft 100 GB a month, no commercial SaaS or e-commerce | Holds |
| 5 | Cloudflare Workers Free: 100,000 requests a day then error 1027; Workers AI free: 10,000 neurons a day with no paid overage; limits give errors, not charges | Holds. "No card needed" isn't stated on these pages: confirm at sign-up (Phase 4) |
| 6 | The CI eval model's licence is permissive | Holds: Qwen3-1.7B (GGUF) is Apache-2.0; llama.cpp is MIT |
| 7 | A public repo with no licence keeps all rights with the author; others may only view and fork it on GitHub | Holds |
| 8 | The dependency checks ask OSV and deps.dev, which are free, need no key and set no limit that matters here | Holds (checked on 28 December 2026) |
| + | Found while checking: Actions artifact storage on GitHub Free is 500 MB even for public repos | New limit, designed around |

## 1. GitHub Actions on public repositories

Source: https://docs.github.com/en/billing/concepts/product-billing/github-actions

> The following usage remains free independently and does not reduce the included compute usage:
>
> * Standard GitHub-hosted runners in public repositories.

> Larger runners are billed for public repositories.

> If your account does not have a valid payment method on file, usage is blocked once you consume the included compute usage. Larger runners require a valid payment method.

Source: https://docs.github.com/en/actions/reference/runners/github-hosted-runners

> Use of the standard GitHub-hosted runners is free and unlimited on public repositories.

Standard runner for public repositories, from the same page's table: Linux, 4 CPUs, 16 GB RAM, 14 GB SSD, x64, labels `ubuntu-latest`, `ubuntu-24.04`, `ubuntu-22.04`, `ubuntu-26.04`.

Source: https://docs.github.com/en/actions/reference/limits

> | Standard GitHub-hosted runner | Free | 20 | 5 | Not applicable |

(Columns: runner type, plan, total concurrent jobs, maximum concurrent macOS jobs, maximum concurrent GPU jobs.)

**Consequences:** workflows use `ubuntu-24.04` or `ubuntu-latest` only, and the pipeline policy check fails on anything else (sabotage case 18). At most 20 jobs run at once.

## 2. Features public repositories get on GitHub Free

Environments. Source: https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments

> If you are on a GitHub Free, GitHub Pro, or GitHub Team plan, required reviewers are only available for public repositories.

> Deployment branches and tags are available for all public repositories.

> If you are using GitHub Free, environment secrets are only available in public repositories.

Rulesets. Source: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets

> Rulesets are available in public repositories with GitHub Free and GitHub Free for organizations, and in public and private repositories with GitHub Pro, GitHub Team, and GitHub Enterprise Cloud.

Code scanning (CodeQL), secret scanning, push protection and Dependabot. Source: https://docs.github.com/en/code-security/getting-started/github-security-features

> The following security features are available for you to use, regardless of the GitHub plan you are on.

(That list includes "Dependabot alerts and security updates".)

> Secret scanning alerts for users [...] Available for public repositories by default.

> Push protection [...] Available for public repositories by default.

> Code scanning [...] Available for public repositories by default.

Artifact attestations. Same page:

> If you are on a GitHub Free, GitHub Pro, or GitHub Team plan, artifact attestations are only available for public repositories.

GitHub Container Registry. Source: https://docs.github.com/en/billing/concepts/product-billing/github-packages

> GitHub Packages usage is **free** for **public packages**.

> Container image storage and bandwidth for the Container registry is currently free. If you use Container registry, you'll be informed at least one month in advance of any change to this policy.

## 3. Actions may only develop and test the software

Source: https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features

> You may only access and use GitHub Actions to develop and test your application(s).

> Any activity that places a burden on our servers, where that burden is disproportionate to the benefits provided to users (for example, don't use Actions as a content delivery network or as part of a serverless application)

**Consequence:** tier T0 runs only tests and benchmarks on synthetic data, never a service for real users.

## 4. GitHub Pages

Source: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages

> GitHub Pages is available in public repositories with GitHub Free and GitHub Free for organizations

Source: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits

> GitHub Pages is not intended for or allowed to be used as a free web-hosting service to run your online business, e-commerce site, or any other website that is primarily directed at either facilitating commercial transactions or providing commercial software as a service (SaaS).

> Published GitHub Pages sites may be no larger than 1 GB.

> GitHub Pages sites have a *soft* bandwidth limit of 100 GB per month.

**Consequence:** Pages hosts only the results dashboard, never the demo API.

## 5. Cloudflare Workers Free and Workers AI

Source: https://developers.cloudflare.com/workers/platform/limits/

> Accounts on the Workers Free plan have a daily request limit of 100,000 requests, resetting at midnight UTC. When a Worker exceeds this limit, Cloudflare returns **Error 1027**.

From the same page's plan table: CPU time 10 ms per request on Workers Free.

Source: https://developers.cloudflare.com/workers-ai/platform/pricing/

> Our free allocation allows anyone to use a total of **10,000 Neurons per day at no charge**. To use more than 10,000 Neurons per day, you need to sign up for the Workers Paid plan.

> All limits reset daily at 00:00 UTC. If you exceed any one of the above limits, further operations will fail with an error.

> | Workers Free | 10,000 Neurons per day | N/A - Upgrade to Workers Paid |

> Some models require a paid billing method.

**Consequences:** at the free limits the demo returns errors; it can't run up a bill. Only models available on the free plan are used. The pages above don't say outright that sign-up needs no payment card, so the Phase 4 sign-up confirms it and stops if a card is asked for ([ADR-0005](adr/ADR-0005-t1-on-cloudflare.md)).

## 6. Licence of the CI eval model

Candidate for the nightly local evals (final pick in Phase 2): **Qwen3-1.7B**, in the GGUF build published by Qwen.

- Source: https://huggingface.co/Qwen/Qwen3-1.7B-GGUF. The model card's metadata says `license: apache-2.0`, the repository's LICENSE file is the Apache License 2.0, and the model isn't gated (no sign-in needed to download).
- File: `Qwen3-1.7B-Q8_0.gguf`, 1.83 GB, SHA-256 `061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a`. It fits the runner's 16 GB of RAM.
- Fallback with the same licence: https://huggingface.co/Qwen/Qwen3-0.6B-GGUF.
- Runtime: llama.cpp, https://github.com/ggml-org/llama.cpp, MIT licence (from GitHub's licence detection).

## 7. No licence means all rights reserved

Source: https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository

> without a license, the default copyright laws apply, meaning that you retain all rights to your source code and no one may reproduce, distribute, or create derivative works from your work.

> If you publish your source code in a public repository on GitHub, according to the Terms of Service, other users of GitHub.com have the right to view and fork your repository.

This repository goes one step further with an explicit all-rights-reserved LICENSE ([ADR-0003](adr/ADR-0003-visibility-and-ownership.md)).

## 8. OSV and deps.dev

Checked on 28 December 2026. Both are run by Google. osv-scanner calls them without an account or a key, so there is nothing to bill.

Source: https://google.github.io/osv.dev/api/

> Currently there are no limits on the API.

Source: https://deps.dev/

> We provide a free, structured API

Source: https://docs.deps.dev/faq/

> For Cargo, Maven, npm, NuGet, PyPI and RubyGems, license information is read from the package metadata.

**Consequence:** if either service is down or changes its terms, the dependency checks fail; they never pass without an answer ([SPEC-0004](specs/SPEC-0004-dependency-checks.md)).

## Found while checking: artifact storage

Source: https://docs.github.com/en/billing/concepts/product-billing/github-actions

The included storage table gives GitHub Free 500 MB of artifact storage, shared with GitHub Packages. The page doesn't exempt public repositories from it.

> If the workflow generates a 10 MB artifact, then you'll also use 10 MB of the repository owner's artifact storage allowance.

> If you run a workflow that generates many log files and a long job summary, these files do not count towards the repository owner's artifact storage allowance.

> Actions cache storage is a separate allowance of 10 GB per repository.

> The repository owner will only be charged if the repository cache storage limit has been configured higher than the included usage.

Source: https://docs.github.com/en/billing/concepts/product-billing/github-packages

> If your account does not have a valid payment method on file, usage is blocked once you use up your quota.

**Consequences:** results go into job summaries, not artifacts, wherever possible. Any artifact gets a short retention. The cache limit is never raised above 10 GB. With no payment method on file, going over blocks uploads; it can't charge.
