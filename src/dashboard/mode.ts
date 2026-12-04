/**
 * Where the dashboard lives. One setting chooses the note, the workspace tab,
 * or neither, so the two surfaces are a deliberate choice instead of both
 * being always available.
 */
export type DashboardMode = 'off' | 'note' | 'tab';

export const DEFAULT_DASHBOARD_MODE: DashboardMode = 'off';

export const DASHBOARD_MODE_OPTIONS: Array<{ value: DashboardMode; label: string }> = [
	{ value: 'off', label: 'Off' },
	{ value: 'note', label: 'Note' },
	{ value: 'tab', label: 'Tab' },
];

/**
 * Any stored or hand-edited value that is not a known mode becomes Off. The
 * retired Both choice kept the note and the tab; it maps to Note so an
 * existing install keeps its Dashboard.md content instead of turning it into a
 * pointer note.
 */
export function normalizeDashboardMode(value: unknown): DashboardMode {
	if (value === 'note' || value === 'tab') return value;
	if (value === 'both') return 'note';
	return 'off';
}

export function dashboardIncludesNote(mode: DashboardMode): boolean {
	return mode === 'note';
}

export function dashboardIncludesTab(mode: DashboardMode): boolean {
	return mode === 'tab';
}

/** One line for the Dashboard page door in the Notes group. */
export function dashboardModeSummary(mode: DashboardMode): string {
	if (mode === 'note') return 'Note. Dashboard.md refreshes after every sync.';
	if (mode === 'tab') return 'Tab. Open it from the ribbon or the Open dashboard command.';
	return 'Off. Choose a note or a tab.';
}
