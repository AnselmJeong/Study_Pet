import { expect, test } from "bun:test";
import { AnimationController, frameAt } from "../src/views/pet/AnimationController";
import type { ResolvedPack, ResolvedState } from "../src/shared/pack";

const still: ResolvedState = { frames: ["idle.png"], durations: [3000], loop: true };
const read: ResolvedState = { frames: ["read1.png", "read2.png"], durations: [100, 250], loop: false };
const pack: ResolvedPack = {
	id: "fixture",
	name: "Fixture",
	height: 140,
	motion: true,
	states: { idle: still, read, talk: { ...still, frames: ["talk.png"] } },
};
function controller() {
	const c = new AnimationController(
		() => 0.37,
		() => 14,
	);
	c.update({ inputOpen: true }); // keep deterministic tests free of autonomous actions
	return c;
}
function advance(c: AnimationController, milliseconds: number) {
	let frame = c.advance(0);
	for (let i = 0; i < milliseconds; i += 16) frame = c.advance(Math.min(16, milliseconds - i));
	return frame;
}

test("a reply interrupts a gesture and its former expiry never overrides talking", () => {
	const c = controller();
	c.play("walk");
	expect(c.advance(100).walk).not.toBeNull();
	c.update({ busy: true, mood: "talking" });
	let frame = c.advance(0);
	expect(frame.walk).toBeNull();
	expect(frame.layers.at(-1)?.mood).toBe("talking");
	c.react("pat");
	frame = advance(c, 3000);
	expect(frame.layers).toHaveLength(1);
	expect(frame.layers[0].mood).toBe("talking");
	expect(frame.layers[0].action).toBe("none");
});

test("SVG and image expressions retain continuous opacity when interrupted mid transition", () => {
	for (const character of [null, pack]) {
		const c = controller();
		c.setPack(character);
		c.advance(0);
		c.play("read");
		c.advance(0);
		const during = c.advance(110);
		expect(during.layers.map((layer) => layer.opacity)).toEqual([0.5, 0.5]);
		c.update({ mood: "talking", busy: true });
		const interrupted = c.advance(0);
		expect(interrupted.layers.slice(0, 2).map((layer) => layer.opacity)).toEqual([0.5, 0.5]);
		expect(interrupted.layers.reduce((sum, layer) => sum + layer.opacity, 0)).toBeCloseTo(1);
		const settled = c.advance(220);
		expect(settled.layers).toHaveLength(1);
		expect(settled.layers[0].mood).toBe("talking");
	}
});

test("one-shot sprite frames hold, sheets obey durations and missing states keep the existing clock", () => {
	const c = controller();
	c.setPack(pack);
	c.play("read");
	c.advance(0);
	expect(c.advance(120).layers.at(-1)?.frame).toBe(1);
	expect(c.advance(700).layers.at(-1)?.frame).toBe(1);
	const sheet: ResolvedState = {
		frames: ["sheet.png"],
		durations: [80, 160, 240],
		loop: true,
		sheet: { columns: 2, rows: 2, count: 3 },
	};
	expect(frameAt(sheet, 239)).toBe(1);
	expect(frameAt(sheet, 240)).toBe(2);
	expect(frameAt(sheet, 480)).toBe(0);
	c.setPack({ ...pack, states: { idle: { frames: ["a", "b"], durations: [100, 300], loop: true } } });
	c.advance(0);
	const before = c.advance(160).layers[0];
	c.lookAt(1, 0);
	const after = advance(c, 100).layers[0];
	expect(after.key).toBe(before.key);
	expect(after.frame).toBe(1);
});

test("reduced motion stops walking, transforms, blinking and frames but preserves expression changes", () => {
	const c = controller();
	c.setPack(pack);
	c.play("walk");
	advance(c, 200);
	c.update({ reducedMotion: true });
	c.lookAt(1, 1);
	c.update({ mood: "talking", busy: true });
	const frame = c.advance(1000);
	expect(frame.walk).toBeNull();
	expect(frame.layers).toHaveLength(1);
	expect(frame.layers[0].state?.frames[0]).toBe("talk.png");
	expect(frame.layers[0].frame).toBe(0);
	expect(frame.variables["--body-y"]).toBe("0px");
	expect(frame.variables["--body-tilt"]).toBe("0deg");
	expect(frame.variables["--blink"]).toBe("1");
	expect(frame.variables["--gx"]).toBe("0");
	c.update({ reducedMotion: false, busy: false, mood: "idle" });
	expect(advance(c, 600).variables["--body-sy"]).not.toBe("1");
});

test("drag and hide stop native walking, resume does not replay reactions, motion false keeps authored frames", () => {
	const c = controller();
	c.play("walk");
	expect(c.advance(20).walk).not.toBeNull();
	c.update({ dragging: true });
	expect(c.advance(20).walk).toBeNull();
	c.update({ dragging: false });
	c.react("pat");
	c.update({ visible: false });
	expect(c.advance(50000).reaction).toBeNull();
	c.update({ visible: true });
	expect(c.advance(20).walk).toBeNull();
	c.setPack({ ...pack, motion: false });
	c.play("read");
	c.advance(0);
	const frame = advance(c, 200);
	expect(frame.layers.at(-1)?.frame).toBe(1);
	expect(frame.variables["--body-sy"]).toBe("1");
});

test("changing character clears former frames and all expired gestures return to neutral smoothly", () => {
	const c = controller();
	c.setPack(pack);
	c.play("read");
	c.advance(200);
	c.setPack(null);
	let frame = c.advance(0);
	expect(frame.layers).toHaveLength(1);
	expect(frame.layers[0].state).toBeNull();
	c.play("hop");
	advance(c, 800);
	frame = advance(c, 3000);
	expect(frame.layers.at(-1)?.action).toBe("none");
	expect(Math.abs(parseFloat(frame.variables["--body-y"]))).toBeLessThan(1);
});

test("opening input cancels autonomous walking and focused sessions choose quiet gestures", () => {
	let random = 0.4;
	const c = new AnimationController(() => random, () => 14);
	c.advance(13000);
	expect(c.advance(0).walk).not.toBeNull();
	c.update({ inputOpen: true });
	expect(c.advance(0).walk).toBeNull();
	const still = c.advance(60000);
	expect(still.layers.at(-1)?.action).toBe("none");
	random = 0.2;
	c.update({ inputOpen: false, focused: true, mood: "focus" });
	const focus = c.advance(28000);
	expect(focus.walk).toBeNull();
	expect(focus.layers.at(-1)?.action).toBe("read");
});

test("pingpong states play there and back, and one-shot pingpong ends on the first frame", () => {
	const loop: ResolvedState = { frames: ["a", "b", "c"], durations: [100, 100, 100], loop: true, pingpong: true };
	expect([0, 100, 200, 300, 400].map((t) => frameAt(loop, t))).toEqual([0, 1, 2, 1, 0]);
	const once: ResolvedState = { ...loop, loop: false };
	expect(frameAt(once, 250)).toBe(2);
	expect(frameAt(once, 5000)).toBe(0);
});

test("variants rotate after their cycles and cross-fade like any state change", () => {
	const a: ResolvedState = { frames: ["a1", "a2"], durations: [100, 100], loop: true, cycles: [2, 2] };
	const b: ResolvedState = { frames: ["b1"], durations: [300], loop: true, cycles: [1, 1] };
	const idle: ResolvedState = { ...a, variants: [a, b] };
	const c = new AnimationController(() => 0, () => 14);
	c.update({ inputOpen: true });
	c.setPack({ ...pack, states: { idle } });
	let frame = c.advance(0);
	expect(frame.layers.at(-1)?.state?.frames[0]).toBe("a1");
	frame = advance(c, 390);
	expect(frame.layers).toHaveLength(1);
	frame = c.advance(20);
	expect(frame.layers).toHaveLength(2);
	expect(frame.layers.at(-1)?.variant).toBe(1);
	expect(frame.layers.at(-1)?.state?.frames[0]).toBe("b1");
	frame = advance(c, 300);
	expect(frame.layers.at(-1)?.variant).toBe(0);
});

test("happy and error moods add a short bounce or wiggle on top of breathing", () => {
	const c = controller();
	advance(c, 500);
	c.update({ mood: "happy" });
	const ys: number[] = [];
	for (let i = 0; i < 60; i++) ys.push(parseFloat(c.advance(16).variables["--body-y"]));
	expect(Math.min(...ys)).toBeLessThan(-3);
	const settled = advance(c, 3000);
	expect(Math.abs(parseFloat(settled.variables["--body-y"]))).toBeLessThan(1.5);
});
