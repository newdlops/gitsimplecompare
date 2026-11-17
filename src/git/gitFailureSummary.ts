// git 실패 출력을 사람이 읽기 쉬운 요약으로 바꾸는 순수 모듈이며, vscode 에 의존하지 않는다.
// - GitError 메시지는 stderr 전체를 그대로 담기 때문에, 반복되는 `hint:` 안내나 진행 로그가
//   알림 공간을 모두 차지해 실제 원인(훅 거절, 원격 거절 등)이 잘려 보이지 않는다.
// - hook 안내문은 stdout 으로 나오는 경우가 많은데, GitError 메시지를 만들 때 stderr 가 있으면
//   stdout 을 넣지 않는다. 그래서 여기서는 두 스트림을 모두 읽어 원인 행을 고른다.
// - 원문(GitError.message/stderr)은 force push 판정 같은 로직이 쓰므로 바꾸지 않고, 표시용 요약만 만든다.

/** 알림 한 줄과 상세 보기 창에 쓸 git 실패 요약. */
export interface GitFailureSummary {
  /** 실패한 git 하위 명령(예: "push"). 메시지에서 읽지 못하면 undefined */
  command?: string;
  /** 실패를 일으킨 hook 이름(예: "pre-push"). hook 실패가 아니면 undefined */
  hookName?: string;
  /** 실패 원인을 가장 잘 설명하는 한 행. 알림 본문에 쓴다 */
  reason: string;
  /** hint 와 진행률 행을 뺀 상세 행 목록. 중복 hint 는 한 번만 남겨 끝에 둔다 */
  details: string[];
  /** 알림 본문으로 바꿔 쓸 원문 후보. 호출자가 만든 메시지에서 이 문자열을 찾아 요약으로 교체한다 */
  rawTexts: string[];
  /** 클립보드에 복사할 전체 원문. 실패 행과 stderr, stdout 을 고치지 않고 모두 담는다 */
  fullText: string;
}

/** git 출력 스트림을 가진 오류의 최소 형태. GitError 와 래퍼 오류의 cause 에 담긴 GitError 를 모두 이 형태로 읽는다. */
interface GitOutputError {
  message: string;
  stderr: string;
  stdout?: string;
}

const MAX_REASON_LENGTH = 300;
const MAX_DETAIL_LINES = 40;
const ANSI_ESCAPE = /[\u001b\u009b][[\]()#;?]*(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d/#&.:=?%@~_]+)*)?\u0007|(?:(?:\d{1,4}(?:[;:]\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g;
const HOOK_NAMES =
  "pre-push|pre-commit|prepare-commit-msg|commit-msg|post-commit|pre-merge-commit|pre-rebase|post-checkout|post-merge|post-rewrite|pre-auto-gc|reference-transaction|pre-receive|update|post-receive";
/** "husky - pre-push hook exited with code 1", "pre-push hook failed" 처럼 hook 실패를 알리는 행 */
const HOOK_EXIT_LINE = new RegExp(`\\b(${HOOK_NAMES})\\b[^\\n]*\\bhook\\b[^\\n]*\\b(?:exit|exited|failed|declined|returned)`, "i");
/** 원격 서버 hook 거절: "! [remote rejected] main -> main (pre-receive hook declined)" */
const REMOTE_HOOK_LINE = new RegExp(`\\((${HOOK_NAMES}) hook declined\\)`, "i");
/** 원인 설명 없이 실패 사실만 알리는 git 마무리 행 */
const GENERIC_FAILURE =
  /^(?:error: failed to push some refs to\b|error: failed to (?:fetch|pull)\b|husky - .*hook exited with code|husky - DEPRECATED)/i;
/** 전송 진행률처럼 원인과 무관한 행 */
const PROGRESS_NOISE =
  /^(?:remote:\s*)?(?:Enumerating objects|Counting objects|Delta compression|Compressing objects|Writing objects|Total \d+|Resolving deltas|Receiving objects|Unpacking objects|Pushing to |POST git-receive-pack|remote:\s*$)/i;
/** 원인을 직접 설명하는 행 */
const STRONG_REASON =
  /^(?:fatal:|error:|remote:\s*(?:error|fatal)\b|\s*! \[(?:remote )?rejected\]|\s*! \[rejected\])/i;

/**
 * 오류에서 git 출력 스트림을 찾아 읽기 좋은 실패 요약을 만든다.
 * - 래퍼 오류(예: 순차 push 중단 오류)는 `cause` 에 GitError 를 담으므로, 오류 자체에 출력이 없으면 `cause` 도 확인한다.
 * @param error catch 로 받은 알 수 없는 오류
 * @returns stderr/stdout 을 가진 git 오류면 요약, 아니면 undefined
 */
export function summarizeGitFailure(error: unknown): GitFailureSummary | undefined {
  const source = gitOutputError(error) ?? gitOutputError((error as { cause?: unknown } | null)?.cause);
  if (!source) return undefined;
  const stderrLines = cleanLines(source.stderr);
  const stdoutLines = cleanLines(source.stdout ?? "");
  const all = [...stderrLines, ...stdoutLines];
  const hookName = detectHookName(all);
  const meaningfulErr = stderrLines.filter(isMeaningful);
  const meaningfulOut = stdoutLines.filter(isMeaningful);
  // hook 실패는 hook 이 출력한 stdout 안내문이 원인이므로 stdout 을 먼저 보여 준다.
  const ordered = hookName ? [...meaningfulOut, ...meaningfulErr] : [...meaningfulErr, ...meaningfulOut];
  const reason = pickReason(ordered) ?? firstMessageLine(source.message);
  const hints = dedupeHintBlocks(all);
  const details = [...dedupeLines(ordered), ...hints].slice(0, MAX_DETAIL_LINES);
  return {
    command: /^git (\S+)/.exec(source.message)?.[1],
    hookName,
    reason: truncate(reason, MAX_REASON_LENGTH),
    details: details.length ? details : [firstMessageLine(source.message)],
    rawTexts: rawTextCandidates(source),
    fullText: fullFailureText(source),
  };
}

/**
 * 호출자가 만든 알림 문구에서 git 원문 부분을 찾아 요약 문구로 바꾼다.
 * - 호출자마다 `"Push failed: {0}"`처럼 접두어를 붙이고 원문을 뒤에 이어 붙이므로, 원문이 처음
 *   나타나는 위치 앞까지만 접두어로 보존하고 나머지를 요약으로 교체한다.
 * @param message 호출자가 지역화해 만든 전체 알림 문구
 * @param summary summarizeGitFailure 결과
 * @param readable 요약을 지역화해 만든 한 줄 문구
 * @returns 원문을 찾으면 교체한 문구, 찾지 못하면 원래 문구
 */
export function replaceRawGitText(message: string, summary: GitFailureSummary, readable: string): string {
  let index = -1;
  for (const raw of summary.rawTexts) {
    const found = raw ? message.indexOf(raw) : -1;
    if (found >= 0 && (index < 0 || found < index)) index = found;
  }
  return index < 0 ? message : `${message.slice(0, index)}${readable}`;
}

/**
 * stderr 문자열을 가진 오류인지 확인한다.
 * @param value 검사할 값
 * @returns git 출력 스트림이 있는 오류면 그 오류, 아니면 undefined
 */
function gitOutputError(value: unknown): GitOutputError | undefined {
  if (!(value instanceof Error)) return undefined;
  const candidate = value as Error & { stderr?: unknown; stdout?: unknown };
  if (typeof candidate.stderr !== "string") return undefined;
  if (!candidate.stderr.trim() && !(typeof candidate.stdout === "string" && candidate.stdout.trim())) return undefined;
  return {
    message: candidate.message,
    stderr: candidate.stderr,
    stdout: typeof candidate.stdout === "string" ? candidate.stdout : undefined,
  };
}

/**
 * ANSI 색상과 CR 을 지우고 내용이 있는 행만 남긴다.
 * @param text git 또는 hook 이 출력한 원문
 * @returns 오른쪽 공백을 지운 비어 있지 않은 행 목록
 */
function cleanLines(text: string): string[] {
  return text
    .replace(ANSI_ESCAPE, "")
    .split(/\r?\n|\r/)
    .map(line => line.replace(/\s+$/, ""))
    .filter(line => line.trim().length > 0);
}

/**
 * 원인 후보로 볼 만한 행인지 판단한다. hint 안내와 전송 진행률은 제외한다.
 * @param line 정리된 출력 한 행
 * @returns 원인 후보면 true
 */
function isMeaningful(line: string): boolean {
  return !/^hint:/i.test(line) && !PROGRESS_NOISE.test(line.trim());
}

/**
 * 로컬 hook 종료 행이나 원격 hook 거절 행에서 hook 이름을 찾는다.
 * @param lines 두 스트림의 전체 행
 * @returns 소문자 hook 이름 또는 undefined
 */
function detectHookName(lines: string[]): string | undefined {
  for (const line of lines) {
    const match = HOOK_EXIT_LINE.exec(line) ?? REMOTE_HOOK_LINE.exec(line);
    if (match) return match[1].toLowerCase();
  }
  return undefined;
}

/**
 * 알림 본문에 쓸 원인 행을 고른다.
 * - `fatal:`, `error:`, `! [rejected]`, `remote: error` 처럼 원인을 직접 말하는 행을 우선한다.
 * - 그런 행이 없으면 첫 설명 행을 고른다. 로컬 hook 은 보통 접두어 없이 안내문을 출력하므로
 *   호출자가 hook 출력을 앞에 정렬하므로, hook 이 출력한 첫 안내문이 선택된다.
 * - 실패 사실만 알리는 마무리 행, hook 종료 행, `To <원격 주소>` 행은 원인 후보에서 뺀다.
 *   후보가 하나도 없을 때만 마무리 행이라도 돌려준다.
 * @param lines 표시 순서대로 정렬한 의미 있는 행
 * @returns 원인 행 또는 undefined
 */
function pickReason(lines: string[]): string | undefined {
  const specific = lines.filter(line =>
    !GENERIC_FAILURE.test(line.trim()) && !HOOK_EXIT_LINE.test(line) && !/^To \S+$/.test(line.trim()));
  const pick = specific.find(line => STRONG_REASON.test(line)) ?? specific[0];
  return (pick ?? lines[0])?.trim();
}

/**
 * 하위 git 프로세스마다 반복 출력된 같은 hint 안내를 한 번만 남긴다.
 * - 연속한 hint 행 묶음 안에서 가장 짧은 반복 주기를 찾아 한 주기만 남기고, 묶음끼리도 중복을 지운다.
 * @param lines 두 스트림의 전체 행
 * @returns 중복을 지운 hint 행 목록
 */
function dedupeHintBlocks(lines: string[]): string[] {
  const runs: string[][] = [];
  let current: string[] = [];
  for (const line of lines) {
    if (/^hint:/i.test(line)) current.push(line);
    else if (current.length) { runs.push(current); current = []; }
  }
  if (current.length) runs.push(current);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const run of runs) {
    const unit = run.slice(0, shortestPeriod(run));
    const key = unit.join("\n");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(...unit);
  }
  return result;
}

/**
 * 행 목록이 같은 묶음의 반복이면 그 묶음 길이를, 아니면 전체 길이를 돌려준다.
 * @param run 연속한 hint 행 묶음
 * @returns 반복 단위 길이
 */
function shortestPeriod(run: string[]): number {
  for (let period = 1; period < run.length; period++) {
    if (run.length % period !== 0) continue;
    if (run.every((line, index) => line === run[index % period])) return period;
  }
  return run.length;
}

/**
 * 순서를 유지하며 같은 행을 한 번만 남긴다.
 * @param lines 상세 행 후보
 * @returns 중복을 지운 행 목록
 */
function dedupeLines(lines: string[]): string[] {
  return [...new Set(lines)];
}

/**
 * 호출자가 알림 문구에 이어 붙였을 수 있는 원문 후보를 모은다.
 * - gitErrorText 는 stderr 와 메시지를 이어 붙이고, 다른 호출자는 메시지만 쓰므로 둘 다 후보로 둔다.
 * @param source git 출력이 있는 오류
 * @returns 비어 있지 않은 원문 후보 목록
 */
function rawTextCandidates(source: GitOutputError): string[] {
  return [source.stderr.trim(), source.message, source.stdout?.trim() ?? ""].filter(Boolean);
}

/**
 * 오류를 다른 곳에 붙여 넣을 수 있도록 실패 행과 두 스트림의 원문을 하나의 문자열로 만든다.
 * - 메시지에는 stderr 가 이미 들어 있으므로 메시지 전체 대신 `git push failed (1)` 같은 실패 행만 쓴다.
 * - 원인을 찾는 데 hint 가 필요할 수도 있으므로 출력은 걸러 내지 않고 그대로 담는다.
 * @param source git 출력이 있는 오류
 * @returns 섹션 이름을 붙인 전체 원문
 */
function fullFailureText(source: GitOutputError): string {
  const header = /^(git .+? failed(?: \([^)]*\))?)/.exec(source.message)?.[1] ?? firstMessageLine(source.message);
  const sections = [header];
  if (source.stderr.trim()) sections.push(`[stderr]\n${source.stderr.trimEnd()}`);
  if (source.stdout?.trim()) sections.push(`[stdout]\n${source.stdout.trimEnd()}`);
  return sections.join("\n\n");
}

/**
 * 메시지 첫 행을 꺼낸다. 요약할 행이 하나도 없으면 이 행을 원인으로 쓴다.
 * @param message 오류 메시지
 * @returns 첫 행
 */
function firstMessageLine(message: string): string {
  return message.split("\n")[0].trim();
}

/**
 * 알림에 넣을 수 있게 긴 행을 줄임표로 자른다.
 * @param text 원인 행
 * @param limit 최대 글자 수
 * @returns 제한 길이 이하 문자열
 */
function truncate(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}
