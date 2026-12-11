import { useEffect, useRef, useState } from "react";
import { INKY_ID, type ResolvedPack, type ResolvedState } from "../../shared/pack";
import type { PetMood } from "../../shared/types";
import { builtinPack } from "./builtinPacks";
import { Inky } from "./Inky";
import { api, on } from "./rpc";
import { AnimationController } from "../pet/AnimationController";
import { usePetAnimation } from "../pet/usePetAnimation";

/** 설정에서 고른 캐릭터 팩을 불러온다. null이면 기본 잉키 */
export function usePetPack(): ResolvedPack | null {
	const [id, setId] = useState<string>(INKY_ID);
	const [pack, setPack] = useState<ResolvedPack | null>(null);

	useEffect(() => {
		api
			.getSettings({})
			.then((s) => setId(s.petPackId || INKY_ID))
			.catch(() => {});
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

/** The controller chooses the state and frame, including for legacy one-image packs. */
function PackSprite({
	state,
	frame,
	height,
	name,
}: {
	state: ResolvedState;
	frame: number;
	height: number;
	name: string;
}) {
	if (state.sheet) {
		const { columns, rows } = state.sheet;
		return (
			<SheetFrame
				url={state.frames[0]}
				columns={columns}
				rows={rows}
				col={frame % columns}
				row={Math.floor(frame / columns) % rows}
				height={height}
			/>
		);
	}
	return (
		<img
			src={state.frames[frame] ?? state.frames[0]}
			style={{ height, width: "auto", maxWidth: "none", display: "block" }}
			draggable={false}
			alt={name}
		/>
	);
}

/** 스프라이트 시트에서 한 칸만 보여 준다. 칸 비율은 이미지 크기에서 계산 */
function SheetFrame({
	url,
	columns,
	rows,
	col,
	row,
	height,
}: {
	url: string;
	columns: number;
	rows: number;
	col: number;
	row: number;
	height: number;
}) {
	const [ratio, setRatio] = useState(1);
	useEffect(() => {
		const im = new Image();
		im.onload = () => setRatio(im.naturalWidth / columns / (im.naturalHeight / rows) || 1);
		im.src = url;
		return () => {
			im.onload = null;
		};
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

const REACTION_LINES = {
	pat: ["헤헤", "좋아~", "기분 좋다!", "히히, 간지러워"],
	dizzy: ["어지러워…", "빙글빙글~", "그만 그만!"],
};

/** Both SVG and image renderers consume the same clock, pose and transition layers. */
export function PetBody({
	pack,
	controller,
	mood,
	busy,
	focused,
	inputOpen,
	dragging,
	size = 110,
}: {
	pack: ResolvedPack | null;
	controller: AnimationController;
	mood: PetMood;
	busy: boolean;
	focused: boolean;
	inputOpen: boolean;
	dragging: boolean;
	size?: number;
}) {
	const ref = useRef<HTMLDivElement>(null);
	const scene = usePetAnimation(ref, controller, pack, { mood, busy, focused, inputOpen, dragging });
	const reaction = scene.reaction;
	return (
		<div ref={ref} className="pet-animation" data-animation-controller="unified">
			<div className="pet-motion">
				<div className="pet-layers">
					{scene.layers.map((layer) => (
						<div
							className="pet-layer"
							key={layer.key}
							data-animation-layer={layer.key}
							style={{ opacity: layer.opacity }}
							aria-hidden={layer.key !== scene.layers.at(-1)?.key}
						>
							{layer.state && pack ? (
								<PackSprite state={layer.state} frame={layer.frame} height={pack.height} name={pack.name} />
							) : (
								<Inky mood={layer.mood} action={layer.action} size={size} />
							)}
						</div>
					))}
				</div>
			</div>
			{reaction && (
				<div className="pet-fx" aria-hidden>
					<span className="pet-fx-symbol">{reaction.kind === "pat" ? "♥" : "💫"}</span>
					<span className="pet-fx-line">
						{REACTION_LINES[reaction.kind][reaction.id % REACTION_LINES[reaction.kind].length]}
					</span>
				</div>
			)}
		</div>
	);
}
