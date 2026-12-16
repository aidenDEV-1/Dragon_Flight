# Decisions: 검은 보스 드래곤

- Date: 2026-12-10
- Status: Confirmed

## D01. 색 방향
- **Chosen**: A안 "흑룡" — 빨간 비늘과 자주색 그림자(색상 315°~360°, 0°~12°)만 검정·짙은 회색으로 바꾼다. 주황 날개막·보석(12°~28°), 금색 뿔·발톱, 얼굴 사진은 그대로 둔다.
- **Rationale**: 사용자가 시안 `design-assets/boss-black-concept.png`의 A를 골랐다. 주황·금색을 남겨야 밤하늘(남색 배경)에서 형태가 읽힌다.

## D02. 어디서 바꾸나
- **Chosen**: `app/scripts/prepare-sprites.py`의 `boss_dragon()`에서 원본을 자르기 전에 다시 칠한다. 게임 코드에서 setTint 하지 않는다.
- **Rationale**: Phaser tint는 곱셈이라 빨강을 검정으로 만들면 뿔·보석·얼굴까지 같이 어두워진다. 픽셀 단위로 색상을 골라 바꿀 수 있는 곳은 스크립트뿐이다. 깨지는 조각(`bossGore.ts` 조각 자르기)도 같은 텍스처를 쓰므로 자동으로 검게 나온다.

## D03. 얼굴 보호
- **Chosen**: 원본 좌표 타원 (548, 1150), 반지름 72×100 안은 바꾸지 않고 바깥 0.15 구간에서 서서히 바꾼다.
- **Rationale**: 입술이 빨간색 범위라 보호하지 않으면 입술이 검게 된다. 기존 `DMG_FACE_HOLE`(원 반지름 125)은 뺨 옆 빨간 비늘까지 덮어 붉은 점이 남는다(시안에서 확인).

## D04. 파일 관리
- **Chosen**: `boss-dragon.png`는 계속 git 제외. 커밋은 스크립트 변경뿐. 피 자국 오버레이 4장은 몸 색과 무관해 그대로.
- **Rationale**: 보스 그림에는 사용자 사진이 있다(`.gitignore`의 `app/src/assets/boss/*`).
