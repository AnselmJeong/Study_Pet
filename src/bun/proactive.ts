export type Intervention = "revisit" | "resume" | "focus" | "nudge" | "reminder" | "agent";
export type Conditions = {
	enabled: boolean;
	busy: boolean;
	away: boolean;
	focused: boolean;
	quietUntil: number;
	inSession: boolean;
	outsideSession: boolean;
	intervalMin: number;
};

export class ProactiveEngine {
	private recent: number[] = [];
	private seen = new Map<string, number>();
	offer(kind: Intervention, key: string, c: Conditions, now = Date.now()) {
		if (!c.enabled || c.busy || c.away || now < c.quietUntil || (!c.inSession && !c.outsideSession)) return false;
		if (c.focused && (kind === "agent" || kind === "nudge" || kind === "revisit")) return false;
		this.recent = this.recent.filter((t) => now - t < 3600000);
		for (const [id, ts] of this.seen) if (now - ts >= 86400000) this.seen.delete(id);
		const last = this.recent.at(-1);
		if (
			this.seen.has(key) ||
			this.recent.length >= 3 ||
			(last !== undefined && now - last < c.intervalMin * 60000)
		)
			return false;
		this.seen.set(key, now);
		this.recent.push(now);
		return true;
	}
}
