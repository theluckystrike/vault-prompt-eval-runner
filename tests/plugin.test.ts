import { describe, expect, it, vi } from 'vitest';
import { App, type PluginManifest } from 'obsidian';
import VaultPromptEvalRunnerPlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { ONE_TIME_SPONSOR_URL, MONTHLY_SPONSOR_URL, PRO_UI } from '../src/pro';
import { TIER2_CUTOFF_MS, PRO_SPONSOR_CHECKOUT_URL_V2, PRO_MONTHLY_CHECKOUT_URL_V2 } from '../src/license/github';
import { PRO_VALUE_HEADLINE, PRO_SPONSOR_CHECKOUT_URL, PRO_MONTHLY_CHECKOUT_URL } from '../src/license/pro-value-card';
import { renderPromptEvalReport, VaultPromptEvalModal } from '../src/modal';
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
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565&frequency=one-time',
		);
		expect(MONTHLY_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564&frequency=recurring',
		);
		expect(PRO_SPONSOR_CHECKOUT_URL_V2).toBe(ONE_TIME_SPONSOR_URL);
		expect(PRO_MONTHLY_CHECKOUT_URL_V2).toBe(MONTHLY_SPONSOR_URL);
		expect(PRO_SPONSOR_CHECKOUT_URL).toBe(ONE_TIME_SPONSOR_URL);
		expect(PRO_MONTHLY_CHECKOUT_URL).toBe(MONTHLY_SPONSOR_URL);
		expect(TIER2_CUTOFF_MS).toBe(Date.parse('2026-12-04T00:00:00Z'));
		expect(PRO_VALUE_HEADLINE).toContain('278+');
		expect(PRO_UI.priceText).toContain('$29 once (Tier 2, next $49, final $79) or $9/mo (cancel anytime)');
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
		expect(host.querySelector('.vper-banner')?.getAttribute('role')).toBe('note');
		expect(host.querySelector('[role="region"][aria-label="Prompt evaluation metrics"]')).not.toBeNull();
		expect(host.querySelectorAll('[role="listitem"]').length).toBeGreaterThan(0);
	});

	it('wires live status announcements, aria-pressed state, and keyboard shortcuts in modal', async () => {
		const app = new App();
		const report = buildPromptEvalReport({ notes: [] });
		const onCopy = vi.fn().mockResolvedValue(undefined);
		const modal = new VaultPromptEvalModal(app, {
			getReport: () => report,
			onCreateCase: vi.fn().mockResolvedValue(undefined),
			onCopyScorecard: onCopy,
			onExportJsonl: vi.fn().mockResolvedValue(undefined),
		});
		modal.onOpen();
		expect(modal.contentEl.querySelector('[role="status"][aria-live="polite"]')).not.toBeNull();
		const lbBtn = modal.contentEl.querySelector('button[aria-pressed]') as HTMLButtonElement | null;
		expect(lbBtn?.getAttribute('aria-pressed')).toBe('false');
		modal.contentEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', bubbles: true }));
		expect(lbBtn?.getAttribute('aria-pressed')).toBe('true');
		modal.contentEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true }));
		await Promise.resolve();
		expect(onCopy).toHaveBeenCalledTimes(1);
		modal.onClose();
		expect(modal.contentEl.childElementCount).toBe(0);
	});

	it('guards null metadata cache in collectEvalNotes', () => {
		const app = new App();
		const plugin = new VaultPromptEvalRunnerPlugin(app, MANIFEST);
		vi.spyOn(app.vault, 'getMarkdownFiles').mockReturnValue([
			{ path: 'PromptEvals/empty.md', basename: 'empty', parent: null } as unknown as never,
		]);
		vi.spyOn(app.metadataCache, 'getFileCache').mockReturnValue(null);
		const notes = plugin.collectEvalNotes();
		expect(notes).toHaveLength(1);
		expect(notes[0]?.folder).toBe('');
		expect(notes[0]?.tags).toEqual([]);
	});
});
