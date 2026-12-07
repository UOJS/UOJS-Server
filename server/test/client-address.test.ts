import assert from 'node:assert/strict';
import type { IncomingMessage } from 'node:http';
import { describe, test } from 'node:test';
import { addressList, clientAddress } from '../src/admin/client-address.ts';

/** A request as the panel and the API are given one: from a socket's address, with its headers. */
const request = (from: string, forwardedFor?: string | string[]): IncomingMessage =>
  ({
    socket: { remoteAddress: from },
    headers: forwardedFor === undefined ? {} : { 'x-forwarded-for': forwardedFor },
  }) as unknown as IncomingMessage;

describe('whose a request to the panel or the API is', () => {
  test("without a trusted proxy, the connection's own address, whatever the request says", () => {
    assert.equal(clientAddress(request('203.0.113.9', '10.0.0.1'), []), '203.0.113.9');
  });

  test('through the trusted proxy, the address the proxy added: the last, not what the client wrote', () => {
    const proxies = addressList(' 127.0.0.1 , 10.1.*');
    assert.deepEqual(proxies, ['127.0.0.1', '10.1.*']);
    assert.equal(clientAddress(request('127.0.0.1', '198.51.100.4'), proxies), '198.51.100.4');
    assert.equal(
      clientAddress(request('10.1.0.7', '1.2.3.4, 198.51.100.4'), proxies),
      '198.51.100.4',
      'a client that writes the header itself is not believed: the proxy adds its own at the end',
    );
    assert.equal(
      clientAddress(request('10.1.0.7', ['1.2.3.4', '198.51.100.5']), proxies),
      '198.51.100.5',
    );
  });

  test("a request not from the proxy, or with no address said, is the connection's", () => {
    const proxies = ['127.0.0.1'];
    assert.equal(clientAddress(request('203.0.113.9', '10.0.0.1'), proxies), '203.0.113.9');
    assert.equal(clientAddress(request('127.0.0.1'), proxies), '127.0.0.1');
    assert.equal(clientAddress(request('127.0.0.1', 'not-an-address'), proxies), '127.0.0.1');
  });
});
