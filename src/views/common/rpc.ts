// WebView 쪽 RPC 클라이언트. Bun에서 오는 메시지를 간단한 이벤트로 바꿔서 React가 구독한다.

import Electrobun, { Electroview } from "electrobun/view";
import type { StudyPetRPC } from "../../shared/rpc";

type Msgs = StudyPetRPC["webview"]["messages"];
type Listener<K extends keyof Msgs> = (payload: Msgs[K]) => void;

const listeners = new Map<keyof Msgs, Set<(payload: unknown) => void>>();

function emit<K extends keyof Msgs>(name: K, payload: Msgs[K]) {
	listeners.get(name)?.forEach((fn) => fn(payload));
}

export function on<K extends keyof Msgs>(name: K, fn: Listener<K>): () => void {
	let set = listeners.get(name);
	if (!set) listeners.set(name, (set = new Set()));
	const f = fn as (payload: unknown) => void;
	set.add(f);
	return () => {
		set.delete(f);
	};
}

const rpc = Electroview.defineRPC<StudyPetRPC>({
	maxRequestTime: 120_000,
	handlers: {
		requests: {},
		messages: {
			projectChanged: (p) => emit("projectChanged",p),
			foldersChanged: (p) => emit("foldersChanged",p),
			messageAdded: (p) => emit("messageAdded", p),
			messageDelta: (p) => emit("messageDelta", p),
			messageDone: (p) => emit("messageDone", p),
			historyCleared: (p) => emit("historyCleared", p),
			mood: (p) => emit("mood", p),
			focusInput: (p) => emit("focusInput", p),
			attachmentAdded: (p) => emit("attachmentAdded", p),
			attachmentError: (p) => emit("attachmentError", p),
			showTab: (p) => emit("showTab", p),
			settingsChanged: (p) => emit("settingsChanged", p),
			characterChanged: (p) => emit("characterChanged", p),
			captureState: (p) => emit("captureState", p),
			timelineAdded: (p) => emit("timelineAdded", p),
			petSays: (p) => emit("petSays", p),
			cursor: (p) => emit("cursor", p),
		},
	},
});

const electrobun = new Electrobun.Electroview({ rpc });

export const api = electrobun.rpc!.request;

/** WebView 기본 우클릭 메뉴(새로 고침, 요소 검사)를 막고 앱 메뉴를 띄운다 */
export function installContextMenu(where: "pet" | "panel") {
	window.addEventListener("contextmenu", (e) => {
		const t = e.target as HTMLElement | null;
		const editable = Boolean(t?.closest?.("input, textarea, [contenteditable=''], [contenteditable='true']"));
		const hasSelection = Boolean(window.getSelection()?.toString());
		// 펫 창: 앱 메뉴를 띄우지 않는다. 커서 따라 보기와 함께 쓰면 메뉴 항목이 동작하지 않았다.
		// 같은 명령은 메뉴 막대 아이콘에 있다. 입력창·선택한 글에서는 WebView 기본 편집 메뉴를 쓴다
		if (where === "pet") {
			if (!editable && !hasSelection) e.preventDefault();
			return;
		}
		e.preventDefault();
		void api.showContextMenu({ where, editable, hasSelection }).catch(() => {});
	});
}
