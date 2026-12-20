# Task: T01 왁뿌볼 그림 준비 (보스 5단계 + 스킬 3종)

## Status: done

## Goal
`python3 -I app/scripts/prepare-sprites.py`를 실행하면 두 묶음이 생긴다.
- 보스 5단계(얼굴 포함, gitignore): `design-assets/waxball-boss-full-face-evolution-sheet.png`에서 배경을 투명하게 잘라 `app/src/assets/boss/waxball-1..5.png`(각 424×424)로 저장한다.
- 스킬 그림 3장(커밋): `design-assets/waxball-boss-skills/*.png`를 `app/public/assets/sprites/wax-shard.png`, `wax-capsule.png`, `wax-wave.png`로 저장한다.

T03~T05가 이 파일을 불러온다.

## Decision Summary
- [D02, D05](../../../decisions/2026-12-20-waxball-boss.md).
- 시트 배경은 불투명 남색(약 `(9,12,44)`)이다. 남색만 지우면 검은 머리카락까지 뚫린다. 그래서 "어두운 남색 픽셀 중 그림 가장자리(네 모서리)에서 이어진 영역"만 투명하게 한다(flood fill).
- 얼굴이 들어간 보스 그림은 **커밋 금지**다. `.gitignore`의 `app/src/assets/boss/*` 규칙에 이미 걸린다. 스킬 그림은 얼굴이 없어 커밋한다.

## Implementation

### I01. 상수와 함수 (`app/scripts/prepare-sprites.py`)

- Related Files:
  - `app/scripts/prepare-sprites.py` :: 상수 `WAX_SHEET`, `WAX_RUNS`, `WAX_ROWS`, `WAX_TEX`, `WAX_OUT`, `WAX_SKILLS`, 함수 `waxball_frames()`, `wax_skills()`, `main()`, 맨 위 docstring — modify
  - 기존 도우미(read-only): `clean`, `trim`, `fit`, `drop_slivers`, `save`(OUT에 저장하고 크기를 출력), `SRC`, `OUT`, `ROOT`, `DENSITY`

#### Details
- docstring 목록 끝에 한 줄을 추가한다:
  `- the waxball boss (2026-12-20): 5 HP stages cut from design-assets/waxball-boss-full-face-evolution-sheet.png into app/src/assets/boss/waxball-1..5.png (gitignored: a real face), its 3 skill sprites into app/public/assets/sprites/wax-*.png`
- `BOSS_BLOOD_OUT` 정의 아래에 추가한다:
  ```python
  # Waxball boss (2026-12-20-waxball-boss D02): the sheet has 5 balls (100/75/50/25/0% HP) on an opaque navy background
  WAX_SHEET = 'waxball-boss-full-face-evolution-sheet.png'  # 2004x785 RGBA, alpha all 255
  WAX_RUNS = ((6, 398), (400, 788), (791, 1181), (1185, 1579), (1583, 1995))  # x ranges of the 5 balls (measured)
  WAX_ROWS = (150, 700)  # y range holding every ball (the HP labels are above 100)
  WAX_TEX = 424  # square texture px (2x); app/src/logic/waxball.ts WAXBALL.textureSize
  WAX_OUT = ROOT / 'app' / 'src' / 'assets' / 'boss'  # waxball-{1..5}.png (gitignored)
  WAX_SKILLS = (  # (source in design-assets/waxball-boss-skills/, output in OUT, box in 1x units)
      ('shell-shard.png', 'wax-shard.png', (34, 38)),
      ('split-capsule.png', 'wax-capsule.png', (44, 58)),
  )
  WAX_WAVE = ('press-wave.png', 'wax-wave.png', (300, 66))  # stretched to the box: the game sizes each wave piece itself
  ```
- 함수(`boss_face_blood` 아래):
  ```python
  def waxball_cut(sheet, x0, x1):
      """One ball of the sheet: navy pixels connected to the crop's corners become transparent (dark hair inside stays)."""
      y0, y1 = WAX_ROWS
      crop = np.asarray(sheet.crop((x0 - 4, y0, x1 + 4, y1)).convert('RGB')).astype(int)
      r, g, b = crop[..., 0], crop[..., 1], crop[..., 2]
      navy = (0.3 * r + 0.59 * g + 0.11 * b < 45) & (b >= r)
      # Image.new (not fromarray): ImageDraw.floodfill silently does nothing on a read-only fromarray image
      m = Image.new('L', (crop.shape[1], crop.shape[0]))
      m.putdata(np.where(navy, 0, 255).astype(np.uint8).ravel().tolist())
      for c in ((0, 0), (m.width - 1, 0), (0, m.height - 1), (m.width - 1, m.height - 1)):
          ImageDraw.floodfill(m, c, 128)
      alpha = Image.fromarray(np.where(np.array(m) == 128, 0, 255).astype(np.uint8))
      alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))  # no navy halo, soft edge
      im = Image.fromarray(crop.astype(np.uint8)).convert('RGBA')
      im.putalpha(alpha)
      return trim(drop_slivers(clean(im)))


  def waxball_frames():
      src = SRC / WAX_SHEET
      if not src.exists():
          print('skip waxball (no', src.name, ')')
          return
      sheet = Image.open(src)
      WAX_OUT.mkdir(parents=True, exist_ok=True)
      for i, (x0, x1) in enumerate(WAX_RUNS):
          ball = waxball_cut(sheet, x0, x1)
          if ball.width > WAX_TEX or ball.height > WAX_TEX:
              ball = fit(ball, WAX_TEX, WAX_TEX)
          canvas = Image.new('RGBA', (WAX_TEX, WAX_TEX), (0, 0, 0, 0))
          # the ball's centre stays at the canvas centre: the squashed stages shrink around it
          canvas.alpha_composite(ball, ((WAX_TEX - ball.width) // 2, (WAX_TEX - ball.height) // 2))
          path = WAX_OUT / f'waxball-{i + 1}.png'
          canvas.save(path)
          print(path.name, canvas.size, 'ball', ball.size)


  def wax_skills():
      d = SRC / 'waxball-boss-skills'
      if not d.exists():
          print('skip wax skills (no', d.name, ')')
          return
      for name, out, (w, h) in WAX_SKILLS:
          save(out, fit(trim(clean(Image.open(d / name))), w * DENSITY, h * DENSITY))
      name, out, (w, h) = WAX_WAVE
      save(out, trim(clean(Image.open(d / name))).resize((w * DENSITY, h * DENSITY), Image.LANCZOS))
  ```
  - `fit`은 비율을 지켜 줄인 그림을 정확히 `(w, h)` 투명 캔버스 가운데에 놓는다. 그래서 shard는 68×76, capsule은 88×116이 된다.
- `main()`: `boss_face_blood(box)` 다음 줄에 `waxball_frames()`와 `wax_skills()`를 추가한다.

#### 함정
- `Image.fromarray(...)`로 만든 이미지에 `ImageDraw.floodfill`을 하면 **아무것도 바뀌지 않는다**(Pillow 12, read-only 버퍼). 그래서 `Image.new` + `putdata`로 만든다. 계획 중 시험해서 확인했다.
- 5칸의 높이가 다르다(415 → 350, 점점 납작). 캔버스 가운데에 놓아 **공의 중심이 단계마다 같은 자리**에 있게 한다. 바닥에 맞추면 단계가 바뀔 때 공이 위아래로 튄다.
- 50·25% 칸 왼쪽 끝에 옆 그림의 작은 점이 붙어 나온다. `drop_slivers`가 지운다.

### I02. README (`app/src/assets/boss/README.md`)
- Related Files: `app/src/assets/boss/README.md` — modify(이 파일만 커밋 대상이다)
- 끝에 추가한다:
  ```markdown
  - `waxball-1..5.png`: 2차 보스 왁뿌볼의 HP 단계(100/75/50/25/0%), 424×424. `design-assets/waxball-boss-full-face-evolution-sheet.png`에서 같은 스크립트가 잘라 만든다. 실제 얼굴이 있어 git에 올리지 않는다. 다섯 장이 다 있을 때만 쓰고, 없으면 그려서 만든 3색 공이 나온다.
  ```

## Acceptance Criteria
- [x] `app/src/assets/boss/waxball-1..5.png` 5장(424×424, 배경 투명, 머리카락 구멍 없음, 공 중심 정렬)이 생긴다.
- [x] `app/public/assets/sprites/wax-shard.png`(68×76), `wax-capsule.png`(88×116), `wax-wave.png`(600×132)가 생긴다.
- [x] `git status`에 waxball-*.png가 나오지 않는다(gitignore). wax-*.png와 README·스크립트만 나온다.
- [x] 다른 스프라이트 출력은 바뀌지 않는다(`git status`에 다른 png 변경 없음).

## Validation
- `python3 -I app/scripts/prepare-sprites.py` — 오류 없이 끝나고 위 파일 이름과 크기가 출력된다.
- `git status --short` — 새 파일은 `app/public/assets/sprites/wax-{shard,capsule,wave}.png`와 스크립트·README 변경뿐이다.
- 결과 이미지:
  - 5단계(초록 바탕 `(60,160,90)` 위)와 스킬 3장(남색 바탕 `(21,25,46)` 위)을 한 장으로 붙인다.
  - 파일: `design-assets/waxball-t01.png`. `open`.
  - 머리카락 구멍·남색 테두리·점 찌꺼기가 없는지 눈으로 확인한다.

## Commit Message
```text
feat(boss): waxball boss stages and skill sprites from the design sheets

Plan: 2026-12-20-waxball-boss
Phase: P01-waxball-boss
Task: T01-waxball-art

- prepare-sprites.py cuts the 5 HP stages of the waxball sheet (navy keyed out
  from the edges only, so dark hair stays) into app/src/assets/boss/
  (gitignored: a real face)
- Shell shard, wax capsule and press wave sprites for its attacks
```

## 실행 중 바뀐 점
- `drop_slivers(..., gap=1)`: 옆 공의 얇은 점선이 가장자리에서 2~3열 떨어져 있어 기본 gap 8로는 지워지지 않았다.

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
