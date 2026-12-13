import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// 내 PC에 로그인된 Claude Code를 헤드리스(`claude -p`)로 불러 매니저 답을 받는다.
// 비용 안전장치: ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN 은 자식 프로세스에 넘기지 않는다.
// (있으면 구독 대신 API 과금으로 동작하기 때문)

const TIMEOUT_MS = Number(process.env.MANAGER_TIMEOUT_MS || 180_000);

function candidates(): string[] {
  const home = os.homedir();
  const list = [
    process.env.CLAUDE_BIN,
    "claude",
    path.join(home, ".claude", "local", "claude"),
    path.join(home, ".local", "bin", "claude"),
    "/opt/homebrew/bin/claude",
    "/usr/local/bin/claude",
  ].filter(Boolean) as string[];
  return list.filter((p, i) => list.indexOf(p) === i && (p === "claude" || fs.existsSync(p)));
}

export function apiKeyPresent(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

function safeEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  // Claude Code 안에서 이 앱을 띄운 경우에도 독립된 세션으로 돌게 한다
  delete env.CLAUDECODE;
  delete env.CLAUDE_CODE_ENTRYPOINT;
  return env;
}

function runOnce(bin: string, args: string[], input: string): Promise<{ code: number | null; out: string; err: string; spawnError?: NodeJS.ErrnoException }> {
  return new Promise((resolve) => {
    // 동기화 폴더에 잡다한 파일이 생기지 않게 임시 폴더에서 실행
    const cwd = path.join(os.tmpdir(), "ikyeonaegi-manager");
    fs.mkdirSync(cwd, { recursive: true });
    let out = "";
    let err = "";
    let settled = false;
    const child = spawn(bin, args, { cwd, env: safeEnv(), stdio: ["pipe", "pipe", "pipe"] });
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      err += `\n시간 초과 (${TIMEOUT_MS / 1000}초)`;
    }, TIMEOUT_MS);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e: NodeJS.ErrnoException) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code: null, out, err, spawnError: e });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, out, err });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

/** 매니저 호출. 모델이 돌려준 텍스트(result)를 반환 */
export async function callClaude(system: string, prompt: string, model: string): Promise<string> {
  const full = [
    "-p",
    "--output-format",
    "json",
    "--system-prompt",
    system,
    "--tools",
    "",
    "--no-session-persistence",
    "--strict-mcp-config",
    ...(model ? ["--model", model] : []),
  ];
  // 옛 버전 CLI가 위 옵션 중 하나를 모르면 최소 옵션으로 다시 시도
  const minimal = ["-p", "--output-format", "json", ...(model ? ["--model", model] : [])];

  let lastErr = "claude 실행 파일을 찾지 못했습니다. 터미널에서 `which claude`로 경로를 확인해 .env.local 의 CLAUDE_BIN 에 넣어 주세요.";
  for (const bin of candidates()) {
    let r = await runOnce(bin, full, prompt);
    if (r.spawnError?.code === "ENOENT") continue;
    if (r.code !== 0 && /unknown option|unrecognized|error: option/i.test(r.err)) {
      r = await runOnce(bin, minimal, `${system}\n\n---\n\n${prompt}`);
    }
    if (r.spawnError) throw new Error(`claude 실행 실패: ${r.spawnError.message}`);
    const text = r.out.trim();
    if (!text) {
      lastErr = `claude 응답 없음 (종료 코드 ${r.code}). ${r.err.trim().slice(-400)}`;
      throw new Error(lastErr);
    }
    let parsed: { result?: string; is_error?: boolean; subtype?: string };
    try {
      parsed = JSON.parse(text);
    } catch {
      // --output-format 을 무시한 경우 그대로 텍스트
      return text;
    }
    if (parsed.is_error) {
      throw new Error(`claude 오류: ${parsed.result ?? parsed.subtype ?? "알 수 없음"}`);
    }
    return parsed.result ?? "";
  }
  throw new Error(lastErr);
}

/** 모델 답에서 JSON 객체를 꺼낸다 (코드블록이나 앞뒤 문장이 섞여도) */
export function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const s = t.indexOf("{");
    const e = t.lastIndexOf("}");
    if (s >= 0 && e > s) return JSON.parse(t.slice(s, e + 1));
    throw new Error("매니저 응답이 JSON 형식이 아닙니다: " + t.slice(0, 200));
  }
}
