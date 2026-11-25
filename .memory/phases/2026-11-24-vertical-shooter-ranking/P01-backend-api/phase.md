# Phase: P01 Backend API

## Tasks
| Task | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| T01 | `done` ✅ | 루트 도구·.gitignore·SWA 설정 + `api/` 스캐폴드 + 점수 공식 모듈 | [T01](./T01-scaffold-and-scoring.md) |
| T02 | `in_progress` 🔵 | 공용 타입, 랭킹 정렬/Top10, `x-ms-client-principal` 파싱 | [T02](./T02-leaderboard-and-principal.md) |
| T03 | `pending` | BestScore 저장소(Table/InMemory) + ETag 낙관적 동시성 점수 제출 서비스 | [T03](./T03-repository-and-submit-service.md) |
| T04 | `pending` | `POST /api/scores`, `GET /api/leaderboard` Functions 핸들러 + 로컬 실행 검증 | [T04](./T04-http-functions.md) |

## Progress
- done: 1/4 (active: T02)
