// 일반 브랜치 push의 한 단계를 실행한다. 쓰기 재시도는 목적 ref를 다시 확인한 뒤에만 허용한다.
// 원격 URL과 서버 출력은 전송 계획 안에서만 다루고, 진행 이벤트에는 확인 상태만 전달한다.
import { setTimeout as delay } from "node:timers/promises";
import { GitError, type RunGitOptions } from "./gitExec";
import { isGitLifecycleError } from "./gitError";
import type { GitConfigSnapshot } from "./gitConfigSnapshot";
import { readPushBranchAdvertisement } from "./pushPublishedHistory";
import type { BranchPushTarget, PushGitRunner } from "./sequentialPush";

const RETRY_DELAYS_MS = [750, 2000] as const;

/** 성공률과 별개로 표시할 원격 확인 및 재시도 상태다. 재시도 번호는 1부터 시작한다. */
type VerificationReason = "acknowledgementLost" | "verifyStep" | "verifyBeforeSplit" | "verifyBeforeRetry";
type RetryReason = "retryRead" | "retryPush";
export type PushStepProgress =
  | { phase: "pushing" }
  | { phase: "verifying"; reason: VerificationReason }
  | { phase: "retrying"; reason: RetryReason; retry: number; retryLimit: number };

/** 한 번 승인한 목적지·커밋과 그 직전에 확인한 원격 상태를 재시도 중에도 그대로 유지한다. */
interface PushStep {
  repoRoot: string;
  runner: PushGitRunner;
  target: BranchPushTarget;
  commit: string;
  expectedHead: string;
  sequential: boolean;
  pushUrl?: string;
  split?: () => Promise<string[]>;
  runOptions: RunGitOptions;
  pushOptions: RunGitOptions;
  validate: () => Promise<void>;
  report: (event: PushStepProgress) => void;
}

type StepOutcome =
  | { type: "confirmed"; recovered?: boolean }
  | { type: "split"; commits: string[] };
type FailureKind = "size" | "transport" | "other";
type StopReason = "unconfirmed" | "remoteChanged" | "tooLarge";

/** 원문을 해석할 필요 없이 UI가 전송을 안전하게 중단한 이유와 해당 커밋을 안내하게 한다. */
export class PushTransferError extends Error {
  /**
   * @param reason 재조회 실패·다른 작성자의 변경·분할 불가 중 하나
   * @param commit 원격 확인을 마치지 못한 커밋 @param cause 보존할 원래 Git 거절 오류
   */
  constructor(readonly reason: StopReason, readonly commit: string, cause?: unknown) {
    const messages = {
      unconfirmed: "Could not confirm the remote branch. Check the remote before retrying.",
      remoteChanged: "The remote branch changed during the push. Refresh and review the remote history.",
      tooLarge: "The server's size limit was exceeded by a single push step. Reduce the size of this commit or its merged history.",
    };
    super(messages[reason], { cause });
    this.name = "PushTransferError";
  }

  /** 크기 거절의 원문 진단을 기존 Git 오류 상세 보기와 복사 기능에도 제공한다. */
  get stderr(): string | undefined { return this.cause instanceof GitError ? this.cause.stderr : undefined; }

  /** 원본 Git의 표준 출력을 보존한다. 원격 확인 실패의 민감한 출력은 보관하지 않는다. */
  get stdout(): string | undefined { return this.cause instanceof GitError ? this.cause.stdout : undefined; }
}

/**
 * 승인한 OID만 push하고 각 분할 단계의 결과를 실제 서버에서 확인한다.
 * - 전송 오류와 사후 조회 오류를 다른 경계에서 처리한다. 조회 오류는 쓰기를 다시 실행하지 않는다.
 * - 분할 가능성이 없는 단일 push와 복수 목적지의 동작은 그대로 Git에 맡긴다.
 * @param step 실행할 커밋과 고정된 대상 및 매번 실행할 승인 검증
 * @returns 확인한 단계 또는 아직 원격에 반영되지 않은 일괄 전송의 대체 순서
 */
export async function transferPushStep(step: PushStep): Promise<StepOutcome> {
  const { runner, repoRoot, pushOptions, target, commit } = step;
  const args = ["push"];
  if (step.sequential) args.push("--force-with-lease=" + target.targetRef + ":" + step.expectedHead);
  args.push("--", target.remote, commit + ":" + target.targetRef);

  for (let attempt = 0; ; attempt++) {
    await step.validate();
    step.report({ phase: "pushing" });
    pushOptions.signal?.throwIfAborted();
    try {
      await runner.run(args, repoRoot, pushOptions);
    } catch (error) {
      pushOptions.signal?.throwIfAborted();
      const kind = classifyFailure(error);
      if (kind === "size" && step.split) return splitRejectedPush(step, step.split, error);
      if (kind === "size" && step.sequential) throw new PushTransferError("tooLarge", commit, error);
      if (!step.sequential || kind !== "transport") throw error;

      // 서버가 수신하고 응답만 유실됐을 수 있다. 마지막 시도에서도 먼저 반영 여부를 확인한다.
      const actual = await inspectDestination(step, "acknowledgementLost");
      if (actual === commit) return { type: "confirmed", recovered: true };
      assertUnchanged(step, actual);
      if (attempt >= RETRY_DELAYS_MS.length) throw error;
      await waitForRetry(step, "retryPush", attempt);
      // 응답 단절 후에도 수신 프로세스가 늦게 완료될 수 있다. 이 경우 pre-push 훅조차 다시 실행하지 않는다.
      const afterWait = await inspectDestination(step, "verifyBeforeRetry");
      if (afterWait === commit) return { type: "confirmed", recovered: true };
      assertUnchanged(step, afterWait);
      continue;
    }

    if (step.sequential) {
      const actual = await inspectDestination(step, "verifyStep");
      if (actual !== commit) {
        assertUnchanged(step, actual);
        throw new PushTransferError("unconfirmed", commit);
      }
    }
    return { type: "confirmed" };
  }
}

/**
 * 서버의 요청 크기 제한에 걸린 일괄 전송만 분할한다. 설정·이력을 다시 선택하지 않는다.
 * @param step 아직 완료한 커밋이 없는 단일 전송 @param split 검증한 원래 이력의 순서 계산 함수
 * @param error 분할할 수 없을 때 보존할 Git 오류
 * @returns 응답만 유실된 경우 성공, 원래 원격 그대로인 경우 검증된 순서
 */
async function splitRejectedPush(step: PushStep, split: () => Promise<string[]>, error: unknown): Promise<StepOutcome> {
  const actual = await inspectDestination(step, "verifyBeforeSplit");
  if (actual === step.commit) return { type: "confirmed", recovered: true };
  assertUnchanged(step, actual);
  const commits = await split();
  if (commits.length < 2) throw new PushTransferError("tooLarge", step.commit, error);
  return { type: "split", commits };
}

/**
 * 예상한 직전 OID 이외의 값은 다른 작성자의 변경으로 처리한다. 삭제와 신규 생성도 포함한다.
 * @param step 원래 전송 단계 @param actual 서버에서 방금 읽은 OID 또는 없는 브랜치의 빈 문자열
 */
function assertUnchanged(step: PushStep, actual: string): void {
  if (actual !== step.expectedHead) throw new PushTransferError("remoteChanged", step.commit);
}

/**
 * fetch 주소나 로컬 추적 ref 대신 계획에 쓴 단일 push URL의 정확한 브랜치만 조회한다.
 * - 서버가 일시적으로 응답하지 않으면 읽기만 반복한다. 손상된 광고와 인증 오류는 즉시 중단한다.
 * - 공통 광고 파서가 URL이 들어갈 수 있는 전송 진단을 제거하기 전에 재시도 여부를 결정한다.
 * @param step 현재 전송 단계 @param reason 진행 표시에서 원격을 다시 읽는 이유
 * @returns 원격 OID 또는 실제로 브랜치가 없을 때만 빈 문자열. 응답 불명은 예외다.
 */
async function inspectDestination(step: PushStep, reason: VerificationReason): Promise<string> {
  const { repoRoot, runner, pushUrl, runOptions, target, commit } = step;
  if (!pushUrl) throw new PushTransferError("unconfirmed", commit);
  step.report({ phase: "verifying", reason });
  runOptions.signal?.throwIfAborted();
  try {
    const refs = await readPushBranchAdvertisement(repoRoot, pushUrl, {
      input: runner.input,
      run: args => readReceipt(step, args),
    }, runOptions, target.targetRef);
    runOptions.signal?.throwIfAborted();
    return refs.get(target.targetRef) ?? "";
  } catch {
    runOptions.signal?.throwIfAborted();
    throw new PushTransferError("unconfirmed", commit);
  }
}

/**
 * 전송과 독립된 재시도 횟수로 서버 응답을 기다린다. 잘못된 응답의 재해석은 광고 파서에 맡긴다.
 * @param step 고정된 실행 위치와 원본 조회 설정 @param args 공통 광고 파서가 조립한 ls-remote 인자
 * @returns 한 번의 완전한 조회 결과. 최종 오류는 호출한 광고 파서가 민감한 정보를 제거한다.
 */
async function readReceipt(step: PushStep, args: string[]): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    step.runOptions.signal?.throwIfAborted();
    try {
      return await step.runner.run(args, step.repoRoot, step.runOptions);
    } catch (error) {
      if (attempt >= RETRY_DELAYS_MS.length || classifyFailure(error) !== "transport") throw error;
      await waitForRetry(step, "retryRead", attempt);
    }
  }
}

/**
 * 전송 또는 상태 조회를 다시 시도하기 전에 취소 가능한 대기 시간을 적용한다.
 * @param step 진행 표시와 취소 신호를 소유한 단계 @param reason 재시도 대상 @param attempt 실패한 시도의 0 기반 번호
 * @returns 취소하면 즉시 거절되고 다음 Git 실행으로 넘어가지 않는 대기 작업
 */
async function waitForRetry(step: PushStep, reason: RetryReason, attempt: number): Promise<void> {
  const signal = step.runOptions.signal;
  signal?.throwIfAborted();
  step.report({ phase: "retrying", reason, retry: attempt + 1, retryLimit: RETRY_DELAYS_MS.length });
  await delay(RETRY_DELAYS_MS[attempt], undefined, { signal });
}

/**
 * 서버가 목표 OID를 수신했지만 Git이 응답을 받지 못한 경우에만 누락된 추적 ref 갱신을 보완한다.
 * - 일반 push가 관리하는 표준 추적 ref만 다룬다. 별도 매핑, 제외 규칙, 심볼릭 ref는 변경하지 않는다.
 * - 로컬 ref가 전송 직전의 원격 OID와 다르면 fetch 등 다른 작업의 결과일 수 있어 보존한다.
 * - 조회 직후 경합도 Git의 old-value 검사로 차단한다. 이 단계의 실패는 원격 재전송 사유가 아니다.
 * @param root 로컬 저장소 루트 @param runner Git 실행 경계 @param options 취소 및 원본 이력 정책
 * @param config 응답 유실 이후 승인 해시를 재검증한 설정 @param target 승인한 원격 브랜치
 * @param expectedHead 직전 원격 OID 또는 첫 게시의 빈 문자열 @param commit 서버에서 직접 확인한 OID
 * @returns 추적 ref를 보완했는지, 이미 일치했는지, 안전상 그대로 두었는지를 나타내는 로그용 상태
 */
export async function reconcilePushTracking(
  root: string,
  runner: PushGitRunner,
  options: RunGitOptions,
  config: GitConfigSnapshot,
  target: BranchPushTarget,
  expectedHead: string,
  commit: string,
): Promise<"updated" | "current" | "different" | "customMapping"> {
  const tracking = standardTrackingRef(config, target);
  if (!tracking) return "customMapping";

  const output = await runner.run([
    "for-each-ref", "--format=%(refname)%00%(objectname)%00%(symref)", tracking,
  ], root, options);
  const [ref, current, symbolic] = output.trimEnd().split("\0");
  if (output && (ref !== tracking || symbolic !== "")) return "different";
  if (current === commit) return "current";
  if ((current ?? "") !== expectedHead) return "different";

  await runner.run([
    "update-ref", "--no-deref", "-m", "update by push", tracking, commit, expectedHead,
  ], root, options);
  return "updated";
}

/**
 * 단 하나의 표준 fetch 매핑으로 확인되는 추적 브랜치 이름만 선택한다.
 * @param config 승인 시와 같은 Git 설정 @param target push 목적지
 * @returns Git 기본 추적 이름 또는 매핑을 단정할 수 없을 때 undefined
 */
function standardTrackingRef(config: GitConfigSnapshot, target: BranchPushTarget): string | undefined {
  const fetch = config.getAll(`remote.${target.remote}.fetch`);
  if (fetch.length !== 1 || !target.targetRef.startsWith("refs/heads/")) return undefined;
  const name = target.targetRef.slice("refs/heads/".length);
  if (!name || name === "HEAD") return undefined;
  const prefix = `refs/remotes/${target.remote}/`;
  const refspec = fetch[0].replace(/^\+/, "");
  const tracking = prefix + name;
  if (refspec === "refs/heads/*:" + prefix + "*" || refspec === target.targetRef + ":" + tracking) {
    return tracking;
  }
  return undefined;
}

/**
 * 확실한 크기 초과 또는 일시적인 연결 실패만 허용한다. Git이 거절 사유와 연결 종료를 함께 출력할 수 있다.
 * - 개별 파일 제한, 인증, 정책, 훅, lease 거절에는 같은 쓰기를 반복하지 않는다.
 * - 실행기에서 취소·프로세스 종료·버퍼 초과 등으로 끝난 명령도 자동 재시도 대상이 아니다.
 * @param error Git 실행기의 오류 또는 전송 계층의 연결 오류
 * @returns 실제 pack 크기 제한, 통신 실패, 그 밖의 오류 중 하나
 */
function classifyFailure(error: unknown): FailureKind {
  if (!(error instanceof Error) || isGitLifecycleError(error)) return "other";
  if (error instanceof GitError && (error.killed || error.signal)) return "other";
  const detail = error instanceof GitError ? error.stderr || error.message : error.message;
  // hook이 stdout으로 거절 사유를 출력해도 연결 종료 메시지보다 우선한다.
  if (isExplicitRejection(detail) || (error instanceof GitError && isExplicitRejection(error.stdout))) {
    return "other";
  }
  const status = /(?:HTTP(?:\/[\d.]+)?\s+|returned error:\s*)([45]\d\d)\b/i.exec(detail)?.[1];
  if (status === "413") return "size";
  if (status && !["408", "429", "500", "502", "503", "504"].includes(status)) return "other";
  // receive.maxInputSize는 같은 출력에 '[remote rejected] ... (unpacker error)'도 남긴다.
  if (isPackSizeRejection(detail)) return "size";
  if (/\[remote rejected\]/i.test(detail)) return "other";
  if (status || isConnectionFailure(detail)) return "transport";
  return "other";
}

/**
 * @param output Git 또는 훅이 남긴 한 출력 스트림
 * @returns 커밋 순서나 전송 단위를 바꿔도 해결되지 않는 명시적인 거절이면 true
 */
function isExplicitRejection(output: string): boolean {
  return /non-fast-forward|stale info|fetch first|\[rejected\]|protected branch/i.test(output)
    || /hook (?:declined|failed|exited|returned)|pre-push.*(?:failed|exit code)/i.test(output)
    || /authentication failed|permission denied|access denied|not authorized|repository not found/i.test(output)
    || /GH001|file size limit|large files detected|exceeds (?:the )?maximum file size/i.test(output);
}

/**
 * @param output Git 수신기나 프록시의 오류 진단
 * @returns 한 파일 제한과 구분할 수 있는 합산 전송량 초과 신호가 있으면 true
 */
function isPackSizeRejection(output: string): boolean {
  return /pack exceeds maximum allowed size|pack(?:file)? (?:is )?too large/i.test(output)
    || /push exceeds the maximum allowed size|(?:request entity|payload) too large/i.test(output);
}

/**
 * @param output 거절·인증 진단이 없는 Git 전송 오류
 * @returns HTTP 상태가 없는 SSH·curl·send-pack 연결 중단으로 확인되면 true
 */
function isConnectionFailure(output: string): boolean {
  return /\bcurl (?:18|28|52|55|56|92)\b/i.test(output)
    || /remote end hung up unexpectedly|unexpected disconnect while reading sideband/i.test(output)
    || /connection (?:was )?(?:closed|reset|timed out)|broken pipe|empty reply from server/i.test(output)
    || /network is unreachable|temporary failure in name resolution/i.test(output);
}
