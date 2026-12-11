# Inky (잉키) — Study Pet

PC로 공부하거나 연구하는 동안 화면 구석에서 같이 있어 주는 학습 동반자 펫. 자세한 계획은 [docs/PLAN.md](docs/PLAN.md).

## 0.1.0 기능

- 투명·항상 위 펫 창 (잉키), 클릭하면 입력창, 드래그로 이동. 가만히 있을 때 깡총, 두리번, 기지개, 책 읽기, 손 흔들기, 졸기, 빙글, 화면 위 걷기 등을 한다
- 질문에 이미지를 붙여서 답변 (스트리밍, 공부 세션과 상관없이 언제든)
  - **📷 화면**: 누르는 즉시 지금 화면을 찍어 미리보기로 붙인다 (캐릭터는 잠깐 숨는다)
  - **✂︎ 영역**: 드래그로 영역을, 스페이스로 창을 골라 찍는다 (Esc 취소). 메뉴바의 "영역 찍어서 물어보기"도 같다
  - 이미지 붙여넣기(⌘V)·끌어놓기, 최대 4장. 미리보기의 ✕로 뺀다. 답을 받으면 파일을 지운다 (`attachments/`)
  - 화면 기록 권한이 없으면 질문을 보내지 않고 "설정 열기" 버튼을 보여 준다. 이미지를 못 보는 모델이면 보내기 전에 알려 준다
- 캐릭터 팩마다 이름(`name`)과 선택 항목 `persona`·`speech`가 있고, 대화·메뉴·패널이 고른 캐릭터 이름을 쓴다 (앱 이름은 Inky)
  - **Claude 구독 (기본)**: `@anthropic-ai/claude-agent-sdk`로 이 Mac에 로그인된 Claude Code 인증을 그대로 쓴다. API 키 불필요, 모델 sonnet/opus/haiku. 앱에 Anthropic API 키를 넣으면 API 과금으로 전환. SDK 내장 실행 파일을 못 찾으면 설치된 `claude`(`~/.local/bin/claude` 등)를 쓴다
  - OpenAI 호환 API (Ollama Cloud / 직접 입력): API 키 필요. 로컬 Ollama는 쓰지 않는다
  - 대화와 화면 요약에 제공자·모델을 따로 고를 수 있다
- **공부 세션 + 화면 요약 기록**: 메뉴바에서 세션을 시작하면 1분마다(설정 가능) 설정에서 허용한 앱의 앞 창을 찍어 선택한 요약 모델로 한 줄 요약하고 `timeline.jsonl`에 저장한다
  - 16×16 지문으로 직전 화면과 비교해 바뀌지 않았으면 요약 호출 없이 직전 기록을 이어 붙인다
  - 화면이 잠기면 바로, 입력도 화면 변화도 없이 5분이 지나면 자동 일시정지. 다시 입력이 생기면 잉키가 알려 주고 재개한다
  - 입력 없이 화면만 바뀔 때(강의 영상 등)는 3분 간격으로만 캡처·요약해서 사용량을 아낀다 (두 시간 모두 설정에서 변경)
  - 목표와의 관련도(on_task / related / off_task / break)를 기록하고, 몇 분째 딴 데 있으면 부드럽게 복귀를 제안한다
  - 자동 수집 허용 목록의 기본값은 비어 있다. 앱 이름이나 번들 ID가 정확히 일치해야 하며 제외 목록이 우선한다. macOS Vision이 이미지에서 비밀번호·인증 코드·결제 정보 등의 텍스트 패턴을 로컬 검사한다. 검사 실패나 탐지 시 해당 이미지를 모델에 보내지 않는다. OCR은 화면의 모든 민감한 정보를 식별할 수 없으므로 허용 목록에는 필요한 앱만 지정한다.
  - 수동 화면·영역 캡처와 붙여넣은 이미지도 로컬 검사를 거쳐 미리보기로 첨부된다. 자동 수집의 앱 허용 목록은 공부 세션에 적용된다.
  - 질문할 때 최근 기록을 맥락으로 쓴다
- **웹 검색 (TinyFish)**: 설정 → 웹 검색에 TinyFish API 키를 넣으면, 잉키가 필요할 때 알아서 검색하고 출처 URL을 붙여 답한다. 입력창의 🔎를 켜면 항상 먼저 검색한다
- **프로젝트 기억**. 설정 → 기억 저장에서 영속화를 켜면 `companion.sqlite`에 대화 텍스트와 프로젝트별 기억을 보관한다. 기억 탭에서 프로젝트를 만들고, 메모·선호·작업 기록·시간 알림을 추가하거나 검색·수정·삭제할 수 있다. 대화의 **기억에 저장**은 원래 사용자 발화를 근거로 남긴다. 꺼 둔 동안에는 대화와 기억이 이번 실행에서만 유지된다.
- **대화에서 폴더 작업**. 대화 상단의 **폴더 연결**이나 **폴더** 탭에서 여러 폴더를 추가한다. 선택한 대화 모델이 필요한 파일을 읽고 비교하며, 새 텍스트 파일을 만들거나 수정하고 같은 볼륨 안에서 파일을 옮길 수 있다. 펫과 대화 패널은 같은 대화를 공유한다. 파일을 변경하기 전에 대화에서 대상과 내용을 확인한다. **연결 해제**는 프로젝트의 폴더 목록만 바꾼다.
- **먼저 말 걸기**. 세션 재개, 과거 메모와 관련된 주제, 장시간 집중, 시간 알림에 반응한다. 대화·잠금·자리 비움과 최근 제안 횟수를 고려하며 펫의 **1시간 조용히**로 제안을 미룰 수 있다. 시간 알림은 Inky가 실행 중이고 해당 프로젝트가 선택된 동안 확인한다.
- 기본 SVG 잉키와 이미지 팩은 하나의 AnimationController가 시선·호흡·몸짓·표정 전환·프레임 재생을 함께 제어한다. 눈을 따라 머리와 몸이 부드럽게 움직이고, 표정과 포즈는 짧게 겹쳐 전환한다. 집중 중에는 작은 몸짓을 우선하며 대화·드래그가 시작되면 걷기를 멈춘다. macOS의 동작 줄이기 설정도 실행 중에 반영한다.
- 메뉴바 아이콘(🖋️● = 세션 중), 전역 단축키 `⌥Space` (안 되면 `⌘⇧Space`)
- API 키는 macOS Keychain에 저장. 스크린샷은 `~/Library/Application Support/dev.anselm.studypet/dev/shots`에 최근 20장, 최대 60분만 보관하고 자동 삭제 (설정에서 변경)

## 실행 (macOS)

```bash
# 1) Hutch 설치 (Electrobun 빌드 도구, 한 번만)
curl -fsSL https://hutch.blackboard.sh/hutch/install.sh | sh

# 2) 의존성 설치 후 실행
hutch run install
hutch run start
```

메뉴 막대의 🖋️에서 설정을 연다.
1. Claude Code에 로그인되어 있는지 확인한다 (터미널에서 `claude` 한 번 실행)
2. 대화·요약 제공자 **Claude 구독**, 모델 `sonnet` → **연결 확인** → **저장**
3. 화면 기록 권한을 허용하고 앱을 다시 실행한다 (개발 중에는 `hutch run start`를 실행한 터미널 앱에 권한이 필요할 수 있음)
4. 설정 → 화면 기록에서 허용할 앱을 등록하고 저장한 뒤 메뉴바 🖋️ → **공부 세션 시작**

구독 로그인 사용은 본인 Mac에서 본인 계정으로 쓰는 개인용 전제다.

## 구조

```
src/bun/          메인 프로세스 (창, 트레이, 단축키, 캡처, 세션·타임라인, LLM 호출, 설정)
src/bun/llm/      제공자 어댑터 (claudeSub: Agent SDK, openaiCompat) + router
src/shared/       Bun과 WebView가 같이 쓰는 RPC/타입
src/views/pet/    펫 창 (투명)
src/views/panel/  대화·기록·설정 패널
```

## 릴리스 설치 (/Applications)

```bash
scripts/make-signing-cert.sh  # (한 번만) 로그인 키체인에 로컬 서명 ID "Inky Local Signing" 생성
hutch run build            # stable 채널 빌드 → build/stable-macos-arm64/
scripts/install-app.sh     # 앱을 풀어 LSUIElement(Dock 숨김) 패치, "Inky Local Signing"으로 재서명, /Applications/Inky.app 설치
open "/Applications/Inky.app"
```

- 아이콘: `assets/icon.svg`(잉키) → `scripts/make-icon.sh` → `assets/icon.iconset` (electrobun.config.ts의 `build.mac.icons`).
- stable 데이터 폴더: `~/Library/Application Support/dev.anselm.studypet/stable/` (dev는 `.../dev/`).
- 앱 이름은 Inky(번들 ID dev.anselm.studypet, Keychain 서비스도 동일). 개발 실행은 Inky-dev.
- 패널 창 우클릭은 WebView 기본 메뉴 대신 앱 메뉴(ContextMenu)를 띄운다. 펫 창 우클릭은 아무것도 띄우지 않는다(입력창·선택한 글에서는 기본 편집 메뉴). 커서 따라 보기와 같이 쓰면 메뉴 항목이 동작하지 않아서 뺐고, 같은 명령은 메뉴 막대 아이콘에 있다.
- 서명: `scripts/make-signing-cert.sh`가 자체 서명 코드서명 인증서(CN `Inky Local Signing`, 10년, codeSigning 용도)를 로그인 키체인에 만든다. 개인 키는 임시 폴더에서만 만들고 지운다. 같은 ID로 서명하면 재설치해도 화면 기록 권한이 유지된다 (처음 한 번만 다시 허용). 시스템 신뢰 설정은 필요 없다.
- 서명 ID가 없으면 install-app.sh는 경고를 띄우고 ad-hoc(`-`)으로 서명한다. 이때는 재설치할 때마다 화면 기록 권한을 다시 켜야 할 수 있다.
- 확인: `codesign -dv --verbose=4 /Applications/Inky.app 2>&1 | grep Authority` → `Authority=Inky Local Signing`
