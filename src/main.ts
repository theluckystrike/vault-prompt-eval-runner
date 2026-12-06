import { Notice, Plugin, TFile, normalizePath } from 'obsidian';
import type { SponsorsManager } from './license/index';
import { WHAT_PRO_TITLE, createGitHubSponsors } from './license/github-obsidian';
import { setupHello, type HelloController } from './hello/index';
import {
	buildPromptEvalReport,
	parseEvalConfig,
	type PromptEvalNote,
	type PromptEvalReport,
} from './engine';
import { renderPromptEvalReport, VaultPromptEvalModal } from './modal';
import {
	bindPro,
	bindWhatPro,
	isPro,
	JSONL_EXPORT_PRO_LEAD,
	openUpgradePage,
	proNotice,
	resetPro,
	SPONSORS,
	UPGRADE_COMMAND_ID,
	UPGRADE_COMMAND_NAME,
} from './pro';
import {
	DEFAULT_SETTINGS,
	normalizeSettings,
	VaultPromptEvalSettingTab,
	type VaultPromptEvalSettings,
} from './settings';
import { openWhatPro } from './what-pro';
import whatsNew from './whats-new.json';

export default class VaultPromptEvalRunnerPlugin extends Plugin {
	settings: VaultPromptEvalSettings = { ...DEFAULT_SETTINGS };
	pro: SponsorsManager | null = null;
	hello: HelloController | null = null;
	private settingTab: VaultPromptEvalSettingTab | null = null;
	private activeModal: VaultPromptEvalModal | null = null;

	async onload(): Promise<void> {
		this.hello = setupHello(this, whatsNew);
		await this.loadSettings();

		const pro = createGitHubSponsors(this.app, this.manifest.id, SPONSORS, this);
		pro.init();
		this.pro = pro;
		bindPro(pro);
		bindWhatPro(() => this.openWhatPro());
		this.register(
			pro.onChange(() => {
				this.settingTab?.update();
			}),
		);

		this.settingTab = new VaultPromptEvalSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		this.addRibbonIcon('flask-conical', 'Open prompt eval runner', () => {
			this.openEvalModal();
		});

		this.addCommand({
			id: 'open-prompt-eval-runner',
			name: 'Open prompt eval runner',
			callback: () => this.openEvalModal(),
		});

		this.addCommand({
			id: 'create-prompt-eval-case',
			name: 'Create prompt eval case note',
			callback: () => {
				void this.createEvalCaseNote();
			},
		});

		this.addCommand({
			id: 'copy-eval-scorecard',
			name: 'Copy eval Markdown scorecard',
			callback: () => {
				void this.copyCurrentScorecard();
			},
		});

		this.addCommand({
			id: 'export-pro-batch-jsonl',
			name: 'Export Pro batch JSONL',
			callback: () => {
				void this.exportBatchJsonl();
			},
		});

		this.addCommand({
			id: UPGRADE_COMMAND_ID,
			name: UPGRADE_COMMAND_NAME,
			callback: () => {
				openUpgradePage('command');
			},
		});

		this.addCommand({
			id: 'what-pro-adds',
			name: WHAT_PRO_TITLE,
			callback: () => {
				this.openWhatPro();
			},
		});

		this.registerMarkdownCodeBlockProcessor('vault-prompt-eval-runner', (source, el) => {
			const cfg = parseEvalConfig(source);
			const report = buildPromptEvalReport({
				notes: this.collectEvalNotes(),
				suiteName: cfg.suiteName,
				scopeFolder: cfg.scopeFolder || this.settings.evalsFolder,
				scopeTag: cfg.scopeTag || this.settings.scopeTag,
				baselineVariant: cfg.baselineVariant || this.settings.baselineVariant,
				candidateVariant: cfg.candidateVariant || this.settings.candidateVariant,
				passThresholdPercent: cfg.passThresholdPercent,
				referenceDateIso: new Date().toISOString().slice(0, 10),
				isPro: isPro(),
			});
			renderPromptEvalReport(el, report);
		});
	}

	onunload(): void {
		this.activeModal?.close();
		this.activeModal = null;
		resetPro();
		this.pro = null;
		this.hello = null;
		this.settingTab = null;
	}

	async loadSettings(): Promise<void> {
		const raw = (await this.loadData()) as Partial<VaultPromptEvalSettings> | null;
		this.settings = normalizeSettings(raw);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	openWhatPro(): void {
		openWhatPro(this.app, this.pro, this.manifest.id, this.manifest.name);
	}

	openEvalModal(): void {
		this.activeModal?.close();
		const modal = new VaultPromptEvalModal(this.app, {
			getReport: () => this.buildCurrentReport(),
			onCreateCase: () => this.createEvalCaseNote(),
			onCopyScorecard: () => this.copyCurrentScorecard(),
			onExportJsonl: () => this.exportBatchJsonl(),
		});
		this.activeModal = modal;
		modal.open();
	}

	collectEvalNotes(): PromptEvalNote[] {
		const files = this.app.vault?.getMarkdownFiles?.() ?? [];
		return files.map((file: TFile) => {
			const cache = this.app.metadataCache?.getFileCache?.(file);
			const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
			const tags: string[] = [];
			if (Array.isArray(cache?.tags)) {
				for (const t of cache.tags) {
					if (typeof t?.tag === 'string') tags.push(t.tag);
				}
			}
			if (Array.isArray(fm.tags)) {
				for (const t of fm.tags) if (typeof t === 'string') tags.push(t);
			}
			return {
				path: file.path,
				title: file.basename,
				folder: file.parent?.path ?? '',
				tags,
				properties: fm,
			};
		});
	}

	buildCurrentReport(): PromptEvalReport {
		return buildPromptEvalReport({
			notes: this.collectEvalNotes(),
			scopeFolder: this.settings.evalsFolder,
			scopeTag: this.settings.scopeTag,
			baselineVariant: this.settings.baselineVariant,
			candidateVariant: this.settings.candidateVariant,
			passThresholdPercent: this.settings.passThresholdPercent,
			referenceDateIso: new Date().toISOString().slice(0, 10),
			isPro: isPro(),
		});
	}

	async createEvalCaseNote(): Promise<void> {
		const folder = normalizePath(this.settings.evalsFolder);
		if (!(await this.app.vault.adapter.exists(folder))) {
			await this.app.vault.createFolder(folder);
		}
		const stamp = Date.now().toString().slice(-4);
		const filePath = normalizePath(`${folder}/eval-case-${stamp}.md`);
		const content = [
			'---',
			`case_id: case-${stamp}`,
			'expect_contains: summary',
			'max_words: 40',
			'outputs:',
			'  A: "Brief draft output without target keyword."',
			'  B: "Concise summary verified with deterministic assertions."',
			'---',
			'',
			'# Prompt eval case',
			'',
			'Record prompt inputs and expected behavior here.',
			'',
		].join('\n');
		await this.app.vault.create(filePath, content);
		new Notice(`Created prompt eval case in ${filePath}`);
	}

	async copyCurrentScorecard(): Promise<void> {
		const report = this.buildCurrentReport();
		if (!navigator?.clipboard?.writeText) {
			new Notice('Clipboard is unavailable in this environment.');
			return;
		}
		try {
			await navigator.clipboard.writeText(report.markdownReport);
			new Notice('Copied prompt eval scorecard to clipboard.');
		} catch {
			new Notice('Could not copy prompt eval scorecard to clipboard.');
		}
	}

	async exportBatchJsonl(): Promise<void> {
		if (!isPro()) {
			proNotice(JSONL_EXPORT_PRO_LEAD);
			return;
		}
		const report = this.buildCurrentReport();
		if (!report.jsonlContent) {
			new Notice('No evaluated prompt cases available to export.');
			return;
		}
		const folder = normalizePath(this.settings.exportFolder);
		if (!(await this.app.vault.adapter.exists(folder))) {
			await this.app.vault.createFolder(folder);
		}
		const iso = report.referenceDateIso;
		await this.app.vault.adapter.write(normalizePath(`${folder}/evals-${iso}.jsonl`), report.jsonlContent);
		await this.app.vault.adapter.write(normalizePath(`${folder}/scorecard-${iso}.md`), report.scorecardMarkdown);
		new Notice(`Exported Pro JSONL dataset and scorecard to ${folder}.`);
	}
}

export const NOTEMODS_TIER2_META = { cutoff: '2026-12-04T00:00:00Z', oneTimeTier: 690565, monthlyTier: 690564, oneTimeUsd: 29, monthlyUsd: 9 };
