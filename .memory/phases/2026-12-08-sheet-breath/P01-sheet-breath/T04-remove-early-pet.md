# Task: T04 Lv17~21 펫 삭제 (펫은 Lv22 펫 진화에서만)

## Status: done

## Goal
Lv17~21에서 펫(왼쪽, 1초마다 1~5발)이 나오지 않게 한다. 펫은 Lv22 '펫 추가' 진화를 골랐을 때만 나온다.

- 펫 진화의 동작은 지금과 똑같이 유지한다. 왼쪽 펫 5발 + 오른쪽 펫 3→4→5발이다.
  - 사용자가 파워업 빈도를 본 뒤 펫 진화를 다시 손볼 예정이다.

사용자 요청: "17~21렙 펫 삭제."

## Decision Summary
- [결정 D06](../../../decisions/2026-12-08-sheet-breath.md). T03이 끝난 상태에서 시작한다(`buildSpec`의 Lv17~21 return이 `DRAGON_BREATH` 표를 쓰는 형태).
- 지금 펫 진화가 아닌 광선·궁극기 진화도 Lv21 무기를 이어받아 왼쪽 펫 5발을 갖고 있다. 이번 변경으로 그 펫도 없어진다(의도된 동작).
- `GameScene.updatePet`·`updateOnePet`은 `petShots === 0`이면 펫을 숨기므로 수정하지 않는다.

## Implementation

### I01. 무기 규칙
- Related Files:
  - `app/src/logic/weapon.ts` :: `WeaponSpec.petShots` 주석, `PET_START_LEVEL`, `PET_EVOLUTION_LEFT_SHOTS`(new), `buildSpec`, `buildEvolvedSpec`; modify

#### Details
- `WeaponSpec.petShots` 주석: `/** first pet's shots per volley (0 below Lv17) */` → `/** left pet's shots per volley (pet evolution only; 0 otherwise) */`
- `export const PET_START_LEVEL = 17;` 줄을 지우고, 그 자리에 추가한다.
  ```ts
  /** pet evolution (Lv22-24): the left pet fires this many per volley, the right pet 3/4/5 (pet2Shots) */
  export const PET_EVOLUTION_LEFT_SHOTS = 5;
  ```
  - 지우기 전에 `grep -rn PET_START_LEVEL app/src app/test app/e2e`로 다른 사용처가 없는지 확인한다(조사 시점에는 weapon.ts 안에서만 썼다).
- `buildSpec`의 Lv17~21 return에서 `petShots: lv - (PET_START_LEVEL - 1),` → `petShots: 0, // no pet before the Lv22 pet evolution`
- `buildEvolvedSpec`의 펫 줄을 바꾼다.
  - 지금: `if (evolution === 'pet') return { ...base, pet2Shots: lv - 19 }; // 3, 4, 5`
  - 변경: `if (evolution === 'pet') return { ...base, petShots: PET_EVOLUTION_LEFT_SHOTS, pet2Shots: lv - 19 }; // left 5, right 3/4/5`
- 광선·궁극기 분기는 `base`(Lv21, `petShots: 0`)를 그대로 쓴다. 따로 고치지 않는다.

### I03. 단위 테스트
- Related Files:
  - `app/test/logic/weapon.test.ts`; modify

#### Details
- `it('adds pet missiles from Lv17', ...)`을 통째로 바꾼다.
  ```ts
  it('has no pet before the Lv22 pet evolution', () => {
    for (let lv = 1; lv <= 21; lv += 1) expect(getWeaponSpec(lv).petShots).toBe(0);
    expect(getWeaponSpec(22, 'pet').petShots).toBe(5);
    expect(getWeaponSpec(24, 'pet').petShots).toBe(5);
    expect(getWeaponSpec(22, 'beam').petShots).toBe(0);
    expect(getWeaponSpec(24, 'ult').petShots).toBe(0);
  });
  ```
- `'pet: second pet shots 3/4/5, none for other branches'`는 그대로 통과해야 한다.
- `evolution.test.ts`가 카드 문구를 검사하면 새 문구로 맞춘다. 확인: `grep -n "하나 더\|3발" app/test/logic/evolution.test.ts`

### I04. e2e (축소: 펫 진화 e2e는 손대지 않음)
- Related Files:
  - `app/e2e/weapon-powerups.mjs`; modify

#### Details
- 사용자 지시(2026-12-09): "T04는 펫 삭제만". 펫 진화 카드 문구와 펫 진화 e2e 확장은 하지 않는다. 펫 진화 전체는 `2026-12-09-late-levels` T01에서 지워진다.
- 기존 `await t.game((s) => { s.run.powerLevel = 21; return 1; });` 뒤의 펫 검사들(Lv21 펫이 보이고 쏘는지 보는 check)을 아래 하나로 바꾼다. 펫 진화(Lv22) 오른쪽 펫 check(`'pet evolution adds a second pet on the right'`)는 그대로 둔다.
  ```js
  await t.sleep(1200);
  const noPet = await t.game((s) => ({ pet: s.pet.visible, shots: s.playerBullets.getChildren().filter((b) => b.active && b.getData('pet')).length }));
  t.check('no pet at Lv21 (pets come only with the Lv22 pet evolution)', !noPet.pet && noPet.shots === 0, noPet);
  ```
- combat check 10의 `stress.pet`은 펫 진화(lib.mjs의 'pet')로 계속 true다. 실패하면 원인을 Progress에 적는다.

### I05. README
- Related Files:
  - `README.md` :: `- **무기**` 항목; modify

#### Details
- T03에서 바꾼 문장 `+ 펫이 1초마다 위로 직선 탄 1~5발`을 지운다. 문장은 `...탄 피해 5.9·4.9~5.5)`로 끝난다.
- 진화 설명 `펫 추가(반대편 펫 3→5발)` → `펫 추가(펫 2마리: 왼쪽 5발 + 오른쪽 3→5발)`
- `- **화면**:` 항목의 `드래곤·펫·플레이어 탄은 1.4배`는 그대로 둔다(펫 진화의 펫 크기 설명).

## Acceptance Criteria
- [ ] Lv17~21에서 펫이 보이지 않고, 펫 탄도 나가지 않는다.
- [ ] Lv22 펫 진화를 고르면 펫 2마리(왼쪽 5발, 오른쪽 3발)가 함께 나오고, Lv24까지 오른쪽이 4·5발로 는다.
- [ ] 광선·궁극기 진화에는 펫이 없다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs weapon-powerups combat` — `all suites passed`, FPS ≥ 55

## Commit Message
```text
feat(weapon): no pet before the Lv22 pet evolution

Plan: 2026-12-08-sheet-breath
Phase: P01-sheet-breath
Task: T04-remove-early-pet

- Lv17-21 fire the dragon breath alone; beam / ult evolutions lose the inherited pet
- pet evolution unchanged (left 5 + right 3/4/5)
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
- 메모: weapon-powerups의 아이템 아이콘 검사가 앞서 떨어진 아이템 때문에 간헐 실패(5개)해서, 검사 직전에 아이템을 비우고 스폰을 잠시 멈추도록 고쳤다(검사 뒤 스폰 복구).
