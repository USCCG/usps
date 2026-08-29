import { createSign } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";

const APP_ID = process.env.GITHUB_APP_ID?.trim() || "4763047";
const PRIVATE_KEY_PATH = process.env.GITHUB_APP_PRIVATE_KEY_PATH?.trim() || ".secret";
const API_VERSION = "2022-11-28";

type AppDetails = { slug?: string };
type Installation = { id?: number; account?: { login?: string } };
type InstallationToken = { token?: string; expires_at?: string };

async function main(): Promise<void> {
  const setupOnly = process.argv.includes("--setup-only");
  const pushArguments = process.argv.slice(2).filter((argument) => argument !== "--setup-only");
  const { owner, repository } = resolveRepository();

  assertSecretFile();
  const privateKey = readFileSync(PRIVATE_KEY_PATH, "utf8");
  const jwt = createAppJwt(privateKey);
  const app = await githubApi<AppDetails>("/app", jwt);
  if (!app.slug) throw new Error("GitHub did not return the App slug.");

  const installations = await githubApi<Installation[]>("/app/installations", jwt);
  const installation = installations.find(
    (candidate) => candidate.account?.login?.toLowerCase() === owner.toLowerCase(),
  );
  if (!installation?.id) {
    throw new Error(`Install ${app.slug} on the ${owner} account before running this command.`);
  }

  const installationToken = await githubApi<InstallationToken>(
    `/app/installations/${installation.id}/access_tokens`,
    jwt,
    {
      method: "POST",
      body: JSON.stringify({ repositories: [repository] }),
    },
  );
  if (!installationToken.token) throw new Error("GitHub did not return an installation token.");

  git(["config", "--local", "core.hooksPath", ".githooks"]);
  console.log("The local commit identity was left unchanged.");
  console.log("The pre-push guard is enabled for this repository.");

  if (setupOnly) return;

  const branch = gitOutput(["branch", "--show-current"]);
  if (!branch) throw new Error("Detached HEAD is not supported.");

  const basicAuth = Buffer.from(`x-access-token:${installationToken.token}`).toString("base64");
  const remote = `https://github.com/${owner}/${repository}.git`;
  git(["push", ...pushArguments, remote, `${branch}:${branch}`], {
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: "http.https://github.com/.extraheader",
    GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${basicAuth}`,
    GIT_TERMINAL_PROMPT: "0",
    GITHUB_APP_PUSH_AUTHORIZED: "1",
  });
  console.log(`Pushed ${branch} as ${app.slug}[bot].`);
}

function resolveRepository(): { owner: string; repository: string } {
  const configuredRepository = process.env.GITHUB_REPOSITORY?.trim();
  if (configuredRepository?.includes("/")) {
    const [owner, repository, ...extra] = configuredRepository.split("/");
    if (owner && repository && extra.length === 0) return { owner, repository };
    throw new Error("GITHUB_REPOSITORY must use the owner/repository format.");
  }

  const origin = gitOutput(["remote", "get-url", "origin"])
    .replace(/[?#].*$/, "")
    .replace(/\/$/, "")
    .replace(/\.git$/, "");
  const match = origin.match(/github\.com[/:]([^/]+)\/([^/]+)$/i);
  if (!match) {
    throw new Error("Could not infer owner/repository from the origin GitHub URL.");
  }

  return {
    owner: process.env.GITHUB_OWNER?.trim() || match[1],
    repository: configuredRepository || match[2],
  };
}

function assertSecretFile(): void {
  const mode = statSync(PRIVATE_KEY_PATH).mode & 0o777;
  if ((mode & 0o077) !== 0) {
    throw new Error(
      `${PRIVATE_KEY_PATH} must not be accessible by group or other users. Run chmod 600 ${PRIVATE_KEY_PATH}.`,
    );
  }
}

function createAppJwt(privateKey: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = encodeJson({ alg: "RS256", typ: "JWT" });
  const payload = encodeJson({ iat: now - 60, exp: now + 9 * 60, iss: APP_ID });
  const unsignedToken = `${header}.${payload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsignedToken);
  signer.end();
  return `${unsignedToken}.${signer.sign(privateKey).toString("base64url")}`;
}

function encodeJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

async function githubApi<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": API_VERSION,
      "User-Agent": "github-app-bot-push",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(`GitHub API ${path} failed (${response.status}): ${payload?.message ?? response.statusText}`);
  }
  return (await response.json()) as T;
}

function git(args: string[], extraEnv: Record<string, string> = {}): void {
  const result = spawnSync("git", args, {
    env: { ...process.env, ...extraEnv },
    stdio: "inherit",
  });
  if (result.status !== 0) throw new Error(`git ${args[0]} failed.`);
}

function gitOutput(args: string[]): string {
  const result = spawnSync("git", args, { encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr.trim() || `git ${args[0]} failed.`);
  return result.stdout.trim();
}

await main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
