# UFC 챔피언 훈련 프로그램 PWA

현역 UFC 챔피언 11명(남자 8체급 · 여자 3체급)의 훈련 프로그램을 정리한 설치형 PWA입니다. (기준일 2026-12-30)

- 라이브: https://ufc-champ-training.pages.dev
- 오프라인 동작: 서비스 워커(`sw.js`)가 앱 셸과 데이터를 캐시합니다. 체육관에서 데이터가 꺼져 있어도 열립니다.
- 모든 콘텐츠는 `deliverables/ufc-champions-training/README.md` 와 `fighters/*.md` 11개 파일의 원문을 그대로 옮겼습니다.

## 기능

- **홈**: 남자 8 / 여자 3 체급 필터, 목표별 필터(입문·체력·타격·레슬링·주짓수·유도·킥복싱·스파링·데이터·재활), 목표별 추천 배지, **내 메인 챔피언 지정**(localStorage, 다음 접속 시 상단 고정)
- **선수 상세 6개 탭**: 요약·스타일 / 하루 시간표 / 주별(7일) / 월별(4주) / 연별(12개월) / 부상·출처
- **주별(7일)**: 선수 원본 모델 ↔ 일반인 축소판 토글, 요일별 완료 체크, 오늘 루틴 진행률(하위 항목 체크), 모두 localStorage 저장
- **라운드 타이머**: 3분·1분×5R / 5분·1분×5R / 3분·30초×8R 프리셋, 시작·일시정지·리셋, 라운드/휴식 알림음
- **오늘 세션 RPE**: 1~10 선택 + 메모, 최근 7회 기록과 평균 표시
- **표기 정직성**: 원문의 `[확인됨]`(공개 출처로 확인) / `[재구성]`(일반인용으로 체계화) 배지를 모든 화면에 유지
- **가이드·안전** 화면: README 전체(챔피언 명단, 목표별 추천, 8주 사용법, 정직성, 출처, 안전 고지)
- **뒤로가기**: `history.pushState` / `popstate` 기반 라우팅 (`/`, `/fighter/<id>?tab=<tab>`, `/guide`)

## 홈 화면에 추가 (안드로이드 크롬)

1. 크롬에서 https://ufc-champ-training.pages.dev 접속
2. 오른쪽 위 **⋮** 메뉴 → **홈 화면에 추가** (또는 주소창의 설치 아이콘)
3. 홈 화면의 **챔프훈련** 아이콘으로 실행 → 전체 화면 앱처럼 열리고 오프라인에서도 동작

아이폰 사파리: 공유 버튼 → **홈 화면에 추가**

## 구성 파일

| 파일 | 역할 |
|---|---|
| `index.html` | 앱 셸, manifest·theme-color·아이콘 연결 |
| `styles.css` | 다크 스포츠 UI (모바일 390×844 우선, 720px 이상 데스크톱) |
| `app.js` | 라우팅·화면 렌더·localStorage·타이머·RPE |
| `data.js` | 11명 원문 마크다운을 구조화한 데이터 (`window.UFC_DATA`) |
| `manifest.webmanifest` | PWA 매니페스트 (standalone, 테마 #0b1017) |
| `sw.js` | 오프라인 캐시 서비스 워커 (`ufc-champ-v1`) |
| `icons/` | icon-192, icon-512, icon-512-maskable, apple-touch-icon(180) |
| `_redirects` / `_headers` | SPA 폴백, 보안·캐시 헤더 |

## 데이터 빌드

`work/ufc-pwa/build_data.py` 가 `deliverables/ufc-champions-training/` 의 마크다운을 엄격 파싱해 `data.js` 를 만듭니다. 표·인용·목록·문단 중 어느 블록에도 들어가지 않는 줄이 있으면 빌드가 실패하므로 원문 유실이 없습니다.

```bash
python3 work/ufc-pwa/build_data.py
```
