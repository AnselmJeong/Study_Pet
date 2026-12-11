import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { INKY_ID, type PetReaction, type ResolvedPack, type ResolvedState, frameSequence, pickState, stateFor } from "../../shared/pack";
import type { PetAction, PetMood } from "../../shared/types";
import { builtinPack } from "./builtinPacks";
import { Inky } from "./Inky";
import { usePackMotion } from "./packMotion";
import { api, on } from "./rpc";

/** 설정에서 고른 캐릭터 팩을 불러온다. null이면 기본 잉키 */
export function usePetPack(): ResolvedPack | null {
	const [id, setId] = useState<string>(INKY_ID);
	const [pack, setPack] = useState<ResolvedPack | null>(null);

	useEffect(() => {
		api.getSettings({}).then((s) => setId(s.petPackId || INKY_ID)).catch(() => {});
		return on("settingsChanged", (s) => setId(s.petPackId || INKY_ID));
	}, []);

	useEffect(() => {
		let alive = true;
		if (id === INKY_ID) setPack(null);
		else {
			const b = builtinPack(id);
			if (b) setPack(b);
			else
				api
					.getPack({ id })
					.then((r) => alive && setPack(r.pack))
					.catch(() => alive && setPack(null));
		}
		return () => {
			alive = false;
		};
	}, [id]);

	return pack;
}

function randInt(min: number, max: number): number {
	return min + Math.floor(Math.random() * (max - min + 1));
}

/** 다음 변형: 방금 것은 피해서 무작위 */
function nextVariant(count: number, current: number): number {
	if (count <= 1) return 0;
	const r = Math.floor(Math.random() * (count - 1));
	return r >= current ? r + 1 : r;
}

type Play = { v: number; step: number; cycle: number; target: number };

/**
 * 상태 하나 재생. 상태가 바뀌면 처음부터.
 * 변형(variants)이 여럿이면 한 변형을 cycles 범위 안에서 몇 번 돌린 뒤 다른 변형으로 넘어간다 (YUI의 random pool + loop_cycles).
 */
function useStatePlayer(state: ResolvedState, key: string): { variant: ResolvedState; v: number; frame: number } {
	const variants = state.variants?.length ? state.variants : [state];
	const pickTarget = (st: ResolvedState) => (st.cycles ? randInt(st.cycles[0], st.cycles[1]) : 1);
	const [play, setPlay] = useState<Play>(() => ({ v: 0, step: 0, cycle: 0, target: pickTarget(variants[0]) }));

	useEffect(() => {
		// 처음 변형도 무작위로 골라 매번 같은 동작으로 시작하지 않게 한다
		const v = variants.length > 1 ? Math.floor(Math.random() * variants.length) : 0;
		setPlay({ v, step: 0, cycle: 0, target: pickTarget(variants[v]) });
	}, [key]);

	const v = Math.min(play.v, variants.length - 1);
	const variant = variants[v];
	const n = variant.sheet ? variant.sheet.count : variant.frames.length;
	const seq = frameSequence(n, !!variant.pingpong, variant.loop);
	const step = play.step % seq.length;
	const frame = seq[step] ?? 0;

	useEffect(() => {
		const atEnd = step >= seq.length - 1;
		// 한 장짜리 한 변형이면 바꿀 게 없다
		if (seq.length <= 1 && variants.length <= 1) return;
		if (atEnd && !variant.loop && variants.length <= 1) return;
		const ms = variant.durations[frame] ?? variant.durations[0] ?? 160;
		const t = setTimeout(() => {
			setPlay((p) => {
				if (!atEnd) return { ...p, step: p.step + 1 };
				const cycle = p.cycle + 1;
				if (variants.length > 1 && cycle >= p.target) {
					const nv = nextVariant(variants.length, p.v);
					return { v: nv, step: 0, cycle: 0, target: pickTarget(variants[nv]) };
				}
				return { ...p, step: variant.loop ? 0 : p.step, cycle };
			});
		}, ms);
		return () => clearTimeout(t);
	}, [play, seq.length, variants.length]);

	return { variant, v, frame };
}

type Extra = { reaction?: PetReaction | null; reactionKey?: number; look?: -1 | 0 | 1 };

/** 상태가 바뀔 때 이전 그림을 이 시간(ms) 동안 겹쳐 두고 흐리게 지운다 */
const CROSSFADE_MS = 180;

type Shown = { key: string; url: string; sheet?: ResolvedState["sheet"]; frame: number };

function FrameImage({ shown, height, alt }: { shown: Shown; height: number; alt: string }) {
	if (shown.sheet) {
		const { columns, rows } = shown.sheet;
		return <SheetFrame url={shown.url} columns={columns} rows={rows} col={shown.frame % columns} row={Math.floor(shown.frame / columns) % rows} height={height} />;
	}
	return <img src={shown.url} style={{ height, width: "auto", maxWidth: "none", flexShrink: 0, objectFit: "contain", display: "block" }} draggable={false} alt={alt} />;
}

export function PackSprite({ pack, mood, action, reaction, reactionKey, look }: { pack: ResolvedPack; mood: PetMood; action: PetAction } & Extra) {
	const { name, state } = pickState(pack, stateFor(mood, action, { reaction, look }));
	const { variant, v, frame } = useStatePlayer(state, `${pack.id}:${name}`);
	const h = pack.height;
	const bodyRef = useRef<HTMLDivElement>(null);
	// 숨쉬기, 통통 튀기 같은 움직임을 매 프레임 더해서 이미지 전체에 덧입힌다 (pack.json의 motion)
	usePackMotion(bodyRef, { enabled: pack.motion, mood, action, reaction, reactionKey });

	const shown: Shown = {
		key: `${pack.id}:${name}:${v}`,
		url: variant.sheet ? variant.frames[0] : (variant.frames[frame] ?? variant.frames[0]),
		sheet: variant.sheet,
		frame,
	};

	// 상태나 변형이 바뀌면 직전 그림을 잠깐 위에 겹쳐 두고 흐리게 지운다 (그림이 툭 바뀌는 느낌 줄이기)
	const lastShown = useRef<Shown>(shown);
	const [ghost, setGhost] = useState<(Shown & { id: number }) | null>(null);
	const ghostId = useRef(0);
	useLayoutEffect(() => {
		const prev = lastShown.current;
		if (prev.key !== shown.key && prev.url !== shown.url) setGhost({ ...prev, id: ++ghostId.current });
		lastShown.current = shown;
	});

	return (
		// Tailwind 기본 스타일(img max-width: 100%)이 좁은 펫 창에서 폭만 줄여 그림이 좌우로 눌리지 않게 한다
		<div style={{ minWidth: 80, flexShrink: 0 }}>
			<div ref={bodyRef} className="pack-body">
				<FrameImage shown={shown} height={h} alt={pack.name} />
				{ghost && (
					<div
						key={ghost.id}
						className="pack-ghost"
						style={{ animationDuration: `${CROSSFADE_MS}ms` }}
						onAnimationEnd={() => setGhost((g) => (g?.id === ghost.id ? null : g))}
						aria-hidden
					>
						<FrameImage shown={ghost} height={h} alt="" />
					</div>
				)}
			</div>
		</div>
	);
}

/** 스프라이트 시트에서 한 칸만 보여 준다. 칸 비율은 이미지 크기에서 계산 */
function SheetFrame({ url, columns, rows, col, row, height }: { url: string; columns: number; rows: number; col: number; row: number; height: number }) {
	const [ratio, setRatio] = useState(1);
	useEffect(() => {
		const im = new Image();
		im.onload = () => setRatio(im.naturalWidth / columns / (im.naturalHeight / rows) || 1);
		im.src = url;
	}, [url, columns, rows]);
	const w = Math.round(height * ratio);
	return (
		<div
			style={{
				width: w,
				flexShrink: 0,
				height,
				backgroundImage: `url("${url}")`,
				backgroundSize: `${columns * 100}% ${rows * 100}%`,
				backgroundPosition: `${columns > 1 ? (col / (columns - 1)) * 100 : 0}% ${rows > 1 ? (row / (rows - 1)) * 100 : 0}%`,
				backgroundRepeat: "no-repeat",
			}}
		/>
	);
}

/** 펫 창에서 쓰는 캐릭터: 팩이 있으면 팩, 없으면 잉키 */
export function PetCharacter({ mood, action, size = 110 }: { mood: PetMood; action: PetAction; size?: number }) {
	const pack = usePetPack();
	return <PetBody pack={pack} mood={mood} action={action} size={size} />;
}

/** 팩을 이미 불러온 쪽(펫 창)에서 쓴다 */
export function PetBody({ pack, mood, action, size = 110, reaction, reactionKey, look }: { pack: ResolvedPack | null; mood: PetMood; action: PetAction; size?: number } & Extra) {
	if (!pack) return <Inky mood={mood} action={action} size={size} />;
	return <PackSprite pack={pack} mood={mood} action={action} reaction={reaction} reactionKey={reactionKey} look={look} />;
}
