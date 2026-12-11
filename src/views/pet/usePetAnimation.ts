import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ResolvedPack } from "../../shared/pack";
import { api, on } from "../common/rpc";
import { AnimationController, type AnimationContext, type AnimationFrame } from "./AnimationController";

/** Input/event adapter and the only animation loop for either renderer. */
export function usePetAnimation(
	ref: RefObject<HTMLElement | null>,
	controller: AnimationController,
	pack: ResolvedPack | null,
	context: Pick<AnimationContext, "mood" | "busy" | "focused" | "inputOpen" | "dragging">,
) {
	const [scene, setScene] = useState(() => controller.advance(0));
	const latest = useRef(scene);
	useLayoutEffect(() => {
		controller.setPack(pack);
		controller.update(context);
		latest.current = controller.advance(0);
		setScene(latest.current);
	}, [controller, pack, context.mood, context.busy, context.focused, context.inputOpen, context.dragging]);

	function paint(frame: AnimationFrame) {
		const el = ref.current;
		if (!el) return;
		for (const [key, value] of Object.entries(frame.variables)) el.style.setProperty(key, value);
		for (const layer of frame.layers) {
			const node = el.querySelector<HTMLElement>(`[data-animation-layer="${layer.key}"]`);
			if (node) node.style.opacity = String(layer.opacity);
		}
	}
	useLayoutEffect(() => paint(latest.current), [scene]);
	useEffect(() => {
		let raf = 0,
			previous = 0,
			identity = "",
			activeWalk: number | null = null;
		const motion = matchMedia("(prefers-reduced-motion: reduce)");
		const visibility = () => {
			controller.update({ visible: !document.hidden, reducedMotion: motion.matches });
			previous = 0;
			if (document.hidden) {
				cancelAnimationFrame(raf);
				raf = 0;
				if (activeWalk !== null) void api.stopWalk({}).catch(() => {});
				activeWalk = null;
			} else if (!raf) raf = requestAnimationFrame(tick);
		};
		const tick = (now: number) => {
			raf = requestAnimationFrame(tick);
			// Cap drawing at 30 fps. Integrate springs in smaller steps inside the controller.
			if (previous && now - previous < (motion.matches ? 200 : 30)) return;
			const frame = controller.advance(previous ? now - previous : 0);
			previous = now;
			latest.current = frame;
			const next =
				frame.layers.map((layer) => layer.key + ":" + layer.frame).join(",") + ":" + frame.reaction?.id;
			if (identity !== next) {
				identity = next;
				setScene(frame);
			}
			paint(frame);
			const walk = frame.walk;
			if (activeWalk !== (walk?.id ?? null)) {
				if (activeWalk !== null) void api.stopWalk({}).catch(() => {});
				activeWalk = walk?.id ?? null;
				if (walk) void api.walkPet({ dx: walk.dx, durationMs: walk.duration }).catch(() => {});
			}
		};
		const cursor = ({ x, y }: { x: number; y: number }) => {
			const el = ref.current;
			if (!el) return;
			const rect = el.getBoundingClientRect();
			const dx = x - (rect.left + rect.width / 2),
				dy = y - (rect.top + rect.height * 0.4);
			const shape = (value: number) =>
				Math.sign(value) * Math.min(1, Math.max(0, Math.abs(value) / 260 - 0.06) / 0.94);
			let gx = shape(dx),
				gy = shape(dy);
			const length = Math.max(1, Math.hypot(gx, gy));
			gx /= length;
			gy /= length;
			controller.lookAt(gx, gy);
		};
		const pointer = (event: PointerEvent) => cursor({ x: event.clientX, y: event.clientY });
		const off = on("cursor", cursor);
		window.addEventListener("pointermove", pointer);
		document.addEventListener("visibilitychange", visibility);
		motion.addEventListener("change", visibility);
		visibility();
		return () => {
			cancelAnimationFrame(raf);
			off();
			if (activeWalk !== null) void api.stopWalk({}).catch(() => {});
			window.removeEventListener("pointermove", pointer);
			document.removeEventListener("visibilitychange", visibility);
			motion.removeEventListener("change", visibility);
		};
	}, [controller, ref]);
	return scene;
}
