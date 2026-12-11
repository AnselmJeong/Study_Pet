import type { CaptureSettings } from "../shared/types";

export type WindowTarget = { id: number; app: string; bundle: string };
export function allowedApp(target: Pick<WindowTarget, "app" | "bundle">, policy: CaptureSettings) {
	const names = [target.app, target.bundle].map((s) => s.trim().toLowerCase()).filter(Boolean);
	const excluded = policy.excludedApps.some(
		(x) => x.trim() && names.some((n) => n.includes(x.trim().toLowerCase())),
	);
	return !excluded && policy.allowedApps.some((x) => names.includes(x.trim().toLowerCase()));
}
