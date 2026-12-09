# Plan: UFO 적 디자인 — 꼬마 UFO·얼굴 사진 자리·드론 와이파이 파동

## Goal
- 보스를 뺀 모든 적(일반·돌진·방어·저격·요새 드론)이 "꼬마 UFO" 모양이 되고, 가운데 원형 얼굴 창에 외계인 얼굴이 보인다.
- 적 UFO 그림은 사용자가 준 참고 일러스트 2장을 잘라 쓴다(`design-assets/ufo-ref/`, 미리보기 `ufo-ref-preview-2.png`).
- `app/src/assets/faces/`에 사진을 넣고 빌드하면 적마다 무작위 사진이 얼굴 창에 들어간다(사진은 git 제외).
- 요새 드론은 4초마다 0.5초 모은 뒤 수직 아래로 와이파이 호 3겹을 내보낸다.
- 결정: [2026-12-09-ufo-enemies](../decisions/2026-12-09-ufo-enemies.md), 시안: `design-assets/ufo-concepts/ufo-concepts.png`

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `done ✅` | UFO 텍스처(회전 유지)·참고 그림 스프라이트, 얼굴 사진 굽기, 드론 와이파이 파동 | [P01](../phases/2026-12-09-ufo-enemies/P01-ufo-enemies/phase.md) |
