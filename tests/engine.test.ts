import { describe, expect, it } from 'vitest';
import {
	buildPromptEvalReport,
	countWords,
	evaluateAssertion,
	FREE_MAX_CASES,
	FREE_MAX_VARIANTS,
	parseEvalConfig,
	roundPercent,
	type PromptEvalNote,
} from '../src/engine';

describe('vault-prompt-eval-runner engine', () => {
	it('rounds percentages cleanly to one decimal place', () => {
		expect(roundPercent(66.666)).toBe(66.7);
		expect(roundPercent(Number.NaN)).toBe(0);
	});

	it('counts words accurately across whitespace and empty input', () => {
		expect(countWords('')).toBe(0);
		expect(countWords('   ')).toBe(0);
		expect(countWords('alpha  beta\ngamma')).toBe(3);
	});

	it('evaluates contains assertions case-insensitively and case-sensitively', () => {
		expect(evaluateAssertion('Hello World', { type: 'contains', value: 'world' }).passed).toBe(true);
		expect(evaluateAssertion('Hello World', { type: 'contains', value: 'world', caseSensitive: true }).passed).toBe(false);
	});

	it('evaluates not_contains guard assertions', () => {
		expect(evaluateAssertion('Clean response', { type: 'not_contains', value: 'error' }).passed).toBe(true);
		expect(evaluateAssertion('Fatal ERROR found', { type: 'not_contains', value: 'error' }).passed).toBe(false);
	});

	it('evaluates regex assertions and handles invalid patterns safely', () => {
		expect(evaluateAssertion('Order #1234 confirmed', { type: 'regex', value: '#\\d{4}' }).passed).toBe(true);
		expect(evaluateAssertion('No order', { type: 'regex', value: '#\\d{4}' }).passed).toBe(false);
		expect(evaluateAssertion('Anything', { type: 'regex', value: '[invalid' }).passed).toBe(false);
	});

	it('evaluates max_words and min_words bounds', () => {
		expect(evaluateAssertion('one two three', { type: 'max_words', value: 3 }).passed).toBe(true);
		expect(evaluateAssertion('one two three four', { type: 'max_words', value: 3 }).passed).toBe(false);
		expect(evaluateAssertion('one two', { type: 'min_words', value: 2 }).passed).toBe(true);
		expect(evaluateAssertion('one', { type: 'min_words', value: 2 }).passed).toBe(false);
	});

	it('evaluates json_keys assertions on valid and malformed JSON', () => {
		expect(evaluateAssertion('{"a":1,"b":2}', { type: 'json_keys', value: ['a', 'b'] }).passed).toBe(true);
		expect(evaluateAssertion('{"a":1}', { type: 'json_keys', value: 'a, b' }).passed).toBe(false);
		expect(evaluateAssertion('not json', { type: 'json_keys', value: 'a' }).passed).toBe(false);
		expect(evaluateAssertion('[1,2]', { type: 'json_keys', value: 'a' }).passed).toBe(false);
	});

	it('evaluates exact match assertions', () => {
		expect(evaluateAssertion('  YES  ', { type: 'exact', value: 'yes' }).passed).toBe(true);
		expect(evaluateAssertion('YES', { type: 'exact', value: 'yes', caseSensitive: true }).passed).toBe(false);
	});

	it('parses eval suite YAML config cleanly', () => {
		const cfg = parseEvalConfig([
			'suite_name: Agent Router Evals',
			'folder: Evals/Router',
			'tag: #prompt-eval',
			'baseline: v1',
			'candidate: v2',
			'pass_threshold: 90',
		].join('\n'));
		expect(cfg.suiteName).toBe('Agent Router Evals');
		expect(cfg.scopeFolder).toBe('Evals/Router');
		expect(cfg.scopeTag).toBe('prompt-eval');
		expect(cfg.baselineVariant).toBe('v1');
		expect(cfg.candidateVariant).toBe('v2');
		expect(cfg.passThresholdPercent).toBe(90);
	});

	it('compares baseline A against candidate B and identifies winner and improvements', () => {
		const report = buildPromptEvalReport({
			notes: [
				{
					path: 'PromptEvals/c1.md',
					title: 'Case 1',
					properties: {
						case_id: 'c1',
						expect_contains: 'verified',
						max_words: 10,
						outputs: {
							A: 'plain draft output',
							B: 'verified concise output',
						},
					},
				},
			],
			referenceDateIso: '2026-12-02',
		});
		expect(report.comparison?.winner).toBe('candidate');
		expect(report.comparison?.scoreDeltaPercent).toBe(50);
		expect(report.comparison?.improvements).toEqual(['c1']);
		expect(report.comparison?.regressions).toEqual([]);
	});

	it('detects regressions when candidate scores lower than baseline', () => {
		const report = buildPromptEvalReport({
			notes: [
				{
					path: 'PromptEvals/c1.md',
					title: 'Case 1',
					properties: {
						case_id: 'c1',
						expect_contains: 'invoice',
						outputs: { A: 'invoice sent', B: 'message sent' },
					},
				},
			],
			referenceDateIso: '2026-12-02',
		});
		expect(report.comparison?.winner).toBe('baseline');
		expect(report.comparison?.regressions).toEqual(['c1']);
	});

	it('supports weighted assertion arrays from frontmatter', () => {
		const report = buildPromptEvalReport({
			notes: [
				{
					path: 'PromptEvals/w.md',
					title: 'Weighted',
					properties: {
						case_id: 'w1',
						variant: 'A',
						output: 'alpha',
						assertions: [
							{ type: 'contains', value: 'alpha', weight: 3 },
							{ type: 'contains', value: 'beta', weight: 1 },
						],
					},
				},
			],
			passThresholdPercent: 75,
		});
		expect(report.caseResults[0]?.scorePercent).toBe(75);
		expect(report.caseResults[0]?.passed).toBe(true);
	});

	it('filters eval notes by folder and tag scope', () => {
		const report = buildPromptEvalReport({
			notes: [
				{ path: 'PromptEvals/a.md', title: 'Keep', folder: 'PromptEvals', tags: ['#eval'], properties: { variant: 'A', output: 'ok', expect_exact: 'ok' } },
				{ path: 'Other/b.md', title: 'Skip folder', folder: 'Other', tags: ['#eval'], properties: { variant: 'A', output: 'ok', expect_exact: 'ok' } },
				{ path: 'PromptEvals/c.md', title: 'Skip tag', folder: 'PromptEvals', tags: [], properties: { variant: 'A', output: 'ok', expect_exact: 'ok' } },
			],
			scopeFolder: 'PromptEvals',
			scopeTag: 'eval',
		});
		expect(report.caseCount).toBe(1);
	});

	it('enforces free cap of 2 variants and unlocks multi-variant leaderboard in Pro', () => {
		const notes: PromptEvalNote[] = [
			{
				path: 'PromptEvals/multi.md',
				title: 'Multi',
				properties: {
					case_id: 'm1',
					expect_contains: 'ok',
					outputs: { A: 'no', B: 'ok', C: 'ok' },
				},
			},
		];
		const freeRep = buildPromptEvalReport({ notes, isPro: false });
		expect(freeRep.variantCount).toBe(FREE_MAX_VARIANTS);
		expect(freeRep.truncated).toBe(true);
		expect(freeRep.proNoticeNeeded).toBe(true);
		expect(freeRep.leaderboard).toEqual([]);
		expect(freeRep.jsonlContent).toBe('');

		const proRep = buildPromptEvalReport({ notes, isPro: true });
		expect(proRep.variantCount).toBe(3);
		expect(proRep.truncated).toBe(false);
		expect(proRep.leaderboard).toHaveLength(3);
		expect(proRep.leaderboard[0]?.averageScorePercent).toBe(100);
	});

	it('enforces free cap of 25 test cases', () => {
		const notes: PromptEvalNote[] = Array.from({ length: FREE_MAX_CASES + 4 }, (_, i) => ({
			path: `PromptEvals/c-${i}.md`,
			title: `Case ${i}`,
			properties: { case_id: `c-${i}`, variant: 'A', output: 'pass', expect_exact: 'pass' },
		}));
		const freeRep = buildPromptEvalReport({ notes, isPro: false });
		expect(freeRep.caseCount).toBe(FREE_MAX_CASES);
		expect(freeRep.truncated).toBe(true);
		const proRep = buildPromptEvalReport({ notes, isPro: true });
		expect(proRep.caseCount).toBe(FREE_MAX_CASES + 4);
	});

	it('emits valid JSONL lines and Markdown scorecard in Pro mode', () => {
		const report = buildPromptEvalReport({
			notes: [
				{
					path: 'PromptEvals/j.md',
					title: 'JSON case',
					properties: {
						case_id: 'j1',
						expect_json_keys: 'status',
						outputs: { A: '{"status":"ok"}', B: 'broken' },
					},
				},
			],
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		const lines = report.jsonlContent.split('\n');
		expect(lines).toHaveLength(2);
		const first = JSON.parse(lines[0] ?? '{}') as Record<string, unknown>;
		expect(first.case_id).toBe('j1');
		expect(report.scorecardMarkdown).toContain('# Prompt eval suite scorecard');
	});

	it('handles ties cleanly in A/B comparison', () => {
		const report = buildPromptEvalReport({
			notes: [
				{
					path: 'PromptEvals/t.md',
					title: 'Tie',
					properties: { case_id: 't1', expect_contains: 'ok', outputs: { A: 'ok', B: 'ok' } },
				},
			],
		});
		expect(report.comparison?.winner).toBe('tie');
		expect(report.comparison?.scoreDeltaPercent).toBe(0);
	});

	it('handles empty notes array cleanly', () => {
		const report = buildPromptEvalReport({ notes: [], referenceDateIso: '2026-12-02' });
		expect(report.variantCount).toBe(0);
		expect(report.caseCount).toBe(0);
		expect(report.comparison).toBeNull();
		expect(report.markdownReport).toContain('| Variants | 0 |');
	});

	it('skips notes without any assertions defined', () => {
		const report = buildPromptEvalReport({
			notes: [{ path: 'PromptEvals/blank.md', title: 'Blank', properties: { output: 'hello' } }],
		});
		expect(report.caseCount).toBe(0);
	});

	it('tracks average latency per variant', () => {
		const report = buildPromptEvalReport({
			notes: [
				{ path: 'PromptEvals/1.md', title: '1', properties: { case_id: '1', variant: 'A', output: 'ok', expect_exact: 'ok', latency_ms: 200 } },
				{ path: 'PromptEvals/2.md', title: '2', properties: { case_id: '2', variant: 'A', output: 'ok', expect_exact: 'ok', latency_ms: 400 } },
			],
		});
		expect(report.variants[0]?.avgLatencyMs).toBe(300);
	});

	it('unwraps fenced JSON blocks, supports array expect_json_keys, honors 0% pass threshold, and normalizes Windows folders', () => {
		const fenced = '```json\n{"status": "ok", "score": 9}\n```';
		expect(evaluateAssertion(fenced, { type: 'json_keys', value: ['status', 'score'] }).passed).toBe(true);

		const report = buildPromptEvalReport({
			notes: [
				{
					path: 'Team\\Evals\\c1.md',
					title: 'Fenced JSON',
					properties: {
						case_id: 'f1',
						variant: 'v1 | beta',
						output: fenced,
						expect_json_keys: ['status', 'score'],
					},
				},
			],
			scopeFolder: 'Team\\\\Evals',
			passThresholdPercent: 0,
			isPro: true,
		});
		expect(report.caseCount).toBe(1);
		expect(report.passThresholdPercent).toBe(0);
		expect(report.caseResults[0]?.passed).toBe(true);
		expect(report.markdownReport).toContain('| v1 \\| beta |');
		expect(report.scorecardMarkdown).toContain('| 1 | v1 \\| beta |');
	});
});
