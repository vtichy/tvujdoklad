import type { VaultSession } from '../../core/src/vault.ts';
import type { RegisterTool } from '../server.ts';
import { z, id, page, pagination } from '../schemas.ts';

export function registerHistoryTools(tool: RegisterTool, session: VaultSession) {
  tool(
    'list_history',
    'List committed history summaries, newest first. Use get_history for changes.',
    pagination,
    false,
    async (p) =>
      page(
        [...(await session.read()).history].reverse().map(({ id, at, restoredTo, changes }) => ({
          id,
          at,
          restoredTo,
          changeCount: changes.length,
        })),
        p.offset,
        p.limit,
      ),
  );
  tool(
    'get_history',
    'Read one committed change, including any exact exported XML.',
    { id },
    false,
    async (p) => {
      const entry = (await session.read()).history.find((item) => item.id === p.id);
      if (!entry) throw new Error('HISTORY_VERSION_NOT_FOUND');
      return entry;
    },
  );
  tool(
    'restore_history',
    'Replace current data with a historical version (UUID or initial) at expected archive revision. Retains originals and records the restoration in history.',
    { id, expectedRevision: z.uuid() },
    true,
    async (p, options) => {
      await session.restoreVersion(p.id, p.expectedRevision, options);
      return { restoredTo: p.id };
    },
  );
}
