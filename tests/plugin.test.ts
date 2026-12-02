import { describe, expect, it, vi } from 'vitest';
import { App, type PluginManifest } from 'obsidian';
import VaultPromptEvalRunnerPlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { ONE_TIME_SPONSOR_URL, MONTHLY_SPONSOR_URL, PRO_UI } from '../src/pro';
import { renderPromptEvalReport } from '../src/modal';
import { buildPromptEvalReport } from '../src/engine';

const MANIFEST: PluginManifest = {
	id: 'vault-prompt-eval-runner',
	name: 'Vault Prompt Eval Runner',
	version: '1.0.0',
	minAppVersion: '1.13.4',
	description: 'Local prompt A/B test and assertion runner',
	author: 'Michael Lip',
	isDesktopOnly: false,
};

describe('vault-prompt-eval-runner plugin lifecycle and UI', () => {
	it('normalizes settings within safe bounds', () => {
		const norm = normalizeSettings({
			passThresholdPercent: 150,
			baselineVariant: ' v1 ',
			candidateVariant: ' v2 ',
			scopeTag: '#evals',
		});
		expect(norm.passThresholdPercent).toBe(100);
		expect(norm.baselineVariant).toBe('v1');
		expect(norm.candidateVariant).toBe('v2');
		expect(norm.scopeTag).toBe('evals');
		expect(norm.exportFolder).toBe(DEFAULT_SETTINGS.exportFolder);
	});

	it('exposes native GitHub Sponsors tier URLs and Tier 2 pricing copy', () => {
		expect(ONE_TIME_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565',
		);
		expect(MONTHLY_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564',
		);
		expect(PRO_UI.priceText).toContain('$29 once (Tier 2, next $49, final $79) or $9 a month');
	});

	it('loads and unloads cleanly with commands and code block processor registered', async () => {
		const app = new App();
		const plugin = new VaultPromptEvalRunnerPlugin(app, MANIFEST);
		const cmdSpy = vi.spyOn(plugin, 'addCommand');
		const cbSpy = vi.spyOn(plugin, 'registerMarkdownCodeBlockProcessor');
		await plugin.onload();
		expect(cmdSpy).toHaveBeenCalled();
		expect(cbSpy).toHaveBeenCalledWith('vault-prompt-eval-runner', expect.any(Function));
		plugin.onunload();
		expect(plugin.pro).toBeNull();
	});

	it('renders KPI cards, variant rows, and Pro leaderboard into the DOM', () => {
		const report = buildPromptEvalReport({
			notes: [
				{
					path: 'PromptEvals/c1.md',
					title: 'Case 1',
					properties: { case_id: 'c1', expect_contains: 'ok', outputs: { A: 'bad', B: 'ok' } },
				},
			],
			isPro: true,
		});
		const host = document.createElement('div');
		renderPromptEvalReport(host, report);
		expect(host.querySelectorAll('.vper-kpi-card').length).toBe(4);
		expect(host.querySelectorAll('.vper-variant-row').length).toBe(2);
		expect(host.querySelectorAll('.vper-case-row').length).toBe(2);
	});

	it('renders empty state notice when no eval cases exist', () => {
		const report = buildPromptEvalReport({ notes: [] });
		const host = document.createElement('div');
		renderPromptEvalReport(host, report);
		expect(host.querySelector('.vper-empty')).not.toBeNull();
	});

	it('renders free tier cap banner when proNoticeNeeded is true', () => {
		const report = buildPromptEvalReport({
			notes: [
				{
					path: 'PromptEvals/c1.md',
					title: 'Case 1',
					properties: { case_id: 'c1', expect_contains: 'ok', outputs: { A: 'ok', B: 'ok', C: 'ok' } },
				},
			],
			isPro: false,
		});
		const host = document.createElement('div');
		renderPromptEvalReport(host, report);
		expect(host.querySelector('.vper-banner')).not.toBeNull();
	});
});
