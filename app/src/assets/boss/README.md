# 보스 그림 (git 제외)

- 이 폴더에 `boss-dragon.png`가 있으면 보스(포격함·요새)가 드래곤 그림으로 나온다. 없으면 예전 도형 보스가 나온다.
- 만드는 법: 저장소 루트에서 `python3 -I app/scripts/prepare-sprites.py`를 실행한다. 원본 `design-assets/dragon-boss-face-direct-photo-centered-elongated.png`가 필요하다. 만든 뒤 dev 서버를 다시 켜거나 다시 빌드한다.
- **git에 올라가지 않는다.** 본인 사진이 들어 있고 저장소와 GitHub Pages가 공개이기 때문이다. 그래서 GitHub Pages 공개본에는 도형 보스가 보인다.
- 회사 안에서만 쓰는 배포(Azure)를 만들 때: 배포 파이프라인이 비공개 저장소(예: Azure Blob Storage)에서 이 파일을 이 경로로 내려받은 뒤 `npm run build` 하면 배포본에 들어간다.
- `boss-dragon-blood-1..4.png`: 얼굴 피 자국 오버레이(75/50/25/0% HP). `design-assets/boss-hp-persistent-face-damage-preview.png`에서 피 색만 뽑아 원본 얼굴 위치로 옮긴 것. 같은 스크립트가 만든다. 없으면 얼굴 피 없이 동작.
- `waxball-1..5.png`: 2차 보스 왁뿌볼의 HP 단계(100/75/50/25/0%), 424×424. `design-assets/waxball-boss-full-face-evolution-sheet.png`에서 같은 스크립트가 잘라 만든다. 실제 얼굴이 있어 git에 올리지 않는다. 다섯 장이 다 있을 때만 쓰고, 없으면 그려서 만든 3색 공이 나온다.
