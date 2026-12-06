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
			attr: { role: 'note', 'aria-label': 'Free tier limit notice' },
		});
	}

	const deltaText = report.comparison
		? `${report.comparison.scoreDeltaPercent >= 0 ? '+' : ''}${report.comparison.scoreDeltaPercent}%`
		: 'N/A';
	const winnerText = report.comparison ? report.comparison.winner : 'single';

	const kpis = container.createDiv({
		cls: 'vper-kpi-grid',
		attr: { role: 'region', 'aria-label': 'Prompt evaluation metrics' },
	});
	const cards: Array<[string, string]> = [
		['Pass rate', `${report.overallPassRatePercent}%`],
		['A/B delta', deltaText],
		['Assertions', `${report.passedAssertions}/${report.totalAssertions}`],
		['Winner', winnerText],
	];
	for (const [label, value] of cards) {
		const card = kpis.createDiv({ cls: 'vper-kpi-card', attr: { role: 'group', 'aria-label': `${label} ${value}` } });
		card.createDiv({ cls: 'vper-kpi-label', text: label });
		card.createDiv({ cls: 'vper-kpi-value', text: value });
	}

	if (report.variants.length === 0) {
		container.createDiv({
			cls: 'vper-empty',
			text: 'No prompt eval cases found. Add an eval case note with assertions and variant outputs to run A/B scoring.',
			attr: { role: 'status', 'aria-live': 'polite' },
		});
		return;
	}

	const varSection = container.createDiv({
		cls: 'vper-section',
		attr: { role: 'region', 'aria-label': 'Variant A/B results' },
	});
	varSection.createEl('h4', { text: 'Variant A/B results' });
	const varList = varSection.createDiv({ attr: { role: 'list', 'aria-label': 'Evaluated variants' } });
	for (const v of report.variants) {
		const row = varList.createDiv({ cls: 'vper-variant-row', attr: { role: 'listitem' } });
		const left = row.createDiv();
		left.createSpan({ cls: 'vper-variant-name', text: `Variant ${v.variant}` });
		left.createSpan({
			cls: 'vper-badge',
			text: `${v.averageScorePercent}%`,
			attr: { 'aria-label': `Average score ${v.averageScorePercent} percent` },
		});
		row.createDiv({
			cls: 'vper-variant-meta',
			text: `${v.passedCases}/${v.caseCount} passed · ${v.assertionsPassed}/${v.assertionsTotal} assertions`,
		});
	}

	if (report.leaderboard.length > 0) {
		const lbSection = container.createDiv({
			cls: 'vper-section',
			attr: { role: 'region', 'aria-label': 'Pro multi-variant leaderboard' },
		});
		lbSection.createEl('h4', { text: 'Pro multi-variant leaderboard' });
		const lbList = lbSection.createDiv({ attr: { role: 'list', 'aria-label': 'Ranked variants' } });
		report.leaderboard.forEach((v, idx) => {
			const row = lbList.createDiv({ cls: 'vper-case-row', attr: { role: 'listitem' } });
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
	private statusEl: HTMLElement | null = null;
	private lbBtn: HTMLButtonElement | null = null;
	private showLeaderboard = false;
	private keydownHandler: ((evt: KeyboardEvent) => void) | null = null;

	constructor(app: App, callbacks: EvalModalCallbacks) {
		super(app);
		this.callbacks = callbacks;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('vper-modal');
		contentEl.setAttribute('aria-label', 'Vault prompt eval runner');
		contentEl.createEl('h3', { text: 'Vault prompt eval runner' });

		const actions = contentEl.createDiv({
			cls: 'vper-actions',
			attr: { role: 'toolbar', 'aria-label': 'Prompt evaluation actions' },
		});
		const addBtn = actions.createEl('button', {
			text: 'Add eval case',
			attr: { type: 'button', 'aria-label': 'Create prompt eval case note' },
		});
		addBtn.addEventListener('click', () => {
			void this.runAction(async () => {
				await this.callbacks.onCreateCase();
				this.refresh();
				this.announce('Created prompt eval case and refreshed results.');
			}, 'Could not create prompt eval case.');
		});

		const copyBtn = actions.createEl('button', {
			text: 'Copy scorecard',
			attr: { type: 'button', 'aria-label': 'Copy eval Markdown scorecard (shortcut C)' },
		});
		copyBtn.addEventListener('click', () => {
			void this.runAction(async () => {
				await this.callbacks.onCopyScorecard();
				this.announce('Copied prompt eval scorecard.');
			}, 'Could not copy prompt eval scorecard.');
		});

		const lbBtn = actions.createEl('button', {
			text: 'Leaderboard (Pro)',
			attr: {
				type: 'button',
				'aria-pressed': 'false',
				'aria-label': 'Toggle multi-variant leaderboard (shortcut L)',
			},
		});
		this.lbBtn = lbBtn;
		lbBtn.addEventListener('click', () => {
			this.toggleLeaderboard();
		});

		const expBtn = actions.createEl('button', {
			text: 'Export JSONL (Pro)',
			attr: { type: 'button', 'aria-label': 'Export Pro batch JSONL dataset and scorecard' },
		});
		expBtn.addEventListener('click', () => {
			void this.runAction(async () => {
				await this.callbacks.onExportJsonl();
				this.announce('Completed JSONL export.');
			}, 'Could not export JSONL dataset.');
		});

		this.statusEl = contentEl.createDiv({
			cls: 'vper-live-status',
			attr: { role: 'status', 'aria-live': 'polite' },
		});

		this.bodyEl = contentEl.createDiv();
		this.refresh();

		this.keydownHandler = (evt: KeyboardEvent) => {
			const target = evt.target as HTMLElement | null;
			if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
				return;
			}
			if (evt.metaKey || evt.ctrlKey || evt.altKey) return;
			const key = evt.key.toLowerCase();
			if (key === 'r') {
				evt.preventDefault();
				this.refresh();
				this.announce('Refreshed prompt evaluation results.');
			} else if (key === 'c') {
				evt.preventDefault();
				void this.runAction(async () => {
					await this.callbacks.onCopyScorecard();
					this.announce('Copied prompt eval scorecard.');
				}, 'Could not copy prompt eval scorecard.');
			} else if (key === 'l') {
				evt.preventDefault();
				this.toggleLeaderboard();
			}
		};
		contentEl.addEventListener('keydown', this.keydownHandler);
	}

	private toggleLeaderboard(): void {
		this.showLeaderboard = !this.showLeaderboard;
		this.lbBtn?.setAttribute('aria-pressed', String(this.showLeaderboard));
		if (this.showLeaderboard && !isPro()) {
			proNotice(LEADERBOARD_PRO_LEAD);
		}
		this.refresh();
		this.announce(this.showLeaderboard ? 'Leaderboard view enabled.' : 'Leaderboard view collapsed.');
	}

	private async runAction(task: () => Promise<void>, fallbackError: string): Promise<void> {
		try {
			await task();
		} catch {
			this.announce(fallbackError);
		}
	}

	private announce(message: string): void {
		if (this.statusEl) {
			this.statusEl.setText(message);
		}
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
		if (this.keydownHandler) {
			this.contentEl.removeEventListener('keydown', this.keydownHandler);
			this.keydownHandler = null;
		}
		this.contentEl.empty();
		this.bodyEl = null;
		this.statusEl = null;
		this.lbBtn = null;
	}
}
