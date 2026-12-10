# Task: T01 명예의 전당 생김새 통일 + 탭 위치

## Status: done

## Goal
명예의 전당 '기록' 화면 배경에도 '순위' 화면과 같은 제목 틀·용 장식(윗부분)이 보이고, 두 화면 모두 순위/기록 탭이 y 676, 돌아가기가 y 722에 놓인다. 지금은 기록 화면에만 제목 틀이 없고, 순위 화면에서 탭이 7번째 칸에 붙어 있다.

## Decision Summary
- [D04](../../../decisions/2026-12-10-menu-polish.md): 기록 원본의 y 0~446(원본 px)을 순위 원본으로 덮어쓴 뒤 기존 `tall_screen`으로 맞춘다. 시안 design-assets/hof-title-fix-concept.png.
- [D05](../../../decisions/2026-12-10-menu-polish.md): `HOF_LAYOUT.tabY` 652 → 676, `backY` 700 → 722.

## Implementation

### I01. prepare-sprites.py: 기록 배경 윗부분 교체

- Related Files:
  - `app/scripts/prepare-sprites.py` :: `SCREENS`, `HOF_TOP_SEAM_Y`, `screen_backgrounds` — modify
  - `app/scripts/prepare-sprites.py` :: `tall_screen`, `cover_screen`, `SRC`, `SCREENS_OUT` — read-only

#### Details
- 지금 `SCREENS`는 `이름: (원본, 모드)` 2칸 튜플. 기록 항목만 3번째 칸(윗부분을 가져올 원본)을 받도록 바꾼다:
  ```python
  SCREENS = {  # output name: (source, mode[, source whose top replaces this one's])
      'title.jpg': ('dragon-main-menu-hof-background.png', 'cover'),
      'shop.jpg': ('dragon-shop-hof-background.png', 'cover'),
      'hof-rank.jpg': ('dragon-hall-of-fame-ranking-background.png', 'tall'),
      # the records sheet has no title frame: its top (title frame, banners, dragon bar) comes from the ranking sheet
      'hof-records.jpg': ('dragon-hall-of-fame-background.png', 'tall', 'dragon-hall-of-fame-ranking-background.png'),
  }
  HOF_TOP_SEAM_Y = 446  # source px: night sky between the dragon bar and the first row frame on both sheets
  ```
- `screen_backgrounds()`:
  ```python
  def screen_backgrounds():
      SCREENS_OUT.mkdir(parents=True, exist_ok=True)
      for name, (src, mode, *top) in SCREENS.items():
          im = Image.open(SRC / src).convert('RGB')
          if top:
              head = Image.open(SRC / top[0]).convert('RGB')
              assert head.size == im.size, (name, head.size, im.size)
              im.paste(head.crop((0, 0, im.width, HOF_TOP_SEAM_Y)), (0, 0))
          out = cover_screen(im) if mode == 'cover' else tall_screen(im)
          out.save(SCREENS_OUT / name, quality=88, optimize=True)
          print(name, out.size)
  ```
- 양옆 흐린 판(`tall_screen`)도 합친 그림으로 다시 만들어지므로 따로 할 일 없음.
- 함정: 스크립트를 돌리면 보스 그림(사진이 있는 로컬 파일, git 제외)·스프라이트도 다시 만든다. 같은 입력이면 바이트가 같으므로 `git status`에 `hof-records.jpg`만 바뀌어야 한다. 다른 파일이 바뀌면 원인을 찾을 것(커밋 금지).

### I02. HOF_LAYOUT

- Related Files:
  - `app/src/scenes/HallOfFameScene.ts` :: `HOF_LAYOUT` — modify

#### Details
- `tabY: 676, // under the last row on both sheets (the 7th rank row ends at y 630)`
- `backY: 722,`
- 그 외 코드는 그대로(탭·돌아가기 생성 코드가 이 상수만 읽는다).

### I03. e2e

- Related Files:
  - `app/e2e/hof.mjs` — modify (27행)

#### Details
- `await t.page.mouse.click(410, 652); // 기록 tab` → `await t.page.mouse.click(410, 676); // 기록 tab`
- 다른 e2e는 탭/돌아가기 좌표를 쓰지 않는다(grep 확인 완료: `652`는 hof.mjs 한 곳).

## Acceptance Criteria
- [ ] 기록 화면에 순위 화면과 같은 제목 틀 안에 '명예의 전당'이 보인다.
- [ ] 이음매(월드 y 약 205)에 눈에 띄는 끊김이 없다.
- [ ] 두 화면 모두 탭이 칸 아래(y 676)에, 돌아가기가 y 722에 있다.
- [ ] `git status`에 배경은 `hof-records.jpg`만 바뀜.

## Validation
- `python3 -I app/scripts/prepare-sprites.py` — `hof-records.jpg (1440, 1536)` 출력.
- `git status --short app/public` — `M app/public/assets/screens/hof-records.jpg`만.
- `cd app && npx tsc --noEmit && npx vitest run` — 통과.
- `node app/e2e/hof.mjs` — PASS (`hof-rank.png`, `hof-records.png` 생성).
- 결과 이미지: `app/e2e/out/hof-rank.png`과 `hof-records.png`를 나란히 붙여 `design-assets/hof-unify-t01.png`로 저장하고 `open`.

## Commit Message
```text
feat(screens): one look for both hall of fame pages, tabs moved below the rows

Plan: 2026-12-10-menu-polish
Phase: P01-menu-polish
Task: T01-hof-unify

- The records background takes the ranking sheet's top (title frame, banners, dragon bar)
- Tabs at y 676 and the back text at y 722 on both pages (they touched the 7th rank row)
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: f321656
