/**
 * The encryption a connection has: none for a client with it off
 * (ClassicUO, a patched client), or the official client's, which the
 * connection settles from the client's first packet (crypto/client-crypt.ts).
 */
export interface Cipher {
  /** Client-to-server bytes, transformed in place or returned as a new buffer. */
  decrypt(data: Buffer): Buffer;
  /** Server-to-client bytes, applied after compression. */
  encrypt(data: Buffer): Buffer;
}

export const noCipher: Cipher = {
  decrypt: (data) => data,
  encrypt: (data) => data,
};
