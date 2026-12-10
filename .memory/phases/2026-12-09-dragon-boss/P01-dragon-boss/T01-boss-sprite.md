# Task: T01 드래곤 보스 스프라이트 자르기(git 제외)

## Status: in_progress

## Goal
`python3 -I app/scripts/prepare-sprites.py`를 돌리면 `design-assets/dragon-boss-face-direct-photo-centered-elongated.png`에서 꼬리를 잘라내고 턱 아래 목 끝을 지운 보스 스프라이트 `app/src/assets/boss/boss-dragon.png`(480×448, RGBA)가 생긴다. 이 파일은 사용자 본인 사진이 들어 있어 git에 올라가지 않는다. T02가 이 파일을 게임에 붙인다.

## Decision Summary
- 결정 [D01](../../../decisions/2026-12-09-dragon-boss.md)(자르는 범위·그대로 적용), [D03](../../../decisions/2026-12-09-dragon-boss.md)(git 제외).
- 색 보정·배경 제거 없음: 원본이 이미 투명 배경(RGBA)이다. 기존 `clean()`(알파 < 40 → 0)만 적용해 가장자리 잡티를 없앤다.
- 출력 위치는 `app/public/assets/sprites/`가 **아니라** `app/src/assets/boss/`다. public 폴더 파일은 빌드에 무조건 복사되지만, src/assets는 T02의 `import.meta.glob`이 있을 때만 번들에 넣는다(없어도 404 요청이 생기지 않음).

## Implementation

### I01. `boss_dragon()` 추가

- Related Files:
  - `app/scripts/prepare-sprites.py` :: `BOSS_SRC`, `BOSS_OUT`, `BOSS_CUT`, `BOSS_NECK`, `BOSS_TEX`, `boss_dragon`, `main` — modify
  - `app/scripts/prepare-sprites.py` :: `clean`, `ROOT`, `SRC` — read-only(기존 헬퍼)

#### Details
- 모듈 상수(`UFO_SIZE` 정의 아래, `ufo_keyed` 위에 둔다):
  ```python
  # Boss: the user's dragon illustration (has the user's own photo: output is gitignored, see app/src/assets/boss/README.md)
  BOSS_SRC = 'dragon-boss-face-direct-photo-centered-elongated.png'  # 1086x1448, transparent
  BOSS_OUT = ROOT / 'app' / 'src' / 'assets' / 'boss' / 'boss-dragon.png'
  BOSS_CUT = 400  # source rows above this (the long tail) are dropped; wings start here
  BOSS_NECK = (530, 1277, 563, 1290)  # (x0, y0, x1, y1) source box: the dragon's neck tip under the chin, made transparent
  BOSS_TEX = (480, 448)  # texture px (2x): app/src/logic/bossArt.ts BOSS_ART.textureWidth/Height
  ```
- 함수:
  ```python
  def boss_dragon():
      src = SRC / BOSS_SRC
      if not src.exists():
          print('skip boss-dragon.png (no', src.name, ')')
          return
      a = np.array(Image.open(src).convert('RGBA'))
      x0, y0, x1, y1 = BOSS_NECK
      a[y0:y1, x0:x1, 3] = 0
      body = a[BOSS_CUT:]
      solid = body[:, :, 3] > 128
      ys = np.where(solid.any(axis=1))[0]
      xs = np.where(solid.any(axis=0))[0]
      box = (int(xs.min()), BOSS_CUT + int(ys.min()), int(xs.max()) + 1, BOSS_CUT + int(ys.max()) + 1)
      im = clean(Image.fromarray(a).crop(box).resize(BOSS_TEX, Image.LANCZOS))
      BOSS_OUT.parent.mkdir(parents=True, exist_ok=True)
      im.save(BOSS_OUT)
      print(BOSS_OUT.name, im.size, 'from box', box)
  ```
  - 측정값(2026-12-09 원본): 알파>128 박스 = `(14, 400, 1074, 1389)` → 1060×989. 480×448로 줄이면 가로·세로 배율이 0.4528 / 0.4530으로 같아 찌그러지지 않는다.
  - 박스 위쪽(y=400)은 꼬리 줄기를 가로로 자른 곧은 선이 된다. "이미지 그대로"라 페이드 처리는 하지 않는다.
  - 입(입술 가운데) 위치: 원본 (545, 1203) → 텍스처 (240, 364). 턱 끝: 원본 y 1277 → 텍스처 y 397. T02의 `BOSS_ART.mouthY = 364`가 이 값이다.
- `main()` 끝의 `ufo_sprites()` 다음 줄에 `boss_dragon()` 호출 추가.
- 맨 위 docstring 목록에 한 줄 추가: `- the boss dragon is cut from design-assets/dragon-boss-*.png into app/src/assets/boss/ (gitignored: it has the user's photo)`. 그리고 "Outputs are committed so the game build never needs Python." 문장 뒤에 ` (except the boss dragon)`을 붙인다.

### I02. 폴더 README와 git 제외

- Related Files:
  - `app/src/assets/boss/README.md` — new(커밋함)
  - `.gitignore`(저장소 루트) — modify

#### Details
- `.gitignore` 끝(`!app/src/assets/faces/README.md` 다음)에 추가:
  ```
  # boss art with the user's own photo: kept out of the public repo / GitHub Pages
  app/src/assets/boss/*
  !app/src/assets/boss/README.md
  ```
- `README.md` 내용(한국어):
  - 이 폴더의 `boss-dragon.png`가 있으면 보스(포격함·요새)가 드래곤 그림으로 나온다. 없으면 예전 도형 보스.
  - 만드는 법: 저장소 루트에서 `python3 -I app/scripts/prepare-sprites.py`(원본 `design-assets/dragon-boss-face-direct-photo-centered-elongated.png` 필요). 만든 뒤 dev 서버 재시작 또는 다시 빌드.
  - **git에 올라가지 않음**(본인 사진 포함, 저장소·GitHub Pages가 공개). 그래서 GitHub Pages 공개본에는 도형 보스가 보인다.
  - 회사 안에서만 쓰는 배포(Azure)를 만들 때: 배포 파이프라인이 비공개 저장소(예: Azure Blob Storage)에서 이 파일을 이 경로로 내려받은 뒤 `npm run build` 하면 배포본에 들어간다.

## Acceptance Criteria
- [ ] 스크립트 실행 후 `app/src/assets/boss/boss-dragon.png`가 480×448 RGBA로 생기고, 꼬리(원본 y<400)가 없다.
- [ ] 턱 아래 목 끝이 투명하다(텍스처에서 입 아래 턱 끝 바로 밑 가운데 픽셀 알파 0).
- [ ] 기존 커밋된 스프라이트(`app/public/assets/sprites/*`)는 바이트 단위로 바뀌지 않는다.
- [ ] `git status`에 `boss-dragon.png`가 나타나지 않고 `app/src/assets/boss/README.md`만 새 파일로 보인다.

## Validation
- `python3 -I app/scripts/prepare-sprites.py` — 마지막 줄 `boss-dragon.png (480, 448) from box (14, 400, 1074, 1389)`
- 픽셀 확인:
  ```bash
  python3 -I -c "
  from PIL import Image; im=Image.open('app/src/assets/boss/boss-dragon.png'); print(im.size, im.mode)
  print('neck', im.getpixel((240, 400))[3], 'mouth', im.getpixel((240, 364))[3], 'top-center', im.getpixel((240, 2))[3])"
  ```
  기대: `(480, 448) RGBA`, neck 0(원본 (545, 1283) = 지운 목 끝, 지우기 전에는 248), mouth 255 근처, top-center > 200(꼬리 잘린 단면).
- `git status --short app/public` — 출력 없음. `git status --short --untracked-files=all app/src/assets/boss .gitignore` — `README.md`와 `.gitignore`만.
- 결과 확인 이미지: `design-assets/boss-dragon-t01.png`(어두운 배경 위 원본 축소본 | 잘라낸 텍스처를 나란히, 잘린 선 y=400 표시)를 만들어 `open`으로 띄운다.

## Commit Message
```text
feat(boss): cut the dragon boss sprite (kept out of git)

Plan: 2026-12-09-dragon-boss
Phase: P01-dragon-boss
Task: T01-boss-sprite

- prepare-sprites.py drops the tail above the shoulders, clears the neck tip under
  the chin and writes app/src/assets/boss/boss-dragon.png (480x448)
- The sprite has the user's own photo: gitignored, README explains how to make it
  and how an internal deploy can supply it
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
