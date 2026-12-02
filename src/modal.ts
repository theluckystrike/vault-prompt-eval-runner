import { Modal, type App } from 'obsidian';
import type { PromptEvalReport } from './engine';
import {
	isPro,
	LARGE_SUITE_PRO_LEAD,
	LEADERBOARD_PRO_LEAD,
	proNotice,
} from './pro';

export function renderPromptEvalReport(container: HTMLElement, report: PromptEvalReport): void {
	container.empty();

	if (report.proNoticeNeeded) {
		container.createDiv({
			cls: 'vper-banner',
			text: 'Showing free tier cap (2 variants / 25 cases). NoteMods Pro unlocks up to 20 variants and 2,000 cases.',
		});
	}

	const deltaText = report.comparison
		? `${report.comparison.scoreDeltaPercent >= 0 ? '+' : ''}${report.comparison.scoreDeltaPercent}%`
		: 'N/A';
	const winnerText = report.comparison ? report.comparison.winner : 'single';

	const kpis = container.createDiv({ cls: 'vper-kpi-grid' });
	const cards: Array<[string, string]> = [
		['Pass rate', `${report.overallPassRatePercent}%`],
		['A/B delta', deltaText],
		['Assertions', `${report.passedAssertions}/${report.totalAssertions}`],
		['Winner', winnerText],
	];
	for (const [label, value] of cards) {
		const card = kpis.createDiv({ cls: 'vper-kpi-card' });
		card.createDiv({ cls: 'vper-kpi-label', text: label });
		card.createDiv({ cls: 'vper-kpi-value', text: value });
	}

	if (report.variants.length === 0) {
		container.createDiv({
			cls: 'vper-empty',
			text: 'No prompt eval cases found. Add an eval case note with assertions and variant outputs to run A/B scoring.',
		});
		return;
	}

	const varSection = container.createDiv({ cls: 'vper-section' });
	varSection.createEl('h4', { text: 'Variant A/B results' });
	for (const v of report.variants) {
		const row = varSection.createDiv({ cls: 'vper-variant-row' });
		const left = row.createDiv();
		left.createSpan({ cls: 'vper-variant-name', text: `Variant ${v.variant}` });
		left.createSpan({ cls: 'vper-badge', text: `${v.averageScorePercent}%` });
		row.createDiv({
			cls: 'vper-variant-meta',
			text: `${v.passedCases}/${v.caseCount} passed · ${v.assertionsPassed}/${v.assertionsTotal} assertions`,
		});
	}

	if (report.leaderboard.length > 0) {
		const lbSection = container.createDiv({ cls: 'vper-section' });
		lbSection.createEl('h4', { text: 'Pro multi-variant leaderboard' });
		report.leaderboard.forEach((v, idx) => {
			const row = lbSection.createDiv({ cls: 'vper-case-row' });
			row.createDiv({ cls: 'vper-case-title', text: `#${idx + 1} ${v.variant}` });
			row.createDiv({
				cls: 'vper-case-meta',
				text: `Avg ${v.averageScorePercent}% · Pass ${v.passRatePercent}%`,
			});
		});
	}
}

export interface EvalModalCallbacks {
	getReport: () => PromptEvalReport;
	onCreateCase: () => Promise<void>;
	onCopyScorecard: () => Promise<void>;
	onExportJsonl: () => Promise<void>;
}

export class VaultPromptEvalModal extends Modal {
	private callbacks: EvalModalCallbacks;
	private bodyEl: HTMLElement | null = null;
	private showLeaderboard = false;

	constructor(app: App, callbacks: EvalModalCallbacks) {
		super(app);
		this.callbacks = callbacks;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('vper-modal');
		contentEl.createEl('h3', { text: 'Vault prompt eval runner' });

		const actions = contentEl.createDiv({ cls: 'vper-actions' });
		const addBtn = actions.createEl('button', { text: 'Add eval case' });
		addBtn.addEventListener('click', () => {
			void this.callbacks.onCreateCase().then(() => this.refresh());
		});

		const copyBtn = actions.createEl('button', { text: 'Copy scorecard' });
		copyBtn.addEventListener('click', () => {
			void this.callbacks.onCopyScorecard();
		});

		const lbBtn = actions.createEl('button', { text: 'Leaderboard (Pro)' });
		lbBtn.addEventListener('click', () => {
			this.showLeaderboard = !this.showLeaderboard;
			if (this.showLeaderboard && !isPro()) {
				proNotice(LEADERBOARD_PRO_LEAD);
			}
			this.refresh();
		});

		const expBtn = actions.createEl('button', { text: 'Export JSONL (Pro)' });
		expBtn.addEventListener('click', () => {
			void this.callbacks.onExportJsonl();
		});

		this.bodyEl = contentEl.createDiv();
		this.refresh();
	}

	private refresh(): void {
		if (!this.bodyEl) return;
		const report = this.callbacks.getReport();
		if (report.proNoticeNeeded && !isPro()) {
			proNotice(LARGE_SUITE_PRO_LEAD);
		}
		renderPromptEvalReport(this.bodyEl, report);
	}

	onClose(): void {
		this.contentEl.empty();
		this.bodyEl = null;
	}
}
