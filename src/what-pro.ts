import type { App } from 'obsidian';
import type { SponsorsManager } from './license/index';
import {
	showWhatProAdds,
	type WhatProDemoFeature,
	type WhatProModal,
} from './license/github-obsidian';
import { buildPromptEvalReport, type PromptEvalNote } from './engine';
import { PRO_UI, SPONSORS } from './pro';
import { PRO_FEATURES } from './pro-features';

const SAMPLE_CASES: PromptEvalNote[] = [
	{
		path: 'PromptEvals/case-1.md',
		title: 'JSON schema extraction',
		folder: 'PromptEvals',
		properties: {
			case_id: 'json-extract-01',
			expect_json_keys: 'summary, priority',
			max_words: 40,
			outputs: {
				A: 'Summary: billing bug, priority high',
				B: '{"summary": "Billing bug", "priority": "high"}',
				C: '{"summary": "Billing bug", "priority": "high", "owner": "ops"}',
			},
		},
	},
];

function demoText(el: HTMLElement, label: string, body: string): void {
	el.createEl('p', { text: label, cls: 'setting-item-description' });
	el.createEl('pre', { text: body });
}

const DEMOS: Record<string, WhatProDemoFeature['demo']> = {
	'large-eval-suites': (el) => {
		demoText(
			el,
			'Scale local prompt regression suites up to 20 variants and 2,000 test cases.',
			'Free cap: 2 variants / 25 cases | Pro cap: 20 variants / 2,000 cases',
		);
	},
	'multi-variant-leaderboard': (el) => {
		const report = buildPromptEvalReport({ notes: SAMPLE_CASES, isPro: true });
		const body = report.leaderboard
			.map((v, i) => `#${i + 1} ${v.variant}: ${v.averageScorePercent}% (${v.passedCases}/${v.caseCount})`)
			.join('\n');
		demoText(el, 'Multi-variant deterministic ranking across all candidates.', body);
	},
	'batch-jsonl-export': (el) => {
		const report = buildPromptEvalReport({ notes: SAMPLE_CASES, isPro: true });
		demoText(el, 'Batch JSONL dataset written directly to your vault for CI pipelines.', report.jsonlContent);
	},
};

export function whatProFeatures(): WhatProDemoFeature[] {
	return PRO_FEATURES.map((f) => ({
		...f,
		demo: DEMOS[f.id] ?? ((el: HTMLElement) => void el.createEl('p', { text: f.line })),
	}));
}

export function openWhatPro(
	app: App,
	pro: SponsorsManager | null,
	pluginId: string,
	pluginName: string,
): WhatProModal {
	return showWhatProAdds(
		app,
		pro,
		{
			pluginId,
			pluginName,
			features: whatProFeatures(),
			priceText: PRO_UI.priceText,
		},
		SPONSORS,
	);
}
