import { useEffect, useState } from "react";
import type { FolderView } from "../../shared/folders";
import { api, on } from "./rpc";

export function useFolders() {
	const [view, setView] = useState<FolderView | null>(null);
	const [error, setError] = useState("");
	useEffect(() => {
		let revision = 0;
		const refresh = () => {
			const request = ++revision;
			void api
				.getFolders({})
				.then((value) => {
					if (request === revision) {
						setView(value);
						setError("");
					}
				})
				.catch((e) => {
					if (request === revision) setError(String(e));
				});
		};
		const off = [on("foldersChanged", refresh), on("projectChanged", refresh), on("settingsChanged", refresh)];
		refresh();
		return () => {
			revision++;
			off.forEach((fn) => fn());
		};
	}, []);
	return { view, error };
}
