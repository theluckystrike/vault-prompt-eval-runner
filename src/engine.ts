export type AssertionType =
	| 'contains'
	| 'not_contains'
	| 'regex'
	| 'max_words'
	| 'min_words'
	| 'json_keys'
	| 'exact';

export interface PromptAssertion {
	type: AssertionType;
	value: string | number | string[];
	weight?: number;
	caseSensitive?: boolean;
}

export interface AssertionOutcome {
	type: AssertionType;
	passed: boolean;
	weight: number;
	message: string;
}

export interface PromptEvalNote {
	path: string;
	title: string;
	folder?: string;
	tags?: string[];
	properties?: Record<string, unknown>;
}

export interface EvalSuiteConfig {
	suiteName: string;
	scopeFolder: string;
	scopeTag: string;
	baselineVariant: string;
	candidateVariant: string;
	passThresholdPercent: number;
}

export interface CaseEvalResult {
	caseId: string;
	title: string;
	variant: string;
	passed: boolean;
	scorePercent: number;
	assertionsPassed: number;
	assertionsTotal: number;
	wordCount: number;
	latencyMs: number;
	failures: string[];
}

export interface VariantSummary {
	variant: string;
	caseCount: number;
	passedCases: number;
	passRatePercent: number;
	averageScorePercent: number;
	assertionsPassed: number;
	assertionsTotal: number;
	avgLatencyMs: number;
}

export interface AbComparison {
	baselineVariant: string;
	candidateVariant: string;
	baselineScorePercent: number;
	candidateScorePercent: number;
	scoreDeltaPercent: number;
	passRateDeltaPercent: number;
	winner: 'candidate' | 'baseline' | 'tie';
	improvements: string[];
	regressions: string[];
}

export interface PromptEvalInput {
	notes: PromptEvalNote[];
	suiteName?: string;
	scopeFolder?: string;
	scopeTag?: string;
	baselineVariant?: string;
	candidateVariant?: string;
	passThresholdPercent?: number;
	referenceDateIso?: string;
	isPro?: boolean;
}

export interface PromptEvalReport {
	suiteName: string;
	referenceDateIso: string;
	passThresholdPercent: number;
	variantCount: number;
	caseCount: number;
	totalAssertions: number;
	passedAssertions: number;
	overallPassRatePercent: number;
	variants: VariantSummary[];
	comparison: AbComparison | null;
	caseResults: CaseEvalResult[];
	leaderboard: VariantSummary[];
	truncated: boolean;
	proNoticeNeeded: boolean;
	markdownReport: string;
	jsonlContent: string;
	scorecardMarkdown: string;
}

export const FREE_MAX_VARIANTS = 2;
export const FREE_MAX_CASES = 25;
export const PRO_MAX_VARIANTS = 20;
export const PRO_MAX_CASES = 2000;

function normalizeFolderPath(folder: string): string {
	return folder.trim().replace(/\\/g, '/').replace(/\/{2,}/g, '/').replace(/^\/+|\/+$/g, '');
}

function escapeMarkdownCell(value: string): string {
	return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function unwrapJsonPayload(raw: string): string {
	const cleaned = (raw.startsWith('\uFEFF') ? raw.slice(1) : raw).trim();
	const fenced = cleaned.match(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i);
	return fenced?.[1] ? fenced[1].trim() : cleaned;
}

export function roundPercent(value: number): number {
	if (!Number.isFinite(value)) return 0;
	return Math.round((value + Number.EPSILON) * 10) / 10;
}

export function countWords(text: string): number {
	const trimmed = text.trim();
	if (!trimmed) return 0;
	return trimmed.split(/\s+/).filter(Boolean).length;
}

export function evaluateAssertion(output: string, assertion: PromptAssertion): AssertionOutcome {
	const weight = typeof assertion.weight === 'number' && assertion.weight > 0 ? assertion.weight : 1;
	const text = output ?? '';
	const cs = Boolean(assertion.caseSensitive);

	if (assertion.type === 'contains') {
		const needle = String(assertion.value ?? '');
		const ok = cs ? text.includes(needle) : text.toLowerCase().includes(needle.toLowerCase());
		return {
			type: 'contains',
			passed: ok,
			weight,
			message: ok ? `Contains "${needle}"` : `Missing expected substring "${needle}"`,
		};
	}

	if (assertion.type === 'not_contains') {
		const needle = String(assertion.value ?? '');
		const found = cs ? text.includes(needle) : text.toLowerCase().includes(needle.toLowerCase());
		const ok = !found;
		return {
			type: 'not_contains',
			passed: ok,
			weight,
			message: ok ? `Excludes "${needle}"` : `Found forbidden substring "${needle}"`,
		};
	}

	if (assertion.type === 'regex') {
		const pattern = String(assertion.value ?? '');
		try {
			const re = new RegExp(pattern, cs ? '' : 'i');
			const ok = re.test(text);
			return {
				type: 'regex',
				passed: ok,
				weight,
				message: ok ? `Matches /${pattern}/` : `Did not match /${pattern}/`,
			};
		} catch {
			return {
				type: 'regex',
				passed: false,
				weight,
				message: `Invalid regex pattern "${pattern}"`,
			};
		}
	}

	if (assertion.type === 'max_words') {
		const limit = Math.max(0, Number(assertion.value) || 0);
		const words = countWords(text);
		const ok = words <= limit;
		return {
			type: 'max_words',
			passed: ok,
			weight,
			message: ok ? `${words} words <= ${limit}` : `${words} words exceeds max ${limit}`,
		};
	}

	if (assertion.type === 'min_words') {
		const limit = Math.max(0, Number(assertion.value) || 0);
		const words = countWords(text);
		const ok = words >= limit;
		return {
			type: 'min_words',
			passed: ok,
			weight,
			message: ok ? `${words} words >= ${limit}` : `${words} words below min ${limit}`,
		};
	}

	if (assertion.type === 'json_keys') {
		const reqKeys = Array.isArray(assertion.value)
			? assertion.value.map((k) => String(k).trim()).filter(Boolean)
			: String(assertion.value ?? '')
					.split(',')
					.map((k) => k.trim())
					.filter(Boolean);
		try {
			const parsed = JSON.parse(unwrapJsonPayload(text)) as unknown;
			if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
				return { type: 'json_keys', passed: false, weight, message: 'Output is not a JSON object' };
			}
			const obj = parsed as Record<string, unknown>;
			const missing = reqKeys.filter((k) => !(k in obj));
			const ok = missing.length === 0;
			return {
				type: 'json_keys',
				passed: ok,
				weight,
				message: ok ? `JSON has required keys (${reqKeys.join(', ')})` : `Missing JSON keys: ${missing.join(', ')}`,
			};
		} catch {
			return { type: 'json_keys', passed: false, weight, message: 'Output is not valid JSON' };
		}
	}

	const expected = String(assertion.value ?? '').trim();
	const actual = text.trim();
	const ok = cs ? actual === expected : actual.toLowerCase() === expected.toLowerCase();
	return {
		type: 'exact',
		passed: ok,
		weight,
		message: ok ? 'Exact match' : `Expected exact "${expected}"`,
	};
}

export function parseEvalConfig(source: string): EvalSuiteConfig {
	const cfg: EvalSuiteConfig = {
		suiteName: 'Prompt eval suite',
		scopeFolder: '',
		scopeTag: '',
		baselineVariant: 'A',
		candidateVariant: 'B',
		passThresholdPercent: 80,
	};
	for (const rawLine of source.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line || line.startsWith('#')) continue;
		const kv = /^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/.exec(line);
		if (!kv) continue;
		const key = kv[1]?.toLowerCase() ?? '';
		const val = (kv[2] ?? '').trim().replace(/^["']|["']$/g, '');
		if (key === 'name' || key === 'suite_name') cfg.suiteName = val || cfg.suiteName;
		else if (key === 'folder' || key === 'scope_folder') cfg.scopeFolder = val;
		else if (key === 'tag' || key === 'scope_tag') cfg.scopeTag = val.replace(/^#/, '');
		else if (key === 'baseline' || key === 'baseline_variant') cfg.baselineVariant = val || 'A';
		else if (key === 'candidate' || key === 'candidate_variant') cfg.candidateVariant = val || 'B';
		else if (key === 'pass_threshold' || key === 'threshold') {
			const n = Number(val);
			if (Number.isFinite(n)) cfg.passThresholdPercent = Math.max(0, Math.min(100, n));
		}
	}
	return cfg;
}

function parseNoteAssertions(props: Record<string, unknown>): PromptAssertion[] {
	const list: PromptAssertion[] = [];
	if (Array.isArray(props.assertions)) {
		for (const raw of props.assertions) {
			if (raw && typeof raw === 'object') {
				const rec = raw as Record<string, unknown>;
				const t = (typeof rec.type === 'string' ? rec.type.trim() : '') as AssertionType;
				if (['contains', 'not_contains', 'regex', 'max_words', 'min_words', 'json_keys', 'exact'].includes(t)) {
					list.push({
						type: t,
						value: (rec.value as string | number | string[]) ?? '',
						weight: typeof rec.weight === 'number' ? rec.weight : 1,
						caseSensitive: Boolean(rec.caseSensitive),
					});
				}
			}
		}
	}
	if (typeof props.expect_contains === 'string' && props.expect_contains.trim()) {
		list.push({ type: 'contains', value: props.expect_contains.trim() });
	}
	if (typeof props.expect_not_contains === 'string' && props.expect_not_contains.trim()) {
		list.push({ type: 'not_contains', value: props.expect_not_contains.trim() });
	}
	if (typeof props.expect_regex === 'string' && props.expect_regex.trim()) {
		list.push({ type: 'regex', value: props.expect_regex.trim() });
	}
	if (props.max_words !== undefined && Number.isFinite(Number(props.max_words))) {
		list.push({ type: 'max_words', value: Number(props.max_words) });
	}
	if (props.min_words !== undefined && Number.isFinite(Number(props.min_words))) {
		list.push({ type: 'min_words', value: Number(props.min_words) });
	}
	if (typeof props.expect_json_keys === 'string' && props.expect_json_keys.trim()) {
		list.push({ type: 'json_keys', value: props.expect_json_keys.trim() });
	} else if (Array.isArray(props.expect_json_keys)) {
		const keys = props.expect_json_keys.map((k) => String(k).trim()).filter(Boolean);
		if (keys.length > 0) {
			list.push({ type: 'json_keys', value: keys });
		}
	}
	if (typeof props.expect_exact === 'string' && props.expect_exact.trim()) {
		list.push({ type: 'exact', value: props.expect_exact.trim() });
	}
	return list;
}

function matchesScope(note: PromptEvalNote, scopeFolder: string, scopeTag: string): boolean {
	if (scopeFolder) {
		const norm = normalizeFolderPath(scopeFolder).toLowerCase();
		const fallbackFolder = normalizeFolderPath(note.path).split('/').slice(0, -1).join('/');
		const nf = normalizeFolderPath(note.folder ?? fallbackFolder).toLowerCase();
		if (nf !== norm && !nf.startsWith(`${norm}/`)) return false;
	}
	if (scopeTag) {
		const target = scopeTag.replace(/^#/, '').toLowerCase();
		const tags = (note.tags ?? []).map((t) => t.replace(/^#/, '').toLowerCase());
		if (!tags.includes(target)) return false;
	}
	return true;
}

export function buildPromptEvalReport(input: PromptEvalInput): PromptEvalReport {
	const suiteName = (input.suiteName ?? 'Prompt eval suite').trim() || 'Prompt eval suite';
	const referenceDateIso = input.referenceDateIso ?? '2026-12-02';
	const scopeFolder = (input.scopeFolder ?? '').trim();
	const scopeTag = (input.scopeTag ?? '').trim();
	const rawThreshold = input.passThresholdPercent !== undefined ? Number(input.passThresholdPercent) : 80;
	const passThresholdPercent = Math.max(0, Math.min(100, Number.isFinite(rawThreshold) ? rawThreshold : 80));
	const isPro = Boolean(input.isPro);

	const maxVariants = isPro ? PRO_MAX_VARIANTS : FREE_MAX_VARIANTS;
	const maxCases = isPro ? PRO_MAX_CASES : FREE_MAX_CASES;

	const rawCases: Array<{
		caseId: string;
		title: string;
		variant: string;
		output: string;
		latencyMs: number;
		assertions: PromptAssertion[];
	}> = [];

	for (const note of input.notes) {
		if (!matchesScope(note, scopeFolder, scopeTag)) continue;
		const props = note.properties ?? {};
		const assertions = parseNoteAssertions(props);
		if (assertions.length === 0) continue;

		const caseId =
			typeof props.case_id === 'string' && props.case_id.trim()
				? props.case_id.trim()
				: note.title;
		const latencyMs = Math.max(0, Number(props.latency_ms ?? 0) || 0);

		// Support either a single variant note or inline outputs map { A: "...", B: "..." }
		if (props.outputs && typeof props.outputs === 'object' && !Array.isArray(props.outputs)) {
			const outputsMap = props.outputs as Record<string, unknown>;
			for (const [variant, outVal] of Object.entries(outputsMap)) {
				if (typeof outVal === 'string') {
					rawCases.push({
						caseId,
						title: note.title,
						variant: variant.trim() || 'A',
						output: outVal,
						latencyMs,
						assertions,
					});
				}
			}
		} else if (typeof props.output === 'string') {
			const variant =
				typeof props.variant === 'string' && props.variant.trim()
					? props.variant.trim()
					: 'A';
			rawCases.push({
				caseId,
				title: note.title,
				variant,
				output: props.output,
				latencyMs,
				assertions,
			});
		}
	}

	rawCases.sort((a, b) => a.variant.localeCompare(b.variant) || a.caseId.localeCompare(b.caseId));

	const distinctVariants = [...new Set(rawCases.map((c) => c.variant))];
	const distinctCaseIds = [...new Set(rawCases.map((c) => c.caseId))];
	const truncated = distinctVariants.length > maxVariants || distinctCaseIds.length > maxCases;

	const allowedVariants = new Set(distinctVariants.slice(0, maxVariants));
	const allowedCaseIds = new Set(distinctCaseIds.slice(0, maxCases));
	const keptCases = rawCases.filter((c) => allowedVariants.has(c.variant) && allowedCaseIds.has(c.caseId));

	const caseResults: CaseEvalResult[] = [];
	const variantBuckets = new Map<string, CaseEvalResult[]>();
	let totalAssertions = 0;
	let passedAssertions = 0;

	for (const c of keptCases) {
		const outcomes = c.assertions.map((a) => evaluateAssertion(c.output, a));
		const totalWeight = outcomes.reduce((s, o) => s + o.weight, 0);
		const earnedWeight = outcomes.reduce((s, o) => s + (o.passed ? o.weight : 0), 0);
		const scorePercent = totalWeight > 0 ? roundPercent((earnedWeight / totalWeight) * 100) : 0;
		const assertionsPassed = outcomes.filter((o) => o.passed).length;
		const failures = outcomes.filter((o) => !o.passed).map((o) => o.message);

		totalAssertions += outcomes.length;
		passedAssertions += assertionsPassed;

		const res: CaseEvalResult = {
			caseId: c.caseId,
			title: c.title,
			variant: c.variant,
			passed: scorePercent >= passThresholdPercent,
			scorePercent,
			assertionsPassed,
			assertionsTotal: outcomes.length,
			wordCount: countWords(c.output),
			latencyMs: c.latencyMs,
			failures,
		};
		caseResults.push(res);
		const bucket = variantBuckets.get(c.variant) ?? [];
		bucket.push(res);
		variantBuckets.set(c.variant, bucket);
	}

	const variants: VariantSummary[] = [];
	for (const [variant, list] of variantBuckets.entries()) {
		const passedCases = list.filter((r) => r.passed).length;
		const avgScore = list.length > 0 ? roundPercent(list.reduce((s, r) => s + r.scorePercent, 0) / list.length) : 0;
		const passRate = list.length > 0 ? roundPercent((passedCases / list.length) * 100) : 0;
		const avgLatency = list.length > 0 ? Math.round(list.reduce((s, r) => s + r.latencyMs, 0) / list.length) : 0;
		variants.push({
			variant,
			caseCount: list.length,
			passedCases,
			passRatePercent: passRate,
			averageScorePercent: avgScore,
			assertionsPassed: list.reduce((s, r) => s + r.assertionsPassed, 0),
			assertionsTotal: list.reduce((s, r) => s + r.assertionsTotal, 0),
			avgLatencyMs: avgLatency,
		});
	}

	const baseName = input.baselineVariant?.trim() || variants[0]?.variant || 'A';
	const candName = input.candidateVariant?.trim() || variants[1]?.variant || 'B';
	const baseSum = variants.find((v) => v.variant === baseName);
	const candSum = variants.find((v) => v.variant === candName);

	let comparison: AbComparison | null = null;
	if (baseSum && candSum && baseSum.variant !== candSum.variant) {
		const baseByCase = new Map(
			caseResults.filter((r) => r.variant === baseSum.variant).map((r) => [r.caseId, r]),
		);
		const candByCase = new Map(
			caseResults.filter((r) => r.variant === candSum.variant).map((r) => [r.caseId, r]),
		);
		const improvements: string[] = [];
		const regressions: string[] = [];
		for (const [cid, bRes] of baseByCase.entries()) {
			const cRes = candByCase.get(cid);
			if (!cRes) continue;
			if (cRes.scorePercent > bRes.scorePercent) improvements.push(cid);
			else if (cRes.scorePercent < bRes.scorePercent) regressions.push(cid);
		}
		const scoreDeltaPercent = roundPercent(candSum.averageScorePercent - baseSum.averageScorePercent);
		const passRateDeltaPercent = roundPercent(candSum.passRatePercent - baseSum.passRatePercent);
		const winner: AbComparison['winner'] =
			scoreDeltaPercent > 0 ? 'candidate' : scoreDeltaPercent < 0 ? 'baseline' : 'tie';
		comparison = {
			baselineVariant: baseSum.variant,
			candidateVariant: candSum.variant,
			baselineScorePercent: baseSum.averageScorePercent,
			candidateScorePercent: candSum.averageScorePercent,
			scoreDeltaPercent,
			passRateDeltaPercent,
			winner,
			improvements: improvements.sort(),
			regressions: regressions.sort(),
		};
	}

	const leaderboard = isPro
		? [...variants].sort(
				(a, b) =>
					b.averageScorePercent - a.averageScorePercent ||
					b.passRatePercent - a.passRatePercent ||
					a.variant.localeCompare(b.variant),
		  )
		: [];

	const overallPassRatePercent =
		caseResults.length > 0
			? roundPercent((caseResults.filter((r) => r.passed).length / caseResults.length) * 100)
			: 0;

	const mdLines: string[] = [
		`# ${suiteName}`,
		'',
		`Evaluated on ${referenceDateIso} (pass threshold: ${passThresholdPercent}%)`,
		'',
		'| Metric | Value |',
		'| --- | --- |',
		`| Variants | ${variants.length} |`,
		`| Cases evaluated | ${caseResults.length} |`,
		`| Overall pass rate | ${overallPassRatePercent}% |`,
		`| Assertions passed | ${passedAssertions}/${totalAssertions} |`,
	];

	if (variants.length > 0) {
		mdLines.push('', '## Variant summary', '', '| Variant | Cases | Passed | Pass rate | Avg score | Assertions |', '| --- | ---: | ---: | ---: | ---: | ---: |');
		for (const v of variants) {
			mdLines.push(`| ${escapeMarkdownCell(v.variant)} | ${v.caseCount} | ${v.passedCases} | ${v.passRatePercent}% | ${v.averageScorePercent}% | ${v.assertionsPassed}/${v.assertionsTotal} |`);
		}
	}

	if (comparison) {
		mdLines.push(
			'',
			'## A/B comparison',
			'',
			`Baseline ${comparison.baselineVariant} (${comparison.baselineScorePercent}%) vs Candidate ${comparison.candidateVariant} (${comparison.candidateScorePercent}%): delta ${comparison.scoreDeltaPercent >= 0 ? '+' : ''}${comparison.scoreDeltaPercent}% (winner: ${comparison.winner})`,
		);
	}

	let jsonlContent = '';
	let scorecardMarkdown = '';
	if (isPro && caseResults.length > 0) {
		jsonlContent = caseResults
			.map((r) =>
				JSON.stringify({
					suite: suiteName,
					date: referenceDateIso,
					case_id: r.caseId,
					variant: r.variant,
					passed: r.passed,
					score_percent: r.scorePercent,
					assertions_passed: r.assertionsPassed,
					assertions_total: r.assertionsTotal,
					word_count: r.wordCount,
					latency_ms: r.latencyMs,
					failures: r.failures,
				}),
			)
			.join('\n');

		const scLines = [`# ${suiteName} scorecard`, '', '| Rank | Variant | Avg score | Pass rate | Cases |', '| ---: | --- | ---: | ---: | ---: |'];
		leaderboard.forEach((v, idx) => {
			scLines.push(`| ${idx + 1} | ${escapeMarkdownCell(v.variant)} | ${v.averageScorePercent}% | ${v.passRatePercent}% | ${v.caseCount} |`);
		});
		scorecardMarkdown = scLines.join('\n');
	}

	return {
		suiteName,
		referenceDateIso,
		passThresholdPercent,
		variantCount: variants.length,
		caseCount: [...new Set(caseResults.map((r) => r.caseId))].length,
		totalAssertions,
		passedAssertions,
		overallPassRatePercent,
		variants,
		comparison,
		caseResults,
		leaderboard,
		truncated,
		proNoticeNeeded: truncated && !isPro,
		markdownReport: mdLines.join('\n'),
		jsonlContent,
		scorecardMarkdown,
	};
}
