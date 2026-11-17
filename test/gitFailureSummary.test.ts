import assert from "node:assert/strict";
import test from "node:test";
import { GitError } from "../src/git/gitError";
import { replaceRawGitText, summarizeGitFailure } from "../src/git/gitFailureSummary";

const GRAFT_HINT = [
  "hint: Support for <GIT_DIR>/info/grafts is deprecated",
  "hint: and will be removed in a future Git version.",
  "hint:",
  "hint: Please use \"git replace --convert-graft-file\"",
  "hint: to convert the grafts into replace refs.",
  "hint:",
  "hint: Turn this message off by running",
  "hint: \"git config set advice.graftFileDeprecated false\"",
];

/** gitProcessRunner 가 만드는 형식 그대로 GitError 를 만든다. */
function gitError(command: string, stderr: string, stdout = ""): GitError {
  return new GitError(`git ${command} failed (1): ${stderr.trim() || stdout.trim()}`, stderr, stdout);
}

test("pre-push hook 안내문은 stdout 에만 있어도 원인으로 고르고 반복 hint 는 한 번만 남긴다", () => {
  const stderr = [...GRAFT_HINT, ...GRAFT_HINT, ...GRAFT_HINT, ...GRAFT_HINT,
    "error: failed to push some refs to 'https://example.com/acme/app.git'"].join("\n") + "\n";
  const stdout = [
    "",
    "pre-push: origin/main 이 이미 0012 번까지 썼는데 더 낮거나 같은 번호를 올리려 합니다.",
    "  - 0012_add_sample_table.py",
    "husky - pre-push hook exited with code 1 (error)",
  ].join("\n");
  const summary = summarizeGitFailure(gitError("push", stderr, stdout));
  assert.ok(summary);
  assert.equal(summary.command, "push");
  assert.equal(summary.hookName, "pre-push");
  assert.match(summary.reason, /^pre-push: origin\/main 이 이미 0012/);
  assert.equal(summary.details.filter(line => line === GRAFT_HINT[0]).length, 1);
  assert.equal(summary.details[0], stdout.split("\n")[1]);
  assert.ok(summary.details.includes("  - 0012_add_sample_table.py"));
});

test("일반 push 거절은 ! [rejected] 행을 원인으로 고른다", () => {
  const stderr = [
    "To https://example.com/acme/app.git",
    " ! [rejected]        main -> main (fetch first)",
    "error: failed to push some refs to 'https://example.com/acme/app.git'",
    "hint: Updates were rejected because the remote contains work that you do not",
    "hint: have locally.",
  ].join("\n");
  const summary = summarizeGitFailure(gitError("push", stderr));
  assert.ok(summary);
  assert.equal(summary.hookName, undefined);
  assert.equal(summary.reason, "! [rejected]        main -> main (fetch first)");
  assert.ok(summary.details.includes("hint: Updates were rejected because the remote contains work that you do not"));
});

test("원격 pre-receive hook 거절을 hook 실패로 인식한다", () => {
  const stderr = [
    "remote: error: GH006: Protected branch update failed for refs/heads/main.",
    "To https://example.com/acme/app.git",
    " ! [remote rejected] main -> main (pre-receive hook declined)",
    "error: failed to push some refs to 'https://example.com/acme/app.git'",
  ].join("\n");
  const summary = summarizeGitFailure(gitError("push", stderr));
  assert.equal(summary?.hookName, "pre-receive");
  assert.equal(summary?.reason, "remote: error: GH006: Protected branch update failed for refs/heads/main.");
});

test("래퍼 오류의 cause 에 담긴 GitError 도 요약한다", () => {
  const cause = gitError("push", "fatal: Authentication failed for 'https://example.com/acme/app.git/'");
  const wrapper = new Error("Push stopped", { cause });
  assert.equal(summarizeGitFailure(wrapper)?.reason, "fatal: Authentication failed for 'https://example.com/acme/app.git/'");
});

test("git 출력이 없는 오류는 요약하지 않는다", () => {
  assert.equal(summarizeGitFailure(new Error("plain")), undefined);
  assert.equal(summarizeGitFailure(new GitError("git push failed: spawn ENOENT", "", "")), undefined);
});

test("알림 문구의 접두어는 보존하고 원문 부분만 요약으로 바꾼다", () => {
  const error = gitError("push", [...GRAFT_HINT, "fatal: bad thing"].join("\n"));
  const summary = summarizeGitFailure(error);
  assert.ok(summary);
  assert.equal(replaceRawGitText(`Graph action failed: ${error.message}`, summary, "git push: fatal: bad thing"),
    "Graph action failed: git push: fatal: bad thing");
  // gitErrorText 처럼 stderr 와 메시지를 이어 붙인 경우도 stderr 시작 위치부터 교체한다.
  assert.equal(replaceRawGitText(`Push failed: ${error.stderr}\n${error.message}`, summary, "X"), "Push failed: X");
  assert.equal(replaceRawGitText("Unrelated message", summary, "X"), "Unrelated message");
});

test("복사용 전문은 실패 행과 stderr, stdout 원문을 걸러 내지 않고 모두 담는다", () => {
  const stderr = [...GRAFT_HINT, ...GRAFT_HINT, "error: failed to push some refs to 'https://example.com/acme/app.git'"].join("\n") + "\n";
  const stdout = "pre-push: 마이그레이션 번호가 겹칩니다.\nhusky - pre-push hook exited with code 1 (error)\n";
  const summary = summarizeGitFailure(gitError("push", stderr, stdout));
  assert.equal(summary?.fullText, `git push failed (1)\n\n[stderr]\n${stderr.trimEnd()}\n\n[stdout]\n${stdout.trimEnd()}`);
});
