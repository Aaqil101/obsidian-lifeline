/**
 * One change signal for every rendered Lifeline view. Native dashboard blocks
 * and (later) note-view blocks subscribe to this instead of relying on
 * Dataview's refresh event, which a dataviewjs block ignores entirely.
 *
 * The event carries no payload: a block re-reads the current state, settings,
 * and note text when it fires. Emitters are expected to debounce, so a sync
 * that writes several notes still results in one repaint.
 */
export const VIEWS_CHANGED = 'lifeline:views-changed';
