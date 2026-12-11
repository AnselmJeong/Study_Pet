import { useEffect, useState } from "react";
import type { PanelTab, ProjectView } from "../../shared/companion";
import { api, on } from "../common/rpc";
import { FoldersTab } from "./FoldersTab";
import { ChatTab } from "./ChatTab";
import { MemoryTab } from "./MemoryTab";
import { SettingsTab } from "./SettingsTab";
import { TimelineTab } from "./TimelineTab";

const tabs = { chat: "대화", timeline: "화면 기록", memory: "기억", folders: "폴더", settings: "설정" } as const;
function tabFromHash(): PanelTab {
	const tab = location.hash.slice(1);
	if (tab === "agent") return "folders";
	return Object.hasOwn(tabs, tab) ? (tab as PanelTab) : "chat";
}
export function PanelApp() {
	const [tab, setTab] = useState<PanelTab>(tabFromHash);
	const [view, setView] = useState<ProjectView | null>(null),
		[error, setError] = useState("");
	const load = () => {
		api
			.getProjects({})
			.then(setView)
			.catch((e) => setError(String(e)));
	};
	useEffect(() => {
		load();
		const off = on("showTab", ({ tab }) => setTab(tab)),
			project = on("projectChanged", load);
		return () => {
			off();
			project();
		};
	}, []);
	return (
		<div className="flex h-screen flex-col font-sans text-slate-800">
			<nav
				aria-label="패널"
				className="electrobun-webkit-app-region-drag flex h-11 shrink-0 items-end overflow-x-auto border-b border-slate-200 bg-white pl-[74px]"
			>
				{(Object.keys(tabs) as PanelTab[]).map((id) => (
					<button
						key={id}
						aria-current={tab === id ? "page" : undefined}
						onClick={() => setTab(id)}
						className={
							"shrink-0 rounded-t-md px-2 py-1.5 text-sm " +
							(tab === id ? "bg-slate-100 font-semibold text-indigo-700" : "text-slate-500")
						}
					>
						{tabs[id]}
					</button>
				))}
			</nav>
			{view && tab !== "settings" && (
				<div className="project-bar">
					<label>
						프로젝트{" "}
						<select
							value={view.active.id}
							onChange={(e) => {
								setError("");
								api
									.setProject({ id: e.target.value })
									.then(setView)
									.catch((e) => setError(String(e)));
							}}
						>
							{view.projects.map((p) => (
								<option key={p.id} value={p.id}>
									{p.name}
								</option>
							))}
						</select>
					</label>
					{tab === "memory" && (
						<button onClick={() => setTab("settings")}>
							{view.persistent ? "이 Mac에 저장" : "이번 실행만 기억"}
						</button>
					)}
				</div>
			)}
			{error && <p role="alert">{error}</p>}
			<main className="min-h-0 flex-1" key={(view?.active.id ?? "") + String(view?.persistent)}>
				{view && <div className="h-full" hidden={tab !== "chat"}>
					<ChatTab project={view.active.id} manageFolders={() => setTab("folders")} />
				</div>}
				{tab === "settings" && <SettingsTab />}
				{tab === "timeline" && <TimelineTab />}
				{view && tab === "memory" && <MemoryTab view={view} refresh={load} />}
				{view && tab === "folders" && <FoldersTab project={view.active.id} chat={() => setTab("chat")} />}
			</main>
		</div>
	);
}
