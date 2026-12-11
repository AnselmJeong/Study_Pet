import { Database } from "bun:sqlite";
import type { MemoryEntry, MemoryKind, Project } from "../shared/companion";
import type { ChatMessage } from "../shared/types";

const kinds: MemoryKind[] = ["project", "preference", "episode", "reminder"];

export class CompanionStore {
	readonly db: Database;
	constructor(path: string) {
		this.db = new Database(path, { create: true, strict: true });
		this.db.exec(`
			PRAGMA foreign_keys=ON;
			PRAGMA secure_delete=ON;
			CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, workspace TEXT NOT NULL DEFAULT '');
			INSERT OR IGNORE INTO projects(id,name) VALUES('default','기본 프로젝트');
			CREATE TABLE IF NOT EXISTS selection(id INTEGER PRIMARY KEY CHECK(id=1), project TEXT REFERENCES projects);
			INSERT OR IGNORE INTO selection VALUES(1,'default');
			CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES projects, role TEXT NOT NULL,
				text TEXT NOT NULL, ts INTEGER NOT NULL, error INTEGER NOT NULL, searched INTEGER NOT NULL);
			CREATE INDEX IF NOT EXISTS chat_project ON messages(project,ts);
			CREATE TABLE IF NOT EXISTS memories(id TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES projects, kind TEXT NOT NULL,
				text TEXT NOT NULL, source TEXT NOT NULL, evidence TEXT NOT NULL, ts INTEGER NOT NULL, confidence TEXT NOT NULL,
				validity TEXT NOT NULL, family TEXT NOT NULL, dueAt INTEGER, notified INTEGER NOT NULL DEFAULT 0);
			CREATE VIRTUAL TABLE IF NOT EXISTS memory_search USING fts5(id UNINDEXED,text);
			CREATE TRIGGER IF NOT EXISTS memory_insert AFTER INSERT ON memories BEGIN
				INSERT INTO memory_search(id,text) VALUES(new.id,new.text); END;
			CREATE TRIGGER IF NOT EXISTS memory_delete AFTER DELETE ON memories BEGIN
				DELETE FROM memory_search WHERE id=old.id; END;

		`);
	}
	active() {
		return this.db.query<Project, []>("SELECT p.* FROM projects p JOIN selection s ON s.project=p.id").get()!;
	}
	projects() {
		return this.db.query<Project, []>("SELECT * FROM projects ORDER BY rowid").all();
	}
	select(id: string) {
		if (
			!this.db.run("UPDATE selection SET project=? WHERE id=1 AND EXISTS(SELECT 1 FROM projects WHERE id=?)", [
				id,
				id,
			]).changes
		)
			throw new Error("프로젝트를 찾을 수 없어요.");
	}
	create(name: string) {
		name = name.trim();
		if (!name || name.length > 100) throw new Error("프로젝트 이름은 1~100자로 입력해 주세요.");
		const id = crypto.randomUUID();
		this.db.transaction(() => {
			this.db.run("INSERT INTO projects(id,name) VALUES(?,?)", [id, name]);
			this.select(id);
		})();
	}
	messages(project: string): ChatMessage[] {
		return this.db
			.query<ChatMessage, [string]>(
				`SELECT id,role,text,ts,error,searched FROM
			(SELECT rowid,* FROM messages WHERE project=? ORDER BY rowid DESC LIMIT 300) ORDER BY rowid`,
			)
			.all(project)
			.map((m) => ({ ...m, error: Boolean(m.error), searched: Boolean(m.searched) }));
	}
	writeMessage(project: string, m: ChatMessage) {
		this.db.run(
			`INSERT INTO messages VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET text=excluded.text,
			error=excluded.error,searched=excluded.searched`,
			[m.id, project, m.role, m.text, m.ts, Number(!!m.error), Number(!!m.searched)],
		);
	}
	clearChat(project: string) {
		this.db.run("DELETE FROM messages WHERE project=?", [project]);
	}

	memories(project: string, query = "", limit = 150): MemoryEntry[] {
		const tokens = query.match(/[\p{L}\p{N}_]+/gu)?.slice(0, 12);
		if (!tokens?.length)
			return this.db
				.query<
					MemoryEntry,
					[string, number]
				>("SELECT * FROM memories WHERE project=? AND validity='current' ORDER BY ts DESC,rowid DESC LIMIT ?")
				.all(project, limit);
		const match = tokens.map((t) => '"' + t + '"*').join(" OR ");
		return this.db
			.query<MemoryEntry, [string, string, number]>(
				`SELECT m.* FROM memory_search f JOIN memories m ON m.id=f.id
			WHERE memory_search MATCH ? AND project=? AND validity='current' ORDER BY rank,m.ts DESC LIMIT ?`,
			)
			.all(match, project, limit);
	}
	saveMemory(
		project: string,
		kind: MemoryKind,
		text: string,
		dueAt: number | null,
		id?: string,
		messageId?: string,
	) {
		text = text.trim();
		if (!kinds.includes(kind) || !text || text.length > 4000)
			throw new Error("기억 내용을 1~4000자로 입력해 주세요.");
		if (kind === "reminder" && (!dueAt || !Number.isFinite(dueAt))) throw new Error("알림 시간을 선택해 주세요.");
		const msg = messageId
			? this.db
					.query<
						{ text: string },
						[string, string]
					>("SELECT text FROM messages WHERE id=? AND project=? AND role='user'")
					.get(messageId, project)
			: null;
		if (messageId && !msg) throw new Error("원래 발화를 찾을 수 없어요.");
		this.db.transaction(() => {
			let family: string | undefined;
			if (id) {
				family = this.db
					.query<
						{ family: string },
						[string, string]
					>("SELECT family FROM memories WHERE id=? AND project=? AND validity='current'")
					.get(id, project)?.family;
				if (!family) throw new Error("이미 변경된 기억이에요. 다시 확인해 주세요.");
				this.db.run("UPDATE memories SET validity='superseded' WHERE id=?", [id]);
			}
			this.insertMemory(
				project,
				kind,
				text,
				msg ? "chat" : "manual",
				msg?.text ?? text,
				kind === "reminder" ? dueAt : null,
				family,
			);
		})();
	}
	private insertMemory(
		project: string,
		kind: MemoryKind,
		text: string,
		source: MemoryEntry["source"],
		evidence: string,
		dueAt: number | null,
		family?: string,
	) {
		const id = crypto.randomUUID();
		this.db.run("INSERT INTO memories VALUES(?,?,?,?,?,?,?,?,?,?,?,0)", [
			id,
			project,
			kind,
			text,
			source,
			evidence,
			Date.now(),
			source === "codex" || source === "folder" ? "reported" : "confirmed",
			"current",
			family ?? id,
			dueAt,
		]);
	}
	deleteMemory(project: string, id: string) {
		this.db.run(
			"DELETE FROM memories WHERE project=? AND family=(SELECT family FROM memories WHERE id=? AND project=?)",
			[project, id, project],
		);
	}
	due(project: string) {
		return this.db
			.query<
				MemoryEntry,
				[string, number]
			>("SELECT * FROM memories WHERE project=? AND validity='current' AND notified=0 AND dueAt<=? ORDER BY dueAt LIMIT 1")
			.get(project, Date.now());
	}
	markNotified(id: string) {
		this.db.run("UPDATE memories SET notified=1 WHERE id=?", [id]);
	}
	rememberFolderWork(project: string, prompt: string, result: string) {
		this.insertMemory(project, "episode", result.slice(0, 4000), "folder", prompt, null);
	}
}
