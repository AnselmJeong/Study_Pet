import type { RPCSchema } from "electrobun/main";
import type {
	AppSettings,
	AttachResult,
	Attachment,
	CaptureState,
	ChatMessage,
	ModelInfo,
	PetMood,
	ProviderId,
	ScreenPermission,
	TestResult,
	TimelineEntry,
} from "./types";
import type { PackInfo, ResolvedPack } from "./pack";
import type { CharacterInfo } from "./character";

import type { PanelTab as Tab, ProjectView, MemoryEntry, MemoryKind } from "./companion";

import type { FolderView } from "./folders";

/** 펫 창과 패널 창이 같은 스키마를 쓴다 */

export type StudyPetRPC = {
	bun: RPCSchema<{
		requests: {
			getProjects: { params: {}; response: ProjectView };
			setProject: { params: { id: string }; response: ProjectView };
			createProject: { params: { name: string }; response: ProjectView };
			listMemory: { params: { query: string }; response: MemoryEntry[] };
			saveMemory: { params: { project: string; id?: string; messageId?: string; text:string; kind: MemoryKind; dueAt: number|null }; response: boolean };
			deleteMemory: { params: { project: string; id: string }; response: boolean };
			getFolders: { params: {}; response: FolderView };
			addFolders: { params: { project: string }; response: FolderView };
			removeFolder: { params: { project: string; id: string }; response: FolderView };
			answerFileReview: { params: { id: string; accept: boolean }; response: boolean };
			snooze: { params: {}; response: boolean };
			ask: {
				/** webSearch: true면 답하기 전에 질문으로 웹 검색을 먼저 한다. attachments: addAttachment/captureAttachment로 받은 id */
				params: { text: string; attachments?: string[]; webSearch?: boolean };
				response: { accepted: boolean; reason?: string; needsPermission?: boolean };
			};
			/** 붙여넣기·끌어놓기 이미지 (base64 또는 data URL) */
			addAttachment: { params: { data: string; mime: string }; response: AttachResult };
			/** screen: 지금 화면 전체, region: 영역/창 고르기. 펫(과 패널)을 잠깐 숨기고 찍는다 */
			captureAttachment: { params: { mode: "screen" | "region"; from: "pet" | "panel" }; response: AttachResult };
			discardAttachment: { params: { id: string }; response: { ok: boolean } };
			/** 시스템 설정 > 화면 기록 열기 */
			openScreenSettings: { params: {}; response: { ok: boolean } };
			cancel: { params: {}; response: { ok: boolean } };
			getHistory: { params: {}; response: ChatMessage[] };
			clearHistory: { params: {}; response: { ok: boolean } };
			getSettings: { params: {}; response: AppSettings };
			/** apiKeys: undefined = 그대로, null/"" = 삭제, 문자열 = 저장 */
			saveSettings: {
				params: {
					settings: AppSettings;
					apiKeys?: { claude?: string | null; openai?: string | null; tinyfish?: string | null };
				};
				response: AppSettings;
			};
			listModels: {
				params: { provider: ProviderId; settings: AppSettings; apiKey?: string | null };
				response: { ok: boolean; models: ModelInfo[]; detail?: string };
			};
			testConnection: {
				params: { provider: ProviderId; settings: AppSettings; apiKey?: string | null };
				response: TestResult;
			};
			testSearch: { params: { apiKey?: string | null }; response: TestResult };
			getScreenPermission: { params: {}; response: ScreenPermission };
			requestScreenPermission: { params: {}; response: ScreenPermission };
			openPanel: { params: { tab?: Tab }; response: { ok: boolean } };
			resizePet: { params: { width: number; height: number }; response: { ok: boolean } };
			/** 펫 창을 옆으로 천천히 이동 (걷기 행동). 화면 밖으로는 안 나감 */
			stopWalk: { params: {}; response: { ok: boolean } };
			walkPet: { params: { dx: number; durationMs: number }; response: { ok: boolean } };
			/** 펫 드래그. start에서 창 위치를 기억하고, move는 시작점 기준 이동량(dx, dy)만큼 옮긴다. end에서 위치 저장 */
			dragPet: { params: { phase: "start" | "move" | "end"; dx?: number; dy?: number }; response: { ok: boolean } };
			getCaptureState: { params: {}; response: CaptureState };
			startCapture: { params: { goal: string }; response: CaptureState };
			stopCapture: { params: {}; response: CaptureState };
			getTimeline: { params: {}; response: TimelineEntry[] };
			/** 캐릭터 팩 (docs/CHARACTER_PACKS.md). 기본 팩은 WebView가 직접 들고 있다 */
			listPacks: { params: {}; response: PackInfo[] };
			getPack: { params: { id: string }; response: { pack: ResolvedPack | null } };
			setPetPack: { params: { id: string }; response: AppSettings };
			importPack: { params: {}; response: { ok: boolean; info?: PackInfo; error?: string; canceled?: boolean } };
			removePack: { params: { id: string }; response: { ok: boolean } };
			openPacksFolder: { params: {}; response: { ok: boolean } };
			/** 우클릭 시 WebView 기본 메뉴(새로 고침/검사) 대신 앱 네이티브 메뉴를 띄운다 */
			/** 지금 고른 캐릭터 이름·성격 */
			getCharacter: { params: {}; response: CharacterInfo };
			showContextMenu: { params: { where: "pet" | "panel"; editable?: boolean; hasSelection?: boolean }; response: { ok: boolean } };
		};
		messages: {};
	}>;
	webview: RPCSchema<{
		requests: {};
		messages: {
			projectChanged: {};
			foldersChanged: {};
			messageAdded: ChatMessage;
			messageDelta: { id: string; delta: string };
			messageDone: { id: string; text: string; error?: boolean };
			historyCleared: {};
			mood: { mood: PetMood };
			focusInput: {};
			/** 불러오기: 진행 중인 드래그를 끊는다 */
			petDragReset: {};
			/** 트레이 등에서 찍은 이미지를 펫 입력창에 붙인다 */
			attachmentAdded: Attachment;
			/** 첨부 캡처 실패를 펫 입력창에 보여 준다 */
			attachmentError: { reason: "permission" | "failed"; message: string };
			showTab: { tab: Tab };
			settingsChanged: AppSettings;
			/** 캐릭터를 바꾸면 이름도 바뀐다 */
			characterChanged: CharacterInfo;
			captureState: CaptureState;
			timelineAdded: TimelineEntry;
			/** 펫이 먼저 건네는 말 (격려, 농담, 휴식 권유) */
			petSays: { text: string; proactive?:boolean; kind: "encourage" | "joke" | "break" | "nudge" };
			/** 마우스 커서 위치. 펫 창 왼쪽 위 기준 좌표(창 밖이면 음수나 창 크기보다 큰 값) */
			cursor: { x: number; y: number };
		};
	}>;
};
