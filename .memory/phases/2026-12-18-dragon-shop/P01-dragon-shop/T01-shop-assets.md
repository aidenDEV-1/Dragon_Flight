# Task: T01 상점 그림 준비

## Status: done

## Goal
`python3 -I app/scripts/prepare-sprites.py`를 돌리면 새 상점과 진화 단계에 필요한 그림이 배포 폴더에 생긴다.
- 레퍼런스 배경 → `app/public/assets/screens/shop.jpg`
- 알·방패·구슬 → `app/public/assets/shop/{egg,shield,ult}.png`
- 6종 × 3단계 상점 초상화 → `app/public/assets/skins/<skin>/shop-{1,2,3}.png`
- 6종 × 2단계 비행 스프라이트 → `app/public/assets/skins/<skin>/stage-{2,3}/player-dragon-{0..3}.png`

T03(게임 안 단계)과 T04·T05(상점)가 이 경로를 쓴다.

## Decision Summary
- [D01, D02, D05, D06, D09](../../../decisions/2026-12-18-dragon-shop.md). 레퍼런스 원본은 `reference/sky_adventure_shop_source/`에 있고 커밋하지 않는다(`.gitignore`에 `/reference/` 추가). 결과물만 커밋한다.
- 쉴드·구슬 그림은 `assets/` 폴더에 없고 `sky_adventure_shop.html` 안에 data URI(WebP)로만 있다. `alt` 문구로 찾아 꺼낸다.
- 2026-12-16 T01이 만든 `skins/<skin>/shop.png`(5개, 아무 코드도 안 씀)는 `shop-1.png`로 대체하고 지운다.

## Implementation

### I01. 상수와 도우미 (`app/scripts/prepare-sprites.py`)

- Related Files:
  - `app/scripts/prepare-sprites.py` :: `SCREENS`, `screen_backgrounds`, 새 `REF`, `SHOP_OUT`, `SHOP_BG_CROP_X`, `SHOP_ICON_PX`, `PORTRAIT_SKINS`, `PORTRAIT_PX`, `PORTRAIT_BOX`, `ref_image_by_alt`, `shop_screen`, `shop_icons`, `fit_portrait`, `dragon_portraits`, `stage_flights`, `dragon_skins`, `main` — modify
  - `reference/sky_adventure_shop_source/assets/background.webp` (1536×1024 RGB), `assets/egg.webp` (296×332 RGBA), `sky_adventure_shop.html` — read-only
  - `design-assets/dragon-shop-character.png`(violet 1단계, 1254²), `design-assets/dragon-shop-<skin>.png`(1254²), `design-assets/dragon-variants/<skin>/evolution/stage-{2,3}.png`(887²), `.../evolution/stage-{2,3}-flight/player-dragon-{0..3}.png`(91×112) — read-only

#### Details
- import에 `import base64`, `import io`, `import re` 추가(알파벳 순으로 `from pathlib import Path` 위·아래 기존 스타일 유지).
- 모듈 docstring 끝 줄에 추가:
  `- the shop (2026-12-18): the reference background / egg / shield / orb from reference/sky_adventure_shop_source/, 512px dragon portraits for 3 stages and the stage 2-3 flight frames per skin`
- `SCREENS`에서 `'shop.jpg': ('dragon-shop-hof-background.png', 'cover'),` 줄을 **지운다**. shop.jpg는 `shop_screen()`이 만든다.
- 상수(기존 `SKIN_SHOP_PX` 줄은 지우고, Dragon skins 블록 아래에):
  ```python
  # Shop (2026-12-18-dragon-shop): reference art (not committed) -> app/public/assets/screens/shop.jpg and app/public/assets/shop/
  REF = ROOT / 'reference' / 'sky_adventure_shop_source'
  SHOP_OUT = ROOT / 'app' / 'public' / 'assets' / 'shop'
  SHOP_BG_CROP_X = 150  # canvas px cut from the left of the 2304x1536 scaled background: the magic platform lands at world (220, 485)
  SHOP_ICON_PX = 240  # shield / orb fitted into this square (shown at most 120 world px)
  SHOP_REF_ALTS = {'shield.png': '은색 방패', 'ult.png': '푸른 마법 보호막'}  # images that only exist inside the html (data URI)
  PORTRAIT_SKINS = ('violet',) + SKIN_IDS
  PORTRAIT_PX = 512
  PORTRAIT_BOX = 480  # the trimmed dragon is fitted into this square, centred, its feet on y = PORTRAIT_PX - 16
  ```
- 함수:
  ```python
  def ref_image_by_alt(alt):
      """An <img> embedded in the reference html as a data URI, found by its alt text."""
      html = (REF / 'sky_adventure_shop.html').read_text(encoding='utf-8')
      m = re.search(r'src="data:image/\w+;base64,([^"]+)" alt="' + re.escape(alt) + '"', html)
      assert m, alt
      return Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert('RGBA')


  def shop_screen():
      """Reference background fitted to the screen height (x1.5), the left SHOP_BG_CROP_X px cut: platform on the left, sky on the right."""
      W, H = SCREEN_PX
      bg = Image.open(REF / 'assets' / 'background.webp').convert('RGB')
      s = H / bg.height
      r = bg.resize((round(bg.width * s), H), Image.LANCZOS)
      assert r.width >= SHOP_BG_CROP_X + W, r.size
      out = r.crop((SHOP_BG_CROP_X, 0, SHOP_BG_CROP_X + W, H))
      out.save(SCREENS_OUT / 'shop.jpg', quality=88, optimize=True)
      print('shop.jpg', out.size)


  def shop_icons():
      SHOP_OUT.mkdir(parents=True, exist_ok=True)
      finalize(Image.open(REF / 'assets' / 'egg.webp').convert('RGBA')).save(SHOP_OUT / 'egg.png', optimize=True)  # 296x332 as it is
      for name, alt in SHOP_REF_ALTS.items():
          im = trim(clean(ref_image_by_alt(alt)))
          im.thumbnail((SHOP_ICON_PX, SHOP_ICON_PX), Image.LANCZOS)
          finalize(im).save(SHOP_OUT / name, optimize=True)
      print('shop icons', sorted(p.name for p in SHOP_OUT.glob('*.png')))


  def fit_portrait(path):
      """Dragon art trimmed to its pixels and fitted into PORTRAIT_BOX on a PORTRAIT_PX square, centred, feet near the bottom."""
      im = trim(clean(Image.open(path)))
      s = PORTRAIT_BOX / max(im.width, im.height)
      im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
      out = Image.new('RGBA', (PORTRAIT_PX, PORTRAIT_PX), (0, 0, 0, 0))
      out.paste(im, ((PORTRAIT_PX - im.width) // 2, PORTRAIT_PX - 16 - im.height), im)
      return finalize(out)


  def dragon_portraits():
      for skin in PORTRAIT_SKINS:
          dst = SKINS_OUT / skin
          dst.mkdir(parents=True, exist_ok=True)
          first = SRC / ('dragon-shop-character.png' if skin == 'violet' else f'dragon-shop-{skin}.png')
          fit_portrait(first).save(dst / 'shop-1.png', optimize=True)
          for stage in (2, 3):
              fit_portrait(SKINS_SRC / skin / 'evolution' / f'stage-{stage}.png').save(dst / f'shop-{stage}.png', optimize=True)
          old = dst / 'shop.png'  # 2026-12-16 portrait, replaced by shop-1.png
          if old.exists():
              old.unlink()


  def stage_flights():
      ref = Image.open(OUT / 'player-dragon-0.png').size
      for skin in PORTRAIT_SKINS:
          for stage in (2, 3):
              src = SKINS_SRC / skin / 'evolution' / f'stage-{stage}-flight'
              dst = SKINS_OUT / skin / f'stage-{stage}'
              dst.mkdir(parents=True, exist_ok=True)
              for i in range(4):
                  name = f'player-dragon-{i}.png'
                  assert Image.open(src / name).size == ref, (skin, stage, name)  # T03 swaps them under the Player keys
                  shutil.copyfile(src / name, dst / name)
  ```
- `dragon_skins()`:
  - `shop = …resize(…SKIN_SHOP_PX…)` 두 줄(상점 초상화)을 **지운다**.
  - 끝의 `print('skin', …)`는 그대로 둔다. 이제 23장만 세므로 `skin jade 23 files`로 나온다. `glob('*.png')`는 하위 폴더를 세지 않는다.
  - 이어서 함수 맨 끝(for 밖)에 `dragon_portraits()`와 `stage_flights()`를 부른다(`SKINS_SRC.exists()` 검사 뒤라 원본이 없는 PC에서는 건너뛴다).
- `main()` 끝: `screen_backgrounds()` 다음에
  ```python
  if REF.exists():
      shop_screen()
      shop_icons()
  else:
      print('skip shop reference art')
  dragon_skins()
  ```
  (`dragon_skins()` 호출은 지금 이미 맨 끝에 있다. 순서만 위처럼.)

#### 함정
- `SCREENS`에서 shop.jpg를 지우지 않으면 `screen_backgrounds()`가 옛 배경으로 다시 덮어쓴다. 실행 순서상 shop_screen이 뒤라 결과는 맞지만, 원본이 없는 PC에서 옛 배경이 살아난다.
- 초상화는 원본마다 여백이 달라서(1254² vs 887²) 그대로 줄이면 단계마다 크기가 들쭉날쭉하다. `trim` 뒤 같은 상자에 맞춘다.
- `stage-*-flight`에 같이 있는 `flight-sheet.png`는 복사하지 않는다(게임이 안 씀).
- violet 2·3단계 비행 그림은 보라 1단계처럼 `DRAGON_BOOST`(밝기 보정)를 하지 말 것: 완성본으로 받은 그림이다. 1단계와 밝기가 다르면 결과 이미지에서 확인하고 보고만 한다.
- 다른 출력(`sprites/*`, `screens/title.jpg`, `hof-*.jpg`, 스킨 23장)은 바이트 단위로 같아야 한다.

### I02. `.gitignore`
- Related Files: `.gitignore` — modify
- `design-assets/` 줄 아래에 `/reference/` 추가. 레퍼런스 원본(6MB, 프로토타입 html 포함)은 design-assets처럼 로컬 원본이다.

## Acceptance Criteria
- [x] `app/public/assets/screens/shop.jpg` 1440×1536. 단상이 왼쪽, 오른쪽은 하늘·난간.
- [x] `app/public/assets/shop/`에 `egg.png`(296×332), `shield.png`, `ult.png`(긴 변 ≤ 240).
- [x] 6개 스킨 폴더 모두 `shop-1.png`, `shop-2.png`, `shop-3.png`(512×512)가 있고 `shop.png`는 없다.
- [x] 6개 스킨 폴더 모두 `stage-2/`, `stage-3/`에 `player-dragon-0..3.png`(91×112)가 있다. violet 폴더는 초상화 3장 + 단계 폴더 2개만 있다.
- [x] `git status --short app/public/assets/sprites app/public/assets/screens/title.jpg app/public/assets/screens/hof-rank.jpg app/public/assets/screens/hof-records.jpg` 변화 없음.
- [x] `du -sh app/public/assets/skins` ≤ 10MB.

## Validation
- `python3 -I app/scripts/prepare-sprites.py` — 오류 없이 끝, `shop.jpg (1440, 1536)`, `shop icons ['egg.png', 'shield.png', 'ult.png']`, `skin <id> 23 files` 5줄.
- `for s in violet jade ice ember pearl obsidian; do ls app/public/assets/skins/$s/shop-*.png app/public/assets/skins/$s/stage-*/ | wc -l; done`
- `git status --short app/public` — `screens/shop.jpg` 수정, `shop/` 새 폴더, `skins/*/shop.png` 삭제 5개, 새 `shop-*.png`, `stage-*/`, `skins/violet/`만.
- 결과 이미지 `design-assets/shop-assets-t01.png`(남색 (14, 20, 48) 바탕):
  - 왼쪽: shop.jpg를 반으로 줄인 것. 단상 윗면 중심 world (220, 485)에 작은 노란 십자 표시.
  - 오른쪽 위: 알·방패·구슬.
  - 그 아래: 6행(스킨) × [shop-1, shop-2, shop-3, 1단계 비행 0프레임(skins/<skin>/ 또는 violet은 sprites/), stage-2 0프레임, stage-3 0프레임].
  - `open`으로 띄운다.

## Commit Message
```text
feat(shop): reference shop art, dragon portraits and stage flight frames

Plan: 2026-12-18-dragon-shop
Phase: P01-dragon-shop
Task: T01-shop-assets

- prepare-sprites.py fits the reference background into screens/shop.jpg
  and takes the egg, shield and orb into assets/shop/
- 512px portraits for three stages of all six dragons (shop-1..3.png)
- Stage 2 and 3 flight frames per skin; reference/ stays out of git
```

## 실행 중 바뀐 점
- 사용자 지시(2026-12-18 /memory-execute): 밝기 보정을 모든 용에 적용. `boosted_flight()`가 변형 스킨 1단계 비행 4프레임과 6종 × 2·3단계 비행 프레임 모두에 `DRAGON_BOOST`를 건다(청사진의 "DRAGON_BOOST 금지" 함정은 무효).
- violet·pearl 등 일부 `stage-2.png` 원본 오른쪽 끝에 옆 그림 조각이 붙어 있어 `drop_slivers()`(가장 무거운 열·행 묶음만 남김)를 `fit_portrait`에 추가.

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 61e6148
