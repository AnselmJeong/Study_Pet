// 캐릭터 팩 형식. Bun(가져오기, 읽기)과 WebView(기본 팩)가 함께 쓴다.
// 형식 설명: docs/CHARACTER_PACKS.md

import type { PetAction, PetMood } from "./types";

export type PackStateName =
	| "idle"
	| "talk"
	| "think"
	| "happy"
	| "error"
	| "focus"
	| "read"
	| "wave"
	| "sleep"
	| "walk"
	| "hop"
	| "stretch"
	| "spin"
	| "look"
	| "pat"
	| "dizzy"
	| "look-left"
	| "look-right";

export const PACK_STATES: PackStateName[] = [
	"idle",
	"talk",
	"think",
	"happy",
	"error",
	"focus",
	"read",
	"wave",
	"sleep",
	"walk",
	"hop",
	"stretch",
	"spin",
	"look",
	"pat",
	"dizzy",
	"look-left",
	"look-right",
];

/** 없는 상태는 이 순서대로 대신 그린다 (마지막은 늘 idle) */
const FALLBACK: Partial<Record<PackStateName, PackStateName[]>> = {
	focus: ["read"],
	wave: ["happy"],
	pat: ["happy"],
	dizzy: ["spin"],
};

/** 클릭에 대한 짧은 반응 (펫 창) */
export type PetReaction = "pat" | "dizzy";

/** 상태 객체 하나 (변형 하나) */
export type PackStateVariantSpec = {
	frames?: string | string[];
	sheet?: string;
	columns?: number;
	rows?: number;
	count?: number;
	fps?: number;
	durations?: number[];
	loop?: boolean;
	/** 끝까지 간 뒤 거꾸로 돌아온다 (1-2-3-2-1). 같은 길이의 움직임을 프레임 절반으로 */
	pingpong?: boolean;
	/** 변형이 여럿일 때 한 변형을 몇 번 반복하고 바꿀지. 숫자 또는 [최소, 최대] (기본 [1, 3]) */
	cycles?: number | [number, number];
};

/** pack.json의 상태 하나: "파일", "폴더/", 또는 객체. 객체에 variants를 주면 그중 무작위로 돌아가며 재생한다 */
export type PackStateSpec =
	| string
	| (PackStateVariantSpec & {
			variants?: (string | PackStateVariantSpec)[];
	  });

export type PackManifest = {
	format?: number;
	id: string;
	name: string;
	author?: string;
	description?: string;
	license?: string;
	preview?: string;
	height?: number;
	fps?: number;
	motion?: boolean;
	/** 이미지 위에서부터 이 비율까지를 머리로 본다 (머리 클릭 = 쓰다듬기). 0.15~0.9, 기본 0.5 */
	head?: number;
	/** 캐릭터 소개 (대화 프롬프트에 들어감). 없으면 이름만 바꾼 기본 성격 */
	persona?: string;
	/** 말투 지시 (예: "느긋하고 다정한 반말, 가끔 차 이야기") */
	speech?: string;
	states: Partial<Record<PackStateName, PackStateSpec>>;
};

/** 화면에 바로 그릴 수 있게 풀어 놓은 상태 */
export type ResolvedState = {
	/** 프레임 이미지 URL (data: 또는 상대 URL). 시트면 한 장 */
	frames: string[];
	/** 프레임마다 보여 줄 시간 (ms) */
	durations: number[];
	loop: boolean;
	sheet?: { columns: number; rows: number; count: number };
	/** 1-2-3-2-1로 왕복 재생 */
	pingpong?: boolean;
	/** 변형 하나를 반복할 횟수 범위 */
	cycles?: [number, number];
	/** 같은 상태의 다른 버전들 (이 상태 자신이 0번). 2개 이상이면 돌아가며 재생 */
	variants?: ResolvedState[];
};

export type ResolvedPack = {
	id: string;
	name: string;
	author?: string;
	description?: string;
	height: number;
	motion: boolean;
	/** 머리로 볼 위쪽 비율 */
	head?: number;
	preview?: string;
	states: Partial<Record<PackStateName, ResolvedState>>;
};

/** 설정 화면 목록용 요약 */
export type PackInfo = {
	id: string;
	name: string;
	author?: string;
	description?: string;
	/** 앱에 들어 있는 팩 (삭제 불가) */
	builtin: boolean;
	preview?: string;
	error?: string;
};

export const IMAGE_EXT = /\.(png|webp|gif|jpe?g|svg)$/i;
export const PACK_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** 기본 잉키는 팩이 아니라 SVG 컴포넌트다 */
export const INKY_ID = "inky";

export type PackFiles = {
	/** 팩 폴더 기준 상대 경로 디렉터리 안의 파일 이름들 */
	list(dir: string): string[];
	/** 상대 경로 → 이미지 URL. 없는 파일이면 null */
	url(rel: string): string | null;
};

function clean(rel: string): string {
	return rel.replace(/^\.\//, "").replace(/\\/g, "/");
}

function expandFrames(spec: string | string[], files: PackFiles): string[] {
	const list = Array.isArray(spec) ? spec : [spec];
	const out: string[] = [];
	for (const raw of list) {
		const rel = clean(raw);
		if (rel.endsWith("/")) {
			const names = files
				.list(rel.slice(0, -1))
				.filter((n) => IMAGE_EXT.test(n))
				.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
			out.push(...names.map((n) => rel + n));
		} else out.push(rel);
	}
	return out;
}

function clampCycles(c: PackStateVariantSpec["cycles"], fallback: [number, number]): [number, number] {
	const fix = (n: unknown, d: number) => (typeof n === "number" && Number.isFinite(n) ? Math.max(1, Math.min(50, Math.round(n))) : d);
	if (typeof c === "number") {
		const n = fix(c, fallback[0]);
		return [n, n];
	}
	if (Array.isArray(c)) {
		const a = fix(c[0], fallback[0]);
		const b = fix(c[1], a);
		return [Math.min(a, b), Math.max(a, b)];
	}
	return fallback;
}

/** 변형 하나를 푼다. 상위 상태의 fps, loop, pingpong, cycles를 기본값으로 물려받는다 */
function resolveVariant(
	spec: string | PackStateVariantSpec,
	inherit: { fps: number; loop?: boolean; pingpong?: boolean; cycles: [number, number] },
	files: PackFiles,
	errors: string[],
	name: string,
): ResolvedState | null {
	const obj = typeof spec === "string" ? { frames: spec } : spec;
	const fps = Math.max(0.2, Math.min(30, obj.fps ?? inherit.fps));
	let rels: string[];
	let sheet: ResolvedState["sheet"];
	if (obj.sheet) {
		rels = [clean(obj.sheet)];
		const columns = Math.max(1, Math.round(obj.columns ?? obj.count ?? 1));
		const rows = Math.max(1, Math.round(obj.rows ?? 1));
		const count = Math.max(1, Math.min(columns * rows, Math.round(obj.count ?? columns * rows)));
		sheet = { columns, rows, count };
	} else if (obj.frames) {
		rels = expandFrames(obj.frames, files);
	} else {
		errors.push(`${name}: frames나 sheet가 없어`);
		return null;
	}
	const frames: string[] = [];
	for (const rel of rels) {
		const u = files.url(rel);
		if (u) frames.push(u);
		else errors.push(`${name}: 파일 없음 ${rel}`);
	}
	if (!frames.length) return null;
	const n = sheet ? sheet.count : frames.length;
	const base = Math.round(1000 / fps);
	const durations = Array.from({ length: n }, (_, i) => {
		const d = obj.durations?.[i];
		return typeof d === "number" && d > 0 ? Math.min(60_000, d) : base;
	});
	const pingpong = obj.pingpong ?? inherit.pingpong ?? false;
	const cycles = clampCycles(obj.cycles, inherit.cycles);
	return { frames, durations, loop: obj.loop ?? inherit.loop ?? true, sheet, ...(pingpong ? { pingpong } : {}), cycles };
}

function resolveState(spec: PackStateSpec, defaultFps: number, files: PackFiles, errors: string[], name: string): ResolvedState | null {
	if (typeof spec === "string") return resolveVariant(spec, { fps: defaultFps, cycles: [1, 3] }, files, errors, name);
	const inherit = {
		fps: spec.fps ?? defaultFps,
		loop: spec.loop,
		pingpong: spec.pingpong,
		cycles: clampCycles(spec.cycles, [1, 3]),
	};
	const list: ResolvedState[] = [];
	if (spec.frames || spec.sheet) {
		const main = resolveVariant(spec, inherit, files, errors, name);
		if (main) list.push(main);
	}
	if (Array.isArray(spec.variants)) {
		spec.variants.forEach((v, i) => {
			const st = resolveVariant(v, inherit, files, errors, `${name}.variants[${i}]`);
			if (st) list.push(st);
		});
	} else if (!spec.frames && !spec.sheet) {
		errors.push(`${name}: frames, sheet, variants 중 하나는 있어야 해`);
	}
	if (!list.length) return null;
	const [first, ...rest] = list;
	return rest.length ? { ...first, variants: list } : first;
}

/** pack.json을 검사하고 화면에 그릴 수 있는 형태로 푼다 */
export function resolvePack(raw: unknown, files: PackFiles): { pack?: ResolvedPack; errors: string[] } {
	const errors: string[] = [];
	const m = raw as Partial<PackManifest>;
	if (!m || typeof m !== "object") return { errors: ["pack.json이 객체가 아니야"] };
	if (typeof m.id !== "string" || !PACK_ID.test(m.id)) errors.push("id는 영문 소문자, 숫자, -만 (40자까지)");
	if (m.id === INKY_ID) errors.push(`id "${INKY_ID}"는 기본 캐릭터용이라 쓸 수 없어`);
	if (!m.states || typeof m.states !== "object") return { errors: [...errors, "states가 없어"] };
	if (!m.states.idle) errors.push("states.idle은 꼭 있어야 해");
	if (errors.length) return { errors };

	const fps = m.fps ?? 6;
	const states: ResolvedPack["states"] = {};
	for (const name of PACK_STATES) {
		const spec = m.states[name];
		if (!spec) continue;
		const st = resolveState(spec, fps, files, errors, name);
		if (st) states[name] = st;
	}
	if (!states.idle) return { errors: [...errors, "idle 이미지를 하나도 못 찾았어"] };
	const preview = (m.preview && files.url(clean(m.preview))) || states.idle.frames[0];
	return {
		pack: {
			id: m.id!,
			name: typeof m.name === "string" && m.name.trim() ? m.name.trim() : m.id!,
			author: m.author,
			description: m.description,
			height: Math.max(80, Math.min(260, Math.round(m.height ?? 140))),
			motion: m.motion ?? true,
			head: typeof m.head === "number" && Number.isFinite(m.head) ? Math.max(0.15, Math.min(0.9, m.head)) : undefined,
			preview,
			states,
		},
		errors,
	};
}

/**
 * 펫의 감정과 행동 → 그릴 상태.
 * reaction(쓰다듬기, 어지러움)이 가장 우선이고, 가만히 있을 때는 look(-1 왼쪽, 1 오른쪽)으로 커서 쪽을 본다.
 */
export function stateFor(
	mood: PetMood,
	action: PetAction,
	extra: { reaction?: PetReaction | null; look?: -1 | 0 | 1 } = {},
): PackStateName {
	if (extra.reaction) return extra.reaction;
	switch (action) {
		case "doze":
			return "sleep";
		case "lookAround":
			return "look";
		case "read":
		case "wave":
		case "walk":
		case "hop":
		case "stretch":
		case "spin":
			return action;
	}
	switch (mood) {
		case "talking":
			return "talk";
		case "thinking":
			return "think";
		case "happy":
			return "happy";
		case "error":
			return "error";
		case "focus":
			return "focus";
		default:
			return extra.look === -1 ? "look-left" : extra.look === 1 ? "look-right" : "idle";
	}
}

export function pickState(pack: ResolvedPack, want: PackStateName): { name: PackStateName; state: ResolvedState } {
	for (const name of [want, ...(FALLBACK[want] ?? []), "idle" as const]) {
		const st = pack.states[name];
		if (st) return { name, state: st };
	}
	return { name: "idle", state: pack.states.idle! };
}

/** 왕복(pingpong)이면 0,1,2,1 / 아니면 0,1,2. loop가 아닌 왕복은 0으로 돌아와 멈춘다 */
export function frameSequence(n: number, pingpong: boolean, loop: boolean): number[] {
	const fwd = Array.from({ length: Math.max(1, n) }, (_, i) => i);
	if (!pingpong || n < 2) return fwd;
	const back = fwd.slice(1, -1).reverse();
	return loop ? [...fwd, ...back] : [...fwd, ...back, 0];
}
