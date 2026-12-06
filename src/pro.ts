import type { SponsorsConfig, SponsorsManager } from './license/index';
import { proValueCardUrl, showProNoticeWithWhatPro } from './license/github-obsidian';
import type { Notice } from 'obsidian';

export const PLUGIN_ID = 'vault-prompt-eval-runner';
export const PRO_LABEL = 'Pro';
export const UPGRADE_COMMAND_ID = 'upgrade-to-pro';
export const UPGRADE_COMMAND_NAME = `Upgrade to ${PRO_LABEL}`;

export const ONE_TIME_SPONSOR_URL =
	'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565&frequency=one-time';
export const MONTHLY_SPONSOR_URL =
	'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564&frequency=recurring';

export const SPONSORS: SponsorsConfig = {
	clientId: 'Ov23lic5UPGPZqhBlBGg',
	sponsorLogin: 'theluckystrike',
	minMonthlyUsd: 9,
	oneTimeUsd: 29,
	oneTimeMonths: 0,
	scope: 'read:user',
};

export const PRO_UI = {
	proSummary:
		'Pro raises limits to 20 prompt variants and 2,000 test cases, builds multi-variant leaderboards with regression diffs, and exports batch JSONL datasets plus Markdown scorecards into your vault.',
	priceText: 'Sponsor $29 once (Tier 2, next $49, final $79) or $9/mo (cancel anytime).',
};

export const LARGE_SUITE_PRO_LEAD = `Evaluating more than 2 prompt variants or 25 test cases requires ${PRO_LABEL}.`;
export const LEADERBOARD_PRO_LEAD = `Multi-variant leaderboards and regression matrices require ${PRO_LABEL}.`;
export const JSONL_EXPORT_PRO_LEAD = `Batch JSONL dataset and Markdown scorecard export requires ${PRO_LABEL}.`;

type ProListener = () => void;

let manager: SponsorsManager | null = null;
let unbindManager: (() => void) | null = null;
let whatPro: (() => void) | null = null;
const listeners = new Set<ProListener>();

export function isPro(): boolean {
	return manager?.isPro() ?? false;
}

export function onProChange(cb: ProListener): () => void {
	listeners.add(cb);
	return () => {
		listeners.delete(cb);
	};
}

export function bindPro(pro: SponsorsManager): void {
	unbindManager?.();
	manager = pro;
	unbindManager = pro.onChange(() => {
		for (const cb of [...listeners]) cb();
	});
}

export function bindWhatPro(open: (() => void) | null): void {
	whatPro = open;
}

export function resetPro(): void {
	unbindManager?.();
	unbindManager = null;
	manager = null;
	whatPro = null;
	listeners.clear();
}

export function proNotice(lead: string): Notice | null {
	return showProNoticeWithWhatPro(manager, lead, () => whatPro?.());
}

export function proGoUrl(surface: string): string {
	return proValueCardUrl(PLUGIN_ID, surface);
}

export function openUpgradePage(surface = 'command'): string {
	const url = proGoUrl(surface);
	window.open(url, '_blank', 'noopener,noreferrer');
	return url;
}
