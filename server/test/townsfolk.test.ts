import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { scene } from './support/scene.ts';

describe('townsfolk', () => {
  test("an innkeeper, written from ServUO's vendor, opens a shop of what ServUO's sells, each by its graphic", async () => {
    const s = scene();
    await s.scripts.load(null);
    const buyer = s.person(1, 'Buyer', 30, 30);
    const keeper = s.npcs.spawn('innkeeper', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(keeper, 'an innkeeper stands');
    const shop = s.scripts.being(keeper).shop;
    assert.ok(
      shop?.sells.some((ware) => ware.item === 0x103b && ware.price === 6),
      'bread at six gold',
    );
    const trade = s.world.services.get('trade') as unknown as {
      chooseMenu(viewer: Being, serial: number, index: number): void;
    };
    trade.chooseMenu(s.scripts.being(buyer), keeper.serial, 0); // Buy
    const list = s.packets(buyer, 0x74).at(-1);
    assert.ok(list, 'the shop window opens');
    assert.ok(list.length > 20, 'with wares in it');
  });
});
