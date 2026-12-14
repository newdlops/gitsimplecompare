// 격리된 실제 Git 수신 저장소와 전송 오류 대역으로 분할·확인·재시도 경계를 검증한다.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { GitError, runGit, runGitWithInput } from "../src/git/gitExec";
import { summarizeGitFailure } from "../src/git/gitFailureSummary";
import { pushCurrentWithAutoUpstream } from "../src/git/pushService";
import {
  pushBranchCommits, SEQUENTIAL_PUSH_THRESHOLD_BYTES, SequentialPushError, setSequentialPushThresholdResolver,
  type BranchPushTarget, type PushGitRunner, type PushProgress,
} from "../src/git/sequentialPush";
import { PushTransferError } from "../src/git/pushTransfer";
import { pushFailureText, reportPushProgress } from "../src/ui/pushProgress";
import { addOrigin, commitText, git, safetyFixture } from "./helpers/gitSafetyFixture";
import { __outputLines, __resetOutputLines } from "./helpers/vscodeMock";

/**
 * 초기 커밋 위에 분할 가능한 커밋 두 개와 목적 ref를 만든다.
 * @param t 테스트 종료 시 모든 저장소를 정리하는 문맥 @param publish 최초 main 게시 여부
 * @returns 로컬·원격 경로와 테스트 동안 고정할 OID들
 */
async function fixture(t: TestContext, publish = true) {
  const base = await safetyFixture(t, "verified-push");
  const remote = await addOrigin(base.root, base.directory, publish);
  const first = await commitText(base.root, "first\n", "first");
  const last = await commitText(base.root, "last\n", "last");
  const target: BranchPushTarget = { branch: "main", remote: "origin", targetRef: "refs/heads/main", head: last };
  return { ...base, remote, first, last, target };
}

/** @param stderr Git의 실패 진단 @returns 실제 실행기처럼 종료 코드와 stderr를 보존하는 전송 오류 */
function rejected(stderr: string): GitError {
  return new GitError("git push failed (1): " + stderr, stderr, "", Object.assign(new Error("exit"), { code: 1 }));
}

/**
 * 실제 조회·전송을 유지하면서 지정한 호스트 경계에서만 응답을 대체한다.
 * @param simulate push 호출 번호와 해당 Git 인자에 따라 모의 결과 또는 정상 실행을 선택하는 함수
 * @returns 실제 요청과 진행 이벤트를 각각 관찰할 수 있는 공유 실행기와 옵션
 */
function observe(simulate: (args: string[], pushes: number) => Promise<string | undefined>) {
  const pushes: string[][] = [], checks: string[][] = [], events: PushProgress[] = [];
  const runner: PushGitRunner = {
    input: runGitWithInput,
    run: async (args, root, options) => {
      if (args[0] === "push") {
        pushes.push([...args]);
        assert.equal(options?.retryOnLock, false);
      }
      if (args[0] === "ls-remote" && pushes.length) checks.push([...args]);
      if (args[0] === "push" || (args[0] === "ls-remote" && pushes.length)) {
        const result = await simulate(args, pushes.length);
        if (result !== undefined) return result;
      }
      return runGit(args, root, options);
    },
  };
  const options = { sequentialThresholdBytes: 0, onProgress: (event: PushProgress) => events.push(event) };
  return { runner, pushes, checks, events, options };
}

test("a real receive.maxInputSize rejection below 50 MiB switches to verified individual pushes", async t => {
  const f = await safetyFixture(t, "push-receive-cap");
  const remote = await addOrigin(f.root, f.directory);
  await git(remote, "config", "receive.maxInputSize", "32768");
  await git(remote, "config", "core.logAllRefUpdates", "true");
  const commits: string[] = [];
  // 세 파일의 pack은 32 KiB를 넘고 각 파일은 충분히 작아 실제 수신 제한을 결정적으로 재현한다.
  for (let n = 0; n < 3; n++) {
    const file = "pack-" + n + ".bin";
    await writeFile(join(f.root, file), randomBytes(16 * 1024));
    await git(f.root, "add", file);
    await git(f.root, "commit", "-qm", "pack " + n);
    commits.push(await git(f.root, "rev-parse", "HEAD"));
  }
  await writeFile(join(f.root, "tracked.txt"), "staged work\n");
  await git(f.root, "add", "tracked.txt");
  await writeFile(join(f.root, "tracked.txt"), "working copy\n");
  const index = await readFile(join(f.root, ".git/index"));
  const events: PushProgress[] = [];
  const { execution } = await pushCurrentWithAutoUpstream(f.root, undefined, { onProgress: event => events.push(event) });
  assert.ok(execution && execution.estimatedBytes! < SEQUENTIAL_PUSH_THRESHOLD_BYTES);
  assert.equal(execution.strategy, "sequential");
  assert.equal(execution.completed, 3);
  assert.deepEqual(events.filter(event => event.phase === "ready").map(event => event.reason), ["belowThreshold", "remoteSizeLimit"]);
  assert.deepEqual(events.filter(event => event.phase === "pushed").map(event => event.commit), commits);
  assert.deepEqual(events.filter(event => event.reason === "verifyStep").map(event => event.completed), [0, 1, 2]);
  assert.deepEqual((await git(remote, "reflog", "show", "--format=%H", "main")).split("\n").reverse(), commits);
  assert.equal(await git(remote, "rev-parse", "main"), commits[2]);
  assert.equal(await git(f.root, "rev-parse", "HEAD"), commits[2]);
  assert.deepEqual(await readFile(join(f.root, ".git/index")), index);
  assert.equal(await readFile(join(f.root, "tracked.txt"), "utf8"), "working copy\n");
});

test("new publication falls back on HTTP 413 with an empty first lease and waits for upstream", async t => {
  const f = await fixture(t, false);
  const o = observe(async (args, count) => {
    if (args[0] !== "push") return;
    await assert.rejects(git(f.root, "config", "--get", "branch.main.remote"));
    if (count === 1) throw rejected("error: RPC failed; HTTP 413 curl 22 The requested URL returned error: 413");
  });
  const result = await pushBranchCommits(f.root, f.target, { setUpstream: true }, o.runner);
  assert.equal(result.completed, 3);
  assert.equal(o.pushes.length, 4);
  assert.deepEqual(o.pushes.slice(1).map(args => args[1]), ["", f.head, f.first].map(oid => "--force-with-lease=refs/heads/main:" + oid));
  assert.equal(await git(f.root, "rev-parse", "--abbrev-ref", "@{u}"), "origin/main");
  assert.ok(o.checks.every(args => args.at(-2) === f.remote && args.at(-1) === f.target.targetRef));
});

test("a lower server limit cannot bypass a concurrent change detected before the fallback", async t => {
  const f = await fixture(t);
  const o = observe(async args => {
    if (args[0] !== "push") return;
    await git(f.remote, "fetch", "-q", f.root, f.first + ":refs/heads/main");
    throw rejected("error: RPC failed; HTTP 413");
  });
  await assert.rejects(pushBranchCommits(f.root, f.target, {}, o.runner), error =>
    error instanceof PushTransferError && error.reason === "remoteChanged");
  assert.equal(o.pushes.length, 1);
  assert.equal(await git(f.remote, "rev-parse", "main"), f.first);
});

test("an interrupted write retries only the missing OID, with the original lease and fresh approval", async t => {
  const f = await fixture(t);
  const o = observe(async (args, count) => {
    if (args[0] === "push" && count === 2) throw rejected("error: RPC failed; curl 56 Recv failure: Connection reset by peer");
  });
  let approvals = 0;
  const result = await pushBranchCommits(f.root, f.target, {
    ...o.options, beforePush: async () => { approvals++; },
  }, o.runner);
  assert.equal(approvals, 4);
  assert.equal(result.completed, 2);
  assert.equal(o.pushes.length, 3);
  assert.deepEqual(o.pushes[1], o.pushes[2]);
  assert.ok(o.pushes[2].includes("--force-with-lease=refs/heads/main:" + f.first));
  assert.deepEqual(o.events.filter(event => event.phase === "pushed").map(event => event.commit), [f.first, f.last]);
  assert.deepEqual(o.events.filter(event => event.phase === "retrying").map(event => event.completed), [1]);
  assert.equal(await git(f.remote, "rev-parse", "main"), f.last);
});

test("a temporary error reading the receipt retries the read without any duplicate writes", async t => {
  const f = await fixture(t);
  let unavailable = true;
  const o = observe(async args => {
    if (args[0] === "ls-remote" && unavailable) {
      unavailable = false;
      throw rejected("fatal: unable to access private-url. The requested URL returned error: 503");
    }
  });
  const result = await pushBranchCommits(f.root, f.target, o.options, o.runner);
  assert.equal(result.completed, 2);
  assert.equal(o.pushes.length, 2);
  assert.equal(o.checks.length, 3);
  assert.ok(o.events.some(event => event.reason === "retryRead"));
  assert.doesNotMatch(JSON.stringify(o.events), /private-url/);
});

test("a late receive after an interrupted write does not fire a second push or leave tracking behind", async t => {
  const f = await fixture(t);
  let reads = 0;
  const o = observe(async (args, count) => {
    if (count !== 2) return;
    if (args[0] === "push") throw rejected("fatal: the remote end hung up unexpectedly");
    if (++reads === 2) {
      // URL로 직접 게시해 서버는 성공했으나 송신 측이 tracking ref를 갱신하기 직전에 끊긴 상태를 만든다.
      await git(f.root, "push", "-q", f.remote, f.last + ":" + f.target.targetRef);
      assert.equal(await git(f.root, "rev-parse", "@{u}"), f.first);
    }
  });
  const result = await pushBranchCommits(f.root, f.target, o.options, o.runner);
  assert.equal(result.completed, 2);
  assert.equal(o.pushes.length, 2);
  assert.equal(reads, 2);
  assert.equal(await git(f.root, "rev-parse", "@{u}"), f.last);
  assert.equal(await git(f.remote, "rev-parse", "main"), f.last);
});

test("acknowledgement recovery keeps a concurrently moved local tracking ref", async t => {
  const f = await fixture(t);
  const o = observe(async (args, count) => {
    if (args[0] !== "push" || count !== 2) return;
    await git(f.root, "push", "-q", f.remote, f.last + ":" + f.target.targetRef);
    await git(f.root, "update-ref", "refs/remotes/origin/main", f.head, f.first);
    throw rejected("error: RPC failed; HTTP 504");
  });
  const result = await pushBranchCommits(f.root, f.target, o.options, o.runner);
  assert.equal(result.completed, 2);
  assert.equal(o.pushes.length, 2);
  assert.equal(await git(f.root, "rev-parse", "@{u}"), f.head);
  assert.equal(await git(f.remote, "rev-parse", "main"), f.last);
});

test("a new local commit during backoff invalidates the retry even when the remote has not moved", async t => {
  const f = await fixture(t);
  let changed = false;
  const o = observe(async args => {
    if (args[0] === "push") throw rejected("error: RPC failed; HTTP 503");
    if (!changed) {
      changed = true;
      await git(f.root, "commit", "--allow-empty", "-qm", "not approved");
    }
  });
  await assert.rejects(pushBranchCommits(f.root, f.target, o.options, o.runner), /changed after confirmation/);
  assert.equal(o.pushes.length, 1);
  assert.equal(await git(f.remote, "rev-parse", "main"), f.head);
});

test("the last allowed attempt also checks the remote and then stops at the confirmed prefix", async t => {
  const f = await fixture(t);
  const o = observe(async (args, count) => {
    if (args[0] === "push" && count > 1) throw rejected("fatal: the remote end hung up unexpectedly");
  });
  await assert.rejects(pushBranchCommits(f.root, f.target, o.options, o.runner), error => {
    assert.ok(error instanceof SequentialPushError && !error.cancelled);
    assert.equal(error.result.completed, 1);
    assert.equal(error.result.lastPushedCommit, f.first);
    assert.match(error.message, /remote end hung up/);
    return true;
  });
  assert.equal(o.pushes.length, 4);
  assert.equal(o.events.filter(event => event.reason === "acknowledgementLost").length, 3);
  assert.deepEqual(o.events.filter(event => event.phase === "retrying").map(event => event.retry), [1, 2]);
  assert.equal(await git(f.remote, "rev-parse", "main"), f.first);
});

test("a successful Git exit with no remote update is not counted or followed by an upstream change", async t => {
  const f = await fixture(t, false);
  const o = observe(async (args, count) => {
    if (args[0] === "push" && count === 3) return "";
  });
  await assert.rejects(pushBranchCommits(f.root, f.target, { ...o.options, setUpstream: true }, o.runner), error => {
    assert.ok(error instanceof SequentialPushError && error.cause instanceof PushTransferError);
    assert.equal(error.cause.reason, "unconfirmed");
    assert.equal(error.result.completed, 2);
    assert.equal(error.result.lastPushedCommit, f.first);
    assert.match(pushFailureText(error), /2\/3 commits confirmed.*Could not confirm/);
    return true;
  });
  assert.equal(o.pushes.length, 3);
  assert.equal(await git(f.remote, "rev-parse", "main"), f.first);
  await assert.rejects(git(f.root, "config", "--get", "branch.main.remote"));
});

test("a failed receipt check never replays an accepted commit or leaks credentials", async t => {
  const f = await fixture(t);
  const o = observe(async args => {
    if (args[0] === "ls-remote") throw rejected("fatal: Authentication failed for https://who:secret@private.test/");
  });
  await assert.rejects(pushBranchCommits(f.root, f.target, o.options, o.runner), error => {
    assert.ok(error instanceof SequentialPushError);
    assert.equal(error.result.completed, 0);
    assert.doesNotMatch(pushFailureText(error) + JSON.stringify(error) + JSON.stringify(o.events), /who:secret/);
    return true;
  });
  assert.equal(o.checks.length, 1);
  assert.equal(o.pushes.length, 1);
  assert.equal(await git(f.remote, "rev-parse", "main"), f.first);
  const result = await pushBranchCommits(f.root, f.target, o.options);
  assert.equal(result.total, 1);
  assert.equal(await git(f.remote, "rev-parse", "main"), f.last);
});

test("an unexpected server advance after a lost response is never used as a new lease", async t => {
  const f = await fixture(t);
  const tree = await git(f.root, "rev-parse", "HEAD^{tree}");
  const other = await git(f.root, "commit-tree", tree, "-p", f.head, "-m", "other writer");
  const o = observe(async args => {
    if (args[0] !== "push") return;
    await git(f.remote, "fetch", "-q", f.root, other + ":refs/heads/main");
    throw rejected("send-pack: unexpected disconnect while reading sideband packet");
  });
  await assert.rejects(pushBranchCommits(f.root, f.target, o.options, o.runner), error => {
    assert.ok(error instanceof SequentialPushError && error.cause instanceof PushTransferError);
    assert.equal(error.cause.reason, "remoteChanged");
    assert.equal(error.result.completed, 0);
    return true;
  });
  assert.equal(o.pushes.length, 1);
  assert.equal(await git(f.remote, "rev-parse", "main"), other);
});

test("cancellation during retry backoff prevents further reads and writes", async t => {
  const f = await fixture(t);
  const controller = new AbortController();
  const o = observe(async args => {
    if (args[0] === "push") throw rejected("RPC failed; HTTP 502");
  });
  await assert.rejects(pushBranchCommits(f.root, f.target, {
    ...o.options, signal: controller.signal,
    onProgress: event => { if (event.phase === "retrying") controller.abort(); },
  }, o.runner), error => error instanceof SequentialPushError && error.cancelled && error.result.completed === 0);
  assert.equal(o.pushes.length, 1);
  assert.equal(o.checks.length, 1);
  assert.equal(await git(f.remote, "rev-parse", "main"), f.head);
});

test("nonretryable failures stop even when a disconnect message is also present", async t => {
  const f = await fixture(t);
  for (const reason of [
    "fatal: Authentication failed", "error: RPC failed; HTTP 403", " ! [rejected] main -> main (stale info)",
    " ! [remote rejected] main -> main (pre-receive hook declined)", "remote: error: GH001: Large files detected",
    "error: unknown policy error",
  ]) {
    const original = rejected(reason + (reason.includes("unknown") ? "" : "\nfatal: the remote end hung up unexpectedly"));
    const o = observe(async () => { throw original; });
    await assert.rejects(pushBranchCommits(f.root, f.target, o.options, o.runner), error =>
      error instanceof SequentialPushError && error.cause === original);
    assert.equal(o.pushes.length, 1, reason);
    assert.equal(o.checks.length, 0, reason);
  }
  assert.equal(await git(f.remote, "rev-parse", "main"), f.head);
});

test("an unsplittable step reports the exact commit and never loops on the server size cap", async t => {
  const f = await fixture(t);
  const o = observe(async (args, count) => {
    if (args[0] === "push" && count === 2) throw rejected("remote: fatal: pack exceeds maximum allowed size");
  });
  await assert.rejects(pushBranchCommits(f.root, f.target, o.options, o.runner), error => {
    assert.ok(error instanceof SequentialPushError && error.cause instanceof PushTransferError);
    assert.equal(error.cause.reason, "tooLarge");
    assert.equal(error.result.completed, 1);
    assert.ok(pushFailureText(error).includes(f.last.slice(0, 7)));
    assert.match(pushFailureText(error), /size limit/);
    assert.match(summarizeGitFailure(error)!.fullText, /pack exceeds maximum allowed size/);
    return true;
  });
  assert.equal(o.pushes.length, 2);
  assert.equal(await git(f.remote, "rev-parse", "main"), f.first);
});

test("a workspace threshold of zero applies across normal pushes and can be disposed", async t => {
  const f = await fixture(t);
  let reads = 0;
  const reset = setSequentialPushThresholdResolver(root => {
    assert.equal(root, f.root);
    reads++;
    return 0;
  });
  t.after(reset);
  const result = await pushCurrentWithAutoUpstream(f.root);
  assert.equal(result.execution?.strategy, "sequential");
  assert.equal(result.execution?.completed, 2);
  reset();
  await commitText(f.root, "more\n", "more");
  await commitText(f.root, "done\n", "done");
  assert.equal((await pushCurrentWithAutoUpstream(f.root)).execution?.strategy, "single");
  assert.equal(reads, 1);
});

test("receipt checks and automatic retries report their state without increasing completed progress", () => {
  __resetOutputLines();
  const messages: Array<{ message?: string; increment?: number }> = [];
  const progress = { report: (event: { message?: string; increment?: number }) => messages.push(event) };
  const state = { strategy: "sequential" as const, completed: 1, total: 2, commit: "1234567890" };
  reportPushProgress("/repo", progress, { ...state, phase: "verifying", reason: "acknowledgementLost" });
  reportPushProgress("/repo", progress, { ...state, phase: "retrying", reason: "retryRead", retry: 1, retryLimit: 2 });
  reportPushProgress("/repo", progress, { ...state, phase: "retrying", reason: "retryPush", retry: 2, retryLimit: 2 });
  assert.ok(messages.every(value => value.increment === undefined));
  assert.match(messages[0].message!, /Checking.*1234567/);
  assert.match(messages[1].message!, /remote check.*1\/2/);
  assert.match(messages[2].message!, /Retrying push.*1234567.*2\/2/);
  assert.match(__outputLines.join("\n"), /push transfer verifying.*acknowledgementLost/);
});
