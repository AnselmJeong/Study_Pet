import { useEffect, useState } from "react";
import type { MemoryEntry, MemoryKind, ProjectView } from "../../shared/companion";
import { api } from "../common/rpc";

const labels: Record<MemoryKind, string> = {
	project: "프로젝트",
	preference: "선호",
	episode: "작업 기록",
	reminder: "알림",
};
const sources = { manual: "직접 입력", chat: "사용자 발화", codex: "Codex 보고", folder: "폴더 작업 보고" };
export function MemoryTab({ view, refresh }: { view: ProjectView; refresh: () => void }) {
	const [items, setItems] = useState<MemoryEntry[]>([]);
	const [query, setQuery] = useState(""),
		[name, setName] = useState(""),
		[error, setError] = useState("");
	const [revision, setRevision] = useState(0),
		[editing, setEditing] = useState("");
	const [text, setText] = useState(""),
		[kind, setKind] = useState<MemoryKind>("project"),
		[due, setDue] = useState("");
	const [deleteId, setDeleteId] = useState("");
	useEffect(() => {
		let live = true;
		api
			.listMemory({ query })
			.then((r) => {
				if (live) setItems(r);
			})
			.catch((e) => {
				if (live) setError(String(e));
			});
		return () => {
			live = false;
		};
	}, [query, revision, view.active.id]);
	function reset() {
		setEditing("");
		setText("");
		setKind("project");
		setDue("");
	}
	async function save() {
		await api.saveMemory({
			project: view.active.id,
			id: editing || undefined,
			text,
			kind,
			dueAt: due ? new Date(due).getTime() : null,
		});
		reset();
		setRevision((v) => v + 1);
	}
	function act(fn: () => Promise<unknown>) {
		setError("");
		void fn().catch((e) => setError(String(e)));
	}
	return (
		<div className="companion-page">
			<form
				className="companion-row"
				onSubmit={(e) => {
					e.preventDefault();
					act(async () => {
						await api.createProject({ name });
						setName("");
						refresh();
					});
				}}
			>
				<input
					aria-label="새 프로젝트 이름"
					placeholder="새 프로젝트 이름"
					value={name}
					maxLength={100}
					onChange={(e) => setName(e.target.value)}
				/>
				<button disabled={!name.trim()}>프로젝트 만들기</button>
			</form>
			<section>
				<h2>{editing ? "기억 수정" : "기억 추가"}</h2>
				<select aria-label="기억 종류" value={kind} onChange={(e) => setKind(e.target.value as MemoryKind)}>
					{Object.entries(labels).map(([k, v]) => (
						<option key={k} value={k}>
							{v}
						</option>
					))}
				</select>
				<textarea
					aria-label="기억 내용"
					placeholder="다음에 이어갈 결정이나 선호를 적어 주세요."
					value={text}
					maxLength={4000}
					onChange={(e) => setText(e.target.value)}
				/>
				{kind === "reminder" && (
					<label>
						알림 시간 <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
					</label>
				)}
				<div className="companion-row">
					<button
						className="primary"
						disabled={!text.trim() || (kind === "reminder" && !due)}
						onClick={() => act(save)}
					>
						저장
					</button>
					{editing && <button onClick={reset}>취소</button>}
				</div>
			</section>
			<section>
				<h2>저장한 기억</h2>
				<input
					type="search"
					aria-label="기억 검색"
					placeholder="현재 프로젝트에서 검색"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
				/>
				{!items.length && <p>{query ? "검색 결과가 없어요." : "아직 저장한 기억이 없어요."}</p>}
				{items.map((m) => (
					<article key={m.id}>
						<small>
							{labels[m.kind]} · {sources[m.source]} · {new Date(m.ts).toLocaleDateString()}
						</small>
						<div className="whitespace-pre-wrap">{m.text}</div>
						{m.dueAt && <small>알림 {new Date(m.dueAt).toLocaleString()}</small>}
						{m.source !== "manual" && (
							<details>
								<summary>근거 보기</summary>
								{m.evidence}
							</details>
						)}
						<div className="companion-row">
							<button
								onClick={() => {
									setEditing(m.id);
									setText(m.text);
									setKind(m.kind);
									setDue(
										m.dueAt
											? new Date(m.dueAt - new Date(m.dueAt).getTimezoneOffset() * 60000)
													.toISOString()
													.slice(0, 16)
											: "",
									);
								}}
							>
								수정
							</button>
							<button
								onClick={() => {
									if (deleteId !== m.id) {
										setDeleteId(m.id);
										return;
									}
									act(async () => {
										await api.deleteMemory({ project: view.active.id, id: m.id });
										if (editing === m.id) reset();
										setRevision((v) => v + 1);
									});
								}}
							>
								{deleteId === m.id ? "삭제 확인" : "삭제"}
							</button>
						</div>
					</article>
				))}
			</section>
			{error && <p role="alert">{error}</p>}
		</div>
	);
}
