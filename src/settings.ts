import { PluginSettingTab, type App, type Setting, type SettingDefinitionItem } from 'obsidian';
import { helloSettingItems } from './hello/settings';
import {
	proNoticeKind,
	renderProValueCard,
	sponsorsSettingItemsWithWhatPro,
} from './license/github-obsidian';
import type VaultPromptEvalRunnerPlugin from './main';
import { PLUGIN_ID, PRO_UI } from './pro';

export interface VaultPromptEvalSettings {
	evalsFolder: string;
	baselineVariant: string;
	candidateVariant: string;
	passThresholdPercent: number;
	scopeTag: string;
	exportFolder: string;
}

export const DEFAULT_SETTINGS: VaultPromptEvalSettings = {
	evalsFolder: 'PromptEvals',
	baselineVariant: 'A',
	candidateVariant: 'B',
	passThresholdPercent: 80,
	scopeTag: '',
	exportFolder: 'PromptEval-Exports',
};

export function normalizeSettings(
	raw: Partial<VaultPromptEvalSettings> | null | undefined,
): VaultPromptEvalSettings {
	const clampNum = (val: unknown, min: number, max: number, fallback: number): number => {
		const n = Number(val);
		return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
	};
	const pickStr = (val: unknown, fallback: string): string =>
		typeof val === 'string' && val.trim() ? val.trim() : fallback;

	return {
		evalsFolder: pickStr(raw?.evalsFolder, DEFAULT_SETTINGS.evalsFolder),
		baselineVariant: pickStr(raw?.baselineVariant, DEFAULT_SETTINGS.baselineVariant),
		candidateVariant: pickStr(raw?.candidateVariant, DEFAULT_SETTINGS.candidateVariant),
		passThresholdPercent: clampNum(raw?.passThresholdPercent, 0, 100, DEFAULT_SETTINGS.passThresholdPercent),
		scopeTag: typeof raw?.scopeTag === 'string' ? raw.scopeTag.trim().replace(/^#/, '') : '',
		exportFolder: pickStr(raw?.exportFolder, DEFAULT_SETTINGS.exportFolder),
	};
}

const NUMERIC_KEYS = new Set(['passThresholdPercent']);

export class VaultPromptEvalSettingTab extends PluginSettingTab {
	private plugin: VaultPromptEvalRunnerPlugin;

	constructor(app: App, plugin: VaultPromptEvalRunnerPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			...(this.plugin.hello ? helloSettingItems(this.plugin.hello) : []),
			{
				name: 'Prompt evaluation defaults',
				items: [
					{
						name: 'Eval cases folder',
						desc: 'Vault folder scanned for prompt eval case notes.',
						control: { type: 'text', key: 'evalsFolder', placeholder: 'PromptEvals' },
					},
					{
						name: 'Baseline variant label',
						desc: 'Control variant key used in A/B comparisons (such as A).',
						control: { type: 'text', key: 'baselineVariant', placeholder: 'A' },
					},
					{
						name: 'Candidate variant label',
						desc: 'Challenger variant key compared against baseline (such as B).',
						control: { type: 'text', key: 'candidateVariant', placeholder: 'B' },
					},
					{
						name: 'Pass threshold (percent)',
						desc: 'Minimum weighted assertion score required for a case to pass (0 to 100).',
						control: { type: 'text', key: 'passThresholdPercent', placeholder: '80' },
					},
					{
						name: 'Scope tag filter',
						desc: 'Optional tag required on scanned eval case notes.',
						control: { type: 'text', key: 'scopeTag', placeholder: 'eval' },
					},
					{
						name: 'Export folder',
						desc: 'Vault folder where Pro writes batch JSONL and Markdown scorecards.',
						control: { type: 'text', key: 'exportFolder', placeholder: 'PromptEval-Exports' },
					},
				],
			},
			{
				name: 'Pro catalog value',
				visible: () => !this.plugin.pro || proNoticeKind(this.plugin.pro) === 'pitch',
				render: (setting: Setting) => {
					setting.settingEl.empty();
					renderProValueCard(setting.settingEl, {
						pluginId: PLUGIN_ID,
						surface: 'settings',
						detail: PRO_UI.proSummary,
					});
				},
			},
			...(this.plugin.pro
				? sponsorsSettingItemsWithWhatPro(this.plugin.pro, PRO_UI, () => this.plugin.openWhatPro())
				: []),
		];
	}

	getControlValue(key: string): unknown {
		const val = (this.plugin.settings as unknown as Record<string, unknown>)[key];
		if (NUMERIC_KEYS.has(key)) {
			return typeof val === 'number' ? String(val) : '';
		}
		return val;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const next: Record<string, unknown> = { ...this.plugin.settings, [key]: value };
		this.plugin.settings = normalizeSettings(next);
		await this.plugin.saveSettings();
	}
}
