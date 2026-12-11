import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CompanionStore } from "../src/bun/memory";
import { ProactiveEngine, type Conditions } from "../src/bun/proactive";
import { allowedApp } from "../src/bun/screenPolicy";
import { AnimationController } from "../src/views/pet/AnimationController";
import type { CaptureSettings } from "../src/shared/types";

test("automatic screen capture defaults to deny, exclusions take precedence and names are exact", () => {
	const target = { app: "Preview", bundle: "com.apple.Preview" };
	const policy = { allowedApps: [], excludedApps: [] } as CaptureSettings;
	expect(allowedApp(target, policy)).toBe(false);
	expect(allowedApp(target, { ...policy, allowedApps: ["view"] })).toBe(false);
	expect(allowedApp(target, { ...policy, allowedApps: ["com.apple.preview"] })).toBe(true);
	expect(allowedApp(target, { ...policy, allowedApps: ["Preview"], excludedApps: ["view"] })).toBe(false);
});
test("projects, evidence, corrections, reminders and text-only conversations survive reopening", () => {
	const dir = mkdtempSync(join(tmpdir(), "inky-memory-"));
	const file = join(dir, "companion.sqlite");
	let store = new CompanionStore(file);
	try {
		store.create("논문");
		const project = store.active().id;
		store.writeMessage(project, {
			id: "u",
			ts: 1,
			role: "user",
			text: "분석에는 교차 검증을 사용",
			thumbs: ["private image"],
		});
		store.saveMemory(project, "project", "교차 검증", null, undefined, "u");
		const old = store.memories(project, "교차")[0];
		expect(old.evidence).toBe("분석에는 교차 검증을 사용");
		store.saveMemory(project, "project", "독립 표본", null, old.id);
		expect(store.memories(project, "교차")).toHaveLength(0);
		expect(() => store.saveMemory(project, "project", "stale", null, old.id)).toThrow();
		store.saveMemory(project, "reminder", "검토", 10);
		store.db.close();
		store = new CompanionStore(file);
		expect(store.active().id).toBe(project);
		expect(store.messages(project)[0].thumbs).toBeUndefined();
		expect(store.memories("default", "독립")).toHaveLength(0);
		expect(store.memories(project, "독립")[0].confidence).toBe("confirmed");
		const due = store.due(project)!;
		expect(due.text).toBe("검토");
		store.markNotified(due.id);
		expect(store.due(project)).toBeNull();
		store.clearChat(project);
		store.deleteMemory(project, store.memories(project, "독립")[0].id);
		expect(store.db.query("SELECT id FROM memories WHERE id=?").get(old.id)).toBeNull();
		expect(store.messages(project)).toHaveLength(0);
	} finally {
		store.db.close();
		rmSync(dir, { recursive: true, force: true });
	}
});
describe("event-driven suggestions", () => {
	const ok: Conditions = {
		enabled: true,
		busy: false,
		away: false,
		focused: false,
		quietUntil: 0,
		inSession: true,
		outsideSession: false,
		intervalMin: 5,
	};
	test("suppression, cooldown, deduplication and hourly budget", () => {
		const engine = new ProactiveEngine(),
			t = 3600000;
		for (const denied of [
			{ busy: true },
			{ away: true },
			{ enabled: false },
			{ quietUntil: t + 1 },
			{ inSession: false },
			{ focused: true },
		])
			expect(engine.offer("agent", "test", { ...ok, ...denied }, t)).toBe(false);
		expect(engine.offer("agent", "test", ok, t)).toBe(true);
		expect(engine.offer("focus", "next", ok, t + 1)).toBe(false);
		expect(engine.offer("agent", "test", ok, t + 300000)).toBe(false);
		expect(engine.offer("focus", "next", ok, t + 300000)).toBe(true);
		expect(engine.offer("resume", "third", ok, t + 600000)).toBe(true);
		expect(engine.offer("reminder", "fourth", ok, t + 900000)).toBe(false);
	});
});
test("gaze leads the head and both springs settle after a frame stall", () => {
	const c = new AnimationController();
	let frame = c.step(1, -1, 1500);
	expect(frame.x).toBeGreaterThan(frame.hx);
	for (let i = 0; i < 150; i++) frame = c.step(1, -1, 16);
	expect(frame.settled).toBe(true);
	expect(frame.hx).toBeCloseTo(1, 3);
});
