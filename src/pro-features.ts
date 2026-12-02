export interface ProFeatureEntry {
	id: string;
	line: string;
	gate: {
		file: string;
		text: string;
	};
}

export const PRO_FEATURES: ProFeatureEntry[] = [
	{
		id: 'large-eval-suites',
		line: 'Evaluate up to 20 prompt variants and 2,000 test cases beyond the 2-variant and 25-case free cap.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (report.proNoticeNeeded && !isPro()) { proNotice(LARGE_SUITE_PRO_LEAD); }',
		},
	},
	{
		id: 'multi-variant-leaderboard',
		line: 'Rank every prompt variant on a deterministic leaderboard with regression diffs.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.showLeaderboard && !isPro()) { proNotice(LEADERBOARD_PRO_LEAD); }',
		},
	},
	{
		id: 'batch-jsonl-export',
		line: 'Write batch JSONL evaluation datasets and Markdown scorecards straight into your vault.',
		gate: {
			file: 'src/main.ts',
			text: 'if (!isPro()) { proNotice(JSONL_EXPORT_PRO_LEAD); return; }',
		},
	},
];
