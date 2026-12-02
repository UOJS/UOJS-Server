import { createHmac } from 'node:crypto';
import { lookup } from 'node:dns';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { matchesType, type EventBus, type GameEvent } from '../events.ts';
import type { Logger } from '../log.ts';
import { privateAddress, privateHost, type ApiAccess, type Webhook } from './access.ts';

/**
 * Sends events to the web addresses registered for them.
 *
 * Each delivery is a POST of one event as JSON, signed with the webhook's
 * secret (HMAC-SHA256 of the body, in X-UOJS-Signature) so the receiver can
 * tell it is genuine. Deliveries to one address go one at a time and in
 * order. A failed delivery is tried again a few times; a webhook that keeps
 * failing is switched off instead of being hammered forever, and an admin
 * switches it back on.
 *
 * The game never waits for any of this: events are queued and sent from the
 * network side of the event loop.
 *
 * Where the machine is not the shard's admin's own (a shard a host runs for a
 * customer), nothing is sent to the machine itself or the network it is on:
 * such an address is refused when a webhook is made, and again at each
 * delivery by what its name resolves to then, which is the address connected to.
 */

const TIMEOUT_MS = 5000;
const RETRY_DELAYS_MS = [1000, 5000, 25_000];
const MAX_QUEUED = 500;
const DISABLE_AFTER_FAILURES = 20;

export function sign(secret: string, body: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

export class WebhookSender {
  private readonly queues = new Map<string, { events: GameEvent[]; busy: boolean }>();
  private unsubscribe: (() => void) | undefined;
  private stopped = false;
  /** Shortened in tests. */
  retryDelaysMs: readonly number[] = RETRY_DELAYS_MS;

  private readonly access: ApiAccess;
  private readonly events: EventBus;
  private readonly log: Logger;

  /** Whether a delivery may go to this machine or its own network. */
  private readonly privateAddresses: () => boolean;

  constructor(
    access: ApiAccess,
    events: EventBus,
    log: Logger,
    privateAddresses: () => boolean = () => true,
  ) {
    this.access = access;
    this.events = events;
    this.log = log;
    this.privateAddresses = privateAddresses;
  }

  start(): void {
    this.stopped = false;
    this.unsubscribe = this.events.subscribe((event) => {
      for (const hook of this.access.webhooks) {
        if (hook.enabled && matchesType(event.type, hook.types)) this.enqueue(hook, event);
      }
    });
  }

  stop(): void {
    this.stopped = true;
    this.unsubscribe?.();
    this.queues.clear();
  }

  /** Sends one made-up event to a webhook now, and reports how it went. */
  async test(hook: Webhook): Promise<string> {
    const result = await this.post(hook, {
      id: 0,
      time: new Date().toISOString(),
      type: 'webhook.test',
      data: { message: 'This is a test delivery.' },
    });
    if (this.access.webhooks.includes(hook)) this.note(hook, result);
    return result.text;
  }

  private enqueue(hook: Webhook, event: GameEvent): void {
    let queue = this.queues.get(hook.id);
    if (!queue) this.queues.set(hook.id, (queue = { events: [], busy: false }));
    // A receiver that has fallen this far behind loses the oldest events, not the server its memory.
    if (queue.events.length >= MAX_QUEUED) queue.events.shift();
    queue.events.push(event);
    if (!queue.busy) void this.drain(hook, queue);
  }

  private async drain(hook: Webhook, queue: { events: GameEvent[]; busy: boolean }): Promise<void> {
    queue.busy = true;
    const active = (): boolean =>
      !this.stopped && hook.enabled && this.queues.get(hook.id) === queue;
    try {
      for (let event = queue.events.shift(); event && active(); event = queue.events.shift()) {
        let result = await this.post(hook, event);
        for (const delay of this.retryDelaysMs) {
          if (result.ok || !active()) break;
          await new Promise((resolve) => setTimeout(resolve, delay).unref());
          if (!active()) break;
          result = await this.post(hook, event);
        }
        if (active()) this.note(hook, result);
      }
    } finally {
      queue.busy = false;
      if (this.queues.get(hook.id) === queue) this.queues.delete(hook.id);
    }
  }

  private note(hook: Webhook, result: { ok: boolean; text: string }): void {
    hook.lastDelivery = new Date().toISOString();
    hook.lastResult = result.text;
    hook.failures = result.ok ? 0 : hook.failures + 1;
    if (hook.failures >= DISABLE_AFTER_FAILURES && hook.enabled) {
      hook.enabled = false;
      this.queues.delete(hook.id);
      // Said once, when it is switched off, so a dead receiver cannot fill the log.
      this.log.warn(
        `webhook to ${new URL(hook.url).host} was switched off after ${hook.failures} failed deliveries in a row`,
      );
    }
    this.access.touch();
  }

  private async post(hook: Webhook, event: GameEvent): Promise<{ ok: boolean; text: string }> {
    const body = JSON.stringify(event);
    const headers = {
      'Content-Type': 'application/json',
      'User-Agent': 'uojs-webhook',
      'X-UOJS-Event': event.type,
      'X-UOJS-Signature': sign(hook.secret, body),
    };
    if (!this.privateAddresses()) return this.postOutside(hook, body, headers);
    try {
      const response = await fetch(hook.url, {
        method: 'POST',
        headers,
        body,
        // A receiver is not followed elsewhere: the address an admin approved is the only one that gets the data.
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      await response.body?.cancel();
      return { ok: response.ok, text: `answered ${response.status}` };
    } catch (error) {
      const reason =
        error instanceof Error && error.name === 'TimeoutError'
          ? 'did not answer in time'
          : 'could not be reached';
      return { ok: false, text: reason };
    }
  }

  /**
   * A delivery that may only go out to the internet: the address its host resolves to is looked
   * at as the connection is made, and one of this machine's or its network's is not connected to.
   * A redirect is not followed here either.
   */
  private postOutside(
    hook: Webhook,
    body: string,
    headers: Record<string, string>,
  ): Promise<{ ok: boolean; text: string }> {
    const refused = { ok: false, text: "is an address of the server's own machine or network" };
    const url = new URL(hook.url);
    if (privateHost(url.hostname)) return Promise.resolve(refused);
    return new Promise((resolve) => {
      let inside = false;
      const sending = (url.protocol === 'https:' ? httpsRequest : httpRequest)(
        url,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
          timeout: TIMEOUT_MS,
          // Every address the name has is looked at: one inside is reason enough to send nowhere.
          lookup: (hostname, options, callback) =>
            lookup(hostname, { ...options, all: true }, (error, found) => {
              const addresses = Array.isArray(found) ? found : [];
              if (!error && addresses.some((one) => privateAddress(one.address))) {
                inside = true;
                return callback(new Error('private address'), '', 0);
              }
              if (error || addresses.length === 0)
                return callback(error ?? new Error('no address'), '', 0);
              if ((options as { all?: boolean }).all)
                return (callback as unknown as (e: null, all: typeof addresses) => void)(
                  null,
                  addresses,
                );
              callback(null, addresses[0]!.address, addresses[0]!.family);
            }),
        },
        (response) => {
          response.resume();
          const status = response.statusCode ?? 0;
          resolve({ ok: status >= 200 && status < 300, text: `answered ${status}` });
        },
      );
      sending.on('timeout', () => {
        sending.destroy();
        resolve({ ok: false, text: 'did not answer in time' });
      });
      sending.on('error', () =>
        resolve(inside ? refused : { ok: false, text: 'could not be reached' }),
      );
      sending.end(body);
    });
  }
}
