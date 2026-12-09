# Task: T03 Lv25~27 날개 합체 브레스, Lv28~32 피해만 상승

## Status: done

## Goal
Lv25부터 Lv21 용 문양 캡슐 5줄과 좌우 보라 날개 2개를 한 번에 쏜다. 시안은 `design-assets/mockup-lv22-skill/combo-A4.png`다.
- 날개 뿌리는 바깥 캡슐에 붙고, 캡슐 아래 끝에서 25% 위에 있다. 날개 몸통은 바깥·아래로 퍼진다.
- Lv25·26·27은 레벨마다 발사 간격이 줄고 피해가 오른다.
- Lv28~32는 Lv27 무기 그대로 피해만 오른다.

사용자 요청: "25~27에 방금 새로 만든 날개 붙는 스킬로 증강. 레벨 당 증강은 발사 속도와 데미지 향상으로. 28~32는 일단 27에서 데미지 증가로만 구현."

## Decision Summary
- [결정 D05](../../../decisions/2026-12-09-late-levels.md). T01이 끝난 상태에서 시작한다.
  - `weapon.ts`에 `buildLateSpec`이 있고, `LATE_BASE_LEVEL`·`LATE_DAMAGE_STEP`(finale-caps 임시 규칙)이 남아 있다. 이번에 지운다.
  - T02와는 독립이다.
- 날개는 `ShotSpec`에 `look: 'wingL' | 'wingR'`과 새 필드 `offsetY`를 준 탄 2발이다.
  - 캡슐과 같은 속도로 위로 날아가 한 덩어리로 보인다.
  - 판정은 날개마다 따로 있다. 피해는 캡슐 한 줄과 같다(`spec.damage`).
  - 관통도 같다(같은 적은 탄마다 한 번).
  - 방어형은 한 사격을 한 번만 센다(`volleyId` 공유, 기존 규칙).
- 날개 크기·위치는 시안 스크립트(combo-A4)의 비율에서 기준 단위로 환산했다.

  | 항목 | 값 | 비고 |
  | --- | --- | --- |
  | 날개 텍스처 | 106×126 px | 기준 53×63, 월드 74×88 |
  | 날개 중심 오프셋 x | ±70 | 월드 ±98 |
  | 날개 중심 오프셋 y | +26(아래) | 월드 +36 |
  | 판정 | 76×90 텍스처 px, 텍스처 가운데 | 월드 약 53×63 |

  - 캡슐 5줄은 기준 폭 110, 월드 154다. 합체 전체 폭은 기준 약 193, 월드 약 270이다(시안 282×118).
- 발사 간격·피해:

  | 레벨 | 간격(ms) | 한 발 피해 | 비고 |
  | --- | --- | --- | --- |
  | 25 | 110 | 6.0 | |
  | 26 | 102 | 6.5 | |
  | 27 | 95 | 7.0 | |
  | 28~32 | 95 | 7.4, 7.8, 8.2, 8.6, 9.0 | `+0.4`/레벨 |

  - 연사 가속(×0.6)은 이 간격에도 그대로 걸린다.

## Implementation

### I01. 날개 스프라이트 생성
- Related Files:
  - `app/scripts/prepare-sprites.py` :: `violet_wing`(new), `main`; modify
  - `app/public/assets/sprites/breath-wing-l.png`, `breath-wing-r.png`: new(생성물)

#### Details
- `capsule` 함수(sheet-breath T03) 아래에 추가한다. `ImageStat`은 이미 import되어 있다.
  ```python
  def violet_wing(spiral_path, breath_path, height):
      """Left wing of the Lv25+ combined breath (mockup combo-A4): the left half of the opposed spiral art, recolored to
      the dragon breath so the two read as one piece.

      Hue = median hue of the dragon-breath-level-08 capsules (alpha > 120, ~201/255), saturation x0.95, value x1.35.
      """
      sp = Image.open(spiral_path).convert('RGBA')
      half = sp.crop((0, 0, sp.width // 2, sp.height))
      wing = half.crop(half.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox())
      br = Image.open(breath_path).convert('RGBA')
      mask = br.getchannel('A').point(lambda a: 255 if a > 120 else 0)
      hue = round(ImageStat.Stat(br.convert('RGB').convert('HSV').getchannel('H'), mask).median[0])
      _, s, v = wing.convert('RGB').convert('HSV').split()
      h = Image.new('L', wing.size, hue)
      s = s.point(lambda x: min(255, round(x * 0.95)))
      v = v.point(lambda x: min(255, round(x * 1.35)))
      out = Image.merge('HSV', (h, s, v)).convert('RGB').convert('RGBA')
      out.putalpha(wing.getchannel('A'))
      return out.resize((round(out.width * height / out.height), height), Image.LANCZOS)
  ```
- `main()`에서 Lv17~21 캡슐 루프(sheet-breath T03) 바로 다음에 추가한다.
  ```python
  # Lv25+: violet wings beside the Lv21 capsules (mockup design-assets/mockup-lv22-skill/combo-A4.png), 53x63 units
  wing = violet_wing(SRC / 'dragon-violet-scale-spiral-skill-opposed-45-flipped-vertical.png', SRC / 'dragon-breath-level-08.png', 63 * DENSITY)
  save('breath-wing-l.png', wing)
  save('breath-wing-r.png', wing.transpose(Image.FLIP_LEFT_RIGHT))
  ```
- 실행: `python3 -I app/scripts/prepare-sprites.py`
  - `git status`에는 새 2개 파일만 추가로 떠야 한다. 기존 스프라이트가 바뀌어 보이면 원인을 확인하고 되돌린다.
  - 원본 크기: 스파이럴 1774×887, 왼쪽 절반 trim 508×601 → 높이 126에 맞추면 106×126

### I02. 텍스처 키와 로드
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys`; modify
  - `app/src/scenes/BootScene.ts` :: `preload`; modify

#### Details
- keys.ts: `DragonBreath21: 'bullet-dragon-21',` 다음에 추가한다.
  ```ts
  WingL: 'bullet-wing-l',
  WingR: 'bullet-wing-r',
  ```
- BootScene `preload`: DragonBreath21 로드 줄 다음에 추가한다.
  ```ts
  // Lv25+: violet wings fired with the Lv21 capsules (design-assets/mockup-lv22-skill/combo-A4.png)
  this.load.image(TextureKeys.WingL, `${base}breath-wing-l.png`);
  this.load.image(TextureKeys.WingR, `${base}breath-wing-r.png`);
  ```

### I03. 무기 규칙
- Related Files:
  - `app/src/logic/weapon.ts` :: `BulletLook`, `ShotSpec.offsetY`(new), `LATE_BASE_LEVEL`·`LATE_DAMAGE_STEP`(삭제), `WING_LEVEL`·`WING_OFFSET_PX`·`WING_STAGE`·`LATE_DAMAGE_PER_LEVEL`(new), `buildLateSpec`; modify

#### Details
- `BulletLook` 끝에 `| 'wingL' | 'wingR'`를 추가한다.
- `ShotSpec`에 필드를 추가한다.
  ```ts
  /** px below the main shots' spawn point (Lv25+ wings hang lower); x PLAYER_ART_SCALE in the world */
  offsetY?: number;
  ```
- `LATE_BASE_LEVEL`·`LATE_DAMAGE_STEP` 상수와 그 주석 블록을 지우고, 그 자리에 추가한다.
  ```ts
  /** Lv25+: the Lv21 capsules and two violet wings fired together as one piece */
  export const WING_LEVEL = 25;
  /** wing centers from the volley center: outside the 5 capsules, root 25% above their bottom (mockup combo-A4) */
  export const WING_OFFSET_PX = { x: 70, y: 26 } as const;
  /** Lv25-27: each level fires faster and hits harder (Lv24: 119ms, 5.5) */
  const WING_STAGE: Record<number, { intervalMs: number; damage: number }> = {
    25: { intervalMs: 110, damage: 6.0 },
    26: { intervalMs: 102, damage: 6.5 },
    27: { intervalMs: 95, damage: 7.0 },
  };
  const WING_TOP_LEVEL = 27;
  /** Lv28-32 (until more is designed): the Lv27 weapon, damage +0.4 per level (Lv32 = 9.0) */
  export const LATE_DAMAGE_PER_LEVEL = 0.4;
  ```
- `buildLateSpec` 전체를 바꾼다.
  ```ts
  /**
   * Lv22-24 keep the Lv21 weapon (the ult evolution grows instead). Lv25+: Lv21 capsules + two wings appended last
   * (main lines first: fireWeapon's muzzle flash counts the shots without a look of their own).
   */
  function buildLateSpec(lv: number): WeaponSpec {
    const base = buildSpec(21);
    if (lv < WING_LEVEL) return base;
    const stage = WING_STAGE[Math.min(lv, WING_TOP_LEVEL)];
    const damage = lv <= WING_TOP_LEVEL ? stage.damage : Math.round((stage.damage + LATE_DAMAGE_PER_LEVEL * (lv - WING_TOP_LEVEL)) * 10) / 10;
    return {
      ...base,
      intervalMs: stage.intervalMs,
      damage,
      shots: [
        ...base.shots,
        { offsetX: -WING_OFFSET_PX.x, offsetY: WING_OFFSET_PX.y, look: 'wingL' },
        { offsetX: WING_OFFSET_PX.x, offsetY: WING_OFFSET_PX.y, look: 'wingR' },
      ],
    };
  }
  ```
  - `base.shots` 항목은 `look`이 없다(`lines()` 결과). 이 순서가 깨지면 발사 빛 폭이 틀어진다.
- 마지막 확인: `grep -rn "LATE_BASE_LEVEL\|LATE_DAMAGE_STEP" app/src app/test app/e2e` → 0건(테스트는 I05에서 고친다)

### I04. 발사: 날개 위치·깊이·판정, 발사 빛
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `BULLET_TEXTURES`, `BULLET_BODIES`, `fireWeapon`; modify

#### Details
- `BULLET_TEXTURES`에 추가한다. 빠지면 `Record<BulletLook, string>`이라 tsc가 실패한다.
  ```ts
  wingL: TextureKeys.WingL,
  wingR: TextureKeys.WingR,
  ```
- `BULLET_BODIES`
  - 타입: `Partial<Record<BulletLook, { w: number; h: number }>>` → `Partial<Record<BulletLook, { w: number; h: number; center?: boolean }>>`
  - 항목 추가:
    ```ts
    // wings: most of the wing counts (centered), not just the front like the breath lines
    wingL: { w: 76, h: 90, center: true },
    wingR: { w: 76, h: 90, center: true },
    ```
- `fireWeapon`
  - 발사 빛 계산을 바꾼다. sheet-breath T02가 바꾼 형태를 기준으로 한다.
    - 지금:
      ```ts
      const n = spec.shots.length;
      const spacing = n > 1 ? (spec.shots[n - 1].offsetX - spec.shots[0].offsetX) / (n - 1) : CRESCENT_SPACING_PX;
      ```
    - 변경: 날개 등 자기 look이 있는 탄은 빼고 센다. 메인 줄이 앞에 있으므로 할당 없이 센다.
      ```ts
      let n = 0; // main lines only (Lv25+ wings carry their own look and come last)
      for (const s of spec.shots) if (!s.look) n += 1;
      const spacing = n > 1 ? (spec.shots[n - 1].offsetX - spec.shots[0].offsetX) / (n - 1) : CRESCENT_SPACING_PX;
      ```
    - 발사 빛은 `isCrescentLook(spec.look)`일 때만 쓰인다. Lv4~8 잎(자기 look 있음)은 이 계산에 들어오지 않는다.
  - `bullet.enableBody(...)`의 y를 바꾼다.
    - 지금: `this.player.y - 18 * PLAYER_ART_SCALE`
    - 변경: `this.player.y + ((shot.offsetY ?? 0) - 18) * PLAYER_ART_SCALE`
  - 깊이: 날개는 캡슐 뒤에 둔다.
    - 지금: `bullet.setDepth(look !== 'leaf' ? 0.2 : Math.abs(shot.offsetX) > LEAF_OFFSETS_PX[0] ? 0 : 0.1);`
    - 변경:
      ```ts
      const wing = look === 'wingL' || look === 'wingR';
      bullet.setDepth(wing ? 0 : look !== 'leaf' ? 0.2 : Math.abs(shot.offsetX) > LEAF_OFFSETS_PX[0] ? 0 : 0.1);
      ```
    - 주석 `// overlap like the design sheet: ...` 끝에 `; Lv25+ wings behind the capsules`를 덧붙인다.
  - 판정 오프셋:
    - 지금: `body.setOffset((bullet.width - hb.w) / 2, 2 * RENDER_SCALE);`
    - 변경: `body.setOffset((bullet.width - hb.w) / 2, hb.center ? (bullet.height - hb.h) / 2 : 2 * RENDER_SCALE);`
  - 색(`shotColor`)은 그대로 둔다. 날개는 `spec.look`(`dragon21`)의 보라색으로 스파크가 난다.

### I05. 단위 테스트
- Related Files:
  - `app/test/logic/weapon.test.ts`; modify

#### Details
- import에서 `LATE_DAMAGE_STEP`(있다면)을 빼고 `LATE_DAMAGE_PER_LEVEL, WING_LEVEL, WING_OFFSET_PX`를 추가한다.
- T01에서 이름을 바꾼 `it('Lv25-32 keep the Lv24 weapon with +4% damage per level (provisional)', ...)`을 지운다. 그 자리에 추가한다.
  ```ts
  describe('Lv25+ wing breath', () => {
    const wings = [
      { offsetX: -70, offsetY: 26, look: 'wingL' },
      { offsetX: 70, offsetY: 26, look: 'wingR' },
    ];

    it('Lv25-27: Lv21 capsules + two wings, faster and stronger every level', () => {
      expect(WING_LEVEL).toBe(25);
      expect(WING_OFFSET_PX).toEqual({ x: 70, y: 26 });
      const base = getWeaponSpec(21);
      for (const [lv, interval, damage] of [[25, 110, 6.0], [26, 102, 6.5], [27, 95, 7.0]] as const) {
        const s = getWeaponSpec(lv);
        expect(s.intervalMs).toBe(interval);
        expect(s.damage).toBe(damage);
        expect(s.look).toBe('dragon21');
        expect(s.pierce).toBe(true);
        expect(s.speed).toBe(base.speed);
        expect(s.shots.slice(0, 5)).toEqual(base.shots); // main lines first (muzzle flash relies on it)
        expect(s.shots.slice(5)).toEqual(wings);
      }
    });

    it('Lv28-32: the Lv27 weapon, damage +0.4 per level', () => {
      expect(LATE_DAMAGE_PER_LEVEL).toBe(0.4);
      const top = getWeaponSpec(27);
      [7.4, 7.8, 8.2, 8.6, 9.0].forEach((damage, i) => {
        const s = getWeaponSpec(28 + i);
        expect(s.damage).toBe(damage);
        expect(s.intervalMs).toBe(top.intervalMs);
        expect(s.shots).toEqual(top.shots);
      });
    });

    it('Lv24 has no wings', () => {
      expect(getWeaponSpec(24).shots.some((s) => s.look === 'wingL' || s.look === 'wingR')).toBe(false);
    });
  });
  ```
- 기존 `'never loses firepower'`(줄 수 × 피해)와 간격 비증가 루프는 Lv32까지 그대로 통과해야 한다.
  - Lv24 27.5 → Lv25 42 → … → Lv32 63
- `fireIntervalMs(25, true)`는 `Math.round(110 * 0.6)` = 66이다. 필요하면 `nextPowerLevel / fireIntervalMs` describe에 한 줄 추가한다.

### I06. e2e
- Related Files:
  - `app/e2e/weapon-powerups.mjs`; modify

#### Details
- 레벨 루프(`for (const lv of [1, 4, 6, 9, 14, 17, 21])`) 블록이 끝난 바로 뒤에 추가한다.
  ```js
  // Lv25: Lv21 capsules + two violet wings fired together (wings outside, a bit lower; each has its own hitbox)
  await t.game((s) => { s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); s.run.rapidFireUntilMs = 0; s.run.powerLevel = 25; s.run.nextFireAtMs = 0; return 1; });
  await t.sleep(60);
  const w25 = await t.game((s) => {
    const bs = s.playerBullets.getChildren().filter((b) => b.active);
    const wl = bs.find((b) => b.texture.key === 'bullet-wing-l');
    if (!wl) return { none: true, keys: [...new Set(bs.map((b) => b.texture.key))] };
    const v = wl.getData('shot').volleyId;
    const same = bs.filter((b) => b.getData('shot').volleyId === v);
    const caps = same.filter((b) => b.texture.key === 'bullet-dragon-21');
    const wr = same.find((b) => b.texture.key === 'bullet-wing-r');
    const cx = caps.reduce((a, b) => a + b.x, 0) / caps.length;
    const src = s.textures.get('bullet-wing-l').getSourceImage();
    return {
      n: same.length, caps: caps.length, dxl: Math.round(wl.x - cx), dxr: Math.round(wr.x - cx), dy: Math.round(wl.y - caps[0].y),
      bw: Math.round(wl.body.width), bh: Math.round(wl.body.height), tex: [src.width, src.height], vy: Math.round(wl.body.velocity.y), depth: wl.depth,
    };
  });
  await t.sleep(120);
  await t.page.screenshot({ path: `${OUT}/weapon-powerups-lv25.png` });
  t.check('Lv25: 5 capsules + 2 wings in one volley (±98px, 36px lower, behind)', w25.n === 7 && w25.caps === 5 && w25.dxl === -98 && w25.dxr === 98 && w25.dy === 36 && w25.vy === -600 && w25.depth === 0, w25);
  t.check('Lv25 wings: 106x126 texture, own ~53x63 hitbox', w25.tex?.[0] === 106 && w25.tex?.[1] === 126 && Math.abs(w25.bw - 53) <= 2 && Math.abs(w25.bh - 63) <= 2, w25);
  ```
  - 기대값:
    - dx = 70 × 1.4 = 98
    - dy = 26 × 1.4 = 36.4 → 36
    - 판정 = 76 × 0.7 = 53.2, 90 × 0.7 = 63 (`PLAYER_SPRITE_SCALE` 0.7)
- 1행 주석 `Weapon levels ...`에 `/25(wings)`를 덧붙인다.
- combat check 10(Lv32 FPS)은 날개까지 쏘는 상태에서 돈다. 수정하지 않는다. FPS가 떨어지면 원인을 Progress에 적는다.

### I07. README
- Related Files:
  - `README.md` :: `- **무기**`, 설정 파일 표의 `무기 20단계·발사 간격`; modify

#### Details
- 무기 줄:
  - finale-caps T01이 넣은 `. Lv25~32는 고른 진화의 Lv24 무기에 피해 레벨당 +4%(임시, 만렙 32)`를 바꾼다.
  - 변경: `. Lv25~27은 Lv21 캡슐 5줄 양옆에 보라 날개 2개가 붙어 한 덩어리로 나갑니다(날개도 판정·피해 같음, 간격 110·102·95ms, 피해 6.0·6.5·7.0). Lv28~32는 Lv27 무기에 피해만 +0.4씩(만렙 32, 9.0)`
- 표: `| 무기 20단계·발사 간격 |` → `| 무기 32단계·발사 간격 |`

## Acceptance Criteria
- [ ] Lv25에서 캡슐 5줄과 좌우 날개가 한 덩어리로 위로 날아간다. 날개는 캡슐 뒤에 있고, 시안 combo-A4와 비슷하게 보인다(육안).
- [ ] 날개에 맞은 적도 피해를 입는다(날개마다 판정).
- [ ] Lv25·26·27에서 발사 간격이 110·102·95ms, 피해가 6.0·6.5·7.0이다.
- [ ] Lv28~32는 Lv27과 모양·간격이 같고 피해만 7.4~9.0이다.
- [ ] Lv32 + 최종 보스 + 대시 상황에서 FPS ≥ 55다(combat check 10).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) 전체 e2e `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1`(백그라운드) — `all suites passed`, 모든 FPS ≥ 55
  - 알려진 간헐 실패는 그 스위트만 다시 돌린다(T01 Validation 목록과 같다).
- 육안 확인: `app/e2e/out/weapon-powerups-lv25.png`
  - 날개가 캡슐에 붙어 보이는지
  - 색이 어울리는지
  - 날개가 기체를 가리지 않는지
- 텍스처 크기:
  ```bash
  python3 -I -c "from PIL import Image;[print(n, Image.open(f'app/public/assets/sprites/breath-wing-{n}.png').size) for n in 'lr']"
  ```
  - 기대값: (106, 126) 두 줄

## Commit Message
```text
feat(weapon): Lv25-27 wing breath, Lv28-32 damage steps

Plan: 2026-12-09-late-levels
Phase: P01-late-levels
Task: T03-wing-breath

- Lv25+: Lv21 dragon capsules + two recolored violet wings fired as one piece, wings with their own hitbox and damage
- Lv25/26/27 fire faster (110/102/95ms) and hit harder (6.0/6.5/7.0); Lv28-32 +0.4 damage per level
- replaces the provisional Lv25-32 +4% rule
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
- 메모: 생성된 날개 텍스처는 107×126이다(trim 기준 차이로 예상 106보다 1px 넓음). e2e 기대값을 107로 맞췄다. 판정 76×90은 가운데 정렬이라 영향 없음.
- 육안: 연속 사격 시 위아래 날개가 겹쳐 보이고, 쏘는 순간 날개 끝이 기체 옆에 걸친다. 사용자 플레이 후 판단.
