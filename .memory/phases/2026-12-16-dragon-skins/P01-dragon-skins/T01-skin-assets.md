# Task: T01 스킨 그림 배포

## Status: done

## Goal
`python3 -I app/scripts/prepare-sprites.py`를 돌리면 `app/public/assets/skins/{jade,ice,ember,pearl,obsidian}/`에 각 24개 파일이 생긴다: 게임 스프라이트 23장(지금 `app/public/assets/sprites/`의 보라 그림과 같은 파일 이름·픽셀 크기) + 상점 초상화 `shop.png`. T03이 이 경로에서 장착 스킨을 불러오고, 나중 상점 화면이 `shop.png`를 쓴다.

## Decision Summary
- [D01, D08, D09](../../../decisions/2026-12-16-dragon-skins.md). 변형 그림(`design-assets/dragon-variants/{skin}/`)은 이미 게임 크기 완성본이라 **그대로 복사**한다(보라 용에 쓰는 `DRAGON_BOOST` 등 가공 금지).
- 잎(`breath-leaf.png`, Lv4~8 옆 공격)만 변형이 없어 보라 세트의 잎을 색상(hue) 회전해 만든다.
- 배포본에 들어간다(커밋). 사람 사진 없음.

## Implementation

### I01. `dragon_skins()` 추가

- Related Files:
  - `app/scripts/prepare-sprites.py` :: `SKINS_SRC`, `SKINS_OUT`, `SKIN_IDS`, `SKIN_FILES`, `SKIN_LEAF_HUE`, `SKIN_SHOP_PX`, `recolor_hue`, `dragon_skins`, `main` — modify
  - `design-assets/dragon-variants/{skin}/flight/player-dragon-{0..3}.png`, `attacks/*.png`(17장), `ultimate/ult-dragon-flame.png` — read-only
  - `design-assets/dragon-shop-{skin}.png` (1254×1254 RGBA) — read-only
  - `app/public/assets/sprites/breath-leaf.png` (32×60, 보라 세트의 녹색 잎, 평균 색상 140°) — read-only

#### Details
- 상수(Screen backgrounds 상수 블록 아래):
  ```python
  # Dragon skins (2026-12-16-dragon-skins): finished game-size variants, copied as they are into app/public/assets/skins/<skin>/
  SKINS_SRC = SRC / 'dragon-variants'
  SKINS_OUT = ROOT / 'app' / 'public' / 'assets' / 'skins'
  SKIN_IDS = ('jade', 'ice', 'ember', 'pearl', 'obsidian')
  SKIN_FILES = {  # sub folder in dragon-variants/<skin>/ -> file names (same names as app/public/assets/sprites/)
      'flight': [f'player-dragon-{i}.png' for i in range(4)],
      'attacks': ['breath-early-1.png', 'breath-early-6.png', 'breath-early-7.png', 'breath-early-8.png',
                  'breath-evo-3.png', 'breath-evo-4.png', 'breath-evo-5.png', 'breath-evo-14.png', 'breath-evo-15.png', 'breath-evo-16.png',
                  'breath-dragon-17.png', 'breath-dragon-18.png', 'breath-dragon-19.png', 'breath-dragon-20.png', 'breath-dragon-21.png',
                  'breath-wing-l.png', 'breath-wing-r.png'],
      'ultimate': ['ult-dragon-flame.png'],
  }
  # the green Lv4-8 leaf has no variant: rotated to the hue of the skin's breath-dragon-17 (measured; violet leaf is 140 deg)
  SKIN_LEAF_HUE = {'jade': 125, 'ice': 191, 'ember': 8, 'pearl': 41, 'obsidian': 160}
  SKIN_LEAF_FROM = 140
  SKIN_SHOP_PX = 512  # shop portrait (design-assets/dragon-shop-<skin>.png, 1254 square) for the future shop screen
  ```
- 함수:
  ```python
  def recolor_hue(im, from_deg, to_deg):
      """RGBA image with every hue turned by (to - from) degrees; saturation, value and alpha kept."""
      im = im.convert('RGBA')
      hsv = np.asarray(im.convert('RGB').convert('HSV')).copy()
      shift = round((to_deg - from_deg) % 360 / 360 * 255)
      hsv[..., 0] = ((hsv[..., 0].astype(np.int16) + shift) % 256).astype(np.uint8)
      out = Image.fromarray(hsv, 'HSV').convert('RGB').convert('RGBA')
      out.putalpha(im.getchannel('A'))
      return out


  def dragon_skins():
      leaf = Image.open(OUT / 'breath-leaf.png')
      for skin in SKIN_IDS:
          dst = SKINS_OUT / skin
          dst.mkdir(parents=True, exist_ok=True)
          for sub, names in SKIN_FILES.items():
              for name in names:
                  src = SKINS_SRC / skin / sub / name
                  ref = Image.open(OUT / name)
                  im = Image.open(src)
                  assert im.size == ref.size, (skin, name, im.size, ref.size)  # T03 swaps textures under the same keys
                  shutil.copyfile(src, dst / name)
          recolor_hue(leaf, SKIN_LEAF_FROM, SKIN_LEAF_HUE[skin]).save(dst / 'breath-leaf.png')
          shop = Image.open(SRC / f'dragon-shop-{skin}.png').convert('RGBA').resize((SKIN_SHOP_PX, SKIN_SHOP_PX), Image.LANCZOS)
          finalize(shop).save(dst / 'shop.png', optimize=True)
          print('skin', skin, len(list(dst.glob('*.png'))), 'files')
  ```
  `import shutil`을 맨 위 import에 추가. `OUT`의 보라 그림을 참조하므로 `main()`에서 **보라 스프라이트를 다 만든 뒤**(`screen_backgrounds()` 다음, 맨 끝)에 `dragon_skins()` 호출.
- 변형 원본이 없을 때(다른 PC): `if not SKINS_SRC.exists(): print('skip dragon skins'); return`을 함수 첫 줄에.
- 모듈 docstring에 `- dragon skins (jade / ice / ember / pearl / obsidian) are copied from design-assets/dragon-variants/ into app/public/assets/skins/<skin>/ (same names and sizes as the violet sprites) with a hue-turned leaf and a 512px shop portrait` 추가.

#### 함정
- `player-dragon-*.png`를 보라처럼 `DRAGON_BOOST` 처리하지 말 것: 변형은 이미 완성본이다(README: "matching the current game texture dimensions").
- `breath-leaf.png`의 보라 원본은 `OUT`(스크립트가 방금 만든 것)에서 읽는다. design-assets의 원본 잎을 다시 가공하지 않는다.
- 다른 출력(`sprites/*`, `screens/*`)은 바이트 단위로 같아야 한다.

## Acceptance Criteria
- [x] 스킨 폴더 5개, 각 24개 파일: 복사 22장 + 다시 칠한 `breath-leaf.png` 1장(= 게임 스프라이트 23장) + `shop.png`. `ls app/public/assets/skins/jade | wc -l` → 24.
- [x] 각 스프라이트 크기가 `app/public/assets/sprites/`의 같은 이름 파일과 같다(스크립트 assert).
- [x] `git status --short app/public/assets/sprites app/public/assets/screens` 변화 없음.
- [x] 스킨 폴더 합계 6MB 이하(`du -sh app/public/assets/skins`).

## Validation
- `python3 -I app/scripts/prepare-sprites.py` — `skin jade 24 files` 등 5줄.
- `for s in jade ice ember pearl obsidian; do ls app/public/assets/skins/$s | wc -l; done` — 모두 24.
- `git status --short app/public` — `skins/` 새 폴더만.
- 결과 이미지: `design-assets/skins-t01.png` — 행 = 보라 + 5종, 열 = player-dragon-0, breath-early-1, breath-leaf, breath-evo-3, breath-evo-16, breath-dragon-21, breath-wing-l, ult-dragon-flame, shop.png(축소). 배경 남색 (14, 20, 48). `open`으로 띄운다.

## Commit Message
```text
feat(skins): five dragon skins copied into the game assets

Plan: 2026-12-16-dragon-skins
Phase: P01-dragon-skins
Task: T01-skin-assets

- prepare-sprites.py copies the jade, ice, ember, pearl and obsidian variants
  into app/public/assets/skins/<skin>/ under the violet sprite names and sizes
- The Lv4-8 leaf is hue-turned per skin; a 512px shop portrait is added
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
