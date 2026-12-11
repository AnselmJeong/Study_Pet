import { useEffect, useRef, useState } from "react";
import { api } from "../common/rpc";
import { useChat } from "../common/useChat";
import { useCharacter } from "../common/useCharacter";
import { AttachStrip, CaptureButtons, useAttachments } from "../common/attachments";

import { useFolders } from "../common/useFolders";
import { FileReviewCard } from "./FileReviewCard";

export function ChatTab({project, manageFolders}:{project:string; manageFolders:()=>void}) {
	const { view: folders, error: folderError } = useFolders();
	const { messages, busy: chatBusy } = useChat();
	const busy = chatBusy || folders?.busy;
	const [text, setText] = useState("");
	const att = useAttachments({ from: "panel" });
	const character = useCharacter();
	useEffect(() => {
		document.title = `${character.name} · Inky`;
	}, [character.name]);
	const [search, setSearch] = useState(false);
	const [hint, setHint] = useState<string | null>(null);
	const endRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		endRef.current?.scrollIntoView({ block: "end" });
	}, [messages, folders?.reviews.length]);

	async function submit() {
		const t = text.trim();
		if (busy || (!t && !att.ids.length)) return;
		const res = await api.ask({ text: t, attachments: att.ids, webSearch: search });
		if (res.accepted) {
			setText("");
			setHint(null);
			att.sent();
		} else setHint(res.reason ?? "지금은 보낼 수 없어");
	}

	return (
		<div className="flex h-full flex-col">
			<div className="chat-context">
				<span>{folders?.model}</span>
				<button onClick={manageFolders}>{folders?.folders.length ? `연결 폴더 ${folders.folders.length}개` : "＋ 폴더 연결"}</button>
			</div>
			<div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
				{messages.length === 0 && (
					<p className="mt-10 text-center text-sm text-slate-400">
						{folders?.folders.length ? "“연결된 폴더에 어떤 파일이 있어?”라고 물어보세요." : `${character.name}에게 궁금한 점을 물어보세요.`}
					</p>
				)}
				{messages.map((m) => (
					<div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
						<div
							className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm leading-relaxed select-text ${
								m.role === "user"
									? "bg-indigo-600 text-white"
									: m.error
										? "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
										: "bg-white text-slate-800 shadow-sm ring-1 ring-slate-200"
							}`}
						>
							{m.role === "assistant" && <div className="mb-0.5 text-[11px] font-semibold text-indigo-500">{character.name}</div>}
							{m.thumbs && m.thumbs.length > 0 && (
								<div className="mb-1 flex flex-wrap gap-1">
									{m.thumbs.map((t, i) => (
										<img key={i} src={t} className="h-14 max-w-[120px] rounded-md object-cover ring-1 ring-white/30" />
									))}
								</div>
							)}
							{m.text || (busy ? "…" : "")}
							{m.role==="user" && m.text && <button className="mt-1 block text-[11px] underline" onClick={()=>void api.saveMemory({
								project,kind:"project",text:m.text.slice(0,4000),messageId:m.id,dueAt:null,
							}).then(()=>setHint("프로젝트 기억에 저장했어요.")).catch(e=>setHint(String(e)))}>기억에 저장</button>}
							{m.withScreen && <div className="mt-1 text-[11px] opacity-70">📷 화면 첨부됨</div>}
						</div>
					</div>
				))}
				{folders?.activity && <p role="status" className="text-xs text-slate-600">{folders.activity}</p>}
				{folders?.reviews.map(r => <FileReviewCard key={r.id} review={r} />)}
				{folderError && <p role="alert">{folderError}</p>}
				<div ref={endRef} />
			</div>

			<div className="space-y-2 border-t border-slate-200 bg-white p-3">
				<AttachStrip a={att} />
				<textarea
					value={text}
					rows={3}
					aria-label="대화 메시지" placeholder="질문하거나 폴더에서 할 일을 부탁하세요…"
					onChange={(e) => setText(e.target.value)}
					onPaste={att.onPaste}
					onKeyDown={(e) => {
						if (e.nativeEvent.isComposing || e.keyCode === 229) return;
						if (e.key === "Enter" && !e.shiftKey) {
							e.preventDefault();
							void submit();
						}
					}}
					className="w-full resize-none rounded-lg border border-slate-200 p-2 text-sm outline-none focus:border-indigo-400"
				/>
				<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
					<CaptureButtons a={att} />
					<label className="flex cursor-pointer items-center gap-1" title="답하기 전에 질문으로 웹 검색을 먼저 함 (꺼 둬도 필요하면 알아서 검색)">
						<input type="checkbox" checked={search} onChange={(e) => setSearch(e.target.checked)} />
						🔎 웹 검색
					</label>
					<div className="flex items-center gap-3">
						{hint && <span className="text-amber-600">{hint}</span>}
						<button disabled={busy} onClick={() => api.clearHistory({}).catch(e=>setHint(String(e)))} className="hover:text-slate-800">
							대화 지우기
						</button>
						{busy ? (
							<button onClick={() => api.cancel({})} className="rounded-md bg-slate-200 px-3 py-1 text-slate-700">
								멈추기
							</button>
						) : (
							<button
								onClick={() => void submit()}
								disabled={att.working || (!text.trim() && !att.ids.length)}
								className="rounded-md bg-indigo-600 px-3 py-1 text-white disabled:opacity-40"
							>
								보내기
							</button>
						)}
					</div>
				</div>
			</div>
		</div>
	);
}
