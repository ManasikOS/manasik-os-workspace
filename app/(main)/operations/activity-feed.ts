/** Boilerplate the group-creation entry carries; it says nothing a reader can act on. */
const SNAPSHOT_NOTE = /\s*Package configuration copied as an independent snapshot\./;

interface FeedEntry {
  id: string;
  actorName: string;
  message: string;
  groupName: string;
  createdAt: string;
}

/**
 * Entries by the same person saying the same thing become one line naming every group.
 * Input is newest first, so the line keeps the latest date.
 */
export function collapseActivity<T extends FeedEntry>(entries: readonly T[]) {
  const lines = new Map<string, T & { groupNames: string[] }>();
  for (const entry of entries) {
    const message = entry.message.replace(SNAPSHOT_NOTE, "");
    const key = `${entry.actorName}|${message}`;
    const line = lines.get(key);
    if (!line) lines.set(key, { ...entry, message, groupNames: [entry.groupName] });
    else if (!line.groupNames.includes(entry.groupName)) line.groupNames.push(entry.groupName);
  }
  return [...lines.values()];
}
