import type { IncomingMessage } from 'node:http';
import { isIP } from 'node:net';
import { addressMatches } from '../accounts/security.ts';

/** A setting of addresses, blocks or patterns separated by commas, as a list. */
export function addressList(text: string | null | undefined): string[] {
  return (text ?? '')
    .split(',')
    .map((one) => one.trim())
    .filter((one) => one !== '');
}

/**
 * Whose a request to the panel or the API is, as far as its address goes: the
 * connection's, unless that is a proxy the shard trusts (`proxies`, the web
 * proxy setting), when it is the address that proxy says it was asked from.
 * Behind a proxy every connection is the proxy's, and limits by address, an
 * account's own restrictions and the record of who did what would all see one
 * address for everyone.
 *
 * The proxy adds the address it was reached from at the end of
 * X-Forwarded-For; what comes before is the client's own to write, and is
 * not believed.
 */
export function clientAddress(req: IncomingMessage, proxies: readonly string[]): string {
  const socket = req.socket.remoteAddress ?? 'unknown';
  if (proxies.length === 0 || !proxies.some((proxy) => addressMatches(proxy, socket)))
    return socket;
  const header = req.headers['x-forwarded-for'];
  const said = (Array.isArray(header) ? header.join(',') : (header ?? ''))
    .split(',')
    .map((one) => one.trim())
    .filter((one) => one !== '');
  const last = said[said.length - 1];
  return last !== undefined && isIP(last) !== 0 ? last : socket;
}
