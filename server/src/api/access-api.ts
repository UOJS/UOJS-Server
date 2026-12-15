import { HttpError, type Action, type Asked, type Body, type Read } from '../admin/admin-api.ts';
import { addressOnly } from '../admin/history.ts';
import { EVENT_TYPES } from '../events.ts';
import { AREAS, AccessError, PROTECTED, UPDATE_SCOPE, type ApiAccess } from './access.ts';
import type { WebhookSender } from './webhooks.ts';

/**
 * The panel's pages for the API's keys and webhooks: a shard's own, or on
 * the login service those of the API that covers every shard.
 */
export function buildAccessApi(deps: {
  access: ApiAccess;
  webhooks: WebhookSender;
  /** Whether a webhook may be sent to this machine or its own network (api/webhooks.ts). Not said: it may. */
  privateAddresses?: () => boolean;
  /** Where the API listens, if it does: shown with the keys. */
  api: () => { enabled: boolean; host: string; port: number | null };
  /** Events of the scripts' own, beside the server's (a system's `api`). */
  eventTypes?: () => Record<string, string>;
  /**
   * Whether the one making a key may give it the "update" scope: the shard's Owner, or the login
   * service's admins. A key may pass on only what it has itself. Not said: no one may.
   */
  mayGiveUpdate?: (admin: string, asked?: Asked) => boolean;
}): { reads: Record<string, Read>; actions: Record<string, Action> } {
  const text = (body: Body, key: string): string =>
    typeof body[key] === 'string' ? (body[key] as string).trim() : '';
  const strings = (body: Body, key: string): string[] => {
    const value = body[key];
    if (!Array.isArray(value) || value.some((v) => typeof v !== 'string') || value.length > 50)
      throw new HttpError(400, `"${key}" must be a list of text.`);
    return value as string[];
  };
  const hookNamed = (body: Body) => {
    const hook = deps.access.webhooks.find((h) => h.id === body['id']);
    if (!hook) throw new HttpError(404, 'There is no such webhook.');
    return hook;
  };
  const access = <T>(run: () => T): T => {
    try {
      return run();
    } catch (error) {
      if (error instanceof AccessError) throw new HttpError(400, error.message);
      throw error;
    }
  };

  const reads: Record<string, Read> = {
    '/api/keys': () => ({
      ...deps.api(),
      areas: AREAS,
      protectedScope: PROTECTED,
      updateScope: UPDATE_SCOPE,
      keys: deps.access.keys.map(({ hash: _hash, ...shown }) => shown),
    }),

    // An address is often a key in itself (the path of a chat service's webhook is): only an admin signed in to the
    // panel is shown it whole. A key, or the staff tool in the game, is shown where it leads.
    '/api/webhooks': (admin) => ({
      eventTypes: { ...EVENT_TYPES, ...deps.eventTypes?.() },
      webhooks: deps.access.webhooks.map(({ secret: _secret, ...shown }) =>
        /^(key|game):/.test(admin) ? { ...shown, url: addressOnly(shown.url) } : shown,
      ),
    }),
  };

  const actions: Record<string, Action> = {
    '/api/keys/create': {
      sensitive: true,
      run: (body, admin, asked) => {
        const scopes = strings(body, 'scopes');
        if (scopes.includes(UPDATE_SCOPE)) {
          const may = asked?.keyScopes
            ? asked.keyScopes.includes(UPDATE_SCOPE)
            : (deps.mayGiveUpdate?.(admin, asked) ?? false);
          if (!may)
            throw new HttpError(
              403,
              `Only the shard's Owner may give a key the "${UPDATE_SCOPE}" scope, which lets it update UOJS.`,
            );
        }
        const { key, secret } = access(() =>
          deps.access.createKey(text(body, 'name'), scopes, admin),
        );
        return {
          message: `API key "${key.name}" was created with: ${key.scopes.join(', ')}.`,
          data: { key: secret, id: key.id },
        };
      },
    },

    '/api/keys/revoke': {
      run: (body) => {
        const key = deps.access.revokeKey(text(body, 'id'));
        if (!key) throw new HttpError(404, 'There is no such key.');
        return `API key "${key.name}" was revoked. Anything using it stops working now.`;
      },
    },

    '/api/webhooks/create': {
      // It sends what happens on the shard, speech included, to an address outside it.
      sensitive: true,
      run: (body, admin) => {
        const hook = access(() =>
          deps.access.createWebhook(
            text(body, 'url'),
            strings(body, 'types'),
            admin,
            deps.privateAddresses?.() ?? true,
          ),
        );
        return {
          message: `Events (${hook.types.join(', ')}) will be sent to ${new URL(hook.url).host}.`,
          data: { id: hook.id, secret: hook.secret },
        };
      },
    },

    '/api/webhooks/delete': {
      run: (body) => {
        const hook = deps.access.deleteWebhook(text(body, 'id'));
        if (!hook) throw new HttpError(404, 'There is no such webhook.');
        return `The webhook to ${new URL(hook.url).host} was removed.`;
      },
    },

    '/api/webhooks/enable': {
      run: (body) => {
        const hook = hookNamed(body);
        hook.enabled = true;
        hook.failures = 0;
        deps.access.touch();
        return `The webhook to ${new URL(hook.url).host} is switched on again.`;
      },
    },

    '/api/webhooks/test': {
      run: async (body) => {
        const hook = hookNamed(body);
        return `Test delivery to ${new URL(hook.url).host}: it ${await deps.webhooks.test(hook)}.`;
      },
    },
  };

  return { reads, actions };
}
