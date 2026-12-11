import { join } from "node:path";
import { CompanionStore } from "./memory";
import { dataDir, getSettings } from "./settings";

function openStore() {
	return new CompanionStore(getSettings().memoryEnabled ? join(dataDir, "companion.sqlite") : ":memory:");
}
export let store = openStore();
export function changeStorage() {
	const next = openStore();
	store.db.close();
	store = next;
}
export function projectView() {
	return { projects: store.projects(), active: store.active(), persistent: getSettings().memoryEnabled };
}
