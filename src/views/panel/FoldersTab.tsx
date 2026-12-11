import { useState } from "react";
import { api } from "../common/rpc";
import { useFolders } from "../common/useFolders";

export function FoldersTab({ project, chat }: { project: string; chat: () => void }) {
	const { view, error } = useFolders();
	const [changing, setChanging] = useState(false),
		[message, setMessage] = useState("");
	async function change(id?: string) {
		setChanging(true);
		setMessage("");
		try {
			if (id) await api.removeFolder({ project, id });
			else await api.addFolders({ project });
		} catch (e) {
			setMessage(String(e));
		} finally {
			setChanging(false);
		}
	}
	return (
		<div className="folder-page">
			<header>
				<h2>연결 폴더</h2>
				<p>대화에서 사용할 폴더를 추가하세요. 필요한 파일을 읽을 때는 대화 모델에 내용이 전달돼요.</p>
			</header>
			<div className="folder-list-header">
				<strong>프로젝트 폴더 {view ? <span>{view.folders.length}</span> : null}</strong>
				<button className="folder-add" disabled={changing || !view} onClick={() => void change()}>
					＋ 폴더 추가
				</button>
			</div>
			{view &&
				(view.folders.length ? (
					<ul className="folder-list">
						{view.folders.map((folder) => (
							<li key={folder.id}>
								<div className="min-w-0">
									<strong>{folder.name}</strong>
									<small>{folder.path}</small>
								</div>
								<button
									title="이 프로젝트의 목록에서 제거"
									aria-label={folder.name + " 연결 해제"}
									disabled={changing}
									onClick={() => void change(folder.id)}
								>
									연결 해제
								</button>
							</li>
						))}
					</ul>
				) : (
					<p className="folder-empty">아직 연결된 폴더가 없어요.</p>
				))}
			<p className="folder-help">
				여러 폴더를 한 번에 선택할 수 있어요. 연결을 해제해도 원본 파일은 그대로예요.
			</p>
			{(message || error) && <p role="alert">{message || error}</p>}
			<footer>
				<span>
					대화 모델 <strong>{view?.model}</strong>
				</span>
				<button onClick={chat}>대화로 돌아가기 →</button>
			</footer>
		</div>
	);
}
