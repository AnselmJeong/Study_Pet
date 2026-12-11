import { useState } from "react";
import type { FileReview } from "../../shared/folders";
import { api } from "../common/rpc";

export function FileReviewCard({ review }: { review: FileReview }) {
	const [busy, setBusy] = useState(false),
		[error, setError] = useState("");
	const decide = async (accept: boolean) => {
		setBusy(true);
		try {
			await api.answerFileReview({ id: review.id, accept });
		} catch (e) {
			setError(String(e));
			setBusy(false);
		}
	};
	return (
		<section className="file-review" aria-label="파일 변경 검토">
			<h3>{review.title}</h3>
			<p className="file-path">{review.path}</p>
			{review.before !== undefined && (
				<details>
					<summary>기존 내용</summary>
					<pre>{review.before || "(빈 파일)"}</pre>
				</details>
			)}
			{review.after !== undefined && (
				<details open>
					<summary>저장할 내용</summary>
					<pre>{review.after || "(빈 파일)"}</pre>
				</details>
			)}
			<div>
				<button disabled={busy} onClick={() => void decide(false)}>
					거절
				</button>
				<button className="file-allow" disabled={busy} onClick={() => void decide(true)}>
					변경 허용
				</button>
			</div>
			{error && <p role="alert">{error}</p>}
		</section>
	);
}
