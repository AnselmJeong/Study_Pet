import {
	frameSequence,
	pickState,
	stateFor,
	type PetReaction,
	type ResolvedPack,
	type ResolvedState,
} from "../../shared/pack";
import type { PetAction, PetMood } from "../../shared/types";

export const ACTION_MS: Record<PetAction, number> = {
	none: 0,
	hop: 1500,
	lookAround: 2500,
	stretch: 1900,
	read: 14000,
	wave: 1700,
	doze: 20000,
	spin: 1000,
	walk: 2600,
};
export type AnimationContext = {
	mood: PetMood;
	busy: boolean;
	inputOpen: boolean;
	dragging: boolean;
	focused: boolean;
	reducedMotion: boolean;
	visible: boolean;
};
export type AnimationLayer = {
	key: number;
	mood: PetMood;
	action: PetAction;
	state: ResolvedState | null;
	/** Which authored variant of the state is showing (pack.json variants) */
	variant: number;
	frame: number;
	opacity: number;
};
export type AnimationFrame = {
	layers: AnimationLayer[];
	variables: Record<string, string>;
	reaction: { kind: PetReaction; id: number } | null;
	walk: { id: number; dx: number; duration: number } | null;
};
type Spring = { value: number; velocity: number };
type Gesture = { action: PetAction; started: number; id: number; automatic: boolean; dx: number };
type Layer = AnimationLayer & {
	identity: string;
	started: number;
	from: number;
	/** The state as resolved, holding every variant; `state` is the variant being shown */
	base: ResolvedState | null;
	/** How many full cycles to play this variant before moving on to another */
	cycles: number;
};
/** One-shot body motion started by a mood change (happy bounce, error wiggle) */
type MoodShot = { kind: "happy" | "error"; started: number };
const MOOD_SHOT_MS = { happy: 1500, error: 800 };
const spring = (): Spring => ({ value: 0, velocity: 0 });
const smooth = (t: number) => t * t * (3 - 2 * t);

/** One clock owns attention, body motion, gestures, expressions and sprite playback.
 * Renderers consume its frames and never schedule their own animation timers. */
export class AnimationController {
	private context: AnimationContext = {
		mood: "idle",
		busy: false,
		inputOpen: false,
		dragging: false,
		focused: false,
		reducedMotion: false,
		visible: true,
	};
	private time = 0;
	private pack: ResolvedPack | null = null;
	private serial = 0;
	private gaze = { x: 0, y: 0, at: -Infinity };
	private eyes = { x: spring(), y: spring() };
	private head = { x: spring(), y: spring() };
	private body = { y: spring(), tilt: spring(), stretch: spring() };
	private side: -1 | 0 | 1 = 0;
	private gesture: Gesture | null = null;
	private reaction: { kind: PetReaction; id: number; started: number } | null = null;
	private nextAction = 0;
	private nextBlink = 0;
	private blinkAt = -Infinity;
	private layers: Layer[] = [];
	private transitionAt = 0;
	private walkDirection = -1;
	private moodShot: MoodShot | null = null;

	constructor(
		private random = Math.random,
		private hour = () => new Date().getHours(),
	) {
		this.delayAction();
		this.nextBlink = this.blinkDelay();
	}
	setPack(pack: ResolvedPack | null) {
		if (this.pack === pack) return;
		this.pack = pack;
		this.layers = [];
		this.gesture = null;
		this.reaction = null;
		this.moodShot = null;
		this.delayAction();
	}
	update(context: Partial<AnimationContext>) {
		const before = this.context;
		this.context = { ...before, ...context };
		const { busy, dragging, reducedMotion, visible, inputOpen, focused, mood } = this.context;
		if (
			busy ||
			dragging ||
			reducedMotion ||
			!visible ||
			(mood !== "idle" && mood !== "focus") ||
			(this.gesture?.automatic && (inputOpen || focused !== before.focused))
		)
			this.gesture = null;
		if (!visible || dragging) this.reaction = null;
		if (mood !== before.mood && (mood === "happy" || mood === "error"))
			this.moodShot = { kind: mood, started: this.time };
		if (
			focused !== before.focused ||
			busy !== before.busy ||
			dragging !== before.dragging ||
			inputOpen !== before.inputOpen ||
			visible !== before.visible ||
			mood !== before.mood
		)
			this.delayAction();
	}
	lookAt(x: number, y: number) {
		this.gaze = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), at: this.time };
	}
	touch() {
		this.gesture = null;
		this.delayAction();
	}
	play(action: PetAction) {
		this.startGesture(action, false);
	}
	react(kind: PetReaction) {
		this.touch();
		this.reaction = { kind, id: ++this.serial, started: this.time };
	}
	private delayAction() {
		this.nextAction =
			this.time + (this.context.focused ? 22000 + this.random() * 18000 : 8000 + this.random() * 12000);
	}
	private blinkDelay() {
		return 2500 + this.random() * 4800;
	}
	private startGesture(action: PetAction, automatic: boolean) {
		if (this.context.busy || this.context.dragging || this.context.reducedMotion || !this.context.visible)
			return;
		if (action === "none") {
			this.gesture = null;
			this.delayAction();
			return;
		}
		const dx = this.walkDirection * (40 + this.random() * 80);
		if (action === "walk") this.walkDirection *= -1;
		this.gesture = { action, automatic, started: this.time, id: ++this.serial, dx };
	}
	private pickAction(): PetAction {
		const late = this.hour() >= 23 || this.hour() < 5;
		const weights: [PetAction, number][] = this.context.focused
			? [
					["read", 5],
					["lookAround", 2],
					["stretch", 1],
					["none", 8],
				]
			: [
					["lookAround", 3],
					["hop", 2],
					["walk", 3],
					["stretch", 2],
					["wave", 2],
					["spin", 1],
					["read", 2],
					["doze", late ? 6 : 1],
				];
		let remaining = this.random() * weights.reduce((sum, [, weight]) => sum + weight, 0);
		for (const [action, weight] of weights) {
			remaining -= weight;
			if (remaining < 0) return action;
		}
		return "none";
	}
	private integrate(s: Spring, target: number, stiffness: number, damping: number, dt: number) {
		s.velocity += ((target - s.value) * stiffness - s.velocity * damping) * dt;
		s.value += s.velocity * dt;
	}

	/** Retained as the focused attention API for existing callers. */
	step(x: number, y: number, elapsed: number) {
		const dt = Math.min(50, Math.max(0, elapsed)) / 1000;
		const count = Math.max(1, Math.ceil(dt * 120));
		for (let i = 0; i < count; i++) {
			this.integrate(this.eyes.x, x, 330, 32, dt / count);
			this.integrate(this.eyes.y, y, 330, 32, dt / count);
			this.integrate(this.head.x, this.eyes.x.value, 95, 17, dt / count);
			this.integrate(this.head.y, this.eyes.y.value, 95, 17, dt / count);
		}
		const settled = [this.eyes, this.head].every(
			(p) => Math.hypot(p.x.value - x, p.y.value - y) < 0.002 && Math.hypot(p.x.velocity, p.y.velocity) < 0.01,
		);
		return {
			x: this.eyes.x.value,
			y: this.eyes.y.value,
			hx: this.head.x.value,
			hy: this.head.y.value,
			settled,
		};
	}

	advance(elapsed: number): AnimationFrame {
		const dt = this.context.visible ? Math.max(0, Number.isFinite(elapsed) ? elapsed : 0) : 0;
		this.time += dt;
		const c = this.context;
		if (this.gesture && this.time - this.gesture.started >= ACTION_MS[this.gesture.action]) {
			this.gesture = null;
			this.delayAction();
		}
		if (this.reaction && this.time - this.reaction.started >= (this.reaction.kind === "pat" ? 1700 : 1900))
			this.reaction = null;
		if (this.moodShot && this.time - this.moodShot.started >= MOOD_SHOT_MS[this.moodShot.kind])
			this.moodShot = null;
		if (
			!this.gesture &&
			!this.reaction &&
			!c.busy &&
			!c.inputOpen &&
			!c.dragging &&
			!c.reducedMotion &&
			c.visible &&
			(c.mood === "idle" || c.mood === "focus") &&
			this.time >= this.nextAction
		)
			this.startGesture(this.pickAction(), true);
		const action = this.gesture?.action ?? "none";
		const mood = c.busy && c.mood !== "talking" ? "thinking" : c.mood;
		const reacting = this.reaction && !c.busy && !c.dragging ? this.reaction.kind : null;
		const shownMood = reacting === "pat" ? "happy" : mood;
		const attention =
			!c.reducedMotion &&
			!c.dragging &&
			c.visible &&
			mood !== "thinking" &&
			action !== "read" &&
			action !== "doze" &&
			this.time - this.gaze.at < 7000;
		const strength = c.focused ? 0.6 : 1;
		const gaze = this.step(attention ? this.gaze.x * strength : 0, attention ? this.gaze.y * strength : 0, dt);
		this.side = Math.abs(gaze.x) >= 0.35 ? (gaze.x < 0 ? -1 : 1) : Math.abs(gaze.x) <= 0.18 ? 0 : this.side;
		if (c.reducedMotion) this.side = 0;
		this.updateLayers(shownMood, action, reacting);
		const variables = this.motion(action, reacting, mood, dt);
		variables["--gx"] = String(c.reducedMotion ? 0 : gaze.x);
		variables["--gy"] = String(c.reducedMotion ? 0 : gaze.y);
		variables["--hx"] = String(c.reducedMotion ? 0 : gaze.hx);
		variables["--hy"] = String(c.reducedMotion ? 0 : gaze.hy);
		return {
			layers: this.layers.map((layer) => ({
				...layer,
				frame: c.reducedMotion ? 0 : frameAt(layer.state, this.time - layer.started),
			})),
			variables,
			reaction: this.reaction,
			walk:
				action === "walk" && this.gesture
					? { id: this.gesture.id, dx: this.gesture.dx, duration: ACTION_MS.walk }
					: null,
		};
	}
	private updateLayers(mood: PetMood, action: PetAction, reaction: PetReaction | null) {
		const want = stateFor(mood, action, { reaction, look: this.side });
		const resolved = this.pack ? pickState(this.pack, want) : null;
		const identity = resolved && this.pack ? this.pack.id + ":" + resolved.name : mood + ":" + action;
		const base = resolved?.state ?? null;
		const last = this.layers.at(-1);
		let variant: number | null = null;
		if (last?.identity !== identity) variant = this.firstVariant(base);
		else if (this.variantDone(last)) variant = nextVariant(last.base!.variants!.length, last.variant, this.random);
		if (variant !== null) {
			// A new state, or the next variant of the same state, cross-fades in as a new layer
			const state = base?.variants?.[variant] ?? base;
			for (const layer of this.layers) layer.from = layer.opacity;
			this.layers.push({
				key: ++this.serial,
				identity,
				mood,
				action,
				base,
				state,
				variant,
				cycles: this.pickCycles(state),
				started: this.time,
				frame: 0,
				opacity: last ? 0 : 1,
				from: last ? 0 : 1,
			});
			this.transitionAt = this.time;
		}
		const blend = this.context.reducedMotion ? 1 : smooth(Math.min(1, (this.time - this.transitionAt) / 220));
		const current = this.layers.at(-1)!;
		for (const layer of this.layers)
			layer.opacity = layer.from + ((layer === current ? 1 : 0) - layer.from) * blend;
		this.layers = this.layers.filter((layer) => layer === current || layer.opacity > 0.001);
	}
	/** Start on a random variant so the same state does not always open with the same clip */
	private firstVariant(base: ResolvedState | null) {
		const count = base?.variants?.length ?? 0;
		return count > 1 ? Math.min(count - 1, Math.floor(this.random() * count)) : 0;
	}
	private pickCycles(state: ResolvedState | null) {
		const [min, max] = state?.cycles ?? [1, 1];
		return min + Math.min(max - min, Math.floor(this.random() * (max - min + 1)));
	}
	private variantDone(layer: Layer) {
		if ((layer.base?.variants?.length ?? 0) < 2 || this.context.reducedMotion || !layer.state) return false;
		const length = cycleMs(layer.state);
		return length > 0 && this.time - layer.started >= length * layer.cycles;
	}
	private motion(
		action: PetAction,
		reaction: PetReaction | null,
		mood: PetMood,
		dt: number,
	): Record<string, string> {
		const seconds = this.time / 1000;
		const age = this.gesture ? (this.time - this.gesture.started) / 1000 : 0;
		const envelope = this.gesture ? Math.min(1, age / 0.18, (ACTION_MS[action] / 1000 - age) / 0.25) : 0;
		let y = 0,
			tilt = 0,
			stretch = 0;
		switch (action) {
			case "hop":
				y = -Math.abs(Math.sin(age * 8)) * 8;
				break;
			case "walk":
				y = -Math.abs(Math.sin(age * 12)) * 2;
				tilt = Math.sin(age * 12) * 3;
				break;
			case "stretch":
				stretch = Math.sin((age * Math.PI) / 1.9) * 0.07;
				break;
			case "spin":
				tilt = Math.sin(age * Math.PI * 2) * 12;
				break;
			case "wave":
				tilt = Math.sin(age * 9) * 2;
				break;
			case "lookAround":
				tilt = Math.sin(age * 2.5) * 4;
				break;
			case "doze":
				tilt = Math.sin(age * 1.3) * 3;
				y = 2;
				break;
		}
		y *= envelope;
		tilt *= envelope;
		stretch *= envelope;
		if (this.moodShot) {
			const t = (this.time - this.moodShot.started) / 1000;
			if (this.moodShot.kind === "happy") y += -Math.abs(Math.sin((t * Math.PI) / 0.5)) * 6;
			else tilt += Math.sin((t * Math.PI * 2) / 0.4) * 6;
		}
		if (reaction) {
			const t = (this.time - this.reaction!.started) / 1000;
			tilt += Math.sin(t * (reaction === "pat" ? 9 : 22)) * (reaction === "pat" ? 3 : 6) * Math.exp(-t);
		}
		const reduced = this.context.reducedMotion || !this.context.visible;
		const animateBody = !reduced && !this.context.dragging && (this.pack?.motion ?? true);
		const count = Math.max(1, Math.ceil(Math.min(50, dt) / 8)),
			h = Math.min(50, dt) / 1000 / count;
		for (let i = 0; i < count; i++) {
			this.integrate(this.body.y, animateBody ? y : 0, 160, 18, h);
			this.integrate(this.body.tilt, animateBody ? tilt : 0, 120, 17, h);
			this.integrate(this.body.stretch, animateBody ? stretch : 0, 140, 18, h);
		}
		if (this.time >= this.nextBlink) {
			this.blinkAt = this.time;
			this.nextBlink = this.time + this.blinkDelay();
		}
		const blink = Math.max(0, 1 - Math.abs((this.time - this.blinkAt) / 85 - 1));
		const calm = this.context.focused ? 0.45 : 1;
		const breath = Math.sin(seconds * 1.85) * calm;
		// Slow sway from periods that do not divide each other, so the idle loop does not look repeated
		const TAU = Math.PI * 2;
		const sway = (0.9 * Math.sin((TAU * seconds) / 5.3) + 0.45 * Math.sin((TAU * seconds) / 2.9 + 1.7)) * calm;
		const drift = 0.7 * Math.sin((TAU * seconds) / 7.1 + 0.4) * calm;
		const effectAge = this.reaction ? (this.time - this.reaction.started) / 1700 : 1;
		return {
			"--body-x": (animateBody ? drift : 0) + "px",
			"--body-y": (animateBody ? this.body.y.value - breath * 0.7 : 0) + "px",
			"--body-tilt": (animateBody ? this.body.tilt.value + this.head.x.value * 2.5 + sway : 0) + "deg",
			"--body-sx": String(animateBody ? 1 + breath * 0.006 - this.body.stretch.value * 0.4 : 1),
			"--body-sy": String(animateBody ? 1 - breath * 0.006 + this.body.stretch.value : 1),
			"--blink": String(reduced ? 1 : 1 - blink * 0.94),
			"--mouth": String(reduced || mood !== "talking" ? 1 : 0.7 + Math.sin(seconds * 19) * 0.3),
			"--hand": (!reduced && action === "wave" ? Math.sin(age * 13) * 24 * envelope : 0) + "deg",
			"--ribbon": (!reduced ? Math.sin(seconds * 2.5) * 2 + this.body.tilt.velocity * -0.06 : 0) + "deg",
			"--page": (!reduced && action === "read" ? Math.sin(seconds * 1.6) * 1.5 : 0) + "deg",
			"--dot": String(reduced ? 0.8 : 0.45 + Math.sin(seconds * 5) * 0.35),
			"--effect-opacity": String(Math.max(0, Math.min(1, (1 - effectAge) * 4))),
			"--effect-y": (reduced ? 0 : -28 * Math.min(1, effectAge)) + "px",
		};
	}
}

/** The order frames play in: forward, or there and back when the state is pingpong */
function sequence(state: ResolvedState): number[] {
	return frameSequence(state.durations.length, !!state.pingpong, state.loop);
}

/** Length of one full cycle of a state, in ms */
export function cycleMs(state: ResolvedState): number {
	return sequence(state).reduce((sum, i) => sum + (state.durations[i] ?? 0), 0);
}

/** Respect authored durations, sheet counts, pingpong order and one-shot final frames. */
export function frameAt(state: ResolvedState | null, elapsed: number): number {
	if (!state?.durations.length) return 0;
	const order = sequence(state);
	const duration = cycleMs(state);
	if (duration <= 0) return order[0] ?? 0;
	let time = state.loop ? elapsed % duration : Math.min(elapsed, duration - 0.001);
	for (const i of order) {
		time -= state.durations[i];
		if (time < 0) return i;
	}
	return order[order.length - 1];
}

/** Another variant, never the one just shown */
export function nextVariant(count: number, current: number, random: () => number): number {
	if (count <= 1) return 0;
	const r = Math.min(count - 2, Math.floor(random() * (count - 1)));
	return r >= current ? r + 1 : r;
}
