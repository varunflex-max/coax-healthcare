export const REMINDER_PAGE_SIZE = 50;

export interface ReminderCursor {
  startsAt: string;
  id: string;
}

/**
 * PostgREST keyset filter for rows strictly after `cursor` under
 * `ORDER BY starts_at ASC, id ASC`.
 */
export function buildReminderCursorFilter(cursor: ReminderCursor): string {
  const cursorIso = new Date(cursor.startsAt).toISOString();
  return `starts_at.gt.${cursorIso},and(starts_at.eq.${cursorIso},id.gt.${cursor.id})`;
}
