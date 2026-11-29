# Task: T01 클라이언트 스캐폴드 + 텍스처 생성 + 로컬 통합 실행

## Status: done

## Goal
`app/` 에 Vite + Phaser 3 + TypeScript 프로젝트를 만들고, 공유 도메인(`api/src/domain`)을 `@shared/*` 별칭으로 import 할 수 있게 한다. BootScene 이 모든 게임 텍스처를 코드로 생성한 뒤 임시 TitleScene 으로 넘어가며, 루트 `npm run dev` 로 Azurite + Functions + Vite + SWA 에뮬레이터가 함께 떠서 `http://localhost:4280` 접속 시 **로그인 → 게임 캔버스** 가 보이는 상태를 만든다.

## Decision Summary
- D01: Phaser 3(메이저 3 고정, 4 로 올리지 않음) + TS + Vite. D13: Graphics 로 텍스처 생성, 텍스처 키 상수로 관리(추후 이미지 교체 용이).
- D20: 480×800 세로 캔버스, `Scale.FIT` + 가운데 정렬, UI 한국어.
- 점수 공식 중복 금지: 클라이언트는 `@shared/scoring` 을 import (복붙 금지).

## Implementation

### I01. 패키지 / 빌드 설정

- Related Files:
  - `app/package.json` :: — 클라이언트 패키지; new
  - `app/tsconfig.json` :: — Bundler 해석 + `@shared` paths; new
  - `app/vite.config.ts` :: — 별칭, dev 서버, Vitest 설정; new
  - `app/index.html` :: — 캔버스 컨테이너; new
  - `app/src/vite-env.d.ts` :: — Vite 타입 참조; new

#### Details
- **`app/package.json`**:
  ```json
  {
    "name": "sky-adventure-app",
    "private": true,
    "version": "0.1.0",
    "type": "module",
    "scripts": {
      "dev": "vite",
      "build": "tsc --noEmit && vite build",
      "preview": "vite preview",
      "test": "vitest run",
      "typecheck": "tsc --noEmit"
    },
    "dependencies": { "phaser": "^3.90.0" },
    "devDependencies": { "typescript": "^5", "vite": "^6", "vitest": "^3" }
  }
  ```
  - `phaser` 는 `^3` 범위에서만 설치(`npm i phaser@^3`). 4.x 는 API 가 달라 이후 Task 코드가 깨짐.
- **`app/tsconfig.json`**:
  ```json
  {
    "compilerOptions": {
      "target": "ES2022",
      "module": "ESNext",
      "moduleResolution": "Bundler",
      "lib": ["ES2022", "DOM", "DOM.Iterable"],
      "strict": true,
      "noEmit": true,
      "skipLibCheck": true,
      "isolatedModules": true,
      "useDefineForClassFields": true,
      "noUnusedLocals": true,
      "noUnusedParameters": true,
      "baseUrl": ".",
      "paths": { "@shared/*": ["../api/src/domain/*"] },
      "types": ["vite/client"]
    },
    "include": ["src", "test", "vite.config.ts", "../api/src/domain"]
  }
  ```
  - `useDefineForClassFields: true` + Phaser Scene 필드: 클래스 필드 **초기값을 선언부에서 주지 말 것**(예: `private kills = 0` 금지) — Scene 재시작 시 생성자가 다시 불리지 않아 값이 리셋되지 않는다. 모든 상태 초기화는 `create()`(또는 `init()`)에서. (T03 에서 재강조)
- **`app/vite.config.ts`**:
  ```ts
  import { defineConfig } from 'vitest/config';
  import { fileURLToPath, URL } from 'node:url';

  export default defineConfig({
    resolve: { alias: { '@shared': fileURLToPath(new URL('../api/src/domain', import.meta.url)) } },
    server: { port: 5180, strictPort: true, fs: { allow: ['..'] } },
    build: { outDir: 'dist', chunkSizeWarningLimit: 2000 },
    test: { include: ['test/**/*.test.ts'], environment: 'node' },
  });
  ```
  - `strictPort: true` 이유: 루트 `dev:swa` 가 `http://localhost:5180` 을 고정으로 프록시하므로 포트가 바뀌면 SWA 가 빈 화면.
  - `fs.allow: ['..']` 이유: dev 서버가 `app/` 밖(`../api/src/domain`)의 파일을 서빙해야 함.
  - `chunkSizeWarningLimit` 이유: Phaser 번들(~1.2MB)이 기본 500KB 경고를 항상 띄움.
- **`app/index.html`**:
  ```html
  <!doctype html>
  <html lang="ko">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>SKY ADVENTURE</title>
      <style>
        html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
        #game { width: 100vw; height: 100vh; }
      </style>
    </head>
    <body>
      <div id="game"></div>
      <script type="module" src="/src/main.ts"></script>
    </body>
  </html>
  ```
- **`app/src/vite-env.d.ts`**: `/// <reference types="vite/client" />`

### I02. 상수 · 키 정의

- Related Files:
  - `app/src/config/constants.ts` :: `GAME_TITLE`, `GAME_WIDTH`, `GAME_HEIGHT`, `FONT_FAMILY`, `COLORS` — 전역 상수; new
  - `app/src/config/keys.ts` :: `SceneKeys`, `TextureKeys` — 문자열 키 단일 정의; new

#### Details
- ```ts
  // constants.ts
  export const GAME_TITLE = 'SKY ADVENTURE';
  export const GAME_WIDTH = 480;
  export const GAME_HEIGHT = 800;
  export const FONT_FAMILY = '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
  export const COLORS = {
    background: 0x0b1020,
    player: 0x4dd0e1,
    playerBullet: 0xfff176,
    enemy: 0xef5350,
    enemyCore: 0xffcdd2,
    enemyBullet: 0xff7043,
    powerup: 0x66bb6a,
    text: '#ffffff',
    accent: '#ffd54f',
    danger: '#ff5252',
    muted: '#90a4ae',
  } as const;

  // keys.ts
  export const SceneKeys = { Boot: 'Boot', Title: 'Title', Game: 'Game', Pause: 'Pause', GameOver: 'GameOver' } as const;
  export const TextureKeys = {
    Player: 'player', Enemy: 'enemy', PlayerBullet: 'bullet-player',
    EnemyBullet: 'bullet-enemy', Powerup: 'powerup', Starfield: 'starfield',
  } as const;
  ```

### I03. 엔트리 · BootScene · 임시 TitleScene

- Related Files:
  - `app/src/main.ts` :: — `Phaser.Game` 생성; new
  - `app/src/scenes/BootScene.ts` :: `BootScene` — 텍스처 생성 후 Title 로 전환; new
  - `app/src/scenes/TitleScene.ts` :: `TitleScene` — 임시 화면(T05 에서 완성); new

#### Details
- **`main.ts`**:
  ```ts
  import Phaser from 'phaser';
  import { COLORS, GAME_HEIGHT, GAME_WIDTH } from './config/constants';
  import { BootScene } from './scenes/BootScene';
  import { TitleScene } from './scenes/TitleScene';

  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: COLORS.background,
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 }, debug: false } },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [BootScene, TitleScene], // T03: GameScene, GameOverScene / T04: PauseScene 추가
  });
  ```
- **`BootScene.create()`** — 각 텍스처를 `const g = this.make.graphics({ x: 0, y: 0 }, false);` 로 그리고 `g.generateTexture(key, w, h); g.destroy();`. 이미 존재하면 건너뜀(`if (this.textures.exists(key)) continue`):
  | Key | 크기 | 그리기 |
  | :-- | :-- | :-- |
  | `Player` | 32×32 | `fillStyle(COLORS.player)` `fillTriangle(16,0, 32,32, 0,32)`; `fillStyle(0xffffff)` `fillRect(14,12,4,10)` (조종석) |
  | `Enemy` | 32×28 | `fillStyle(COLORS.enemy)` `fillTriangle(0,0, 32,0, 16,28)`; `fillStyle(COLORS.enemyCore)` `fillCircle(16,9,4)` |
  | `PlayerBullet` | 4×14 | `fillStyle(COLORS.playerBullet)` `fillRect(0,0,4,14)` |
  | `EnemyBullet` | 10×10 | `fillStyle(COLORS.enemyBullet)` `fillCircle(5,5,5)` |
  | `Powerup` | 20×20 | `fillStyle(COLORS.powerup)` `fillCircle(10,10,10)`; `fillStyle(0xffffff)` `fillTriangle(10,3, 16,10, 10,17)` + `fillTriangle(10,3, 4,10, 10,17)` (흰 다이아몬드) |
  | `Starfield` | 480×800 | 배경 투명; 별 120개: `fillStyle(0xffffff, alpha)` `fillRect(x, y, s, s)`, x∈[0,480), y∈[0,800), s∈{1,2}, alpha∈[0.3,1] — `Phaser.Math.Between` / `FloatBetween` 사용 |
  - 생성 후 `this.scene.start(SceneKeys.Title)`.
- **임시 `TitleScene.create()`**: 화면 중앙에 `GAME_TITLE` (40px bold, `COLORS.accent`, 480px 폭에 한 줄로 들어가도록), 아래 `'준비 중…'` 텍스트. 폰트는 `FONT_FAMILY`. (T03 에서 Enter 시작, T05 에서 완성)

### I04. 공유 모듈 연결 확인 테스트

- Related Files:
  - `app/test/sharedAlias.test.ts` :: — `@shared/scoring` 별칭 동작 확인; new

#### Details
- `import { calculateScore } from '@shared/scoring';` → `expect(calculateScore(1, 1000)).toBe(11)`.
- 목적: 별칭이 Vitest/tsc 양쪽에서 해석되는지 이 시점에 고정(이후 Task 가 의존).

### I05. 로컬 통합 실행 확인

- Related Files:
  - `package.json` (root) :: `scripts.dev:swa` — read-only (P01-T01 에서 작성됨, 변경 불필요)
  - `README.md` :: `## 로컬 실행` — 필요 시 보완; modify

#### Details
- SWA CLI 인증 에뮬레이터 흐름: `http://localhost:4280` → `staticwebapp.config.json` 의 `/*` 인증 요구로 401 → `responseOverrides` 에 따라 `/.auth/login/aad` 로 302 → 에뮬레이터 폼에서 `User ID`, `Username`, Claims(`[{"typ":"name","val":"테스터"},{"typ":"oid","val":"oid-1"}]`) 입력 → 로그인 후 게임 표시. README 에 이 Claims 예시를 그대로 기록.

## Execution Notes (2026-11-25)
- 설정 파일명 오류 수정: SWA 가 읽는 이름은 `staticwebapp.config.json`(단수). 기존 `staticwebapps.config.json` 은 로드되지 않아 인증 규칙이 적용되지 않았음 → `git mv` 로 수정, 문서 참조 일괄 교체.
- 5173 포트를 다른 로컬 프로젝트(KPC_ESG Vite)가 점유 → Vite 포트를 5180 으로 변경(`strictPort` 유지).
- SWA(클라우드·CLI 모두)는 API 로 넘기는 `x-ms-client-principal` 에서 claims 를 제거함(CLI `function.handler.js` 주석, MicrosoftDocs issue 86803). → API 는 `userId`/`userDetails` 대체값으로 동작. 표시 이름 정책은 사용자 결정 필요(D04 재검토).

## Acceptance Criteria
- [ ] `npm --prefix app install` 후 `phaser` 가 3.x 로 설치됨
- [ ] `npm --prefix app run build` 성공(`tsc --noEmit` 포함)
- [ ] `npm --prefix app test` 의 별칭 테스트 통과
- [ ] `npm run dev` 후 `http://localhost:4280` 접속 → 에뮬레이터 로그인 폼 → 로그인 후 검은 배경 위 `SKY ADVENTURE` 타이틀이 보임
- [ ] 브라우저 콘솔에 텍스처 관련 오류 없음

## Validation
- `npm --prefix app install && npm ls phaser --prefix app` — `phaser@3.x`
- `npm --prefix app test` — sharedAlias PASS
- `npm --prefix app run build` — 성공(Phaser 청크 경고 없음)
- `npm test` (루트) — api + app 테스트 모두 PASS
- `npm run dev` (Node 22) → 브라우저 `http://localhost:4280` 수동 확인 → Ctrl+C 로 종료

## Commit Message
```text
feat(app): scaffold Phaser client with generated textures and shared alias

Plan: 2026-11-24-vertical-shooter-ranking
Phase: P02-game-client
Task: T01-client-scaffold

- add Vite + Phaser 3 + TypeScript app with 480x800 FIT scaling
- generate player, enemy, bullet, powerup and starfield textures in BootScene
- alias @shared to api/src/domain so scoring is single-sourced
- fix SWA config file name to staticwebapp.config.json so auth routes apply
- move Vite dev port to 5180 to avoid clashing with other local Vite apps
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 06c50de
