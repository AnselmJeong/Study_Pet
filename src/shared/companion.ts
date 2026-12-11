export type PanelTab = "chat" | "timeline" | "memory" | "folders" | "settings";
export type Project = { id: string; name: string; workspace: string };
export type MemoryKind = "project" | "preference" | "episode" | "reminder";
export type MemoryEntry = {
	id: string;
	project: string;
	kind: MemoryKind;
	text: string;
	source: "manual" | "chat" | "codex" | "folder";
	evidence: string;
	ts: number;
	confidence: "confirmed" | "reported";
	validity: "current" | "superseded";
	dueAt: number | null;
};
export type ProjectView = { projects: Project[]; active: Project; persistent: boolean };
