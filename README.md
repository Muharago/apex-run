# 에이펙스 런

오리지널 3D 포뮬러 레이싱 시뮬레이션입니다. 빌드 과정 없이 HTML·CSS·JavaScript만으로 돌아갑니다.

## 실행과 배포
- 내 컴퓨터: `index.html`을 더블클릭하면 바로 실행됩니다.
- GitHub Pages: 이 폴더 내용을(아이콘과 `manifest.webmanifest` 포함) 그대로 저장소에 올리고 Settings > Pages에서 브랜치를 선택하세요.

## 조작
| 동작 | 키보드 | 게임패드 |
|---|---|---|
| 가속 / 브레이크 | ↑ ↓ 또는 W S | RT / LT |
| 조향 | ← → 또는 A D | 왼쪽 스틱 |
| ERS | Shift 또는 Space | A |
| 피트 요청 | P | X |
| 시점 | C | Y |
| 트랙 복귀 | R | Back |
| 수동 변속 | E 올림, Q 내림 | RB / LB |
| 배경음 켬·끔 | B | - |
| 전체 소리 / 일시정지 | M / Esc | - / Start |

## 휴대폰
- 메뉴의 `조작과 화면`에서 조향 방식(드래그, 좌우 버튼, 기울이기), 감도, 페달 도움(자동 가속, 자동 가속·감속)을 고릅니다.
- 기울이기는 https 주소로 열었을 때만 나옵니다. GitHub Pages는 https라서 됩니다.
- 아이폰 사파리는 전체 화면 버튼이 없을 수 있습니다. 공유 > 홈 화면에 추가로 실행하면 주소창 없이 열립니다.

## 기록 저장
- 경기 결과 화면이나 기록실에서 기록마다 한마디(40자)를 남기고 고칠 수 있습니다.
- 완주한 레이스(최근 200개)와 서킷·노면별 최고 랩 10개가 브라우저에 자동 저장됩니다.
- 브라우저 데이터를 지우면 함께 사라지니, 기록실의 `백업 코드 복사`로 보관하세요. 다른 기기에서는 `코드로 불러오기`를 쓰면 됩니다.

## 온라인 랭킹
`FIREBASE.md` 순서대로 한 번만 설정하면 열립니다. 설정 전에도 게임은 그대로 됩니다.

## 파일 구성
| 파일 | 내용 |
|---|---|
| `js/config.js` | 출력, 접지력, 타이어, 팀, AI 난이도 등 숫자 설정 |
| `js/track.js` | 서킷 꼭짓점 목록(`G.TRACKS`)과 레이싱 라인 계산 |
| `js/physics.js` | 차량·타이어 물리, 충돌 |
| `js/ai.js` | AI 주행, 피트 전략 |
| `js/carmodel.js` | 차량 3D 모델과 도색 |
| `js/world.js` | 하늘, 조명, 노면, 배경 |
| `js/render.js` | 반사, 블룸, 화면 효과, 그래픽 품질 |
| `js/fx.js` / `js/audio.js` | 물보라·연기 / 합성 사운드 |
| `js/records.js` / `js/mobile.js` | 기록 저장·백업 / 전체 화면, 기울기, 진동 |
| `js/online.js` / `js/firebase-config.js` | 온라인 랭킹 / 연결 설정값 |
| `js/music.js` | 배경음 재생과 곡 목록 (`audio` 폴더의 mp3) |
| `js/input.js` / `js/ui.js` / `js/main.js` | 입력 / 화면 표시 / 경기 진행 |
| `firestore.rules` / `firebase-check.html` | 보안 규칙 / 연결 점검 페이지 |
| `lib/firebase-13.js` | Firebase 13.5.1 중 필요한 부분 (Apache 2.0) |
| `lib/three-r170.js` | 3D 라이브러리 Three.js r170 (MIT) |

테스트용으로 브라우저 콘솔에서 `__game`을 쓸 수 있습니다. 예: `__game.auto = 0.93` 은 자동 운전, `__game.auto = 0` 은 해제.
