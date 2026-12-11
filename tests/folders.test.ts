import { afterEach, beforeEach, expect, test } from "bun:test";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FileReviews, FolderLinks } from "../src/bun/folderLinks";
import { folderTools } from "../src/bun/folderTools";
import { openaiComplete } from "../src/bun/llm/openaiCompat";

let root: string,
	first: string,
	second: string,
	registry: FolderLinks,
	reviews: FileReviews,
	controller: AbortController;
beforeEach(() => {
	root = realpathSync(mkdtempSync(join(tmpdir(), "inky-folders-")));
	first = join(root, "first");
	second = join(root, "second");
	mkdirSync(first);
	mkdirSync(second);
	registry = new FolderLinks(join(root, "links.db"));
	reviews = new FileReviews(() => {});
	controller = new AbortController();
});
afterEach(() => {
	controller.abort();
	registry.close();
	rmSync(root, { recursive: true, force: true });
});
function connected() {
	registry.add("p", [first, second]);
	const folders = registry.list("p");
	const tools = folderTools(
		folders,
		() => registry.list("p"),
		controller.signal,
		() => {},
		(r, s) => reviews.request(r, s),
	);
	return {
		a: folders[0].id,
		b: folders[1].id,
		tools,
		run: (name: string, args: Record<string, string>) => tools.find((t) => t.name === name)!.run(args),
	};
}
test("legacy folder migrates once, additions deduplicate, unlink survives restart without touching files", () => {
	const [legacy] = registry.list("p", first);
	registry.add("p", [second, first, second]);
	expect(registry.list("p")).toHaveLength(2);
	expect(registry.list("other")).toHaveLength(0);
	registry.remove("p", legacy.id);
	registry.close();
	registry = new FolderLinks(join(root, "links.db"));
	expect(registry.list("p", first).map((f) => f.path)).toEqual([second]);
	expect(existsSync(first)).toBe(true);
});
test("reads multiple roots, paginates, rejects traversal, file/directory symlinks, and revoked IDs", async () => {
	const { a, b, run } = connected();
	writeFileSync(join(first, "a.md"), "A".repeat(16500));
	writeFileSync(join(second, "b.md"), "B");
	symlinkSync(second, join(first, "link-dir"));
	symlinkSync(join(second, "b.md"), join(first, "link-file"));
	expect(JSON.parse(await run("list_files", { folder: a, path: "." })).entries.length).toBe(3);
	expect(JSON.parse(await run("read_file", { folder: a, path: "a.md" })).nextOffset).toBe(16000);
	expect(JSON.parse(await run("read_file", { folder: b, path: "b.md" })).text).toBe("B");
	for (const path of ["../second/b.md", join(second, "b.md"), "link-dir/b.md", "link-file"])
		expect(JSON.parse(await run("read_file", { folder: a, path })).error).toBeTruthy();
	registry.remove("p", b);
	expect(JSON.parse(await run("read_file", { folder: b, path: "b.md" })).error).toBeTruthy();
});
test("file reviews bind to one proposed change, detect edits, cancellation and revocation", async () => {
	const { a, b, run } = connected();
	const args = { folder: a, path: "note.md", content: "one" };
	const writing = () => run("write_file", args);
	let work = writing();
	expect(existsSync(join(first, "note.md"))).toBe(false);
	const review = reviews.list()[0];
	expect(review.after).toBe("one");
	expect(reviews.answer(review.id, true)).toBe(true);
	expect(reviews.answer(review.id, true)).toBe(false);
	await work;
	expect(readFileSync(join(first, "note.md"), "utf8")).toBe("one");
	args.content = "two";
	work = writing();
	expect(reviews.list()[0].before).toBe("one");
	reviews.answer(reviews.list()[0].id, false);
	await work;
	expect(readFileSync(join(first, "note.md"), "utf8")).toBe("one");
	work = writing();
	writeFileSync(join(first, "note.md"), "a newer edit");
	reviews.answer(reviews.list()[0].id, true);
	expect(JSON.parse(await work).error).toBeTruthy();
	work = run("move_file", { folder: a, path: "note.md", to_folder: b, to_path: "moved.md" });
	reviews.answer(reviews.list()[0].id, true);
	await work;
	expect(readFileSync(join(second, "moved.md"), "utf8")).toBe("a newer edit");
	expect(existsSync(join(first, "note.md"))).toBe(false);
	work = writing();
	registry.remove("p", a);
	reviews.answer(reviews.list()[0].id, true);
	expect(JSON.parse(await work).error).toBeTruthy();
	work = run("write_file", { ...args, folder: b });
	controller.abort();
	await work;
	expect(reviews.list()).toHaveLength(0);
	expect(existsSync(join(second, "note.md"))).toBe(false);
});
for (const native of [true, false]) {
	test(`configured OpenAI-compatible model reads two folders (${native ? "native" : "text"} tools)`, async () => {
		const { a, b, tools } = connected();
		writeFileSync(join(first, "a.md"), "alpha");
		writeFileSync(join(second, "b.md"), "beta");
		let calls = 0;
		const seen: string[] = [];
		const server = Bun.serve({
			hostname: "127.0.0.1",
			port: 0,
			async fetch(req) {
				const body = await req.json();
				seen.push(body.model);
				if (!native && body.tools)
					return Response.json({ error: { message: "tools not supported" } }, { status: 400 });
				const args = calls === 0 ? { folder: a, path: "a.md" } : { folder: b, path: "b.md" };
				const message =
					calls++ < 2
						? native
							? {
									content: null,
									tool_calls: [
										{
											id: "t" + calls,
											type: "function",
											function: { name: "read_file", arguments: JSON.stringify(args) },
										},
									],
								}
							: { content: JSON.stringify({ call: "read_file", arguments: args }) }
						: {
								content: body.messages
									.filter((m: { role: string; content: string }) => ["tool", "user"].includes(m.role))
									.map((m: { content: string }) => m.content)
									.join(","),
							};
				return Response.json({ choices: [{ message }] });
			},
		});
		try {
			const cfg = {
				preset: "custom",
				baseUrl: server.url.href.replace(/\/$/, ""),
				vision: false,
				chatModel: "chosen-model",
				summaryModel: "other-model",
				hasApiKey: false,
			} as const;
			const result = await openaiComplete(cfg, null, {
				model: cfg.chatModel,
				userText: "compare",
				system: "test",
				images: [],
				history: [],
				tools,
			});
			expect(result).toContain("alpha");
			expect(result).toContain("beta");
			expect([...new Set(seen)]).toEqual(["chosen-model"]);
		} finally {
			server.stop(true);
		}
	});
}
