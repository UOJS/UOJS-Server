import { compress } from '@uojs/protocol';

/**
 * Packets that go to many clients alike, such as a step told to everyone who
 * sees it: made once, and compressed once, however many they are sent to.
 * Nobody changes them once they are made.
 */
export class SharedPackets {
  readonly packets: readonly Buffer[];
  private pressed: Buffer | undefined;

  constructor(...packets: readonly Buffer[]) {
    this.packets = packets;
  }

  /** All of them, each compressed as a packet of its own, one after another as they go on the wire. */
  compressed(): Buffer {
    if (!this.pressed) {
      const each = this.packets.map(compress);
      this.pressed = each.length === 1 ? (each[0] as Buffer) : Buffer.concat(each);
    }
    return this.pressed;
  }
}
