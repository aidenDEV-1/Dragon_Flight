# Task: T01 드래곤 기체 밝기·대비·채도 보정

## Status: done

## Goal
드래곤 기체 스프라이트 4장(`player-dragon-0..3.png`)의 밝기·대비·채도를 조금 올려 어두운 배경에서 잘 보이게 한다. 사용자 요청: "드래곤 대비 조금 올려서 잘보이게 해줘."

## Decision Summary
- **D01 방식 — 스크립트에서 이미지 자체를 보정한다.** 런타임 효과(Phaser `preFX` 글로우, `setTint`)는 쓰지 않는다.
  - `preFX`는 WebGL에서만 동작하고 매 프레임 비용이 든다.
  - `setTint`는 곱셈이라 밝게 만들 수 없다. 또 피격·게임오버에서 쓰는 `setTint(0xff0000)`과 대시 잔상 `setTint(COLORS.pet)`과 충돌한다.
- **D02 값 — A안:** 밝기 ×1.35 → 대비 ×1.15 → 채도 ×1.15(이 순서), 테두리 없음.
  - 2026-12-07 미리보기에서 비교했다. 1px 밝은 테두리안(B·C)은 탁해 보이고, 크기가 47×58로 바뀌어 판정 맞춤을 다시 해야 해서 제외했다.
  - 평균 RGB: 현재 (92, 65, 87) → A안 (138, 90, 129).
- **범위:** 드래곤 4프레임만 보정한다. 브레스 탄·궁극기 불꽃은 그대로다(이미 밝은 색이라 대비 문제 없음).
- **원본:** `design-assets/`는 커밋하지 않는다(.gitignore). 스크립트는 로컬에서만 돌리고, 결과 PNG를 커밋한다.

## Implementation

### I01. 보정 함수 · 드래곤 프레임에 적용
- Related Files:
  - `app/scripts/prepare-sprites.py` :: `DRAGON_BOOST`, `boost`(신규), `main`의 드래곤 루프, 모듈 docstring; modify
#### Details
- import에 `ImageEnhance`, `ImageStat`을 추가한다: `from PIL import Image, ImageEnhance, ImageStat`
- 상수(`ALPHA_MIN = 40` 아래):
  ```python
  # the dragon is dark purple on a dark navy background: lift it a little (brightness -> contrast -> saturation)
  DRAGON_BOOST = {'brightness': 1.35, 'contrast': 1.15, 'saturation': 1.15}
  ```
- 함수(`fit` 아래):
  ```python
  def boost(im, brightness, contrast, saturation):
      """Brighter / punchier colors; alpha is kept as is."""
      alpha = im.getchannel('A')
      rgb = im.convert('RGB')
      rgb = ImageEnhance.Brightness(rgb).enhance(brightness)
      rgb = ImageEnhance.Contrast(rgb).enhance(contrast)
      rgb = ImageEnhance.Color(rgb).enhance(saturation)
      out = rgb.convert('RGBA')
      out.putalpha(alpha)
      return out


  def mean_rgb(im):
      """Mean RGB over visible pixels (for the log line)."""
      mask = im.getchannel('A').point(lambda v: 255 if v > 0 else 0)
      return [round(v) for v in ImageStat.Stat(im.convert('RGB'), mask=mask).mean]
  ```
  - **주의:** `ImageEnhance.Contrast`는 이미지 전체 평균 회색을 기준으로 한다. RGBA 그대로 넣으면 투명 픽셀(검정 0,0,0)이 평균에 섞인다. 그래서 RGB로 바꾼 뒤 적용하고 알파를 다시 붙인다. 투명 영역의 RGB가 바뀌어도 알파 0이라 보이지 않는다.
- `main()`의 드래곤 루프를 바꾼다. **리사이즈 뒤에** 보정한다(미리보기와 같은 순서).
  ```python
  for i, f in enumerate(frames):
      c = f.crop(union)
      w = round(c.width * h / c.height)
      frame = boost(c.resize((w, h), Image.LANCZOS), **DRAGON_BOOST)
      save(f'player-dragon-{i}.png', frame)
      print(f'  mean rgb {mean_rgb(frame)}')
  ```
  - `save()` 안의 `finalize`(alpha 1~39 제거)는 그대로 거친다. 보정은 알파를 바꾸지 않는다.
- docstring 목록에 한 줄을 추가한다: `- the dragon frames get a small brightness/contrast/saturation lift (DRAGON_BOOST) to read on the dark background`

### I02. 재생성 · 확인
- Related Files:
  - `app/public/assets/sprites/player-dragon-0..3.png`; regenerate
  - `app/e2e/effects.mjs`; read-only — 드래곤 체크(`h === 56`, body 14×26)는 크기가 같아 그대로 통과해야 한다. 고치지 않는다.
#### Details
1. 저장소 루트에서 `python3 -I app/scripts/prepare-sprites.py`를 실행한다.
   - 다른 출력(브레스 8장, `ult-dragon-flame.png`)도 다시 쓰인다. 입력·처리가 같으므로 `git status`에서 드래곤 4장만 바뀌어야 한다.
   - 다른 파일이 바뀌어 보이면 `git diff --stat`으로 확인한다. PNG 인코딩 차이뿐이면 `git checkout -- <file>`로 되돌린다.
2. 로그 확인:
   - 드래곤 4장이 모두 `(45, 56)`, `alpha1-39=0`이어야 한다.
   - `mean rgb`가 각 프레임 대략 R ≥ 130, G ≥ 85, B ≥ 120이어야 한다(현재 약 92/65/87).
3. dev 서버(5180)에서 `node app/e2e/run-all.mjs effects dash`를 실행한다. 스크린샷 `app/e2e/out/dragon-player.png`를 열어 배경 위에서 드래곤이 또렷한지 육안으로 확인한다.
   - 대시 잔상(라임 `setTint`), 무적 깜빡임(alpha), 게임오버 빨강(`setTint(0xff0000)`)은 텍스처를 곱하는 방식이라 그대로 동작한다.

## Acceptance Criteria
- [ ] 드래곤 4프레임이 전보다 밝고 선명하다. 평균 RGB가 약 (130 이상, 85 이상, 120 이상)이다.
- [ ] 스프라이트 크기 45×56, 판정 14×26, 날갯짓 애니메이션은 그대로다.
- [ ] 브레스 탄·궁극기 불꽃 이미지는 바뀌지 않는다.

## Validation
- `python3 -I app/scripts/prepare-sprites.py` — 드래곤 4장 `(45, 56) alpha1-39=0`, mean rgb 기준 충족
- `git status --short app/public/assets/sprites` — `player-dragon-0..3.png`만 변경
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs effects dash` — PASS, `dragon-player.png` 육안 확인

## Commit Message
```text
feat(player): brighten the dragon so it reads on the dark background

Plan: 2026-12-07-dragon-contrast
Phase: P01-dragon-contrast
Task: T01-dragon-brighten

- prepare-sprites lifts the 4 dragon frames: brightness 1.35, contrast 1.15, saturation 1.15 (size and hitbox unchanged)
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 7bf70c3
