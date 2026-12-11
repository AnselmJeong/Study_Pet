// 공부 세션 동안 주기적으로 화면을 캡처하고, 요약 모델(기본: Claude Sonnet)로 한 줄 요약을 만들어
// 타임라인에 쌓는다. 스크린샷은 링버퍼(개수 + 보관 시간)로 지우고, 텍스트 요약은 남긴다.
// 같은 루프에서 펫이 먼저 말을 거는 일(격려, 농담, 휴식 권유, 부드러운 복귀 제안)도 맡는다.

import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Activity, CaptureState, PetMood, Relevance, TimelineEntry } from "../shared/types";
import { currentCharacter } from "./character";
import { personaLines } from "./llm/prompt";
import {
	captureScreen,
	deleteShot,
	fingerprint,
	fingerprintDiff,
	allowedWindow,
	idleSeconds,
	screenLocked,
} from "./capture";
import { store } from "./companion";
import { ProactiveEngine, type Intervention } from "./proactive";
import { allowedApp } from "./screenPolicy";
import { complete, supportsVision } from "./llm/router";
import { dataDir, getSettings, saveSettings } from "./settings";

const timelinePath = join(dataDir, "timeline.jsonl");
const MAX_TIMELINE_MEM = 300;
const TIMELINE_KEEP_DAYS = 30;

export type ContextEvents = {
	timelineAdded: (e: TimelineEntry) => void;
	captureState: (s: CaptureState) => void;
	petSays: (text: string, kind: "encourage" | "joke" | "break" | "nudge", proactive?:boolean) => void;
	mood: (m: PetMood) => void;
	/** 사용자가 질문 중이거나 답을 받는 중이면 펫이 먼저 말을 걸지 않는다 */
	isChatBusy: () => boolean;

};

/** 말 걸기·질문에 넘기는 화면 기록은 이 시간 안의 것만 (몇 시간 전 공부 내용을 끌어오지 않게) */
export const RECENT_CONTEXT_MS = 15 * 60_000;

let ev: ContextEvents | null = null;
const state: CaptureState = { running: false, paused: false, goal: "", startedAt: null, lastCaptureAt: null };

/** 화면이 "같다"고 보는 지문 차이 기준 (0~255) */
const SAME_SCREEN_DIFF = 2.5;
let lastFp: Uint8Array | null = null;
let pausePoll: ReturnType<typeof setInterval> | null = null;
let timeline: TimelineEntry[] = loadTimeline();
let captureTimer: ReturnType<typeof setTimeout> | null = null;
let capturing = false;
let generation = 0;
let focusSince = 0;
let lastObservation = 0;
let lastActivity: Relevance = "unknown";
let lastWindow = "";
const proactive = new ProactiveEngine();
let lastInterventionId: string | null = null;

function newId() {
	return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function loadTimeline(): TimelineEntry[] {
	if (!existsSync(timelinePath)) return [];
	const cutoff = Date.now() - TIMELINE_KEEP_DAYS * 86_400_000;
	const lines = readFileSync(timelinePath, "utf8").split("\n").filter(Boolean);
	const entries: TimelineEntry[] = [];
	for (const l of lines) {
		try {
			const e = JSON.parse(l) as TimelineEntry;
			if (e.ts >= cutoff) entries.push(e);
		} catch {}
	}
	// 오래된 줄은 파일에서도 지운다
	if (entries.length !== lines.length) {
		writeFileSync(timelinePath, entries.map((e) => JSON.stringify(e)).join("\n") + (entries.length ? "\n" : ""));
	}
	return entries.slice(-MAX_TIMELINE_MEM);
}

function addEntry(e: TimelineEntry) {
	e.project ??= store.active().id;
	timeline.push(e);
	if (timeline.length > MAX_TIMELINE_MEM) timeline = timeline.slice(-MAX_TIMELINE_MEM);
	const { shotPath: _drop, ...persisted } = e;
	appendFileSync(timelinePath, JSON.stringify(persisted) + "\n");
	ev?.timelineAdded(e);
}

export function init(events: ContextEvents) {
	ev = events;
	setInterval(() => {
		const due = store.due(store.active().id);
		if (due && offer("reminder", due.id, "알림 · " + due.text)) store.markNotified(due.id);
	}, 30000);
}

export function getState(): CaptureState {
	return { ...state };
}

export function getTimeline(): TimelineEntry[] {
	return timeline.filter(e => (e.project ?? "default") === store.active().id);
}

/** 질문 답변용: 최근 n개의 요약 텍스트. maxAgeMs를 주면 그보다 오래된 기록은 뺀다 (타임라인 자체는 그대로) */
export function recentSummaries(n = 20, maxAgeMs?: number): string {
	const cutoff = maxAgeMs ? Date.now() - maxAgeMs : 0;
	const recent = getTimeline().filter((e) => !e.skipped && !e.error && e.ts >= cutoff &&
		allowedApp({app:e.app,bundle:e.bundle ?? ""}, getSettings().capture)).slice(-n);
	if (!recent.length) return "";
	return recent
		.map((e) => {
			const t = new Date(e.ts).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
			return `- ${t} [${e.app || "?"}] ${e.summary} (${e.relevance})`;
		})
		.join("\n");
}

export function start(goal: string) {
	if (state.running) return;
	generation++;
	focusSince = 0;
	lastActivity = "unknown";
	lastWindow = "";
	state.running = true;
	state.paused = false;
	lastFp = null;
	state.goal = goal.trim();
	state.notice = undefined;
	state.lastCaptureAt = null;
	state.startedAt = Date.now();
	ev?.captureState(getState());
	ev?.mood("focus");
	void tick(); // 바로 첫 캡처
	resumePoint();
}

export function stop() {
	generation++;
	state.goal = "";
	state.notice = undefined;
	state.running = false;
	state.paused = false;
	state.startedAt = null;
	if (pausePoll) clearInterval(pausePoll);
	pausePoll = null;
	if (captureTimer) clearTimeout(captureTimer);
	captureTimer = null;
	ev?.captureState(getState());
	ev?.mood("idle");
}

/** 입력이 없으면(영상 시청, 자리 비움) 간격을 늘려서 캡처와 요약 호출을 줄인다 */
function scheduleNext(idle = false) {
	if (!state.running) return;
	if (captureTimer) clearTimeout(captureTimer);
	const c = getSettings().capture;
	const sec = idle ? Math.max(c.intervalSec, c.idleIntervalMin * 60) : c.intervalSec;
	captureTimer = setTimeout(() => void tick(), sec * 1000);
}

function pauseUntilActive(reason: "idle" | "lock") {
	focusSince = 0;
	state.paused = true;
	ev?.captureState(getState());
	ev?.mood("idle");
	addEntry({
		id: newId(),
		ts: Date.now(),
		app: "",
		summary:
			reason === "lock"
				? "화면이 잠겨 기록을 잠시 멈춤"
				: `입력과 화면 변화가 ${getSettings().capture.autoPauseMin}분 넘게 없어 기록을 잠시 멈춤`,
		activity: "other",
		relevance: "break",
		keyTerms: [],
		skipped: "auto-pause",
	});
	if (pausePoll) clearInterval(pausePoll);
	pausePoll = setInterval(() => {
		if (!state.running) return;
		if (!screenLocked() && idleSeconds() < 10) {
			if (pausePoll) clearInterval(pausePoll);
			pausePoll = null;
			state.paused = false;
			lastFp = null;
			ev?.captureState(getState());
			ev?.mood("focus");
			resumePoint();
			void tick();
		}
	}, 5_000);
}



async function tick() {
	if (!state.running || state.paused) return;
	if (capturing) return scheduleNext();
	capturing = true;
	let paused = false;
	let idle = false;
	try {
		const s = getSettings();
		const epoch = generation;
		const project = store.active().id;
		if (screenLocked()) {
			paused = true;
			pauseUntilActive("lock");
			return;
		}
		const target = await allowedWindow();
		if (epoch !== generation) return;
		if (!target) {
			state.notice = s.capture.allowedApps.length ? "기록 가능한 허용 앱의 앞 창을 기다리고 있어요. 화면 기록 권한도 확인해 주세요." : "설정에서 자동 기록을 허용할 앱을 먼저 지정해 주세요.";
			ev?.captureState(getState());
			focusSince = 0;
			lastFp = null;
			if (idleSeconds() >= s.capture.autoPauseMin * 60) { paused = true; pauseUntilActive("idle"); }
			return;
		}
		const { app, bundle } = target;
		const base = { id: newId(), ts: Date.now(), project, bundle, app, summary: "", activity: "other" as Activity, keyTerms: [] };
		const idleSec = idleSeconds();
		idle = idleSec > s.capture.idleSkipSec;

		const shot = await captureScreen(target);
		if (!shot) {
			if (epoch===generation) {
				state.notice="로컬 검사를 통과한 창 이미지를 얻지 못해 이번 기록을 건너뛰었어요.";
				ev?.captureState(getState());
			}
			lastFp = null; focusSince = 0; return;
		}
		const permitted = () => epoch === generation && allowedApp(target,getSettings().capture) && !screenLocked();
		if (!permitted()) { deleteShot(shot.path); return; }

		// 화면 변화 비교
		const fp = await fingerprint(shot.path);
		const diff = fingerprintDiff(fp, lastFp);
		if (!permitted()) { deleteShot(shot.path); return; }
		const same = diff < SAME_SCREEN_DIFF && lastWindow === bundle + target.id;
		lastWindow = bundle + target.id;
		if (fp) lastFp = fp;

		if (same) {
			// 같은 화면: 저장하지 않고 직전 기록이 이어진 것으로 처리 (요약 호출도 안 함)
			deleteShot(shot.path);
			const prev = timeline[timeline.length - 1];
			if (prev && !prev.skipped && !prev.error) {
				prev.repeats = (prev.repeats ?? 0) + 1;
				if (!idle) observe(prev.relevance, shot.ts);
			}
			// 입력도 화면 변화도 없이 autoPauseMin이 지나면 자동 일시정지
			if (idleSec >= s.capture.autoPauseMin * 60) {
				paused = true;
				pauseUntilActive("idle");
			}
			return;
		}

		// 입력은 없지만 화면이 바뀌는 경우(강의 영상 등)는 계속 기록한다
		state.notice = undefined;
		state.lastCaptureAt = shot.ts;
		ev?.captureState(getState());

		if (!supportsVision("summary", s)) {
			addEntry({ ...base, ts: shot.ts, shotPath: shot.path, relevance: "unknown", summary: "(요약 모델이 이미지를 못 봄)" });
			return;
		}
		try {
			const { sensitive, ...parsed } = await summarize(shot.path, app, idle);
			if (!permitted()) { deleteShot(shot.path); return; }
			if (sensitive) {
				// 민감한 화면: 스크린샷을 바로 지우고 경로도 남기지 않는다
				deleteShot(shot.path);
				addEntry({ ...base, ts: shot.ts, relevance:"unknown", skipped:"sensitive", summary: "민감한 화면(내용 생략)", keyTerms: [] });
			} else {
				addEntry({ ...base, ts: shot.ts, shotPath: shot.path, ...parsed });
				if (!idle) {
					observe(parsed.relevance, shot.ts);
					const words=parsed.keyTerms.filter(term=>term.trim().length>=3);
					const today=new Date(); today.setHours(0,0,0,0);
					if (words.length) {
						const note=store.memories(project,words.join(" "),4).find(m=>m.ts<today.getTime() && m.kind==="project");
						if (note) offer("revisit","revisit-"+note.id,"이 주제로 남긴 메모가 있어요. "+note.text.slice(0,150));
					}
				}
			}
		} catch {
			deleteShot(shot.path);
			if (!permitted()) return;
			addEntry({
				...base,
				ts: shot.ts,
				relevance: "unknown",
				summary: "요약 실패",
				error: "모델 응답을 확인할 수 없어요.",
			});
		}
	} finally {
		capturing = false;
		if (!paused) scheduleNext(idle);
	}
}

const ACTIVITIES: Activity[] = ["reading", "writing", "coding", "searching", "video", "chat", "other"];
const RELEVANCES: Relevance[] = ["on_task", "related", "off_task", "break"];

async function summarize(
	shotPath: string,
	app: string,
	idle: boolean,
): Promise<Pick<TimelineEntry, "summary" | "activity" | "relevance" | "keyTerms"> & { sensitive: boolean }> {
	const prev = recentSummaries(3,RECENT_CONTEXT_MS);
	const goal = state.goal || "(목표를 정하지 않음. 화면을 보고 공부/연구 중인지 판단)";
	const text = await complete("summary", {
		system:
			"너는 사용자의 화면 스크린샷을 보고 지금 무엇을 하고 있는지 기록하는 도우미다. 반드시 JSON 객체 하나만 출력한다. 설명이나 코드펜스는 쓰지 않는다.",
		history: [],
		images: [shotPath],
		maxTokens: 400,
		userText: [
			`세션 목표: ${goal}`,
			`맨 앞 앱: ${app || "알 수 없음"}`,
			idle ? "참고: 최근 몇 분간 키보드/마우스 입력이 없었음 (영상 시청이나 읽기일 수 있음)" : "",
			prev ? `직전 요약:\n${prev}` : "",
			"",
			"다음 형식의 JSON만 출력해:",
			`{"summary": "한국어 한 문장. 구체적으로 (예: 'Friston 2010 PDF 6쪽, 식 (3) 자유에너지 분해를 읽는 중')",`,
			`  "activity": one of ${JSON.stringify(ACTIVITIES)},`,
			`  "relevance": one of ${JSON.stringify(RELEVANCES)} (목표와 직접 관련=on_task, 참고자료 검색 등 간접 관련=related, 무관=off_task, 쉬는 중=break),`,
			`  "keyTerms": ["화면에 보이는 핵심 용어 최대 5개"],`,
			`  "sensitive": true 또는 false (비밀번호, 금융·결제 정보, 개인 메시지 내용이 보이면 true)}`,
			"sensitive가 true이면 summary에 내용을 적지 말고 '민감한 화면'으로만 쓰고 keyTerms는 비워.",
		]
			.filter(Boolean)
			.join("\n"),
	});
	const m = text.match(/\{[\s\S]*\}/);
	if (!m) throw new Error(`JSON 없음: ${text.slice(0, 120)}`);
	const j = JSON.parse(m[0]);
	return {
		summary: String(j.summary ?? "").slice(0, 300) || "(빈 요약)",
		activity: ACTIVITIES.includes(j.activity) ? j.activity : "other",
		relevance: RELEVANCES.includes(j.relevance) ? j.relevance : "unknown",
		keyTerms: Array.isArray(j.keyTerms) ? j.keyTerms.slice(0, 5).map(String) : [],
		sensitive: j.sensitive === true || /민감한 화면/.test(String(j.summary ?? "")),
	};
}

// ---------- 펫이 먼저 말 걸기 ----------

export function invalidateCapture() {
	generation++;
	lastFp = null;
	focusSince = 0;
	lastActivity = "unknown";
	lastInterventionId = null;
}

export function offer(kind: Intervention, key: string, line: string) {
	const p = getSettings().proactive;
	if (!ev || !p.enabled || !proactive.offer(kind,key,{
		enabled:p.enabled, busy:ev.isChatBusy(), away:state.paused || screenLocked() || idleSeconds()>300,
		focused:state.running && lastActivity==="on_task", quietUntil:p.quietUntil,
		inSession:state.running, outsideSession:p.offSession, intervalMin:state.running?p.minIntervalMin:p.offMinIntervalMin,
	})) return false;
	lastInterventionId = key;
	ev.petSays(line,kind==="focus"?"break":kind==="nudge"?"nudge":"encourage",true);
	return true;
}

export function dismissSuggestion() {
	if (!lastInterventionId) return;
	lastInterventionId = null;
	const s = getSettings();
	saveSettings({...s, proactive:{...s.proactive, quietUntil:Date.now()+3600000}});
}

function resumePoint() {
	const project = store.active();
	const note = store.memories(project.id,"",8).find(m => m.kind==="project" || m.kind==="episode");
	if (note) offer("resume","resume-"+note.id,"지난 작업에서 남긴 메모가 있어요. "+note.text.slice(0,150));
}

function observe(relevance: Relevance, now: number) {
	lastActivity = relevance;
	const focused = relevance==="on_task" || relevance==="related";
	if (!focused || now-lastObservation > getSettings().capture.intervalSec*2200) focusSince = 0;
	lastObservation = now;
	if (focused) {
		focusSince ||= now;
		if (now-focusSince >= 50*60000) offer("focus","focus-"+focusSince,"50분 동안 집중했어요. 잠깐 눈을 쉬어 갈까요?");
	} else if (relevance==="off_task" && state.goal) {
		const recent = getTimeline().filter(e=>e.ts >= Math.max(state.startedAt ?? now,now-8*60000));
		if (recent.filter(e=>e.relevance==="off_task").length >= 5)
			offer("nudge","nudge-"+state.startedAt,"세션 목표 ‘"+state.goal+"’로 돌아갈까요?");
	}
}

export async function speakNow() {
	if (!ev || ev.isChatBusy() || screenLocked()) return;
	const epoch = generation;
	const text = await complete("summary", {
		system:personaLines(currentCharacter()).join("\n"),
		history:[], images:[], maxTokens:150,
		userText: [getSettings().tone==="banmal"?"반말":"존댓말",
			getSettings().proactive.jokes?"격려나 가벼운 농담 한 문장.":"격려 한 문장.",
			"기록이 없으면 화면 내용을 추측하지 마.",recentSummaries(3,RECENT_CONTEXT_MS)].join("\n"),
	}).catch(() => "");
	if (epoch===generation && text.trim() && !ev.isChatBusy() && !screenLocked()) ev.petSays(text.trim(),"encourage");
}
