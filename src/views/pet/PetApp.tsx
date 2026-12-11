import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CaptureState, PetMood } from "../../shared/types";
import { PetBody, usePetPack } from "../common/PetCharacter";
import { api, on } from "../common/rpc";
import { useChat } from "../common/useChat";
import { useCharacter } from "../common/useCharacter";
import { AttachStrip, CaptureButtons, useAttachments } from "../common/attachments";
import { AnimationController } from "./AnimationController";

const BUBBLE_HIDE_MS = 15_000;
const PAD = 8;
/** 캐릭터 위에서부터 이 비율까지를 머리로 본다 (머리 클릭 = 쓰다듬기). 팩의 head 값이 있으면 그걸 쓴다 */
const HEAD_RATIO = 0.5;
/** 이 시간 안에 이만큼 클릭하면 어지러워한다 */
const BURST_MS = 1000;
const BURST_CLICKS = 3;
import { useFolders } from "../common/useFolders";

export function PetApp() {
	const { messages, busy: chatBusy } = useChat();
	const { view: folders } = useFolders();
	const busy = chatBusy || folders?.busy;
	const [mood, setMood] = useState<PetMood>("idle");
	const [animation] = useState(() => new AnimationController());
	const [inputOpen, setInputOpen] = useState(false);
	const [text, setText] = useState("");
	const [search, setSearch] = useState(false);
	const approval = folders?.reviews[0]?.title;
	const [suggestion, setSuggestion] = useState(false);
	const [bubbleVisible, setBubbleVisible] = useState(false);
	const [hint, setHint] = useState<string | null>(null);
	const [hovering, setHovering] = useState(false);
	const [capture, setCapture] = useState<CaptureState>({
		running: false,
		paused: false,
		goal: "",
		startedAt: null,
		lastCaptureAt: null,
	});
	const [goalDraft, setGoalDraft] = useState("");

	const rootRef = useRef<HTMLDivElement>(null);
	const inputRef = useRef<HTMLTextAreaElement>(null);
	const petRef = useRef<HTMLDivElement>(null);
	/** 왼쪽 버튼으로 누른 동안만 살아 있는 드래그 상태 */
	const drag = useRef<{
		pointerId: number;
		x: number;
		y: number;
		moved: boolean;
		raf: number;
		dx: number;
		dy: number;
	} | null>(null);
	/** 최근 클릭 시각과, 연타가 시작되기 전 입력창 상태 */
	const clicks = useRef<number[]>([]);
	const suppressClick = useRef(false);
	const inputBeforeBurst = useRef(false);
	const [dragging, setDragging] = useState(false);
	const pack = usePetPack();
	const headRatio = pack?.head ?? HEAD_RATIO;

	const openInput = () => {
		setInputOpen(true);
		setTimeout(() => inputRef.current?.focus(), 30);
	};
	const att = useAttachments({ from: "pet", onIncoming: openInput });
	const character = useCharacter();

	const last = [...messages].reverse().find((m) => m.role === "assistant");

	useEffect(() => {
		api
			.getCaptureState({})
			.then(setCapture)
			.catch(() => {});
		const offs = [
			on("projectChanged", () => {
				setBubbleVisible(false);
				setSuggestion(false);
			}),
			on("mood", ({ mood }) => setMood(mood)),
			on("focusInput", () => {
				setInputOpen(true);
				setTimeout(() => inputRef.current?.focus(), 30);
			}),
			on("messageAdded", (m) => {
				setSuggestion(false);
				if (m.role === "assistant") {
					setBubbleVisible(true);
					animation.touch();
				}
			}),
			on("petSays", ({ kind, proactive }) => {
				setSuggestion(!!proactive);
				animation.play(kind === "joke" ? "spin" : kind === "break" ? "stretch" : "wave");
			}),
			on("captureState", setCapture),
			on("petDragReset", () => endDrag()),
		];
		// 창 밖에서 버튼을 놓거나 포커스를 잃어도 드래그가 남지 않게 한다
		const stop = () => endDrag();
		window.addEventListener("blur", stop);
		window.addEventListener("pointerup", stop);
		document.addEventListener("visibilitychange", stop);
		return () => {
			offs.forEach((off) => off());
			window.removeEventListener("blur", stop);
			window.removeEventListener("pointerup", stop);
			document.removeEventListener("visibilitychange", stop);
		};
	}, []);

	useEffect(() => {
		if (!bubbleVisible || busy || hovering) return;
		const t = setTimeout(() => setBubbleVisible(false), BUBBLE_HIDE_MS);
		return () => clearTimeout(t);
	}, [bubbleVisible, busy, hovering, last?.text]);

	useLayoutEffect(() => {
		const el = rootRef.current;
		if (!el) return;
		const ro = new ResizeObserver(() => {
			const r = el.getBoundingClientRect();
			api.resizePet({ width: r.width + PAD * 2, height: r.height + PAD * 2 }).catch(() => {});
		});
		ro.observe(el);
		return () => ro.disconnect();
	}, []);

	async function submit() {
		const t = text.trim();
		if (!t && !att.ids.length) return;
		const res = await api.ask({ text: t, attachments: att.ids, webSearch: search });
		if (res.accepted) {
			setText("");
			setHint(null);
			att.sent();
		} else setHint(res.reason ?? "지금은 보낼 수 없어");
	}

	async function toggleSession() {
		if (capture.running) setCapture(await api.stopCapture({}));
		else {
			setCapture(await api.startCapture({ goal: goalDraft }));
			setGoalDraft("");
		}
	}

	/** Release pointer capture and native movement. Clicks are handled after pointerup. */
	function endDrag() {
		const d = drag.current;
		if (!d) return;
		drag.current = null;
		cancelAnimationFrame(d.raf);
		const el = petRef.current;
		if (el?.hasPointerCapture?.(d.pointerId)) el.releasePointerCapture(d.pointerId);
		setDragging(false);
		animation.update({ dragging: false });
		void api.dragPet({ phase: "end" }).catch(() => {});
	}

	function onPetPointerDown(e: React.PointerEvent<HTMLDivElement>) {
		// 왼쪽 버튼만 끈다. 오른쪽 클릭(⌃클릭 포함)은 메뉴용이라 드래그를 시작하지 않는다
		if (e.button !== 0 || e.ctrlKey) return;
		e.preventDefault();
		endDrag();
		suppressClick.current = false;
		e.currentTarget.setPointerCapture(e.pointerId);
		drag.current = {
			pointerId: e.pointerId,
			x: e.screenX,
			y: e.screenY,
			moved: false,
			raf: 0,
			dx: 0,
			dy: 0,
		};
		void api.dragPet({ phase: "start" }).catch(() => {});
	}

	function onPetPointerMove(e: React.PointerEvent<HTMLDivElement>) {
		const d = drag.current;
		if (!d || e.pointerId !== d.pointerId) return;
		// 버튼이 이미 떨어졌는데 pointerup을 못 받은 경우
		if ((e.buttons & 1) === 0) return endDrag();
		d.dx = e.screenX - d.x;
		d.dy = e.screenY - d.y;
		if (!d.moved && d.dx * d.dx + d.dy * d.dy < 25) return;
		if (!d.moved) {
			animation.update({ dragging: true });
			setDragging(true);
		}
		d.moved = true;
		suppressClick.current = true;
		if (d.raf) return;
		d.raf = requestAnimationFrame(() => {
			if (drag.current !== d) return;
			d.raf = 0;
			void api.dragPet({ phase: "move", dx: d.dx, dy: d.dy }).catch(() => {});
		});
	}

	/** 머리 클릭 = 쓰다듬기, 몸 클릭 = 통통 + 입력창, 연타 = 어지러움 */
	function onPetClick(head: boolean) {
		const now = Date.now();
		animation.touch();
		const recent = clicks.current.filter((t) => now - t < BURST_MS);
		if (!recent.length) inputBeforeBurst.current = inputOpen;
		recent.push(now);
		clicks.current = recent;

		if (recent.length >= BURST_CLICKS) {
			clicks.current = [];
			animation.react("dizzy");
			setInputOpen(inputBeforeBurst.current);
			return;
		}
		if (head) {
			animation.touch();
			animation.react("pat");
			return;
		}
		animation.play("hop");
		setInputOpen((v) => {
			const next = !v;
			if (next) setTimeout(() => inputRef.current?.focus(), 30);
			return next;
		});
		if (last) setBubbleVisible(true);
	}

	const minutes = capture.startedAt ? Math.floor((Date.now() - capture.startedAt) / 60_000) : 0;

	return (
		<div className="fixed right-0 bottom-0 p-2">
			<div
				ref={rootRef}
				className="flex w-max flex-col items-end gap-2"
				onMouseEnter={() => setHovering(true)}
				onMouseLeave={() => setHovering(false)}
			>
				{approval && (
					<button
						className="max-w-[280px] rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-950 shadow"
						onClick={() => api.openPanel({ tab: "chat" })}
					>
						{approval} · 대화에서 검토
					</button>
				)}
				{bubbleVisible && last && (
					<div className="relative w-[380px] rounded-2xl bg-white/95 px-3 py-2 text-[13px] leading-relaxed text-slate-800 shadow-lg ring-1 ring-black/10 select-text">
						<div className="max-h-[300px] overflow-y-auto whitespace-pre-wrap break-words pr-1">
							{last.text || (busy ? folders?.activity || "…" : "")}
						</div>
						<div className="mt-1 flex justify-end gap-3 text-[11px] text-slate-500">
							{suggestion && (
								<button
									onClick={() => {
										void api.snooze({});
										setBubbleVisible(false);
									}}
								>
									1시간 조용히
								</button>
							)}
							{busy && (
								<button className="hover:text-slate-800" onClick={() => api.cancel({})}>
									멈추기
								</button>
							)}
							<button
								className="hover:text-slate-800"
								onClick={() => {
									setInputOpen(true);
									setTimeout(() => inputRef.current?.focus(), 30);
								}}
							>
								대답하기
							</button>
							<button className="hover:text-slate-800" onClick={() => api.openPanel({ tab: "chat" })}>
								패널
							</button>
							<button className="hover:text-slate-800" onClick={() => setBubbleVisible(false)}>
								닫기
							</button>
						</div>
						<div className="absolute -bottom-1.5 right-12 h-3 w-3 rotate-45 bg-white/95" />
					</div>
				)}

				{inputOpen && (
					<div className="w-[300px] space-y-2 rounded-2xl bg-slate-900/90 p-2 shadow-xl ring-1 ring-white/10">
						<div className="flex items-center gap-2 rounded-lg bg-white/5 px-2 py-1 text-[11px] text-slate-300">
							{capture.running ? (
								<>
									<span className="text-rose-400">●</span>
									<span className="min-w-0 flex-1 truncate">
										공부 중 {minutes}분{capture.goal ? ` · ${capture.goal}` : ""}
									</span>
								</>
							) : (
								<input
									value={goalDraft}
									onChange={(e) => setGoalDraft(e.target.value)}
									placeholder="오늘 목표 (선택)"
									className="min-w-0 flex-1 bg-transparent text-white placeholder:text-slate-500 outline-none"
								/>
							)}
							<button
								onClick={() => void toggleSession()}
								className={`shrink-0 rounded-full px-2 py-0.5 ${capture.running ? "bg-slate-700" : "bg-emerald-600 text-white"}`}
								title="공부 세션 동안 1분마다 화면을 기록하고 요약해"
							>
								{capture.running ? "끝내기" : "공부 시작"}
							</button>
						</div>
						<textarea
							ref={inputRef}
							value={text}
							rows={2}
							placeholder={`${character.name}에게 질문하거나 일을 부탁해…`}
							onChange={(e) => setText(e.target.value)}
							onPaste={att.onPaste}
							onKeyDown={(e) => {
								if (e.nativeEvent.isComposing || e.keyCode === 229) return;
								if (e.key === "Enter" && !e.shiftKey) {
									e.preventDefault();
									void submit();
								} else if (e.key === "Escape") {
									setInputOpen(false);
								}
							}}
							className="w-full resize-none bg-transparent text-[13px] text-white placeholder:text-slate-400 outline-none"
						/>
						<AttachStrip a={att} dark />
						{hint && <div className="text-[11px] text-amber-300">{hint}</div>}
						<div className="flex items-center justify-between text-[11px] text-slate-300">
							<CaptureButtons a={att} dark />
							<label
								className="flex cursor-pointer items-center gap-1"
								title="답하기 전에 웹 검색을 먼저 함 (꺼 둬도 필요하면 알아서 검색)"
							>
								<input type="checkbox" checked={search} onChange={(e) => setSearch(e.target.checked)} />
								🔎
							</label>
							<div className="flex items-center gap-2">
								<button
									onClick={() => api.openPanel({ tab: "folders" })}
									className="text-slate-300 hover:text-white"
								>
									폴더 {folders?.folders.length || ""}
								</button>
								<button
									onClick={() => api.openPanel({ tab: "timeline" })}
									className="text-slate-400 hover:text-white"
									title="화면 기록"
								>
									🕘
								</button>
								<button
									onClick={() => api.openPanel({ tab: "settings" })}
									className="text-slate-400 hover:text-white"
									title="설정"
								>
									⚙︎
								</button>
								<button
									onClick={() => void submit()}
									disabled={busy || att.working || (!text.trim() && !att.ids.length)}
									className="rounded-full bg-indigo-500 px-3 py-0.5 text-white disabled:opacity-40"
								>
									보내기
								</button>
							</div>
						</div>
					</div>
				)}

				<div
					ref={petRef}
					role="button"
					tabIndex={0}
					aria-label={character.name + "에게 물어보기"}
					onKeyDown={(e) => {
						if (e.key === "Enter" || e.key === " ") {
							e.preventDefault();
							openInput();
						}
					}}
					onClick={(e) => {
						if (e.detail === 0) {
							openInput();
							return;
						}
						if (e.button !== 0 || e.ctrlKey || suppressClick.current) return;
						const rect = e.currentTarget.getBoundingClientRect();
						onPetClick((e.clientY - rect.top) / rect.height < headRatio);
					}}
					className="relative cursor-pointer touch-none select-none"
					onPointerDown={onPetPointerDown}
					onPointerMove={onPetPointerMove}
					onPointerUp={(e) => drag.current?.pointerId === e.pointerId && endDrag()}
					onPointerCancel={() => {
						suppressClick.current = true;
						endDrag();
					}}
					onLostPointerCapture={() => endDrag()}
					title="클릭: 물어보기 · 머리 클릭: 쓰다듬기 · 드래그: 이동"
				>
					<PetBody
						pack={pack}
						controller={animation}
						mood={mood}
						busy={!!busy}
						focused={capture.running}
						inputOpen={inputOpen}
						dragging={dragging}
						size={110}
					/>
				</div>
			</div>
		</div>
	);
}
