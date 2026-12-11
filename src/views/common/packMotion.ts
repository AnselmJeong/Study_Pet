import { type RefObject, useEffect, useRef } from "react";
import type { PetReaction } from "../../shared/pack";
import type { PetAction, PetMood } from "../../shared/types";

/**
 * 캐릭터 팩 이미지 전체에 덧입히는 움직임.
 *
 * 예전에는 상태마다 CSS 애니메이션 클래스 하나를 .pack-body에 붙였다. 한 요소에는 애니메이션이
 * 하나만 걸리니까 말하는 동안엔 숨쉬기가 멈추고, 쓰다듬기 반응이 걷기 흔들림을 지워 버렸다.
 *
 * 여기서는 requestAnimationFrame 하나가 매 프레임 여러 층을 "더해서" transform 하나로 쓴다.
 * (YUI의 tier1 ambient 엔진과 같은 생각: 어떤 동작이 재생 중이든 그 위에 살아 있는 움직임을 더한다)
 *  - 늘 켜져 있는 층: 숨쉬기 + 여러 주파수 사인파로 살짝 흔들리기
 *  - 이어지는 층: 말하기 끄덕임, 걷기 뒤뚱, 졸기. 켜고 끌 때 무게가 부드럽게 오르내린다
 *  - 한 번짜리 층: 통통 튀기, 기뻐하기, 흔들기, 비비기, 두리번, 기지개, 빙글. 겹치면 모두 더해진다
 * 커서 쪽 기울기(.pet-gaze)는 바깥 요소에 따로 걸려 있어서 이것과 자연스럽게 합쳐진다.
 */

export type Pose = { tx: number; ty: number; rot: number; sx: number; sy: number };

const REST: Pose = { tx: 0, ty: 0, rot: 0, sx: 1, sy: 1 };

/** [진행률 0..1, 값] 키프레임 사이를 부드럽게(ease-in-out) 잇는다 */
type Keys = [number, number][];

export function keyframe(p: number, keys: Keys): number {
	if (p <= keys[0][0]) return keys[0][1];
	for (let i = 1; i < keys.length; i++) {
		const [t1, v1] = keys[i];
		if (p <= t1) {
			const [t0, v0] = keys[i - 1];
			const k = t1 === t0 ? 1 : (p - t0) / (t1 - t0);
			const e = k * k * (3 - 2 * k);
			return v0 + (v1 - v0) * e;
		}
	}
	return keys[keys.length - 1][1];
}

/** 한 번짜리 움직임: 한 바퀴 길이(ms), 반복 수, 진행률 → 자세 조각 */
type OneShotKind = "hop" | "bounce" | "wiggle" | "nuzzle" | "look" | "stretch" | "spin";

const ONE_SHOT: Record<OneShotKind, (p: number) => Partial<Pose>> = {
	hop: (p) => ({
		ty: keyframe(p, [[0, 0], [0.15, 0], [0.45, -22], [0.75, 0], [1, 0]]),
		sx: keyframe(p, [[0, 1], [0.15, 1.1], [0.45, 0.94], [0.75, 1.08], [1, 1]]),
		sy: keyframe(p, [[0, 1], [0.15, 0.88], [0.45, 1.08], [0.75, 0.92], [1, 1]]),
	}),
	bounce: (p) => ({ ty: keyframe(p, [[0, 0], [0.5, -6], [1, 0]]) }),
	wiggle: (p) => ({ rot: keyframe(p, [[0, 0], [0.25, -6], [0.75, 6], [1, 0]]) }),
	nuzzle: (p) => ({
		rot: keyframe(p, [[0, 0], [0.3, -4], [0.7, 4], [1, 0]]),
		sx: keyframe(p, [[0, 1], [0.3, 1.02], [0.7, 1.02], [1, 1]]),
		sy: keyframe(p, [[0, 1], [0.3, 0.98], [0.7, 0.98], [1, 1]]),
	}),
	look: (p) => ({ tx: keyframe(p, [[0, 0], [0.2, -5], [0.4, -5], [0.6, 5], [0.8, 5], [1, 0]]) }),
	stretch: (p) => ({
		sx: keyframe(p, [[0, 1], [0.4, 0.9], [0.6, 0.9], [1, 1]]),
		sy: keyframe(p, [[0, 1], [0.4, 1.18], [0.6, 1.18], [1, 1]]),
	}),
	// 2D 그림이라 제자리에서 한 바퀴 도는 느낌을 가로 뒤집기로 낸다
	spin: (p) => ({ sx: Math.cos(2 * Math.PI * keyframe(p, [[0, 0], [1, 1]])) }),
};

type OneShot = { kind: OneShotKind; start: number; period: number; reps: number };

/** 이어지는 움직임과 그 무게 */
type Continuous = "talk" | "walk" | "doze";

const TAU = Math.PI * 2;

function continuous(kind: Continuous, t: number): Partial<Pose> {
	switch (kind) {
		case "talk": {
			const c = (1 - Math.cos((TAU * t) / 0.45)) / 2;
			return { ty: -2 * c };
		}
		case "walk": {
			const c = (1 - Math.cos((TAU * t) / 0.35)) / 2;
			return { ty: -3 * c, rot: -5 * Math.cos((TAU * t) / 0.35) };
		}
		case "doze": {
			const c = (1 - Math.cos((TAU * t) / 3)) / 2;
			return { ty: 2 * c, rot: -4 * c };
		}
	}
}

/** 늘 켜져 있는 숨쉬기 + 흔들림. 주기를 서로 안 나눠지게 골라서 반복되는 티가 덜 난다 */
function ambient(t: number, reduced: boolean): Partial<Pose> {
	const b = (1 - Math.cos((TAU * t) / 3.4)) / 2;
	const pose: Partial<Pose> = { ty: -2 * b, sx: 1 + 0.02 * b, sy: 1 - 0.02 * b };
	if (reduced) return pose;
	pose.rot = 0.9 * Math.sin((TAU * t) / 5.3) + 0.45 * Math.sin((TAU * t) / 2.9 + 1.7);
	pose.tx = 0.7 * Math.sin((TAU * t) / 7.1 + 0.4);
	return pose;
}

function add(into: Pose, part: Partial<Pose>, w = 1) {
	if (part.tx) into.tx += part.tx * w;
	if (part.ty) into.ty += part.ty * w;
	if (part.rot) into.rot += part.rot * w;
	if (part.sx !== undefined) into.sx *= 1 + (part.sx - 1) * w;
	if (part.sy !== undefined) into.sy *= 1 + (part.sy - 1) * w;
}

export function poseToTransform(p: Pose): string {
	return `translate(${p.tx.toFixed(2)}px, ${p.ty.toFixed(2)}px) rotate(${p.rot.toFixed(2)}deg) scale(${p.sx.toFixed(4)}, ${p.sy.toFixed(4)})`;
}

function prefersReducedMotion(): boolean {
	try {
		return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
	} catch {
		return false;
	}
}

export type PackMotionInput = {
	enabled: boolean;
	mood: PetMood;
	action: PetAction;
	reaction?: PetReaction | null;
	/** 같은 반응이 다시 와도 새로 시작하게 하는 값 (예: 쓰다듬기 횟수) */
	reactionKey?: number;
};

/** 가만히 숨쉬기만 할 때는 이 간격(ms)으로만 그린다. 배터리 아끼기 */
const IDLE_FRAME_MS = 33;
/** 이어지는 움직임 무게가 따라가는 속도 (1/s) */
const WEIGHT_RATE = 8;

export function usePackMotion(ref: RefObject<HTMLElement | null>, input: PackMotionInput) {
	const shots = useRef<OneShot[]>([]);
	const wake = useRef<() => void>(() => {});
	const target = useRef<Record<Continuous, number>>({ talk: 0, walk: 0, doze: 0 });

	const fire = (kind: OneShotKind, period: number, reps: number) => {
		shots.current = [...shots.current.filter((s) => s.kind !== kind), { kind, start: performance.now(), period, reps }];
		wake.current();
	};

	// 기분이 바뀐 순간
	useEffect(() => {
		if (input.mood === "happy") fire("bounce", 500, 3);
		else if (input.mood === "error") fire("wiggle", 400, 2);
	}, [input.mood]);

	// 짧은 행동이 시작된 순간
	useEffect(() => {
		switch (input.action) {
			case "hop":
				fire("hop", 700, 2);
				break;
			case "lookAround":
				fire("look", 2400, 1);
				break;
			case "stretch":
				fire("stretch", 1800, 1);
				break;
			case "spin":
				fire("spin", 900, 1);
				break;
		}
	}, [input.action]);

	// 만졌을 때
	useEffect(() => {
		if (input.reaction === "pat") fire("nuzzle", 850, 2);
		else if (input.reaction === "dizzy") fire("wiggle", 450, 4);
	}, [input.reaction, input.reactionKey]);

	target.current = {
		talk: input.mood === "talking" ? 1 : 0,
		walk: input.action === "walk" ? 1 : 0,
		doze: input.action === "doze" ? 1 : 0,
	};
	useEffect(() => wake.current(), [input.mood, input.action]);

	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		if (!input.enabled) {
			el.style.transform = "";
			return;
		}
		const reduced = prefersReducedMotion();
		const weight: Record<Continuous, number> = { ...target.current };
		const t0 = performance.now();
		let raf = 0;
		let lastFrame = 0;
		let lastDraw = 0;

		const frame = (now: number) => {
			raf = requestAnimationFrame(frame);
			const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
			lastFrame = now;

			let busy = shots.current.length > 0;
			const a = 1 - Math.exp(-WEIGHT_RATE * dt);
			for (const k of Object.keys(weight) as Continuous[]) {
				weight[k] += (target.current[k] - weight[k]) * a;
				if (Math.abs(target.current[k] - weight[k]) < 0.002) weight[k] = target.current[k];
				if (weight[k] > 0) busy = true;
			}
			// 숨쉬기만 할 때는 초당 30번이면 충분하다
			if (!busy && now - lastDraw < IDLE_FRAME_MS) return;
			lastDraw = now;

			const t = (now - t0) / 1000;
			const pose: Pose = { ...REST };
			// 말하거나 걸을 때는 숨쉬기를 조금 줄인다
			const calm = 1 - 0.5 * Math.max(weight.talk, weight.walk);
			add(pose, ambient(t, reduced), calm);
			for (const k of Object.keys(weight) as Continuous[]) if (weight[k] > 0) add(pose, continuous(k, t), weight[k]);

			const alive: OneShot[] = [];
			for (const s of shots.current) {
				const elapsed = now - s.start;
				if (elapsed >= s.period * s.reps) continue;
				alive.push(s);
				add(pose, ONE_SHOT[s.kind]((elapsed % s.period) / s.period));
			}
			if (alive.length !== shots.current.length) shots.current = alive;

			el.style.transform = poseToTransform(pose);
		};
		raf = requestAnimationFrame(frame);
		wake.current = () => {
			lastDraw = 0;
		};
		return () => {
			cancelAnimationFrame(raf);
			wake.current = () => {};
			el.style.transform = "";
		};
	}, [ref, input.enabled]);
}
