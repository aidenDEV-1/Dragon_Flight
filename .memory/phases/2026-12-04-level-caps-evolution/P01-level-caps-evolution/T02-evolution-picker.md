# Task: T02 만렙 24 · Lv22 진화 카드(마우스) · 진화별 무기 스펙 · 광선 탄

## Status: done

## Goal
무기 만렙을 21에서 **24**로 올린다. Lv21에서 Lv22가 되는 P를 먹는 순간 게임이 멈추고 진화 카드 3장이 뜬다.
- 진화 종류: 펫 추가 / 무기 증강 / 궁극기 증강
- **마우스 클릭**으로 하나를 고르면 바로 재개된다.
- Lv22~24의 무기 스펙은 고른 진화를 따른다. 무기 증강은 이 Task에서 광선 탄 2줄까지 완성한다.
- 펫 두 번째 마리는 T03, 궁극기 효과는 T04가 맡는다. 이 Task는 그 둘이 읽을 스펙 값(`pet2Shots`)과 진화 상태(`run.evolution`)만 만든다.

## Decision Summary
- **D02 공통:** Lv22~24 기본은 Lv21과 같다(부채꼴 `crescentInferno` 5줄, 피해 5.5, 간격 140ms, 펫 5발).
- **D02 펫 진화:** `pet2Shots` = 3 / 4 / 5.
- **D02 무기 진화:** `beam8` / `beam11` / `beam14` 광선 탄 2줄(offsetX ±8)이다.
  - 관통, 탄속 900px/s
  - 탄당 피해 16.5 / 19.25 / 22
- **D02 궁극기 진화:** 무기는 Lv21과 같다(효과는 T04).
- **선택 규칙:** 고르면 그 판 동안 고정이다(`run.evolution`). 카드가 떠 있는 동안 물리·게임 시간이 멈추고, R·Space를 무시한다(보스 등장 연출과 같은 방식).
- **D05:** e2e `lib.start()`는 `s.run.evolution = 'pet'`으로 미리 정해 둔다. 무작위 드롭으로 Lv22가 되어도 카드가 뜨지 않게 하기 위해서다. 카드 체크는 `evolution = null`로 되돌려 검증한다.

## Implementation

### I01. 무기 규칙
- Related Files:
  - `app/src/logic/weapon.ts` :: `BulletLook`, `Evolution`(신규), `WeaponSpec`, `MAX_POWER_LEVEL`, `EVOLUTION_LEVEL`(신규), `buildSpec`, `getWeaponSpec`, `fireIntervalMs`; modify
#### Details
- 타입과 상수:
  ```ts
  export type BulletLook = 'bolt4' | 'bolt5' | 'bolt6' | 'bolt7' | 'crescent' | 'crescentAmber' | 'crescentOrange' | 'crescentEmber' | 'crescentBlaze' | 'crescentInferno' | 'beam8' | 'beam11' | 'beam14';

  /** Lv22-24 branch, chosen once per run when the weapon first reaches EVOLUTION_LEVEL. */
  export type Evolution = 'pet' | 'beam' | 'ult';

  export const MAX_POWER_LEVEL = 24;
  export const EVOLUTION_LEVEL = 22;
  export const BEAM_SPEED = 900; // px/s
  ```
- `WeaponSpec`에 필드를 추가한다.
  ```ts
  /** bullet speed px/s (PLAYER_BULLET_SPEED unless the beam evolution) */
  speed: number;
  /** second pet's shots per volley (pet evolution only, 0 otherwise) */
  pet2Shots: number;
  ```
- `buildSpec(lv)`는 Lv1~21 전용으로 그대로 두되, 반환 객체마다 `speed: PLAYER_BULLET_SPEED, pet2Shots: 0`을 포함시킨다. `base` 객체에 넣으면 대부분 분기에 자동으로 들어간다. Lv17+ 분기는 `base`를 쓰지 않으므로 직접 추가한다.
- 신규 함수(`buildSpec` 아래):
  ```ts
  const BEAMS: Record<number, { look: BulletLook; damage: number }> = {
    22: { look: 'beam8', damage: 16.5 },
    23: { look: 'beam11', damage: 19.25 },
    24: { look: 'beam14', damage: 22 },
  };

  /** Lv22-24: Lv21 weapon, modified by the chosen evolution (null is treated like 'ult': plain Lv21 weapon). */
  function buildEvolvedSpec(lv: number, evolution: Evolution | null): WeaponSpec {
    const base = buildSpec(21);
    if (evolution === 'pet') return { ...base, pet2Shots: lv - 19 }; // 3, 4, 5
    if (evolution === 'beam') {
      return { ...base, shots: [{ offsetX: -8 }, { offsetX: 8 }], ...BEAMS[lv], pierce: true, speed: BEAM_SPEED };
    }
    return base;
  }
  ```
- `getWeaponSpec` 시그니처를 `getWeaponSpec(level: number, evolution: Evolution | null = null): WeaponSpec`로 바꾼다.
  - 캐시 키는 `lv <= 21 ? String(lv) : \`${lv}:${evolution ?? 'none'}\``이다. 기존 `Map<number, ...>`를 `Map<string, ...>`로 바꾼다.
  - `lv <= 21 ? buildSpec(lv) : buildEvolvedSpec(lv, evolution)`
- `buildSpec`의 `intervalMs` 공식은 Lv22 이상에서 140 미만이 되지만, `buildEvolvedSpec`이 `buildSpec(21)`을 쓰므로 140으로 고정된다.
- `fireIntervalMs(level, rapid)`는 진화와 무관하게 간격이 같으므로 시그니처를 유지한다(내부 `getWeaponSpec(level)`).
- `clampLevel`은 `MAX_POWER_LEVEL`(24)을 따르므로 수정할 필요가 없다.

### I02. 광선 텍스처
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys`; modify — `Beam8: 'bullet-beam-8'`, `Beam11: 'bullet-beam-11'`, `Beam14: 'bullet-beam-14'`
  - `app/src/config/constants.ts` :: `COLORS`; modify — `beam: 0x40c4ff,`
  - `app/src/scenes/BootScene.ts` :: `beamTexture`(신규), `TEXTURES`; modify
#### Details
- ```ts
  /** Rectangular light beam (beam evolution): soft outer glow, bright inner band, white core. */
  function beamTexture(key: string, w: number): TextureSpec {
    const h = 40;
    const band = Math.max(2, Math.round(w / 2));
    return {
      key,
      width: w,
      height: h,
      draw: (g) => {
        g.fillStyle(COLORS.beam, 0.35);
        g.fillRect(0, 0, w, h);
        g.fillStyle(0x80d8ff, 1);
        g.fillRect((w - band) / 2, 0, band, h);
        g.fillStyle(0xffffff, 1);
        g.fillRect(w / 2 - 1, 0, 2, h);
      },
    };
  }
  ```
  - `TEXTURES`의 `boltTexture(...)` 줄들 근처에 `beamTexture(TextureKeys.Beam8, 8)`, `beamTexture(TextureKeys.Beam11, 11)`, `beamTexture(TextureKeys.Beam14, 14)`를 추가한다.

### I03. GameScene — 스펙 호출·광선 발사
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `BULLET_TEXTURES`, `SPARK_COLORS`, `fireWeapon`, `updatePet`; modify
  - `app/src/logic/runState.ts` :: `RunState.evolution`, `createRunState`; modify
  - `app/src/ui/Hud.ts` :: `update`; read-only (`MAX_POWER_LEVEL` 사용. 24로 바뀌면 `Lv MAX`가 24에서 표시된다)
#### Details
- `runState.ts`: `/** Lv22-24 branch chosen this run (null until the picker) */ evolution: Evolution | null;`를 추가하고, `createRunState()`에 `evolution: null,`을 넣는다. `import type { Evolution } from './weapon';`
- `BULLET_TEXTURES`에 `beam8: TextureKeys.Beam8, beam11: TextureKeys.Beam11, beam14: TextureKeys.Beam14,`를 추가한다.
- `SPARK_COLORS`에 `COLORS.beam`을 추가한다(배열 앞쪽, `COLORS.pet` 다음).
- `fireWeapon()`:
  - `const spec = getWeaponSpec(this.run.powerLevel);` → `getWeaponSpec(this.run.powerLevel, this.run.evolution)`
  - 색 계산: `const color = isCrescentLook(spec.look) ? CRESCENT_STYLES[spec.look].color : spec.look.startsWith('beam') ? COLORS.beam : COLORS.playerBullet;`
  - 속도: `bullet.setVelocity(0, -PLAYER_BULLET_SPEED);` → `bullet.setVelocity(0, -spec.speed);`
  - 광선은 크레센트가 아니므로 body는 기존 `setBodySize(width, height, true)` 분기를 탄다(전체 사각형 판정). 섬광(muzzle flash)도 크레센트 전용이라 광선에는 없다.
- `updatePet(dt)`: `getWeaponSpec(this.run.powerLevel)` → `getWeaponSpec(this.run.powerLevel, this.run.evolution)`. 그 밖의 펫 로직은 T03에서 바꾼다.
- `grep -n "getWeaponSpec(" app/src/scenes/GameScene.ts`로 다른 호출처를 확인하고, 모두 진화를 넘긴다.

### I04. 진화 카드 UI
- Related Files:
  - `app/src/scenes/GameScene.ts` :: 필드 `evolutionPicking`, `evoLayer`, `create`, `update`, `onPlayerGetPowerup`, `openEvolutionPicker`(신규), `chooseEvolution`(신규), `useUltimate`, `useDash`, `endRun`; modify
  - `app/src/logic/evolution.ts` :: `EVOLUTION_CARDS`; new (순수 데이터, Phaser import 금지)
#### Details
- `evolution.ts`(T04에서 함수를 더 추가할 파일):
  ```ts
  // Pure rules: must not import phaser.
  import type { Evolution } from './weapon';

  export const EVOLUTION_CARDS: ReadonlyArray<{ id: Evolution; title: string; desc: string; color: number }> = [
    { id: 'pet', title: '펫 추가', desc: '반대편에 펫이 하나 더 생겨\n함께 사격 (3→4→5발)', color: 0x80deea },
    { id: 'beam', title: '무기 증강', desc: '광선 탄 2줄로 바뀌고\n레벨마다 굵어짐', color: 0x40c4ff },
    { id: 'ult', title: '궁극기 증강', desc: '궁극기 +1, 충전 가속,\n적 탄까지 제거', color: 0xb388ff },
  ];
  ```
- 필드:
  ```ts
  /** true while the Lv22 evolution cards are shown (world frozen like the boss intro) */
  private evolutionPicking!: boolean;
  private evoLayer!: Phaser.GameObjects.Container;
  ```
- `create()`: 보스 연출 레이어 생성 다음, `this.hud = new Hud(this);` 앞에 추가한다.
  ```ts
  this.evolutionPicking = false;
  const evoItems: Phaser.GameObjects.GameObject[] = [
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6).setOrigin(0, 0).setInteractive(), // swallow clicks behind the cards
    this.add.text(GAME_WIDTH / 2, 230, '진화 선택', { fontFamily: FONT_FAMILY, fontSize: '32px', color: COLORS.accent, fontStyle: 'bold' }).setOrigin(0.5),
    this.add.text(GAME_WIDTH / 2, 268, '클릭해서 하나를 고르세요', { fontFamily: FONT_FAMILY, fontSize: '15px', color: COLORS.muted }).setOrigin(0.5),
  ];
  EVOLUTION_CARDS.forEach((card, i) => {
    const x = 85 + i * 155; // 85 / 240 / 395, cards 140 wide
    const box = this.add.rectangle(x, 400, 140, 200, 0x1a2340, 0.95).setStrokeStyle(2, card.color, 0.8).setInteractive({ useHandCursor: true });
    box.on('pointerover', () => box.setStrokeStyle(4, card.color, 1));
    box.on('pointerout', () => box.setStrokeStyle(2, card.color, 0.8));
    box.on('pointerdown', () => this.chooseEvolution(card.id));
    const icon = card.id === 'pet' ? TextureKeys.Pet : card.id === 'beam' ? TextureKeys.Beam11 : TextureKeys.PowerupUlt;
    evoItems.push(
      box,
      this.add.image(x, 345, icon).setScale(card.id === 'pet' ? 2 : 1.5),
      this.add.text(x, 395, card.title, { fontFamily: FONT_FAMILY, fontSize: '18px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5),
      this.add.text(x, 445, card.desc, { fontFamily: FONT_FAMILY, fontSize: '12px', color: '#cfd8dc', align: 'center' }).setOrigin(0.5),
    );
  });
  this.evoLayer = this.add.container(0, 0, evoItems).setDepth(96).setVisible(false);
  ```
  - **입력 주의:** 컨테이너 안 GameObject의 `setInteractive`는 컨테이너가 보이지 않으면 입력을 받지 않는다. 컨테이너를 숨기면 클릭이 비활성이 된다. 실행자는 숨김 상태에서 클릭이 반응하지 않는지 e2e로 확인한다(아래 체크 2). 반응한다면 `chooseEvolution`의 `if (!this.evolutionPicking) return;` 가드가 막는다.
  - `TextureKeys.Pet` 텍스처 크기는 BootScene 정의를 따른다. 아이콘 배율은 육안으로 보고 조정해도 된다.
- `update()`: `if (this.run.isOver) return;` 바로 다음(보스 연출 체크보다 앞)에 `if (this.evolutionPicking) return; // world frozen while choosing`를 추가한다.
- `onPlayerGetPowerup`: `applyPowerup` 결과를 반영하는 부분을 다음 순서로 바꾼다.
  ```ts
  const result = applyPowerup(...); // 기존 그대로
  const needsChoice = result.powerLevel >= EVOLUTION_LEVEL && this.run.powerLevel < EVOLUTION_LEVEL && this.run.evolution === null;
  this.run.rapidFireUntilMs = result.rapidFireUntilMs;
  this.run.health = result.health;
  this.run.ultCharges = result.ultCharges;
  if (needsChoice) {
    this.openEvolutionPicker(); // Lv22 is applied when a card is chosen
    return;
  }
  this.run.powerLevel = result.powerLevel;
  this.hud.flash(result.message);
  ```
  - T01의 상한 가드는 이 앞에 그대로 둔다.
  - 카드가 떠 있는 동안 또 P를 먹을 수는 없다(물리 정지). 그래도 방어용으로 `onPlayerGetPowerup` 첫 줄에 `if (this.evolutionPicking) return;`을 넣는다.
- 신규 메서드:
  ```ts
  private openEvolutionPicker(): void {
    this.evolutionPicking = true;
    this.evoLayer.setVisible(true);
    this.physics.pause();
  }

  /** Card click: lock the branch for this run, apply Lv22 and resume. */
  private chooseEvolution(id: Evolution): void {
    if (!this.evolutionPicking) return;
    this.evolutionPicking = false;
    this.evoLayer.setVisible(false);
    this.run.evolution = id;
    this.run.powerLevel = EVOLUTION_LEVEL;
    this.physics.resume();
    this.hud.flash(EVOLUTION_CARDS.find((c) => c.id === id)!.title + '!');
  }
  ```
- `useUltimate`, `useDash`의 첫 가드에 `|| this.evolutionPicking`을 추가한다.
- `endRun()`: `this.bossIntroLayer.setVisible(false);` 다음에 `this.evolutionPicking = false; this.evoLayer.setVisible(false);`를 추가한다.
- import: `EVOLUTION_LEVEL`, `type Evolution`(`../logic/weapon`), `EVOLUTION_CARDS`(`../logic/evolution`)

### I05. 테스트 · e2e
- Related Files:
  - `app/test/logic/weapon.test.ts`; modify
    - 줄 수 배열(21개)은 `Array.from({ length: 21 }, ...)` 그대로 둔다. Lv1~21 검증이 바뀌지 않는다.
    - `MAX_POWER_LEVEL` 기반 루프(`for lv ≤ MAX_POWER_LEVEL`)는 24까지 돈다.
      - `never loses firepower`: 기본 인자(evolution null)에서 Lv22~24 = Lv21 스펙이라 `≥`가 성립한다.
      - `shortens the interval`: 22~24가 140이라 `≤`가 성립한다.
      - `spaces straight lines` 오프셋 합 0도 성립한다.
    - `clamps invalid levels`: `getWeaponSpec(99)` → `getWeaponSpec(24)`(기존 21에서 수정)
    - 추가 케이스:
      - `getWeaponSpec(23, 'beam')`: look `beam11`, shots 2(offset −8, 8), damage 19.25, pierce true, speed 900
      - `getWeaponSpec(22, 'pet').pet2Shots === 3`, `(24,'pet') === 5`, `(24,'beam').pet2Shots === 0`
      - `getWeaponSpec(24, 'ult')`의 look·damage가 `getWeaponSpec(21)`과 같다.
      - 진화별 캐시 분리: `getWeaponSpec(22,'beam') !== getWeaponSpec(22,'pet')`
      - 광선 총화력: `shots.length × damage`가 Lv21의 1.2배, 1.4배, 1.6배(`toBeCloseTo`)
    - `app/test/logic/powerups.test.ts`: `target(20)`의 `power` 결과가 21인 기존 케이스는 그대로다. 만렙 연사 가속 케이스가 `target(21)`을 쓰면 `target(24)`로 바꾼다(`grep -n "target(21" app/test/logic/powerups.test.ts`).
  - `app/e2e/lib.mjs` :: `start()`; modify — evaluate에 `s.run.evolution = 'pet';`를 추가한다. 주석: `// evolution preset so a random Lv22 pickup never opens the card picker mid-check`
  - `app/e2e/weapon-powerups.mjs`; modify
    1. 레벨 루프 `for (const lv of [1, 6, 9, 14, 21])`는 그대로 둔다.
    2. 픽업 루프 전에 `s.run.powerLevel = 21`로 맞추는 줄(27행 부근)을 `s.run.powerLevel = 24`로 바꾼다. `pickup power`가 `RAPID FIRE!`와 `Lv MAX ⚡`를 기대하므로 이제 만렙인 24여야 한다. 19행 부근(펫 체크용 21)은 그대로 둔다.
    3. `// FPS at Lv21` 앞(T01 상한 체크 다음)에 진화 체크를 추가한다.
       ```js
       // evolution picker: Lv21 + P opens three cards; clicking the middle one (beam) applies Lv22 and resumes
       await t.game((s) => {
         s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
         s.run.evolution = null; s.run.powerLevel = 21; s.player.setPosition(240, 700);
         const orig = Math.random; Math.random = () => 0.1; s.dropPowerup(240, 670); Math.random = orig;
         return 1;
       });
       await t.sleep(400);
       const pick0 = await t.game((s) => ({ picking: s.evolutionPicking, shown: s.evoLayer.visible, lv: s.run.powerLevel, paused: s.physics.world.isPaused, ms: s.run.elapsedMs }));
       await t.page.screenshot({ path: `${OUT}/evolution-cards.png` });
       await t.sleep(200);
       const frozen = await t.game((s) => s.run.elapsedMs);
       await t.page.mouse.click(240, 400); // middle card = beam
       await t.sleep(250);
       const pick1 = await t.game((s) => {
         const bs = s.playerBullets.getChildren().filter((b) => b.active && b.texture.key.startsWith('bullet-beam'));
         return { picking: s.evolutionPicking, shown: s.evoLayer.visible, lv: s.run.powerLevel, evo: s.run.evolution, beams: bs.length, vy: bs[0] ? Math.round(bs[0].body.velocity.y) : null };
       });
       t.check('Lv22 opens the evolution cards and freezes the game', pick0.picking && pick0.shown && pick0.lv === 21 && pick0.paused && frozen === pick0.ms, { pick0, frozen });
       t.check('clicking a card applies the evolution (beam: two fast beams)', !pick1.picking && !pick1.shown && pick1.lv === 22 && pick1.evo === 'beam' && pick1.beams >= 2 && pick1.vy === -900, pick1);
       await t.page.screenshot({ path: `${OUT}/evolution-beam.png` });
       await t.game((s) => { s.run.evolution = 'pet'; return 1; });
       ```
       - 뷰포트(480×800)와 게임 크기가 같고 `Scale.FIT`이라 클릭 좌표가 게임 좌표와 1:1이다.
    4. `const pet = await t.game(...)`의 `missiles` 집계 등 펫 관련 체크는 T03에서 바꾸므로 그대로 둔다.
  - `app/e2e/effects.mjs`: Lv21 외형 체크(`[21, 'bullet-crescent-inferno']`)는 그대로 통과해야 한다(Lv21 스펙 불변).

## Acceptance Criteria
- [ ] Lv21에서 P를 먹으면 게임이 멈추고 카드 3장이 뜨며, 마우스로 고르면 Lv22가 적용되고 재개된다.
- [ ] 무기 진화 Lv22~24는 광선 탄 2줄(8/11/14px, 900px/s, 관통)이고, 다른 진화는 Lv21 무기를 유지한다.
- [ ] HUD `Lv MAX`가 Lv24에서 표시되고, 만렙 이후 P는 연사 가속을 준다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs weapon-powerups effects combat` — PASS
- 스크린샷 `evolution-cards.png`, `evolution-beam.png` 육안 확인

## Commit Message
```text
feat(weapon): raise the max level to 24 and let players pick an evolution at Lv22

Plan: 2026-12-04-level-caps-evolution
Phase: P01-level-caps-evolution
Task: T02-evolution-picker

- reaching Lv22 freezes the game and shows three mouse-clickable cards (pet / beam / ultimate)
- beam evolution fires two piercing light beams (8/11/14px) at 900px/s; other branches keep the Lv21 weapon
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
