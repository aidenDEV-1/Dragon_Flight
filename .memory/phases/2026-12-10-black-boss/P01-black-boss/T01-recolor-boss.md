# Task: T01 보스 몸을 검정으로 다시 칠하기

## Status: done

## Goal
`python3 -I app/scripts/prepare-sprites.py`를 돌리면 `app/src/assets/boss/boss-dragon.png`(480×448)의 빨간 비늘·자주색 그림자가 검정·짙은 회색이 된다. 주황 날개막·보석, 금색 뿔·발톱, 얼굴 사진은 원래 색 그대로다. 게임에서 포격함·요새 보스와 깨지는 조각이 모두 흑룡으로 보인다. 사용자가 시안 `design-assets/boss-black-concept.png`의 A안을 골랐다.

## Decision Summary
- [D01~D04](../../../decisions/2026-12-10-black-boss.md). 색상(hue)으로 골라 바꾸고, 밝기(명암)는 원래 그림의 것을 살린다. 게임 코드(TS)는 건드리지 않는다.
- `boss-dragon.png`는 git 제외(사용자 사진). 커밋은 `prepare-sprites.py`뿐.

## Implementation

### I01. 상수와 `boss_recolor()` 추가, `boss_dragon()`에서 호출

- Related Files:
  - `app/scripts/prepare-sprites.py` :: `BOSS_BLACK`, `BOSS_FACE_KEEP`, `boss_recolor`, `boss_dragon` — modify
  - `app/scripts/prepare-sprites.py` :: `boss_face_blood`, `boss_face_cracks` — read-only (원본 `BOSS_SRC`를 따로 열어 쓰므로 영향 없음; 피 자국 오버레이는 바뀌지 않는다)
  - `app/src/logic/bossGore.ts`, `app/src/entities/boss.ts` — read-only (조각은 같은 텍스처를 자르므로 자동 반영)

#### Details
- 상수(`BOSS_TEX` 줄 바로 아래):
  ```python
  # Black dragon (2026-12-10-black-boss): red scales + purple shading -> near-black; orange membranes, gems,
  # gold horns/claws and the face photo keep their colour (concept design-assets/boss-black-concept.png, option A)
  BOSS_BLACK = {
      'hue': (315, 12),      # degrees, wraps through 0: the red/purple range that is recoloured
      'sat': (0.2, 0.4),     # saturation ramp: 0 below 0.2 (greys, hair), full above 0.4
      'gain': 0.55,          # new grey = luminance x this (keeps the shading)
      'blue': 1.08,          # slight cold tint on the blue channel
      'lift': 0.027,         # added to every channel so the darkest lines are not pure black
  }
  BOSS_FACE_KEEP = (548, 1150, 72, 100, 0.15)  # source ellipse (cx, cy, rx, ry, feather): the face photo is never recoloured (lips are red)
  ```
- 함수(`boss_dragon` 바로 위):
  ```python
  def boss_recolor(a):
      """RGBA uint8 array of BOSS_SRC -> same array with the red body turned black (option A)."""
      B = BOSS_BLACK
      rgb = a[..., :3].astype(np.float32) / 255
      hsv = np.asarray(Image.fromarray(a[..., :3]).convert('HSV'), dtype=np.float32)
      h = hsv[..., 0] * 360 / 255
      s = hsv[..., 1] / 255
      lo, hi = B['hue']
      red = (h >= lo) | (h < hi)
      s0, s1 = B['sat']
      cx, cy, rx, ry, feather = BOSS_FACE_KEEP
      yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
      keep = np.clip((np.hypot((xx - cx) / rx, (yy - cy) / ry) - 1) / feather, 0, 1)  # 0 on the face, 1 outside
      w = (red * np.clip((s - s0) / (s1 - s0), 0, 1) * keep)[..., None]
      lum = 0.3 * rgb[..., 0] + 0.59 * rgb[..., 1] + 0.11 * rgb[..., 2]
      black = np.clip(lum * B['gain'], 0, 1)[..., None] * np.array([1, 1, B['blue']]) + B['lift']
      out = a.copy()
      out[..., :3] = (np.clip(rgb * (1 - w) + black * w, 0, 1) * 255).round().astype(np.uint8)
      return out
  ```
- `boss_dragon()` 수정: `a = np.array(Image.open(src).convert('RGBA'))` 다음 줄에 `a = boss_recolor(a)` 추가. 나머지(목 자르기, `BOSS_CUT`, box 계산, 리사이즈)는 그대로. 반환 `box`도 그대로(알파는 바꾸지 않으므로 box가 같다).
- 모듈 docstring의 boss 줄을 `- the boss dragon is cut from design-assets/dragon-boss-*.png into app/src/assets/boss/ (gitignored: it has the user's photo), its red body recoloured black`로 바꾼다.
- 시안 프로토타입(같은 수식): scratchpad `blackA.py`. 시안 단계에서 얼굴 확대로 입술·피부가 그대로인 것을 확인했다.

#### 함정
- 원본을 열 때 `Image.fromarray(a[..., :3])`는 연속 배열이 아니어도 되지만 dtype이 uint8이어야 한다. `a`는 `np.array(... .convert('RGBA'))`라 uint8이다. 목 자르기(`a[y0:y1, x0:x1, 3] = 0`) 전에 다시 칠하든 후에 하든 결과는 같다. 알파는 건드리지 않는다.
- `DMG_FACE_HOLE`(원 반지름 125)을 얼굴 보호로 재사용하지 말 것: 뺨 옆 빨간 비늘까지 덮어 붉은 점이 남는다.
- 머리카락은 어두운 자주 갈색이라 일부가 범위에 걸려 조금 더 어두워진다. 의도된 결과(시안 A와 같음).
- `app/public/assets/sprites/*`는 스크립트가 다시 쓰지만 결과가 바이트 단위로 같아야 한다. 바뀌면 이번 변경과 무관한 회귀다.

## Acceptance Criteria
- [ ] 스크립트 실행 뒤 `boss-dragon.png`가 480×448이고, 몸통 빨강이 검정·짙은 회색이 되었다(아래 픽셀 검사).
- [ ] 얼굴 영역(텍스처 좌표 기준 얼굴 원)의 색이 바뀌기 전과 같다.
- [ ] `git status --short`에 `app/scripts/prepare-sprites.py`만 바뀌고 `app/public/assets/sprites/*`·`screens/*`는 그대로다.
- [ ] 보스 e2e(`boss-gunship.mjs`)가 통과한다(그림 크기·히트 판정 숫자 그대로).

## Validation
- 바꾸기 전 보스 그림 백업: `cp app/src/assets/boss/boss-dragon.png $S/boss-before.png` (S = scratchpad)
- `python3 -I app/scripts/prepare-sprites.py` — `boss-dragon.png (480, 448) from box ...` 출력(box 값이 이전과 같아야 함).
- 픽셀 검사(python -I): 이전·이후 RGBA 비교. ① 알파 채널이 완전히 같다. ② 이전에 빨강(hue 315~12°, sat>0.4)이었던 픽셀의 90% 이상이 이후 sat<0.25. ③ 얼굴 타원 안(원본 타원을 crop box·리사이즈로 옮긴 위치) 픽셀 차이 최대 2 이하.
- `git status --short` — `app/scripts/prepare-sprites.py`만.
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run` — 그대로 통과(코드 변경 없음, 회귀 확인).
- dev 서버 재시작(이미 떠 있으면 TaskStop 후 재시작: 그림은 import로 들어가 재시작이 안전) 후 `node app/e2e/boss-gunship.mjs` — 통과. 스크린샷 `app/e2e/out/boss-gunship-p1.png`, `boss-gore.png`, `boss-shatter.png`.
- 결과 이미지: `design-assets/boss-black-t01.png`(이전 / 이후 보스 그림 + 게임 스크린샷 p1·gore 나란히)를 만들어 `open`으로 띄운다.

## Commit Message
```text
feat(boss): black dragon body, gold horns and orange gems kept

Plan: 2026-12-10-black-boss
Phase: P01-black-boss
Task: T01-recolor-boss

- prepare-sprites.py recolours the red scales and purple shading of the boss
  dragon to near-black before cutting it (the art stays gitignored)
- The face photo is kept by an ellipse so the lips stay red
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending

## 실행 중 바뀐 점
- 청사진대로 구현. 픽셀 검사: 알파 완전히 같음, 빨강(sat>0.4) 79 815픽셀 중 97.8%가 sat<0.25, 얼굴 타원 안 최대 차이 1. crop box (14, 400, 1074, 1389) 그대로.
- 결과 이미지 `design-assets/boss-black-t01.png`(이전/이후/게임 화면 2장). 피 연출(2026-12-10-boss-gore-spray) 뒤에 실행해 검은 몸 위 피가 잘 보이는 것도 확인.
