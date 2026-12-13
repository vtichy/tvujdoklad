export interface Command {
  id: string;
  label: string;
  /** Shown beside the label to tell an action from a section. */
  group: string | null;
  run: () => void;
}

const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Commands whose label contains the typed text, ignoring case and Czech diacritics. */
export function matchingCommands(commands: Command[], query: string): Command[] {
  const needle = plain(query.trim());
  if (!needle) return commands;
  return commands.filter((command) => plain(command.label).includes(needle));
}
