/**
 * Where the dashboard lives. One setting replaces the old boolean note
 * toggle, so the note and the workspace tab are a deliberate choice instead
 * of two surfaces that are always available.
 */
export type DashboardMode = 'off' | 'note' | 'tab' | 'both';

export const DEFAULT_DASHBOARD_MODE: DashboardMode = 'off';

export const DASHBOARD_MODE_OPTIONS: Array<{ value: DashboardMode; label: string }> = [
	{ value: 'off', label: 'Off' },
	{ value: 'note', label: 'Note' },
	{ value: 'tab', label: 'Tab' },
	{ value: 'both', label: 'Both' },
];

/** Any stored or hand-edited value that is not a known mode becomes Off. */
export function normalizeDashboardMode(value: unknown): DashboardMode {
	return value === 'note' || value === 'tab' || value === 'both' ? value : 'off';
}

export function dashboardIncludesNote(mode: DashboardMode): boolean {
	return mode === 'note' || mode === 'both';
}

export function dashboardIncludesTab(mode: DashboardMode): boolean {
	return mode === 'tab' || mode === 'both';
}

/** One line for the Dashboard page door in the Notes group. */
export function dashboardModeSummary(mode: DashboardMode): string {
	if (mode === 'note') return 'Note. Dashboard.md refreshes after every sync.';
	if (mode === 'tab') return 'Tab. Open it from the ribbon or the Open dashboard command.';
	if (mode === 'both') return 'Note and tab. Dashboard.md refreshes after every sync; the tab opens from the ribbon.';
	return 'Off. Choose a note, a tab, or both.';
}
