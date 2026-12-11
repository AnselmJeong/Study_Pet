import {
	closeSync,
	constants,
	fchmodSync,
	fstatSync,
	linkSync,
	lstatSync,
	openSync,
	opendirSync,
	readSync,
	realpathSync,
	renameSync,
	unlinkSync,
	writeFileSync,
	type Stats,
} from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import type { FileReview, FolderLink } from "../shared/folders";
import type { AppTool } from "./llm/types";

const MAX_READ = 1024 * 1024,
	MAX_WRITE = 128 * 1024,
	PAGE = 16000;
const string = (description: string) => ({ type: "string" as const, description });
const pathParams = { folder: string("Connected folder ID"), path: string("Relative path inside the folder") };
type Args = Record<string, unknown>;

function regular(path: string) {
	const info = lstatSync(path, { throwIfNoEntry: false });
	if (info && !info.isFile()) throw new Error("일반 파일만 처리할 수 있어요. 링크와 디렉터리는 건너뛰어요.");
	return info;
}
function readText(path: string, limit: number) {
	const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
	try {
		const stat = fstatSync(fd);
		if (!stat.isFile() || stat.size > limit)
			throw new Error(`이 파일은 텍스트 읽기 한도(${limit}바이트)를 넘거나 일반 파일이 아니에요.`);
		const data = Buffer.alloc(stat.size + 1);
		let pos = 0;
		while (pos < data.length) {
			const n = readSync(fd, data, pos, data.length - pos, null);
			if (!n) break;
			pos += n;
		}
		if (pos > stat.size) throw new Error("읽는 동안 파일이 바뀌었어요. 다시 읽어 주세요.");
		if (data.subarray(0, pos).includes(0)) throw new Error("UTF-8 텍스트 파일만 읽을 수 있어요.");
		return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data.subarray(0, pos));
	} finally {
		closeSync(fd);
	}
}
function same(a?: Stats, b?: Stats) {
	return a?.ino === b?.ino && a?.dev === b?.dev && a?.ctimeMs === b?.ctimeMs && a?.size === b?.size;
}
function offset(value: unknown) {
	const n = Number(value ?? 0);
	if (!Number.isSafeInteger(n) || n < 0) throw new Error("offset은 0 이상의 정수여야 해요.");
	return n;
}

export function folderTools(
	folders: FolderLink[],
	connected: () => FolderLink[],
	signal: AbortSignal,
	activity: (label: string) => void,
	review: (change: Omit<FileReview, "id">, signal: AbortSignal) => Promise<boolean>,
): AppTool[] {
	if (!folders.length) return [];
	function target(id: unknown, rel: unknown, directory = false) {
		signal.throwIfAborted();
		const folder = folders.find((f) => f.id === id);
		if (!folder || !connected().some((f) => f.id === id && f.path === folder.path))
			throw new Error("연결된 폴더를 찾을 수 없어요.");
		if (typeof rel !== "string" || isAbsolute(rel) || rel.split("/").includes("..") || rel.includes("\0"))
			throw new Error("연결 폴더 안의 상대 경로를 사용해 주세요.");
		const file = resolve(folder.path, rel);
		if (file === folder.path && !directory) throw new Error("파일 이름이 필요해요.");
		const parent = directory ? file : dirname(file);
		if (realpathSync(folder.path) !== folder.path || realpathSync(parent) !== parent)
			throw new Error("심볼릭 링크를 통해 다른 경로에 접근할 수 없어요.");
		return { file, display: join(folder.path, rel) };
	}
	function tool(
		name: string,
		description: string,
		params: AppTool["params"],
		required: string[],
		run: (args: Args) => Promise<string> | string,
	): AppTool {
		return {
			name,
			description,
			params,
			required,
			run: async (args) => {
				try {
					signal.throwIfAborted();
					return await run(args);
				} catch (e) {
					return JSON.stringify({ error: e instanceof Error ? e.message : String(e) });
				}
			},
		};
	}
	const pageParam = { offset: string("Optional zero-based offset from the previous result") };
	return [
		tool(
			"list_files",
			"List a connected directory. Start with path '.'. Use nextOffset for more.",
			{ ...pathParams, ...pageParam },
			["folder", "path"],
			(a) => {
				const { file } = target(a.folder, a.path, true);
				activity(basename(file) + " · 목록 확인 중");
				const dir = opendirSync(file),
					entries = [];
				const start = offset(a.offset);
				try {
					let i = 0;
					for (let entry = dir.readSync(); entry; entry = dir.readSync()) {
						if (i++ < start) continue;
						if (entries.length === 100) return JSON.stringify({ entries, nextOffset: start + entries.length });
						entries.push({
							name: entry.name,
							type: entry.isDirectory() ? "directory" : entry.isFile() ? "file" : "other",
						});
					}
					return JSON.stringify({ entries });
				} finally {
					dir.closeSync();
				}
			},
		),
		tool(
			"read_file",
			"Read UTF-8 text in a connected folder. Use nextOffset for the next part.",
			{ ...pathParams, ...pageParam },
			["folder", "path"],
			(a) => {
				const { file } = target(a.folder, a.path);
				activity(basename(file) + " · 읽는 중");
				const data = readText(file, MAX_READ),
					start = offset(a.offset),
					end = start + PAGE;
				return JSON.stringify({
					text: data.slice(start, end),
					nextOffset: end < data.length ? end : undefined,
				});
			},
		),
		tool(
			"write_file",
			"Create or replace a UTF-8 text file. Supply complete content. The user reviews the change in chat before saving.",
			{ ...pathParams, content: string("Full new UTF-8 contents") },
			["folder", "path", "content"],
			async (a) => {
				const { file, display } = target(a.folder, a.path);
				const content = a.content;
				if (typeof content !== "string" || Buffer.byteLength(content) > MAX_WRITE)
					throw new Error("저장할 텍스트는 128 KiB 이하여야 해요.");
				const old = regular(file),
					before = old ? readText(file, MAX_WRITE) : undefined;
				if (before === content) return "이미 같은 내용이에요.";
				activity(basename(file) + " · 변경 확인 중");
				if (
					!(await review(
						{ title: old ? "파일 수정" : "새 파일 만들기", path: display, before, after: content },
						signal,
					))
				)
					return "사용자가 변경을 허용하지 않았어요. 저장하지 않았습니다. 이 변경을 다시 요청하지 마세요.";
				target(a.folder, a.path);
				if (!same(old, regular(file)))
					throw new Error("검토 중 파일이 바뀌었어요. 새 내용을 다시 확인해 주세요.");
				const temp = join(dirname(file), ".inky-" + crypto.randomUUID());
				const fd = openSync(temp, "wx", 0o600);
				try {
					try {
						writeFileSync(fd, content);
						if (old) fchmodSync(fd, old.mode & 0o777);
					} finally {
						closeSync(fd);
					}
					if (old) renameSync(temp, file);
					else linkSync(temp, file); // exclusive creation, even if a different process creates the destination
				} finally {
					try {
						unlinkSync(temp);
					} catch (e) {
						if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
					}
				}
				activity(basename(file) + " · 저장됨");
				return "파일을 저장했어요.";
			},
		),
		tool(
			"move_file",
			"Rename a regular file or move it between connected folders on the same volume. Destination must be new.",
			{ ...pathParams, to_folder: string("Destination folder ID"), to_path: string("New relative file path") },
			["folder", "path", "to_folder", "to_path"],
			async (a) => {
				const src = target(a.folder, a.path),
					dest = target(a.to_folder, a.to_path);
				const old = regular(src.file);
				if (!old || regular(dest.file)) throw new Error("원본 파일과 비어 있는 대상 경로를 확인해 주세요.");
				activity(basename(src.file) + " · 이동 확인 중");
				if (!(await review({ title: "파일 이동", path: src.display + " → " + dest.display }, signal)))
					return "이동을 승인하지 않았어요. 다시 요청하지 마세요.";
				target(a.folder, a.path);
				target(a.to_folder, a.to_path);
				if (!same(old, regular(src.file))) throw new Error("검토 중 원본이 바뀌었어요.");
				linkSync(src.file, dest.file);
				unlinkSync(src.file);
				activity(basename(dest.file) + " · 이동됨");
				return "파일을 이동했어요.";
			},
		),
	];
}
