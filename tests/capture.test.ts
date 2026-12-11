// A mock image path is sufficient here. No real screen capture or provider calls.
import { afterAll, expect, mock, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CompanionStore } from "../src/bun/memory";

const root = mkdtempSync(join(tmpdir(), "inky-capture-"));
const memory = new CompanionStore(":memory:");
const target = { id: 7, app: "Preview", bundle: "com.apple.Preview" };
const capture = {
	allowedApps: ["Preview"],
	excludedApps: [],
	intervalSec: 60,
	idleIntervalMin: 3,
	idleSkipSec: 120,
	autoPauseMin: 5,
};
let windowAllowed = true,
	inspected = false;
let submitted = 0,
	grabbed = 0,
	deleted = 0;
let intervene = () => {};
mock.module("../src/bun/capture", () => ({
	allowedWindow: async () => (windowAllowed ? target : null),
	screenLocked: () => false,
	idleSeconds: () => 0,
	captureScreen: async () => {
		grabbed++;
		return inspected ? { path: join(root, "fixture.jpg"), ts: Date.now() } : null;
	},
	deleteShot: () => deleted++,
	fingerprint: async () => {
		intervene();
		return null;
	},
	fingerprintDiff: () => 255,
}));
mock.module("../src/bun/llm/router", () => ({
	supportsVision: () => true,
	complete: async () => {
		submitted++;
		return '{"summary":"test","sensitive":false,"keyTerms":[]}';
	},
}));
mock.module("../src/bun/character", () => ({ currentCharacter: () => ({ name: "Inky" }) }));
mock.module("../src/bun/companion", () => ({ store: memory }));
mock.module("../src/bun/settings", () => ({
	dataDir: root,
	getSettings: () => ({ capture, proactive: { enabled: false } }),
	saveSettings: () => {},
}));
const context = await import("../src/bun/context");
afterAll(() => {
	context.stop();
	memory.db.close();
	rmSync(root, { recursive: true, force: true });
});
async function tick() {
	context.start("study");
	await Bun.sleep(5);
	context.stop();
}
test("no image reaches a provider without an allowed window and a successful local inspection", async () => {
	windowAllowed = false;
	await tick();
	expect(grabbed).toBe(0);
	expect(submitted).toBe(0);
	windowAllowed = true;
	inspected = false;
	await tick();
	expect(grabbed).toBe(1);
	expect(submitted).toBe(0);
	inspected = true;
	intervene = () => {
		capture.allowedApps = [];
	};
	await tick();
	expect(submitted).toBe(0);
	expect(deleted).toBe(1);
	capture.allowedApps = ["Preview"];
	intervene = () => {};
	await tick();
	expect(submitted).toBe(1);
	expect(context.getTimeline()).toHaveLength(1);
});
