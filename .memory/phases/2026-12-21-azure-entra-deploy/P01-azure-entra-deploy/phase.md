# Phase: P01 Azure Entra Deploy

## Tasks
| Task | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| T01 | `done ✅` | API가 `bossScore`를 버리는 버그 수정 + 게임용 랭킹 클라이언트 `logic/rankingApi.ts`(fetch 주입, 실패 시 null) + 테스트 | [T01](./T01-ranking-client.md) |
| T02 | `in_progress 🔵` | 게임오버에서 점수 전송·사내 순위 표시, 명예의 전당 '순위' 탭을 사내 상위 7명 + 내 순위로 교체, e2e `hof`를 API 가짜 응답으로 | [T02](./T02-ranking-screens.md) |
| T03 | `pending` | `scripts/azure/` login·setup·deploy 스크립트, 루트 npm 스크립트, `.azure/`·`.deploy/` gitignore, `.vscode/settings.json`, `deploy:dry` 검증 | [T03](./T03-azure-scripts.md) |
| T04 | `pending` | GitHub Pages 워크플로 삭제·게시 끄기, README 배포 안내 갱신, 전체 검증 | [T04](./T04-pages-down-and-docs.md) |

## Progress
- done: 1/4 (active: T02)
