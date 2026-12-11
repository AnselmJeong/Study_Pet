export type FolderLink = { id: string; path: string; name: string };
export type FileReview = { id: string; title: string; path: string; before?: string; after?: string };
export type FolderView = {
	project: string;
	folders: FolderLink[];
	model: string;
	busy: boolean;
	activity: string;
	reviews: FileReview[];
};
