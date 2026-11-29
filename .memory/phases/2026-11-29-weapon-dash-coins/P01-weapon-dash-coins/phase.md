# Phase: P01 Weapon · Dash · Coins

## Tasks
| Task | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| T01 | `in_progress` 🔵 | 직선 탄 + 21단계 성장표(굵기·피해·관통 초승달·색) + 탄별 피해/관통 처리 | [T01](./T01-weapon-21-levels.md) |
| T02 | `pending` | 펫(Lv17–21) + 플레이어 유도탄 | [T02](./T02-pet-homing.md) |
| T03 | `pending` | 저격형 본체 무적(탄 통과·궁극기 제외·박치기 시 유지) | [T03](./T03-sniper-invincible.md) |
| T04 | `pending` | Shift 대쉬 + 가장자리 박치기 연출 + HUD 쿨타임 바 | [T04](./T04-dash.md) |
| T05 | `pending` | 코인 드롭·자석·HUD·게임오버·누적 저장 | [T05](./T05-coins.md) |
| T06 | `pending` | 주기적 보너스 아이템 드롭(15–20s, 보스전 8–12s) | [T06](./T06-bonus-drops.md) |
| T07 | `pending` | 통합 e2e 스위트·FPS·README 갱신 | [T07](./T07-integration.md) |

## Progress
- done: 0/7 (active: T01)

## 공통 규칙 (모든 Task)
- 모든 명령 전에 `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"` (Node 22 필수).
- `app/src/logic/*` 는 순수 TS — `phaser` import 금지. 텍스처 키(`config/keys.ts`)도 import 하지 않는다(문자열 look id 로 넘기고 GameScene 에서 매핑).
- 풀(pool) 객체(`group.get()`)는 재사용되므로 발사·생성 시 texture / body size / data / rotation / scale / tint / gravity 를 **매번** 재설정한다.
- GameScene 상태는 `create()` 에서 모두 초기화(씬 인스턴스 재사용).
- e2e 는 dev 서버(`npm run dev`, http://localhost:5180)가 떠 있어야 한다. dev hook `window.__SKY_GAME__` 로 씬 접근.
