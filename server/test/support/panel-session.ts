import { sessionKeyOf, type AdminServer } from '../../src/admin/admin-server.ts';

/**
 * Signing in to the panel counts as giving the password for a quarter of an
 * hour. A test that wants the panel to ask again lets that lapse for the
 * session in `cookie` ("uojs_admin=<token>").
 */
export const lapseConfirmation = (admin: AdminServer | undefined, cookie: string): void => {
  const token = cookie.split('=')[1] ?? '';
  const sessions = (admin as unknown as { sessions: Map<string, { confirmedUntil?: number }> })
    .sessions;
  // Sessions are kept by a hash of their token.
  const session = sessions.get(sessionKeyOf(token));
  if (!session) throw new Error('no such panel session');
  session.confirmedUntil = undefined;
};
