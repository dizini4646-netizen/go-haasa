# go-haasa
클릭 수로 별자리 랭킹을 높이는 고하아사입니다. 운명을 개척하세요

## 게임 방법

- 처음에 별자리를 선택하면 브라우저가 선택을 기억합니다.
- 1초마다 한 번 응원할 수 있습니다. 내 클릭은 화면에 즉시 표시되고 전체 순위는 5초마다 갱신됩니다.
- 직접 클릭하면 1 P씩 적립됩니다. 스킬로 늘어난 응원에는 추가 포인트가 붙지 않습니다.
- 한국 시간 자정에 일일 순위가 초기화됩니다. 누적 응원, 포인트, 강화 효과는 유지됩니다. 지난 순위는 달력에서 확인할 수 있습니다.

## 응원 스킬

| 즉시 응원 가격 | 추가 응원 | 영구 강화 가격 | 클릭당 증가량 |
| --- | --- | --- | --- |
| 100 P | 100회 | 200 P | +1회 |
| 300 P | 200회 | 400 P | +1회 |
| 500 P | 300회 | 600 P | +1회 |
| 700 P | 400회 | 800 P | +1회 |
| 900 P | 500회 | 1,000 P | +1회 |

100~400 P 스킬을 각각 한 번 이상 구매하면 나머지 스킬을 사용할 수 있습니다. 즉시 응원은 반복 구매할 수 있고, 영구 강화는 종류별로 한 번만 구매할 수 있습니다. 모두 강화하면 한 번에 6회씩 응원합니다.

| 잠금 상태 | 잠금 해제 후 |
| --- | --- |
| ![기본 스킬 3개 구매](docs/locked.png) | ![추가 스킬 6개 해제](docs/unlocked.png) |

위 화면은 테스트 데이터로 촬영했습니다.

## 실행 방법

Node.js 24에서 별도 패키지 설치 없이 실행합니다.

```sh
node server.mjs
```

브라우저에서 http://localhost:3000 을 엽니다. 기본 포트는 3000이며 PORT 환경 변수로 변경할 수 있습니다. SQLite 파일은 기본적으로 stars.db에 생성되며 STAR_DB로 경로를 지정할 수 있습니다. 배포 시 쓰기 가능한 영구 저장소가 필요합니다.

익명 사용자 ID로 기록을 구분합니다. 브라우저 데이터를 삭제하면 기존 기록에 다시 접근하지 못할 수 있습니다. 60초 넘게 전송이 지연된 클릭은 집계에서 제외됩니다.

현재 서버는 단일 Node.js 프로세스와 로컬 SQLite 파일을 사용합니다. GitHub Pages만으로는 순위 집계와 스킬 구매 기능을 실행할 수 없습니다.

## 리소스

- [승리의 그날까지](https://github.com/tillvictorycomes/TillVictoryComes-font) 웹폰트
- [Noto Sans KR](https://github.com/google/fonts/tree/main/ofl/notosanskr) 웹폰트 서브셋. 라이선스는 OFL.txt에 포함되어 있습니다.
- 1등 별 이미지 `winner.jpg`는 [Winner 1st star label design](https://www.magnific.com/free-vector/winner-1st-star-label-design_1146131.htm)의 가운데 별을 잘라 사용했습니다. Image by [starline](https://www.magnific.com/author/starline) on Magnific.
