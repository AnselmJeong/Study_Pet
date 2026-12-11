import { Database } from "bun:sqlite";
import { realpathSync, statSync } from "node:fs";
import { basename } from "node:path";
import type { FolderLink, FileReview } from "../shared/folders";

export class FolderLinks {
	private readonly db: Database;
	constructor(filename: string) {
		this.db = new Database(filename, { create: true, strict: true });
		this.db
			.exec(`CREATE TABLE IF NOT EXISTS folders(id TEXT PRIMARY KEY, project TEXT NOT NULL, path TEXT NOT NULL, UNIQUE(project,path));
			CREATE TABLE IF NOT EXISTS imported(project TEXT PRIMARY KEY);`);
	}
	list(project: string, legacyPath = ""): FolderLink[] {
		// Remember migration even after unlinking. An offline external volume can be reconnected later.
		if (legacyPath && !this.db.query("SELECT 1 FROM imported WHERE project=?").get(project)) {
			this.db.transaction(() => {
				this.insert(project, legacyPath);
				this.db.run("INSERT OR IGNORE INTO imported VALUES(?)", [project]);
			})();
		}
		return this.db
			.query<{ id: string; path: string }, [string]>(
				"SELECT id,path FROM folders WHERE project=? ORDER BY rowid",
			)
			.all(project)
			.map((row) => ({ ...row, name: basename(row.path) || row.path }));
	}
	private insert(project: string, path: string) {
		this.db.run("INSERT OR IGNORE INTO folders VALUES(?,?,?)", [crypto.randomUUID(), project, path]);
	}
	add(project: string, paths: string[]) {
		const roots = paths.map((path) => {
			const real = realpathSync(path);
			if (!statSync(real).isDirectory()) throw new Error("폴더를 선택해 주세요.");
			return real;
		});
		this.db.transaction(() => roots.forEach((root) => this.insert(project, root)))();
	}
	remove(project: string, id: string) {
		this.db.run("DELETE FROM folders WHERE project=? AND id=?", [project, id]);
	}
	close() {
		this.db.close();
	}
}

export class FileReviews {
	private pending = new Map<string, { review: FileReview; finish: (accept: boolean) => void }>();
	constructor(private changed: () => void) {}
	list() {
		return Array.from(this.pending.values(), (entry) => entry.review);
	}
	request(review: Omit<FileReview, "id">, signal: AbortSignal): Promise<boolean> {
		signal.throwIfAborted();
		const id = crypto.randomUUID();
		return new Promise((resolve) => {
			const stop = () => this.answer(id, false);
			this.pending.set(id, {
				review: { ...review, id },
				finish: (accept) => {
					signal.removeEventListener("abort", stop);
					resolve(accept);
				},
			});
			signal.addEventListener("abort", stop, { once: true });
			this.changed();
		});
	}
	answer(id: string, accept: boolean) {
		const entry = this.pending.get(id);
		if (!entry) return false;
		this.pending.delete(id);
		entry.finish(accept);
		this.changed();
		return true;
	}
}
