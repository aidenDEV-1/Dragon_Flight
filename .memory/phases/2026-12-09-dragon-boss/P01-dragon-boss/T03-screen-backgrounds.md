# Task: T03 화면 배경 JPEG 4장

## Status: pending

## Goal
`python3 -I app/scripts/prepare-sprites.py`를 돌리면 codex가 만든 글자 없는 배경판 4장이 게임 화면 크기(720×768 월드 = 1440×1536 텍스처 px) JPEG로 `app/public/assets/screens/`에 생기고 커밋된다. T05(명예의 전당), T06(시작·상점)이 이 그림을 배경으로 깔고 글자를 얹는다.

## Decision Summary
- 결정 [D05](../../../decisions/2026-12-09-dragon-boss.md). 시작·상점은 "cover"(화면을 꽉 채우고 넘치는 위아래만 잘라냄), 명예의 전당 2장은 "세로 맞춤"(가로 432px에 전체가 보이고 양옆은 같은 그림을 늘려 흐리게 + 어둡게 깐 판).
- 글자가 박힌 완성본(`dragon-main-menu-hof.png` 등)은 쓰지 않는다. 숫자·이름이 바뀌어야 하므로 글자 없는 `*-background.png`만 쓴다.
- JPEG 품질 88: 그림에 투명이 필요 없고, PNG 1440×1536 4장은 장당 3MB 넘게 커진다.
- 배경판에 사람 사진이 없으므로 커밋한다(보스 그림과 다름).

## Implementation

### I01. `screen_backgrounds()` 추가

- Related Files:
  - `app/scripts/prepare-sprites.py` :: `SCREENS_OUT`, `SCREEN_PX`, `SCREENS`, `cover_screen`, `tall_screen`, `screen_backgrounds`, `main` — modify
  - `app/scripts/prepare-sprites.py` :: `ROOT`, `SRC`, `DENSITY` — read-only

#### Details
- import 줄에 `ImageFilter`는 이미 있다(`from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageStat`).
- 상수(UFO 상수 아래, T01의 `BOSS_*` 상수 위 또는 아래 아무 곳):
  ```python
  # Screen backgrounds (codex art without text): the game draws the text on top. JPEG, committed.
  SCREENS_OUT = ROOT / 'app' / 'public' / 'assets' / 'screens'
  SCREEN_PX = (720 * DENSITY, 768 * DENSITY)  # the 720x768 world at 2x
  SCREENS = {  # output name: (source, mode)
      'title.jpg': ('dragon-main-menu-hof-background.png', 'cover'),
      'shop.jpg': ('dragon-shop-hof-background.png', 'cover'),
      'hof-rank.jpg': ('dragon-hall-of-fame-ranking-background.png', 'tall'),
      'hof-records.jpg': ('dragon-hall-of-fame-background.png', 'tall'),
  }
  ```
- 함수:
  ```python
  def cover_screen(im):
      """Fill the screen; the overflow (top/bottom for these sources) is cut evenly."""
      W, H = SCREEN_PX
      s = max(W / im.width, H / im.height)
      r = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
      x, y = (r.width - W) // 2, (r.height - H) // 2
      return r.crop((x, y, x + W, y + H))


  def tall_screen(im):
      """Whole image fitted to the screen height, centred; the sides are the same image stretched, blurred and darkened."""
      W, H = SCREEN_PX
      side = im.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(36))
      side = Image.blend(side, Image.new('RGB', (W, H), (8, 10, 25)), 0.55)
      s = H / im.height
      fit = im.resize((round(im.width * s), H), Image.LANCZOS)
      side.paste(fit, ((W - fit.width) // 2, 0))
      return side


  def screen_backgrounds():
      SCREENS_OUT.mkdir(parents=True, exist_ok=True)
      for name, (src, mode) in SCREENS.items():
          im = Image.open(SRC / src).convert('RGB')
          out = cover_screen(im) if mode == 'cover' else tall_screen(im)
          out.save(SCREENS_OUT / name, quality=88, optimize=True)
          print(name, out.size)
  ```
- `main()` 끝(`ufo_sprites()`·`boss_dragon()` 호출 뒤)에 `screen_backgrounds()` 호출.
- 모듈 docstring 목록에 `- screen backgrounds (title / shop / hall of fame) are fitted to the 720x768 screen as JPEG in app/public/assets/screens/` 추가.
- 계산 결과(T05·T06이 쓰는 좌표의 근거):
  - title: 1203×1307 → 배율 1.19701, 1440×1564로 키운 뒤 위아래 14px씩 잘림. 원본 (x, y) → 월드 (x·0.59850, y·0.59850 − 7).
  - shop: 1191×1320 → 배율 1.20907, 1440×1596 → 위 30px 잘림. 원본 → 월드 (x·0.60453, y·0.60453 − 15).
  - hof 2종: 941×1672 → 배율 0.91866(텍스처) = 월드 0.45933, 그림 폭 865px(월드 432.2), 왼쪽 여백 텍스처 287px(월드 143.9). 원본 → 월드 (x·0.45933 + 143.9, y·0.45933).

## Acceptance Criteria
- [ ] `app/public/assets/screens/`에 `title.jpg`, `shop.jpg`, `hof-rank.jpg`, `hof-records.jpg`가 각각 1440×1536으로 생긴다.
- [ ] 명예의 전당 2장은 가운데 그림 전체(제목부터 바닥 돌계단까지)가 보이고, 양옆은 흐리고 어둡다.
- [ ] 다른 스프라이트(`app/public/assets/sprites/*`)는 바이트 단위로 바뀌지 않는다.
- [ ] 4장 합계 4MB 이하.

## Validation
- `python3 -I app/scripts/prepare-sprites.py` — `title.jpg (1440, 1536)` 등 4줄 출력.
- `ls -la app/public/assets/screens && git status --short app/public` — screens 4장만 새 파일, sprites 변화 없음.
- 결과 이미지: `design-assets/screens-t03.png`(4장을 720×768로 줄여 나란히)를 만들어 `open`으로 띄운다.

## Commit Message
```text
feat(screens): title, shop and hall of fame backgrounds from the codex art

Plan: 2026-12-09-dragon-boss
Phase: P01-dragon-boss
Task: T03-screen-backgrounds

- prepare-sprites.py fits the four text-free backgrounds to the 720x768 screen (2x JPEG)
- Title and shop fill the screen; the tall hall of fame sheets are fitted to the
  height with blurred sides
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
