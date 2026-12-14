# Git Simple Compare

git 브랜치와 파일을 간단하게 비교하고, **비교하면서 바로 편집**할 수 있는 VS Code 확장입니다.

> The English document is available at [README.md](./README.md).

Marketplace ID: `newdlops.gitsimplecompare`

## 설치

- VS Code Marketplace: [Git Simple Compare & Graph](https://marketplace.visualstudio.com/items?itemName=newdlops.gitsimplecompare)
- 명령줄: `code --install-extension newdlops.gitsimplecompare`
- VSIX 파일을 다운로드하거나 직접 빌드한 뒤 `code --install-extension gitsimplecompare-0.1.72192.vsix`를 실행합니다.

기존 `newdlops.git-simple-compare`를 사용했다면 해당 확장을 비활성화하거나
제거한 뒤 새 확장을 한 번 설치해 주세요. 확장 ID 사이에는 자동 업데이트가
이어지지 않으며, 기존 `gitSimpleCompare.*` 설정은 그대로 사용할 수 있습니다.

## 기능

1. **브랜치 비교** — 현재 체크아웃과 비교할 브랜치 하나만 골라 에디터 라인 표시로 확인합니다. 명시적인 FROM/TO 비교는 고급 명령으로 유지됩니다.
2. **파일과 브랜치 비교** — 탐색기에서 파일을 우클릭해 특정 브랜치 버전과 비교합니다.
3. **현재 파일과 브랜치 비교** — 열려 있는 파일을 에디터 제목 표시줄이나 컨텍스트 메뉴에서 브랜치 버전과 비교합니다.
4. **비교하면서 편집** — 파일↔브랜치 비교에서는 작업트리 쪽이 편집 가능합니다. 또한 **좌측(브랜치) 내용을 우측(작업파일)에 한 번에 반영**할 수 있습니다.
5. **Git 그래프** — 모든 브랜치를 아우르는 커밋 그래프를 시각화합니다. 커밋을 클릭하면 상세(작성자·메시지·변경 파일)를 보여주고, 파일을 클릭하면 그 커밋의 diff 를 엽니다.
6. **충돌 해결** — merge/rebase/cherry-pick/revert 중 충돌 파일을 충돌 뷰에 나열하고, 머지 에디터 열기·ours/theirs 수용·해결 표시·계속/중단을 한 번에 처리합니다.
7. **인터랙티브 rebase** — 드래그 앤 드롭 웹뷰에서 rebase 계획을 편집합니다(순서 변경 + pick/reword/squash/fixup/drop). 그래프의 "이 커밋부터 rebase" 또는 명령 팔레트로 실행합니다.
8. **변경을 여러 커밋으로 분할** — diff hunk 를 개별 선택해 따로 커밋하고, 나머지는 반복합니다(`git add -p` GUI).
9. **AI 메시지 생성** — 로컬 Claude Code 또는 Codex CLI 에 프롬프트를 보내 커밋 메시지와 staged PR 제목/본문을 생성합니다.
10. **커밋 hook 사전 실행과 관리** — 커밋 전에 staged snapshot으로 차단 hook을 실행하고, 전통적인 로컬 hook 파일을 조회·생성·열기·활성화·비활성화하며, lint/파일 검사 실패를 클릭 가능한 파일·행 진단으로 보여줍니다.
11. **블록 작업자 Code Vision** — 함수, 클래스, 인터페이스, 메서드와 빈 줄로 구분된 전역 선언 묶음 위에 주요 Git 작업자를 표시합니다. 힌트를 클릭하면 편집기 거터에 라인 정렬된 작업자·날짜 열이 열립니다.
12. **PR Stack 수명주기 관리** — Git Graph에 PR 흐름을 직접 표시하고, 레이어/worktree 생성, 후손 연쇄 restack, 의존성 순서 Submit/Sync, merge 후 Advance를 자동화합니다.
13. **안전한 VS Code 캐시 정리** — 다시 생성 가능한 Workbench, 렌더러/GPU, 웹뷰, 확장 다운로드 캐시 크기를 확인하고 선택해 정리합니다. 설정, 설치된 확장, 프로젝트, 워크스페이스 상태 및 백업은 보존합니다.
14. **Stale 로컬 브랜치 정리** — 모든 원격에 같은 이름이 없는 로컬 브랜치를 선택해 정리합니다. Worktree 사용 브랜치를 보호하며, 미병합 브랜치 삭제는 별도로 확인합니다.

## 사용 방법

- 명령 팔레트(`Cmd/Ctrl+Shift+P`) → `Git Simple Compare: 현재 체크아웃과 비교...`
- 임의 ref 비교 → `Git Simple Compare: 임의의 두 브랜치 비교(고급)...`
- 탐색기에서 파일 우클릭 → `이 파일을 브랜치와 비교`
- 에디터 우클릭(또는 탭 우클릭) → `현재 파일을 브랜치와 비교`
- 에디터 제목 표시줄의 비교 아이콘
- 액티비티 바의 **Git Simple Compare** 아이콘에서 변경 파일 목록 확인
- 명령 팔레트 → `Git Simple Compare: git 그래프 보기` (또는 변경 파일 뷰 툴바의 그래프 아이콘)

### Stale 로컬 브랜치 정리

**Changes → … → 로컬 브랜치 현황 및 Stale 정리…**를 누르거나 명령 팔레트에서 **Git Simple Compare: 로컬 브랜치 현황 및 Stale 정리…**를 실행합니다. 전체 로컬 브랜치를 로컬 이름 기준으로 표시하며, stale 여부·대응 원격·worktree 보호 사유·최신 커밋을 함께 확인할 수 있습니다. 검색과 **Stale만 보기**로 정리할 항목을 찾습니다. 원격에 있거나 사용 중인 브랜치도 목록에 남으며 선택 컨트롤만 비활성화됩니다.

등록된 모든 원격을 직접 조회하므로 fetch하지 않은 브랜치와 오래된 원격 추적 정보도 정확히 구분합니다. Stale 브랜치는 어떤 원격에도 같은 이름이 없는 로컬 브랜치이며, 생성 시점이나 upstream 설정은 판별 기준이 아닙니다. 등록된 원격이 없어도 로컬 목록은 표시하며 상태는 **미확인**으로 안내합니다.

정리할 stale 브랜치를 선택한 뒤 **삭제 검토**를 눌러 이름을 확인하고 삭제합니다. 선택한 항목이 검색이나 필터로 숨겨져 있으면 그 수를 별도로 표시합니다. 현재 또는 다른 worktree에서 체크아웃한 브랜치는 보호하며, 미병합 브랜치는 **강제 삭제**를 별도로 확인합니다. 삭제 전에 원격 연결과 설정, 브랜치 커밋, worktree 사용 여부를 다시 검사하고 실패나 상태 변경은 **Git Simple Compare** OUTPUT에 기록합니다. 원격 브랜치와 작업 파일은 보존합니다.

### VS Code 캐시 정리

Git Simple Compare 뷰의 최상위 제목 표시줄에서 **VS Code 캐시 정리**(`$(clear-all)`) 액션을 누르거나, 명령 팔레트에서 `Git Simple Compare: VS Code 캐시 정리...`를 실행합니다. 선택창에서 다시 생성 가능한 캐시 그룹별 근사 크기를 확인한 뒤 확인 대화상자를 거쳐 정리합니다. 실행 중인 다른 VS Code 창이 캐시를 다시 만들거나 파일을 잠글 수 있으므로, 결과에서 남은 항목을 정확히 안내하고 현재 창 다시 로드를 제안합니다. 원격 창에서는 활성 원격 확장 호스트의 캐시만 정리하며 로컬 데스크톱 캐시는 건드리지 않습니다.

사용자 설정, 설치된 확장 디렉터리, 프로젝트, `User/workspaceStorage`, 백업 및 확장 global storage는 삭제 대상에 포함하지 않습니다.

### 블록 작업자 Code Vision

저장되고 Git에서 추적 중인 파일에서는 현재 언어 확장의 문서 심볼을 사용해 지원되는 각 소스 블록 선언 위에 전용 CodeLens 행을 표시합니다. 최상위 변수·상수·object 선언과 독립 `type` 선언은 빈 줄이 나오기 전까지 하나로 묶으며, 각 묶음의 첫 선언 라인 위에 CodeLens 하나만 표시합니다. IntelliJ Code Vision처럼 주요 작성자, 추가 작업자 수, 마지막 변경 날짜, 추가 커밋 수가 한 줄에 표시됩니다. 아주 작은 중첩 메서드는 부모 블록에 포함해 화면 밀도를 낮춥니다. Code Vision을 hover하면 담당 라인 분포를 볼 수 있고, 어느 Code Vision이든 클릭하면 편집기 거터의 전용 열에 파일 전체의 작업자 이름과 날짜가 표시됩니다. 이 열은 스크롤·코드 접기·CodeLens 행에서도 실제 코드 라인과 함께 정렬되며 blame 텍스트를 소스 본문에 삽입하지 않습니다. 항목을 hover·클릭하거나 키보드로 포커스하면 작성자 이름·이메일, 상대/정확한 시각, 전체 커밋 메시지, 공동 작성자와 변경 파일·라인 수를 확인할 수 있습니다. VS Code 테마를 따르는 팝업에서 커밋의 모든 파일 변경 열기, 전체 해시 복사, 지원되는 원격 커밋 페이지 열기와 blame 설정 이동도 제공합니다. 상세는 팝업을 열 때 조회하고 같은 커밋의 항목끼리 공유합니다. 같은 파일의 Code Vision을 다시 클릭하면 열이 사라집니다. 변경 파일 뷰 툴바 또는 `Git Simple Compare: 블록 작업자 Code Vision 토글` 명령으로 켜고 끌 수 있으며, VS Code의 `editor.codeLens` 설정도 함께 적용됩니다.

Blame 거터는 **Block Author Code Vision 클릭으로만 열고 토글**합니다. 중복 표시를 만들던 기존 줄 앞 라벨과 관련 툴바·설정, 별도의 파일 주석 표시 명령·단축키는 제거했습니다. **Escape**로도 닫을 수 있습니다. 줄 번호·편집기 메뉴 또는 팝업의 **줄 변경 이력 보기**에서 선택한 저장된 줄의 과거 변경과 파일 diff를 확인합니다. 같은 커밋 라벨 묶기, 커서와 같은 커밋의 줄 강조, 이름·날짜·해시 표시는 `gitSimpleCompare.blameAnnotations` 설정에서 조절합니다. [Blame 주석과 줄 이력](./docs/blame-annotations.md)을 참고하세요.

### Git 그래프

브랜치별 커밋 히스토리 그래프를 웹뷰로 엽니다. 커밋 노드를 클릭하면 오른쪽에 상세가 표시되고, 변경 파일을 클릭하면 그 커밋의 diff 가 열립니다. 그래프는 스크롤에 맞춰 최초 커밋에 도달할 때까지 lazy load 됩니다. PR Stack 레이어는 head commit의 chip과 부모 commit으로 향하는 점선 화살표로 함께 표시됩니다.

### Stash 내용 보기

**변경 파일 → Stashes**에서 저장한 stash를 펼치고 파일을 선택하면 읽기 전용 diff가 열립니다.
stash의 **…** 메뉴에는 **Stash 내용 보기**와 **Stash의 스테이징 변경 보기**가 있으며,
저장된 미추적 파일과 작업트리 내용에 가려진 staged 변경도 확인할 수 있습니다.
명령 팔레트에서도 실행할 수 있으며 내용을 보는 동안 작업트리와 stash는 변경되지 않습니다.

### 큰 푸시

변경 파일과 Git 그래프에서 평소처럼 **푸시**를 실행하세요. 미전송 커밋이 여러 개이고 새 Git 객체 합계가 **압축 전 50 MiB 이상**이면 오래된 커밋부터 하나씩 보냅니다. 더 작은 묶음도 서버가 전송 크기 제한으로 거절하면 원격 브랜치가 그대로인지 확인하고 분할합니다. 브랜치 게시, PR 게시, 일반 Stack Submit에도 같은 동작이 적용됩니다.

VS Code 설정에서 `gitSimpleCompare.sequentialPushThresholdMiB`를 낮추면 서버 제한에 걸리기 전에 분할할 수 있습니다. **0**으로 설정하면 분할 가능한 모든 다중 커밋 푸시에 적용됩니다. 단계마다 원격 브랜치가 갱신되므로 자동 빌드나 배포가 여러 번 실행될 수 있습니다.

- 각 단계에서 실제 푸시 대상 브랜치의 커밋이 일치할 때만 진행률을 올립니다. 응답이 끊겨도 이미 반영됐으면 다음 커밋으로 넘어갑니다. 일시적인 통신 오류로 원격에 반영되지 않은 경우에만 같은 커밋을 최대 두 번 더 시도합니다.
- 원격을 확인할 수 없거나 다른 변경이 감지되면 멈춥니다. 취소하거나 중단해도 이미 반영된 커밋은 유지됩니다. **Git Simple Compare** 출력에서 확인한 단계를 볼 수 있습니다. 다시 푸시하면 원격을 새로 읽어 남은 커밋부터 전송합니다.
- 한 서버의 브랜치를 기존 이력 위로 전진시킬 수 있을 때만 분할합니다. 첫 번째 부모를 따라가며 병합된 이력은 병합 커밋과 함께 보냅니다. 강제 푸시와 여러 푸시 주소가 있는 원격은 기존 방식을 유지합니다. 커밋이나 파일 하나를 쪼개지는 않으며 크기 추정에 Git LFS 데이터는 포함되지 않습니다.

### 변경 파일 뷰

- 뷰 툴바에서 **트리/목록** 보기를 전환합니다.
- 뷰 툴바에서 정렬 기준(**이름 / 경로 / 상태**)을 바꿉니다.
- 파일을 클릭하면 diff 가 열립니다.

Git Simple Compare는 기본적으로 자체 Git CLI를 사용하며 `git.enabled`, `git.autorefresh`, `git.autofetch`는 사용자가 설정한 그대로 유지합니다. 저장소가 없는 Changes에는 **저장소 복제**, **GitHub에서 복제**, **저장소 열기**, **저장소 초기화**가 표시됩니다. Source Control 시작 화면은 기본 Git이 켜져 있으면 **Git Simple Compare 시작하기**, 꺼져 있으면 네 가지 자체 설정 버튼을 제공합니다. 명령 팔레트에서도 같은 기능을 사용할 수 있습니다. GitHub 복제는 기본 Git과 독립된 VS Code GitHub 로그인으로 동작합니다. 설정 완료 후에는 폴더 열기·워크스페이스 추가를 거쳐 새 저장소의 Changes로 연결됩니다.

**…** 메뉴의 **VS Code Git 상태 재사용 (사용자/워크스페이스)**은 확장 전용 `gitSimpleCompare.useBuiltinGitStatus`만 변경합니다. 워크스페이스 값이 사용자 기본값보다 우선합니다. 명시적으로 켜면 준비된 기본 Git 상태를 재사용하고, 사용할 수 없으면 자체 CLI로 계속 조회합니다. 기존 `git.enabled: false` 값은 그대로 유지하며 설정 이전이나 창 다시 로드는 필요하지 않습니다.

기본 Git을 직접 끄면 Git Simple Compare가 공유 상태 캐시로 현재 워크스페이스의 작업트리 색상과 상태 배지를 기본 탐색기, 편집기 탭, Tab Manager의 탐색기에 제공합니다. 변경 파일 뷰가 숨겨져 있어도 저장한 편집, 외부 파일 변경, 스테이징, 커밋이 표시를 갱신합니다. Projects 목록은 다른 저장소의 조회를 유발하지 않습니다. `git.decorations.enabled`와 탐색기의 색상·배지 설정은 그대로 적용됩니다. 자동 갱신만 중단한 경우에는 기본 Git이 장식을 유지하며 기본 Source Control의 새로고침으로 갱신할 수 있습니다.

같은 메뉴의 **Git 실행 경로 진단·선택…**에서 설치된 Git의 시작 시간을 비교할 수 있습니다. 각 후보에 `git --version`을 세 번 실행해 중앙값을 표시합니다. 실행 가능한 후보를 고르거나 경로를 직접 입력한 뒤 사용자 전역 또는 현재 워크스페이스에 저장하세요. **Git 실행 경로 설정 초기화…**는 선택한 범위의 별도 설정을 제거합니다. `gitSimpleCompare.gitPath`는 다음 Git 명령부터 적용되며 워크스페이스·폴더 값이 사용자 기본값보다 우선합니다. macOS에서는 Command Line Tools나 Homebrew의 Git을 직접 지정해 느린 시스템 실행 경로를 우회할 수 있습니다. 시작 시간 진단이므로 저장소 작업·원격 요청·OS 프로세스 지연은 별도로 조사해야 합니다. 측정 결과는 **Git Simple Compare** 출력에서 확인할 수 있습니다.

### PR 작업 충돌 복구

PR 작업 메뉴의 **선행 PR 확인**으로 적용 전 후보를 확인할 수 있습니다. 적용이 충돌하면 알림에 선행 PR 후보 번호와 모의 적용에서 확인된 효과를 표시합니다. 복구 중에도 Conflicts 툴바에서 다시 확인할 수 있습니다. 실제 검증된 순서와 미검증 후보를 구분하며, 다른 PR을 자동으로 적용하지 않습니다. [선행 PR 진단](./docs/pr-prerequisites.md)을 참고하세요.

Squash는 merge 커밋이 포함된 이력도 범위를 검증해 PR의 최종 변경을 한 번에 적용합니다. PR 안에서 다시 취소한 중간 편집 때문에 생기는 충돌을 줄이고, 중간에 합친 base 브랜치의 변경은 목록 밖 변경이 섞이지 않도록 확인합니다. 멈춘 작업을 다시 실행하면 fetch나 병합 재계산 전에 저장된 해결 작업을 먼저 엽니다.

임시 worktree에서 PR 적용·되돌리기가 충돌하면 기존 **Conflicts** 뷰에서 파일별로 해결한 뒤 **PR 작업 계속**을 실행합니다. 수정/삭제 충돌은 현재 삭제 상태를 유지하거나 PR 파일을 복원하도록 직접 선택할 수 있습니다. **원래 작업트리로 돌아가기**는 해결 작업을 보존하고, **PR 작업 다시 열기**는 창 다시 로드 후에도 남은 작업을 이어 줍니다. 원래 브랜치와 HEAD가 바뀌거나 로컬 변경을 덮을 위험이 있으면 해결 결과를 보존한 채 반영을 멈춥니다. 자세한 절차는 [PR 작업 복구 가이드](./docs/pr-worktree-recovery.md)를 참고하세요.

### PR Stack

Git Graph 툴바의 레이어 아이콘을 누르면 로컬 브랜치 관계와 GitHub PR base/head 관계를 합친 Stack을 볼 수 있습니다. **Add Layer**는 부모 tip에서 자식 브랜치와 선택적 linked worktree를 만들고, **Restack**은 부모가 바뀐 레이어와 모든 후손을 안전 ref 아래 연쇄 rebase합니다. **Submit / Sync**는 부모부터 push하여 PR을 생성하거나 base·본문의 Stack 목록을 갱신하며, 재작성된 원격에만 명시적 force-with-lease를 사용합니다. 아래 PR이 merge되면 **Advance**가 자식을 이전 base로 승격하고 restack·PR 동기화·안전한 로컬 정리 제안을 이어서 수행합니다.

생성부터 충돌 Continue/Abort, merge 후 정리와 안전장치까지의 자세한 설명은 [PR Stack 사용 가이드](./docs/pull-request-stacks.ko.md)를 참고하세요.

### AI 커밋/PR 메시지

변경 파일 뷰의 커밋 메시지 입력창 옆 AI 버튼으로 커밋 메시지를 생성할 수 있습니다. 선택한 AI CLI 에 staged diff 를 보내므로, 요약할 파일이나 hunk 를 먼저 스테이징해야 합니다. staged PR preview 에도 PR 제목/본문을 채우는 AI 버튼이 있습니다. AI Plan의 각 커밋 메시지도 단독 AI 커밋 메시지와 같은 subject/body 규칙 및 커밋 프롬프트 지시문을 사용합니다.

AI Plan 실행 중 커밋이 실패하면 해당 커밋 번호의 실패 상세 아래에 **커밋 로그**가 표시됩니다. **로그 접기** / **로그 펼치기**로 표시를 전환하고, **로그 복사**로 수집된 stdout/stderr 전체를 클립보드에 복사할 수 있습니다. 긴 로그의 미리보기가 생략되어도 복사에는 전체 출력이 포함됩니다. 복사 결과는 로그 아래에 표시되며, 복사가 실패해도 로그를 유지해 다시 시도할 수 있습니다.

이 기능은 로컬 CLI 를 비대화식으로 실행합니다. Claude Code 는 `claude -p`, Codex 는 `codex exec` 경로를 사용합니다. `Git Simple Compare: AI CLI 설정` 명령이나 커밋 AI 버튼 옆 gear 버튼에서 provider, 로그인/상태 흐름, 실행 파일 경로, 모델/profile 옵션, 추론 강도, 기본 응답 언어, 추가 프롬프트 지시문, timeout 을 설정할 수 있습니다. 모델과 추론 강도 선택기는 설치된 provider CLI metadata 를 불러옵니다. **커밋 플랜 설정** 그룹에서는 AI Plan에만 사용할 모델과 추론 강도를 provider별로 따로 고를 수 있습니다. 비워 두면 해당 provider의 일반 설정을 상속하고, 일반 설정도 비어 있으면 CLI 기본값을 사용합니다. Profile 설정은 계속 적용되며, CLI metadata에서 선택 모델과 최종 추론 강도가 호환되지 않는다고 확인되면 picker가 경고합니다.

브라우저 callback 로그인이 localhost 에 도달하지 못하면 AI CLI 설정에서 callback 을 쓰지 않는 로그인 방식으로 바꾸세요. Claude Code 는 `setup-token`, `console`, 또는 `sso`, Codex 는 `device`, `api-key`, 또는 `access-token` 을 선택한 뒤 로그인 / 상태를 다시 실행하면 됩니다.

커밋 메시지 AI 버튼은 staged 변경이 있을 때만 활성화됩니다. PR Preview의 복사 버튼은 생성된/현재 PR 제목과 본문을 계속 클립보드에 복사하며, **Pull Request 생성** 버튼으로 Preview를 GitHub에 바로 게시할 수도 있습니다. 로컬 source와 target 브랜치를 선택한 뒤 staged 파일이 있으면 별도 커밋 메시지를 입력합니다. 확장은 staged 파일만 커밋하고 일반 push만 수행한 다음 `gh`로 Ready 또는 Draft PR을 만듭니다. unstaged·untracked 파일은 작업트리에 남고, 기존 PR Preview에서는 중복 생성 대신 **GitHub에서 열기**를 제공합니다.

### 커밋 hook과 검사 실패

커밋 버튼 옆 방패 버튼을 누르면 현재 저장소의 전통적인 파일 기반 커밋 hook을 관리할 수 있습니다. `core.hooksPath`, linked worktree, Husky의 `.husky/_` 구조를 반영합니다. Git 2.55+의 `hook.*` 설정형 hook은 목록에 표시하거나 변경하지 않습니다. 안전한 토글은 Unix 일반 hook 파일의 실행 비트만 바꿉니다. 추적/미추적 작업트리 hook, Husky proxy, 심볼릭 링크, Windows hook, 기존 `.disabled` 파일은 열어 편집할 수 있지만 이름을 옮기거나 토글하지 않습니다.

같은 패널의 **스테이징된 변경에 커밋 hook 실행** 버튼이나 `Git Simple Compare: 스테이징된 커밋 Hook 실행` 명령으로 커밋 전에 검사할 수 있습니다. `pre-commit`을 먼저 실행하고, 커밋 메시지가 비어 있지 않으면 설치된 `prepare-commit-msg`, `commit-msg`도 순서대로 실행합니다. Hook에는 실제 index의 sibling 복사본을 `GIT_INDEX_FILE`로 전달하므로 일반적인 `git add`는 실제 staged snapshot을 바꾸지 않습니다. 성공·실패 stdout/stderr 원문은 `Git Simple Compare` OUTPUT 채널에 남고, 실패 위치는 커밋 입력창 아래에 표시되어 **검사 다시 실행**으로 이어집니다. Hook은 `GIT_SIMPLE_COMPARE_HOOK_PREFLIGHT=1`로 사전 실행 단계인지 확인할 수 있습니다.

프로젝트 도구와 의존성을 정상적으로 찾도록 hook 자체는 실제 작업 디렉터리에서 실행됩니다. 따라서 hook이 작업트리 파일을 수정하거나 외부 부작용을 만들 수 있고, `GIT_INDEX_FILE`을 의도적으로 해제·우회하는 hook은 실제 index도 바꿀 수 있습니다. 결과 변경을 확인하고 수정 내용을 다시 스테이징한 뒤 커밋하세요. 실제 커밋에서도 정상 hook은 다시 실행됩니다.

커밋 hook이 커밋을 거부하면 ESLint, TypeScript, Ruff, Prettier, pre-commit, Husky와 일반 파일 검사 출력을 커밋 입력창 아래에 표시합니다. 보고된 파일을 클릭해 해당 행을 열고 수정·스테이징한 뒤 **커밋 다시 시도**를 누를 수 있습니다. **전체 출력 보기**는 생략하지 않은 프로세스 출력을 `Git Simple Compare` OUTPUT 채널에서 엽니다.

### 유휴 Git 정리와 종료 시 프로세스 회수

**변경 파일 → … → 유휴 Git 프로세스 정리…**에서 정리 가능한 프로세스를 선택할 수 있습니다. 같은 메뉴의 사용자 전역·워크스페이스 자동 정리 옵션과 유휴 시간 설정을 사용하면, 이전 VS Code 실행에서 남은 감시자도 연속 유휴 관찰 후 회수합니다. 자동 정리는 기본 꺼짐이며 유휴 시간은 기본 **5분**, 확인 주기는 **1분**입니다. 워크스페이스·폴더 설정은 사용자 전역 설정보다 우선합니다.

macOS에서 확장이 새로 띄우는 Git 파일 감시자는 자동 정리 설정과 관계없이 확장이 직접 소유하고 종료 때 회수합니다. 열린 VS Code 창·터미널·진행 중인 Git 작업과 사용 여부를 확인할 수 없는 프로세스는 보호합니다. CPU 0%나 오래 실행됐다는 이유만으로 종료하지 않습니다. 정리·보호·실패 기록은 **Git Simple Compare OUTPUT**에서 확인할 수 있습니다.

조회 명령은 기본 **30초** 제한과 취소를 적용하며 쓰기·hook은 보호합니다. 공유 상태 조회와 private index 캐시는 실제 staged 상태를 바꾸지 않고 중복 작업을 줄입니다. Tab Manager 0.1.6619 이상도 같은 조회를 공유합니다. 이 기능은 확장이 만드는 작업을 줄이며 시스템 메모리 압력이나 OS 실행 지연은 별도 영향을 줄 수 있습니다.

### 좌→우 반영

파일↔브랜치 diff 가 활성화되면 에디터 제목 표시줄에 **좌측 내용을 우측에 반영**(→) 버튼이 나타납니다. 작업 파일 전체를 브랜치 버전으로 교체하며, 에디터 편집으로 적용되므로 저장 전에 검토·실행취소·수정할 수 있습니다.

## 언어

UI 기본 언어는 **영어**입니다. VS Code 표시 언어를 한국어(`ko`)로 설정하면 모든 명령·메시지가 자동으로 한국어로 전환됩니다. 명령 팔레트의 *"표시 언어 구성"* 에서 바꿀 수 있습니다.

## 설정

| 설정 | 기본값 | 설명 |
| --- | --- | --- |
| `gitSimpleCompare.gitPath` | 빈 값 | Git 실행 파일 이름 또는 절대 경로. 비우면 PATH의 `git` 사용. 사용자 전역·워크스페이스·폴더별 설정 지원 |
| `gitSimpleCompare.gitProcessCleanup.enabled` | `false` | 미사용 소유 조회와 이전 실행에서 남은 검증된 유휴 감시자 자동 정리. 사용자 전역·워크스페이스·폴더별 설정 지원 |
| `gitSimpleCompare.gitProcessCleanup.idleMinutes` | `5` | 정리 전 연속 유휴 관찰 시간. 1~1440분 |
| `gitSimpleCompare.gitReadTimeoutSeconds` | `30` | 조회 명령 제한 시간. 0은 제한 없음. 쓰기·hook은 보호 |
| `gitSimpleCompare.sequentialPushThresholdMiB` | `50` | 새 Git 객체의 압축 전 크기 기준(MiB). 0이면 분할 가능한 모든 다중 커밋 푸시를 하나씩 전송 |
| `gitSimpleCompare.workingTreeStatusCache` | `true` | 확장 소유 private index 캐시로 전체 변경 상태 조회 공유 |
| `gitSimpleCompare.cancelUnusedGitReads` | `true` | 마지막 소비자가 사라지면 공유 상태·blame 조회 취소 |
| `gitSimpleCompare.diffBase` | `twoDot` | 브랜치 비교 기준 (`twoDot`=직접 비교, `threeDot`=공통 조상 기준) |
| `gitSimpleCompare.includeRemoteBranches` | `true` | 브랜치 선택 목록에 원격 브랜치 포함 여부 |
| `gitSimpleCompare.blameBlock.show` | `true` | 소스 블록 선언 위에 클릭 가능한 작업자 Code Vision 표시 |
| `gitSimpleCompare.aiCliProvider` | `auto` | AI CLI provider (`auto`, `claude`, `codex`) |
| `gitSimpleCompare.aiClaudeCommand` | `claude` | Claude Code 실행 파일 이름 또는 절대 경로 |
| `gitSimpleCompare.aiClaudeModel` | 빈 값 | CLI metadata 에서 선택한 Claude Code 모델 |
| `gitSimpleCompare.aiClaudeCommitPlanModel` | 빈 값 | AI Plan 전용 Claude Code 모델. 비우면 `aiClaudeModel`, 다시 CLI 기본값 상속 |
| `gitSimpleCompare.aiClaudeCommitPlanEffort` | `low` | AI Plan 전용 Claude Code 추론 강도. 비우면 `aiClaudeEffort`, 다시 CLI 기본값 상속 |
| `gitSimpleCompare.aiClaudeEffort` | 빈 값 | Claude Code 추론 강도 (`low`, `medium`, `high`, `xhigh`, `max`) |
| `gitSimpleCompare.aiClaudeSystemPrompt` | 빈 값 | `--append-system-prompt` 로 추가할 Claude Code 시스템 프롬프트 |
| `gitSimpleCompare.aiClaudeLoginMode` | `claudeai` | Claude 로그인 방식 (`claudeai`, `console`, `sso`, `setup-token`) |
| `gitSimpleCompare.aiCodexCommand` | `codex` | Codex 실행 파일 이름 또는 절대 경로 |
| `gitSimpleCompare.aiCodexModel` | 빈 값 | CLI model catalog 에서 선택한 Codex 모델 |
| `gitSimpleCompare.aiCodexCommitPlanModel` | 빈 값 | AI Plan 전용 Codex 모델. 비우면 `aiCodexModel`, 다시 CLI 기본값 상속 |
| `gitSimpleCompare.aiCodexCommitPlanReasoningEffort` | `low` | AI Plan 전용 Codex 추론 강도. 비우면 `aiCodexReasoningEffort`, 다시 CLI 기본값 상속 |
| `gitSimpleCompare.aiCodexReasoningEffort` | 빈 값 | Codex 추론 강도 (`low`, `medium`, `high`, `xhigh`, 지원 시 `max`) |
| `gitSimpleCompare.aiCodexProfile` | 빈 값 | `--profile` 로 전달할 Codex config profile |
| `gitSimpleCompare.aiCodexLoginMode` | `device` | Codex 로그인 방식 (`device`, `browser`, `api-key`, `access-token`) |
| `gitSimpleCompare.aiResponseLanguage` | `English` | AI 메시지 생성 언어 |
| `gitSimpleCompare.aiCommonInstructions` | 빈 값 | 커밋/PR 생성에 공통 적용할 추가 프롬프트 지시문 |
| `gitSimpleCompare.aiCommitInstructions` | 빈 값 | 단독 및 플랜 커밋 메시지에 적용할 추가 프롬프트 지시문 |
| `gitSimpleCompare.aiPullRequestInstructions` | 빈 값 | PR 생성에만 적용할 추가 프롬프트 지시문 |
| `gitSimpleCompare.aiCliTimeoutMs` | `120000` | AI CLI 요청 timeout |

## 개발

```bash
npm install
npm run compile     # 번들
npm run watch       # 변경 감지 빌드
npm run check-types # 타입 검사
npm test            # hook 파서 및 임시 저장소 통합 테스트
```

VS Code 에서 `F5` 를 누르면 Extension Development Host 가 실행됩니다.

### 코딩 에이전트

Codex 는 저장소 루트의 [`AGENTS.md`](./AGENTS.md) 를 읽습니다. Claude Code 는 [`CLAUDE.md`](./CLAUDE.md) 를 읽으므로, 이 저장소는 `CLAUDE.md` 에서 `AGENTS.md` 를 import 하게 해 두 도구가 같은 프로젝트 규칙을 따르게 했습니다. 개인 Claude Code 메모는 git 에 들어가지 않는 `CLAUDE.local.md` 에 둡니다.

## 배포

Marketplace publisher 는 `newdlops` 입니다. 배포 체크리스트는 [docs/publishing.md](./docs/publishing.md) 에 정리했습니다.

## 라이선스

MIT
