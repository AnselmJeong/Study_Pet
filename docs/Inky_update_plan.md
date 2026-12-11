# **Study_pet(Inky) × OpenAmika: AI Companion 발전 가능성 검토**

## **1. 결론: Inky를 단순한 Desktop Pet에서 Personal AI Companion으로 발전시키는 것은 충분히 가능하다**

검토 기준: 2026년 11월 17일 · [OpenAmika GitHub](https://github.com/zeekk0/OpenAmika?utm_source=chatgpt.com)

제가 생각하는 Inky의 발전 방향은 **OpenAmika처럼 살아 움직이면서, 개인의 일상과 연구·개발 업무를 이해하고, 필요할 때는 Codex 같은 AI 에이전트와 협력하는 데스크톱 동반자**이다.

이를 위해 필요한 기술은 크게 세 가지다.

1. **Embodiment(체현)**: 표정, 시선, 몸짓, 음성과 움직임을 자연스럽게 결합한다.
2. **Persistent Identity & Memory(정체성과 장기기억)**: 매번 새롭게 대화하는 AI가 아니라, 과거의 경험과 사용자의 업무 맥락을 유지하는 존재로 만든다.
3. **Agentic Integration(에이전트 통합)**: Inky가 직접 모든 일을 처리하는 대신 Codex나 다른 에이전트에게 작업을 위임하고, 결과를 사용자에게 전달하도록 한다.

핵심은 이 세 기능을 별도의 모듈로 설계하는 것이다.

다만 이번 검토에서는 `/Volumes/Aquatope/_DEV_/Study_Pet`에 직접 접근할 수 없었다. 따라서 Study_pet의 기존 소스코드나 프레임워크를 확인한 상태는 아니다. 사용자가 설명한 현재 기능을 기준으로 비교하며, 구체적인 코드 변경 가능성은 별도로 구분하겠다.

## **2. OpenAmika는 무엇을 잘 구현했는가?**

[デスクトップマスコット「伺か」風の雑談botをAIにつくらせてみたの進捗（4） Ghost切り替え機能の基礎組込み｜くさりかけのらいむ](https://images.openai.com/static-rsc-4/DHUKIPt1yJGH32PLQ-2L2BuZuyBJBTCbzaIhKMkcW7jMqGEugf17OjT1CMwiu-aL9GNeg_FspIgeGQHCsHFE-gcG-JgCBfBXUQf9uj0K48AjfxB8G_UDYxsSV4mTA-1FpebiJBNhgaLj5TkdPNgH9Oq8MQRRPUNOlS9bipUPg8o?purpose=inline)

[数字人新玩法：开源项目AIRA打造AI伴侣，给你的桌面养一个专属宠物_人工智能_芥子茉-AtomGit开源社区](https://images.openai.com/static-rsc-4/bBkEZ7wnxSmfSpwuxMjkdGXKAzYRaBJTbKauICCKSU6OPRVuMvDh1h782RC38UgApNuAp5oiZvnHk-9Vh3ZcgXVUcejg4rTMYZKzgTWyyD9aNOAATMCy5emct_2Khum0Z7cgpAkx2Cz4wQvpal5tvkz-RUqvgXDlrwrnt9J-fxE?purpose=inline)

[desktop-homunculus - notelm - BOOTH](https://images.openai.com/static-rsc-4/86CsLuD2bJWtbUQHu6Zwvrr_IjRUx352PYkXIcdOKYfYtGmZX2B8gAEzaYiDwrwI8sWyVX_nGnihH8hfPMo4SIWVrJOVzmtFpOzmEt37KRhJ57xt9vwwUYL4dtlrXouZbPDfr7YBwmHMc1Lz6-xon9zwr0vlbZQGso1harPX-fw?purpose=inline)

[デスクトップマスコット「伺か」風の雑談botをAIにつくらせてみたの進捗（３） ユーザー情報の記憶と会話デッキの追加｜くさりかけのらいむ](https://images.openai.com/static-rsc-4/eRLRd0xkRf-LoMmCpCNOkOElBRdNEov64L5rpkjDQgLJeNqv6sXdRwfq4qrD8gysAoKhhDxGJD5hp92ZZE3tGwpDm5zTzh0OocBELswddVjGPIhCbmt19ERHbpWA2haCvnRIzUJOAMaxRdhAy4mdlAV_xUglCTTOUikbRsr6Ltk?purpose=inline)

[Project Overview | Open LLM Vtuber](https://images.openai.com/static-rsc-4/GzzUTT8jvTDDyJ_K5Coakrh9zwqFzB4wLml9FLS3l876wTG9G_vKD3a0t_3Cr1Reg7BT_jmnHHG2cBQwsDKSpA9VC66zwVZlH-8IKJcCzgJDMYXgvyV1VqynipQmLIRoL7T4GUTEexJNhWYzBJ4iGxtBaTLP3GEvE7Em6HcIP1w?purpose=inline)

[MateEngine - かわいいインタラクティブデスクトップアニメガールアプリ - MateEngine - BOOTH](https://images.openai.com/static-rsc-4/GVXsHcBrXaR1Srx9uwDCRFV_8AlD2-mYWq1VrDlP3AeCvWvUq6N8AijH_GobqmY8IZAhuVlO5mWxsd174FI0l5HYvtDHOSQGqzBzx6TSbc-2SNC0UAX-r4jiXk84vSv7463gcfo8fpzQd9OIzNKN-WkCbhDZz3nfg67NVmAahoA?purpose=inline)

[Kanban Desktop，在Linux桌面放一隻Live2D桌寵！支援連接語言模型 · Ivon的部落格](https://images.openai.com/static-rsc-4/osEYDBrso2dWXWSGtwmEN6kwXTCpzjEmFL47O8vkp-Bb6h4uYakhxX6FkuJmGcAScvIsLt9Onfkcqk6BPGCWMQbsVfKf__VJFStwarkYHFqrz7kmfY3NWKS6X55XJ8_9o09ZHFT1u35EafKmCNRY7u-wWhjc2VZYDEu2_VsRy0c?purpose=inline)

[Ai Desktop Companion/Assistant/Pet by DeltaBlade](https://images.openai.com/static-rsc-4/1hPbM7SmW4WzLsS4NrPNla7gMmkx4EBiBlrsmJRryO-oRV1PL3PLqvAZy9l3m_GyE7s3tVYAlqFoOAsfB0vtNwmrRAUuoqb7NMFzQD7DYZa98UiEoGYUu-M6-9zyPh-AmCdGTDjqnz2QI_rsdXErLDknVI8xBu-EYlvT7eu5NyY?purpose=inline)

[Molili AI Friends: Your AI Desk Pal on Steam](https://images.openai.com/static-rsc-4/rP50d0T0ecy-NrTA2rIbWPmpBjr2gsVa1Jto68zihD0NUUWlMs0TZhTegFx5_SRWsPaBt53ooPk4v_qVkVhV3J-3xyF81lj952qH-kq-rATxJ_mpzjMokNr_V7lAPeMP9BmtKd6u7SDhzi7ZqBZletfQfD6qegLuU509lcTeGt8?purpose=inline)

[【伺か】誰でもうちの子をAI化できるテンプレートを作った【SSP】 -- 異風堂々](https://images.openai.com/static-rsc-4/dhlhzxrcR6z7oplQYwLuJrQu8_stu3HSQD1BiV2mlNNU-6whkkTxpFubP1kdrx-CGbDzUBA8-qjxaeYj79FXHoV5wIJcIyHy--OpWTr-842rlyrWQf1upnEgUtqFdDG9lrlw5Qir9AZwTGG03-DrvI9RwOloG0MNQzbhgOO_cWs?purpose=inline)

OpenAmika는 단순히 LLM의 답변을 애니메이션 캐릭터로 표현하는 프로그램이 아니다. 표정, 동작, 목소리, 기억, 대화, 외부 도구 실행을 연결하는 비교적 완성도 높은 파이프라인을 갖추고 있다.

특히 실제 저장소에서 확인되는 특징은 다음과 같다.

| 구성 요소     | OpenAmika 구현                                 |
| ------------- | ---------------------------------------------- |
| 캐릭터 렌더링 | Live2D Cubism                                  |
| 표정과 행동   | 69개 감정·화법 태그, 25개 표정, 142개 모션     |
| 음성대화      | STT + LLM + TTS 스트리밍                       |
| 감정 표현     | 대화 문장마다 감정 지정, 음성·얼굴·동작 동기화 |
| 장기기억      | 발화 근거를 보존하고 하이브리드 검색           |
| 행동 결정     | 즉각 반응, 깊은 응답, 별도 성찰 모델           |
| 외부 에이전트 | MCP와 Hermes·nanoMuse 연결                     |
| AI 모델       | OpenRouter, Ollama 등                          |
| 지원 환경     | 공식 로컬 설치는 Windows/NVIDIA 중심           |

이는 저장소의 개발자용 아키텍처 문서와 실제 구성 요소에 근거한다. 

GitHub+1



중요한 제약도 있다. OpenAmika의 Live2D 캐릭터와 음성 모델은 개인 사용 중심의 별도 라이선스가 적용된다. 따라서 **코드 구조와 기법은 참고하되, 캐릭터 자산을 Inky에 그대로 복사하는 방식은 피해야 한다.** 또한 Windows/CUDA에 의존하는 구성 요소는 macOS에서 그대로 작동하지 않는다. 

GitHub



## **3. 실제 Study_pet 소스코드와 비교한 결과**

연결된 GitHub에서 `AnselmJeong/Study_Pet`을 찾아 README, 캐릭터 렌더링, 대화 처리, 화면 기록, 설정 파일을 확인했다. 로컬 설치본과 GitHub 버전이 완전히 동일한지는 확인할 수 없지만, 적어도 저장소에 구현된 기능은 생각보다 상당하다.

### **Inky에는 이미 좋은 기반이 있다**

| 기능              | Study_pet 현재 코드               | 발전 방향                 |
| ----------------- | --------------------------------- | ------------------------- |
| macOS Desktop Pet | Electrobun + React                | 유지                      |
| 기본 Inky         | SVG + CSS 애니메이션              | 자연스러운 연속 동작 추가 |
| 다른 캐릭터       | PNG 프레임·Sprite Sheet 팩        | Live2D 렌더러 선택적 추가 |
| 시선 추적         | `useGaze.ts` 구현                 | 눈동자·머리·몸의 연동     |
| 대화              | 최근 12개 메시지를 LLM에 전달     | 세션 유지·장기기억        |
| 저장              | 대화는 메모리에만 존재            | SQLite 영속 저장          |
| 화면 인식         | 캡처와 1분 간격 요약              | 현재 작업 맥락 추론       |
| 먼저 말 걸기      | 무작위 간격의 농담·격려           | 실제 사건 기반 제안       |
| AI 제공자         | Claude Agent SDK, OpenAI 호환 API | Codex Agent 별도 연결     |
| 외부 작업         | TinyFish 웹 검색                  | MCP·Agent 실행·결과 추적  |

여기서 한 가지 중요한 사실을 발견했다.

**Inky에는 이미 제한적인 멀티턴 대화 기능이 있다.** `src/bun/chat.ts`에서 최근 12개 메시지를 다음 LLM 요청에 전달한다. 그러나 `history`가 메모리 내 배열이므로 앱을 재시작하면 사라지고, 프로젝트나 사용자의 지속적인 경험을 표현하지는 못한다.

따라서 대화 엔진을 처음부터 개발할 필요는 없다. 현재의 `chat.ts`를 확장하면 된다.

또한 `context.ts`는 30일간의 화면 활동 타임라인을 `timeline.jsonl`에 보존한다. 이는 일반 AI Companion보다 Inky가 갖는 중요한 차별점이다. **Inky는 사용자가 무엇을 하고 있는지 이미 부분적으로 알고 있다.** 부족한 것은 이를 사용자의 장기 목표 및 과거 대화와 연결하는 능력이다.

### **기본 Inky와 OpenAmika의 캐릭터 구현 차이**

[大ぴちょんくん【公式】 (@pichonkun_photo) on X](https://images.openai.com/static-rsc-4/C66bdAFRf-TlPpBcLvnsluT6KAP1qy9dUxAhrZrDnbTeDBlivlmqO3oT-FvsRbjsVAkeoELpK9rwQmws8I404HyEcJzSIrwJqr3GG5QnRKNEE8TIAin1nPoi22vV8xMstptCX3L0VD-v_4Yo4eMS4Q2ykeEanwYwP81wrkUn8G0?purpose=inline)

**Inky 방식**

SVG 도형 + CSS transform + 상태별 눈·입 변화

[Live2D Rigging | Full Body by senaloli (@senaloli) | VGen](https://images.openai.com/static-rsc-4/j3mMjHTEMp0FhvEYc9JddlJhi__7d94QPBwrvT52IYd4JUuZqk7rTNXt8_3I8icmMDzuHOFEo_AIznVma9xgeJ6i_3SxVZtgFcpUxyyfqmwdQCb_covAKA2D5y9Eyg_IVWfRZtaCucJGsstgEnd1G5VdsVi3CfzrD2uiJZVBcFI?purpose=inline)

**OpenAmika 방식**

Live2D 파라미터 + 모션 파일 + 표정 전환

위 이미지는 두 렌더링 방식을 설명하기 위한 참고 이미지이며, 실제 Inky와 OpenAmika의 정확한 화면 캡처는 아니다.

Inky의 기본 캐릭터는 `src/views/common/Inky.tsx`에 SVG로 정의되어 있다. 원형에 가까운 잉크 몸체, 눈동자, 표정별 눈 모양, 책 읽기 동작이 모두 코드로 구성되어 있다.

이 구조는 Live2D보다 표현 범위는 좁지만, 작은 데스크톱 펫을 만드는 데는 오히려 유리한 면이 있다. 간결하고 GPU 부담이 적으며 개별 신체 부위를 프로그래밍으로 제어하기 쉽다.

**따라서 기본 Inky를 Live2D로 전면 교체할 필요는 없다.** 기존 SVG 캐릭터의 움직임을 개선하고, 새로운 캐릭터 팩에는 Live2D를 지원하는 이중 렌더링 구조를 추천한다.

## **4. 표정과 움직임을 어떻게 자연스럽게 만들 것인가?**

여기서는 OpenAmika의 가장 중요한 설계 원칙을 가져올 수 있다.

OpenAmika는 LLM이 생성한 문장에 감정 태그를 붙이고, 해당 문장의 음성이 재생되는 순간 Live2D 표정과 모션을 실행한다. `ui/live2d-engine.js`에서는 이 동기화와 별도로 눈동자, 입 모양, 대기 동작을 제어한다.

Inky에도 이를 응용할 수 있다. 다만 69개의 감정 상태를 그대로 구현하기보다는, **움직임을 여러 독립적인 계층으로 나누는 것**이 훨씬 중요하다.

### **권장: Layered Animation System**

동일한 기본 캐릭터에서 얼굴 파라미터만 변화시키는 개념도

| 계층                | 역할                                   | Inky 적용                |
| ------------------- | -------------------------------------- | ------------------------ |
| Base motion         | 숨쉬기, 미세한 흔들림, 몸의 탄성       | 상시 실행                |
| Attention           | 커서, 화면 변화, 작업 중인 창에 반응   | 기존 `useGaze` 확장      |
| Facial expression   | 기쁨, 호기심, 걱정, 졸림 등            | 눈·입·몸 형태 연동       |
| Gesture             | 끄덕임, 고개 갸웃, 기지개, 책 읽기     | 기존 `PetAction` 개선    |
| Speech animation    | 발화 타이밍과 입 움직임                | 텍스트·TTS 이벤트와 결합 |
| Contextual behavior | 집중 중 조용히 관찰, 작업 완료 시 반응 | 활동 타임라인과 연결     |

자연스러운 움직임을 만드는 세부 요소도 중요하다.

현재 `PetApp.tsx`는 8~20초 간격으로 무작위 행동을 선택한다. 이 방식은 구현이 단순하지만, 일정 시간마다 정해진 동작을 반복하는 느낌을 줄 수 있다.

대신 캐릭터의 시선, 표정, 몸짓을 각각 다른 시간 척도로 변화시키고, 스프링 보간(spring interpolation)을 이용해 동작 사이를 부드럽게 연결하는 것이 좋다. 눈 깜빡임의 불규칙성, 시선이 이동한 직후 머리가 조금 늦게 따라오는 현상, 움직임이 끝난 뒤의 미세한 흔들림 등이 중요하다.

또한 LLM 응답마다 반드시 움직일 필요는 없다. 예컨대 사용자가 진지한 연구 질문을 던졌을 때는 Inky가 잠시 시선을 멈추고 생각하는 표정을 짓는 편이 과장된 환호 동작보다 자연스럽다.

### **Live2D를 도입할 가치가 있는가?**

[顔のXYがようやく完結！輪郭・目・鼻・口に立体感（パース）をつける自分流まとめ｜愛（live2Dの習得記録）](https://images.openai.com/static-rsc-4/N8bI3Vh8Erx8zY7_wv7YSGjk9DTsRkP5bLY8hKSXUlm9UWgW95OA8mUAZ7-kRi336D2EvwZoetxIN-nSlukHrZ8gvm2F7vsRYiw5fn67eiitBtAWWatX7zz_Sh2O6fqGnDrJGq0xk3n7ecM1_mSWa7leqLnkwdGWTh658ropfYw?purpose=inline)

**Live2D 방식**

얼굴·머리·머리카락·몸의 연속적 변형과 정교한 표정에 유리하다.

[How to Create Sprite Sheets with AI using Gemini and Nano Banana ( AI Workflow Guide)](https://images.openai.com/static-rsc-4/qmnMO1J8XfAAJdXhbW6XLYgGvBIt1_mrM_ln49l1yZ7oi6sluRDomXWI0pRu7l4T-btaFq24SI4lQDWM3VnPbJsc5uYKom79ElPeVBKhVYqqnu2Itz1xSEwdfBVWIZQlyMD9x2z6LLGcNk_WBOvjId8IxIQBy06RdMhsLuLf0Zo?purpose=inline)

**SVG 방식**

단순한 마스코트의 부드러운 변형, 작은 화면, 낮은 실행 부담에 적합하다.

Inky의 경우 SVG만으로도 상당한 품질 향상을 달성할 수 있다고 판단한다.

새로운 애니메이션 엔진은 `AnimationController`를 독립 모듈로 구성하고, `SVGRenderer`, `SpriteRenderer`, `Live2DRenderer`가 동일한 감정 및 동작 이벤트를 받아 처리하도록 설계하면 된다.

Live2D는 Web용 SDK가 있으므로 macOS의 WebView와 결합할 수 있다. 다만 실제 Electrobun의 WKWebView 환경에서는 WebGL, 투명 창 합성, 리소스 경로 등을 검증해야 한다. Live2D SDK를 포함한 앱의 배포 라이선스도 별도로 확인해야 한다. 

Live2D Cubism+2



## **5. Inky에 영속적 Memory를 구축하는 방법**

OpenAmika가 특히 참고할 만한 부분이다.

OpenAmika는 과거 대화를 단순 요약해서 저장하는 대신, 발화에서 사실을 추출하고 원래 문장과 연결해 보존한다. 검색은 BM25와 BGE-M3 임베딩을 결합한다. 새로운 정보가 기존 사실을 정정하면 과거 기록을 완전히 삭제하지 않고, 현재 유효한 사실을 갱신한다.

Inky에도 이러한 **Evidence-based Memory** 구조를 추천한다.

그러나 Inky에는 연구·개발 환경이라는 특성이 있으므로 기억을 구분해야 한다.

| 기억 종류      | 저장할 내용                          | 활용                |
| -------------- | ------------------------------------ | ------------------- |
| Conversational | 과거 대화 및 질문                    | 지난 대화 이어가기  |
| Semantic       | 장기 선호, 반복적 지시, 안정적 사실  | 개인화된 답변       |
| Episodic       | 특정 날짜에 수행한 작업과 경험       | 며칠 전 작업 기억   |
| Project        | 프로젝트별 목표, 결정, 진행 상태     | 연구·개발 업무 지원 |
| Prospective    | 앞으로 해야 할 일, 약속, 예정된 작업 | 적절한 시점에 알림  |

예를 들어 오늘 어떤 논문의 이론적 문제를 검토했다면, Inky는 해당 논문을 읽었다는 사실과 주요 검토 내용을 저장할 수 있다. 다음 날 같은 논문을 다시 열었을 때 다음처럼 반응할 수 있다.

> 어제 이 논문에서 개념 정의가 모호하다고 했었지. 오늘은 그 부분을 계속 보는 거야?

이때 중요한 것은 화면 인식만으로 사용자의 생각을 추측하지 않는 것이다. 실제로 대화에서 언급했거나 명시적으로 저장한 문제만 기억으로 취급해야 한다.

### **권장 구현**

현재의 `timeline.jsonl`은 유지하면서, SQLite를 영속적 데이터 저장소로 도입한다.

대화 기록, 프로젝트, 메모리 항목, 작업 및 리마인더를 별도의 테이블로 관리하고, SQLite FTS5로 키워드 검색을 수행한다. 의미 검색은 추후 로컬 임베딩과 벡터 인덱스를 연결하면 된다.

모든 기억에 `source`, `timestamp`, `confidence`, `scope`, `validity`를 부여하는 것을 추천한다.

특히 기억을 저장할 때에는 LLM이 추출한 후보를 무조건 사실로 확정하지 않아야 한다. 일시적인 의견은 장기적인 취향으로 저장하지 않고, 사용자가 정정한 정보는 현재 기억에 반영해야 한다.

사용자에게는 **Inky가 무엇을 기억하는지 열람·수정·삭제할 수 있는 Memory 패널**을 제공하는 것이 좋다.

## **6. Codex Bot 또는 에이전트와 연결할 수 있는가?**

가능하다. 실제로 기존 Study_pet의 `docs/PLAN.md`에도 `@openai/codex-sdk`를 이용한 Codex 구독 어댑터가 이미 계획되어 있다.

다만 여기서는 두 기능을 분리해야 한다.

**Codex를 대화용 LLM으로 사용하는 것**과 **Codex를 작업을 수행하는 에이전트로 사용하는 것**은 다르다.

후자를 구현하는 데에는 OpenAmika의 도구 계층이 유용한 참고 사례다. OpenAmika는 Hermes Agent와 nanoMuse를 별도 프로세스로 실행하고 MCP 브리지를 통해 작업을 전달한다. 작업 상태 확인, 질문 응답, 승인 및 취소 인터페이스도 갖추고 있다.

Codex는 현재 공식적으로 SDK와 App Server 인터페이스를 제공한다. App Server는 스레드 생성, 이벤트 스트리밍, 승인 요청, 세션 재개가 가능한 JSON-RPC 인터페이스다. 한편 예전의 `codex mcp-server` 방식은 제거되었으므로 그것을 새 통합의 기반으로 선택해서는 안 된다. 

OpenAI Developers+2



### **제안하는 Inky–Bot 연동 구조**

**Inky — User Interface**

대화 · 표정 · 상황 인식 · 승인 요청

**Companion Core**

Dialogue Manager · Memory · Context · Action Policy

**Agent Bridge**

작업 위임 · 진행 상태 · 승인 · 결과 수신

Codex

SDK / App Server

Claude

Agent SDK

Other Bots

MCP / HTTP

**Local Workspace / Connected Services**

프로젝트 파일 · Git · 문서 · 일정

여기서 Inky는 Orchestrator이자 대화 상대가 된다. 실제 파일 수정이나 개발 작업은 Codex에 맡긴다.

예를 들어 사용자가 "Study_pet 코드에서 메모리 기능을 구현할 수 있는지 조사해 줘"라고 말하면, Inky는 Codex 작업을 시작하고 진행 상태를 관찰한다. Codex가 추가 권한을 요구하면 Inky의 말풍선에 승인 요청을 보여 준다. 작업이 끝나면 변경 파일, 테스트 결과, 남은 문제를 간결하게 전달한다.

Inky는 그 결과를 프로젝트 메모리에 보관한다. 이후 앱을 다시 시작해도 어느 작업을 했고 어디까지 완료했는지 파악할 수 있다.

Codex SDK는 Node.js 18 이상을 요구하므로, Electrobun의 Bun 메인 프로세스와 직접 결합하기 전에 호환성 검증이 필요하다. 문제가 있다면 별도 Node 사이드카 프로세스를 두면 된다. 지속적인 이벤트·승인 UI까지 구현할 때는 App Server가 더 적합하다.

또한 기존 Codex 데스크톱 앱에 열려 있는 모든 세션을 Inky가 자동으로 제어할 수 있다고 가정해서는 안 된다. 가장 안정적인 방식은 Inky가 관리할 Codex 스레드를 별도로 생성하고 그 ID를 영속 저장하는 것이다.

## **7. Inky가 실제 삶에 녹아들려면?**

여기가 가장 중요하다.

현재 Inky는 정해진 간격으로 LLM을 호출하고, 최근 화면과 관련된 말을 생성한다. 이 방식은 초기 프로토타입에는 적절하지만, 개인 비서로 발전시키기에는 한계가 있다.

**말을 걸 시점을 무작위 타이머가 아니라 의미 있는 사건에서 결정하는 구조**로 바꿔야 한다.

이를 Event-driven Proactive Engine이라고 부를 수 있다.

| 사건                                 | Inky의 행동                      | 요구되는 정보     |
| ------------------------------------ | -------------------------------- | ----------------- |
| 전날 보던 논문을 다시 열었을 때      | 이전에 논의한 쟁점을 조용히 표시 | Project Memory    |
| 특정 개발 작업이 완료되었을 때       | Codex 결과를 요약하여 전달       | Agent Events      |
| 일정이 가까워졌을 때                 | 준비할 사항이 있는지 확인        | Calendar          |
| 작업을 중단했다 다시 시작했을 때     | 마지막 작업 지점 복원 제안       | Timeline + Memory |
| 여러 날 동안 같은 문제가 미해결일 때 | 이전 시도와 다음 선택지를 제시   | Project Memory    |
| 장시간 집중한 후                     | 필요할 때만 휴식 제안            | Activity Context  |

이렇게 하면 Inky는 사용자의 화면을 바라보면서 계속 농담하는 캐릭터가 아니라, **사용자가 어떤 맥락에 있는지를 이해하고 적절한 순간에 나타나는 인터페이스**가 된다.

이때 Gmail이나 Google Calendar 같은 외부 서비스도 유용할 수 있다. 다만 독립된 macOS 앱에서는 해당 서비스에 대한 별도의 인증·권한 및 연결 계층을 구현해야 한다. ChatGPT에 연결되어 있다는 이유만으로 Inky가 자동으로 동일한 연결을 사용할 수 있는 것은 아니다.

또한 모든 사건에 반응하도록 만들면 오히려 방해가 된다. 사용자의 집중 상태, 알림의 중요도, 최근 개입 횟수, 사용자의 거절 기록을 종합하여 **말을 하지 않기로 결정하는 능력**이 반드시 필요하다.

## **8. 현재 코드에서 먼저 해결해야 할 문제**

한 가지 프라이버시 문제를 발견했다.

`src/bun/context.ts`는 제외 앱을 건너뛰지만, 일반 화면에서는 스크린샷을 선택된 비전 LLM에 전달한 후 `sensitive` 여부를 판단한다.

즉, **민감한 화면이라고 판단하여 로컬 파일을 삭제하기 전에 이미 원격 모델로 스크린샷이 전송될 수 있다.**

장기기억과 상시 맥락 인식 기능을 도입하면 이 문제는 더 중요해진다. 따라서 민감 정보 판별을 전송 이전의 로컬 단계로 옮기고, 화면 수집과 영속 기억 저장의 권한을 구분해야 한다. 로컬 사전 판별도 완전하지 않으므로, 기본적으로 허용한 앱·문서만 수집하는 방식이 바람직하다.

AI 에이전트가 파일을 수정하거나 외부 서비스에 접근할 때도 독립적인 권한 정책이 필요하다. 읽기와 검색은 제한된 범위에서 허용하더라도 파일 수정, 삭제, 메시지 발송 등은 사용자 승인을 요구해야 한다.

## **9. 권장 개발 순서**

이미 구현된 코드를 최대한 보존하는 방향으로 정리하면 다음과 같다.

| 우선순위 | 작업                                           | 난이도    | 기대 효과               |
| -------- | ---------------------------------------------- | --------- | ----------------------- |
| P0       | 화면 수집 프라이버시와 권한 체계 보완          | 중간      | 안전한 확장 기반        |
| P1       | SQLite 대화 영속화 + Project Memory            | 중간      | Inky의 연속성 확보      |
| P1       | 기존 SVG 애니메이션 개선 + AnimationController | 중간      | 자연스러운 존재감       |
| P2       | Codex SDK / App Server Agent Bridge            | 중간~높음 | 실제 업무 수행          |
| P2       | Event-driven Proactive Engine                  | 중간      | 맥락에 맞는 자발적 행동 |
| P3       | Live2D 캐릭터 팩 지원                          | 높음      | 캐릭터 표현력 확대      |
| P3       | 음성대화·감정 연동 TTS                         | 높음      | 실시간 음성 상호작용    |

여기서 P1까지 구현해도 Inky의 사용 경험은 현재와 상당히 달라질 것이다. 장기기억과 연속적인 움직임만으로도 매번 처음 만나는 듯한 인터페이스에서 지속적인 동반자로 발전할 수 있다.

P2까지 확장하면 Inky는 개인의 업무를 이해하고 에이전트들을 관리하는 소형 AI 오케스트레이터 역할을 할 수 있다.

## **최종 판단**

OpenAmika의 구현에서 가장 참고할 가치가 있는 것은 Live2D 자체보다 다음 설계 사상이다.

**캐릭터의 몸(Avatar), 사고(Dialogue), 기억(Memory), 행동(Agent), 자발성(Reflection)을 분리하면서도 하나의 경험으로 통합하는 것.**

Study_pet은 이미 macOS 데스크톱 앱, 화면 인식, 대화 처리, 캐릭터 시스템이라는 출발점을 갖추고 있다. 특히 화면 활동 타임라인은 OpenAmika와 차별화할 수 있는 중요한 자산이다.

제가 추천하는 목표는 OpenAmika의 복제판이 아니다. Inky의 고유한 외형과 간결한 UX를 유지하면서, 장기기억과 Codex 같은 작업 에이전트를 통합하는 **Context-aware Personal AI Companion**이다.

구현 가능성은 높다고 판단한다. 다만 이번 평가는 GitHub에 있는 소스코드와 공개 기술 문서에 근거한 설계 검토이며, 실제 앱 실행과 macOS 통합 테스트까지 수행한 것은 아니다.

가장 먼저 착수할 설계 작업은 **현재** `chat.ts`**와** `context.ts`**를 중심으로 Memory Manager와 Agent Bridge의 명확한 인터페이스를 만드는 것**이다. 이 두 계층이 안정적으로 분리되어야 이후 Live2D, 음성, 외부 Bot을 추가하더라도 앱을 복잡하게 다시 작성하지 않을 수 있다.