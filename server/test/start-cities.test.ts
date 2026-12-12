import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { clientVersion, type ClientVersion } from '@uojs/protocol';
import {
  configuredStartCity,
  DEFAULT_START_CITIES,
  startCitiesNow,
  type StartCity,
} from '../src/world/definitions.ts';
import { startTestServer } from './support/client.ts';
import { TEST_MAPS, writeClientData } from './support/terrain.ts';

describe('start cities', () => {
  test("the nine cities and Haven, on Trammel where it is open; Haven's inn by the era", () => {
    const lbr = startCitiesNow(DEFAULT_START_CITIES, { era: 'lbr', mapOpen: () => true });
    assert.equal(lbr.length, 10);
    assert.ok(lbr.every((city) => city.map === 1));
    assert.equal(lbr.at(-1)?.building, "Buckler's Hideaway");
    // Before Renaissance there was no Trammel and Ocllo was not yet Haven: the nine cities alone.
    const t2a = startCitiesNow(DEFAULT_START_CITIES, { era: 't2a', mapOpen: (id) => id === 0 });
    assert.equal(t2a.length, 9);
    assert.ok(t2a.every((city) => city.city !== 'Haven'));
    const uor = startCitiesNow(DEFAULT_START_CITIES, { era: 'uor', mapOpen: () => true });
    assert.equal(uor.at(-1)?.building, "Buckler's Hideaway");
    const aos = startCitiesNow(DEFAULT_START_CITIES, { era: 'aos', mapOpen: () => true });
    assert.equal(aos.at(-1)?.building, "Uzeraan's Mansion");
    // Mondain's Legacy's era has New Haven in place of the Haven of before.
    const ml = startCitiesNow(DEFAULT_START_CITIES, { era: 'ml', mapOpen: () => true });
    assert.equal(ml.length, 10);
    // To a client told where each city is (7.0.13 on), offered first, so a player who takes the first
    // offered begins there (ServUO's list, Publish 70's default). To an older one, which places each
    // city and reads its words by its place in the list, the nine keep their places and New Haven is last.
    assert.deepEqual([ml.at(-1)?.city, ml.at(-1)?.building], ['New Haven', 'New Haven Bank']);
    assert.equal(ml[0]?.city, 'Yew');
    const ej = startCitiesNow(DEFAULT_START_CITIES, { era: 'ej', mapOpen: () => true }, true);
    assert.deepEqual(
      ej.slice(0, 3).map((city) => city.city),
      ['New Haven', 'Yew', 'Minoc'],
    );
    assert.ok(!ml.some((city) => city.city === 'Haven'));
    // Where only Felucca is open, every city is on Felucca.
    assert.ok(
      startCitiesNow(DEFAULT_START_CITIES, { era: 'lbr', mapOpen: (id) => id === 0 }).every(
        (city) => city.map === 0,
      ),
    );
  });

  test("a city offered on Felucca in Trammel's place stands for the one configured", () => {
    const twin: StartCity = {
      city: 'Twin',
      building: 'Inn',
      description: 0,
      map: 1,
      x: 5,
      y: 5,
      z: 0,
    };
    const cities = [twin, { ...twin }];
    const closed = startCitiesNow(cities, { era: 'ej', mapOpen: (id) => id === 0 });
    assert.deepEqual(
      closed.map((one) => one.map),
      [0, 0],
    );
    assert.equal(configuredStartCity(closed[0]!), cities[0]);
    assert.equal(configuredStartCity(closed[1]!), cities[1]);
    const open = startCitiesNow(cities, { era: 'ej', mapOpen: () => true });
    assert.equal(configuredStartCity(open[1]!), cities[1]);
  });
});

describe('the city a new character begins in, as the client chose it', () => {
  test('a client told where each city is (7.0.13 on) is offered the first city first; an older one, the list as written; either begins in the city at the place it chose, where the world has it then', async () => {
    const cities: StartCity[] = [
      { city: 'Near', building: 'Field', description: 0, map: 0, x: 10, y: 10, z: 0 },
      { city: 'Far', building: 'Field', description: 0, map: 0, x: 50, y: 50, z: 0, first: true },
    ];
    const uoDataDir = await writeClientData();
    const ts = await startTestServer({ startCities: cities, maps: TEST_MAPS, uoDataDir });
    const clients: UoClient[] = [];
    try {
      const begin = async (
        account: string,
        version: ClientVersion,
        offered: string[],
      ): Promise<number[]> => {
        const client = new UoClient({ port: ts.port, timeoutMs: 20_000, version });
        clients.push(client);
        await client.login(account, 'secret');
        // The cities as the client was offered them, each by its place.
        assert.deepEqual(
          client.cities.map((one) => [one.index, one.city]),
          offered.map((city, index) => [index, city]),
        );
        // Far, chosen by the place it was offered in.
        const cityIndex = client.cities.find((one) => one.city === 'Far')!.index;
        await client.createCharacter({ name: account, cityIndex });
        const mobile = [...ts.server.ctx.world.mobiles.values()].find(
          (one) => one.serial === client.player?.serial,
        );
        assert.ok(mobile);
        return [mobile.x, mobile.y];
      };
      assert.deepEqual(await begin('newer', clientVersion(7, 0, 95, 0), ['Far', 'Near']), [50, 50]);
      assert.deepEqual(await begin('older', clientVersion(7, 0, 12, 0), ['Near', 'Far']), [50, 50]);

      // The city chosen is begun in where the world has it when the character is made (Trammel's, say, once
      // staff open it); one the world offers no more is not begun in: the first the world offers now is.
      const late = async (account: string, now: StartCity[]): Promise<number[]> => {
        ts.server.ctx.config.startCities = cities;
        const client = new UoClient({
          port: ts.port,
          timeoutMs: 20_000,
          version: clientVersion(7, 0, 95, 0),
        });
        clients.push(client);
        await client.login(account, 'secret');
        const cityIndex = client.cities.find((one) => one.city === 'Far')!.index;
        ts.server.ctx.config.startCities = now;
        await client.createCharacter({ name: account, cityIndex });
        const mobile = [...ts.server.ctx.world.mobiles.values()].find(
          (one) => one.serial === client.player?.serial,
        );
        return [mobile?.x ?? -1, mobile?.y ?? -1];
      };
      assert.deepEqual(
        await late('moved', [cities[0]!, { ...cities[1]!, x: 70, y: 70 }]),
        [70, 70],
      );
      assert.deepEqual(await late('gone', [cities[0]!]), [10, 10]);
    } finally {
      for (const client of clients) client.disconnect();
      await ts.stop();
      await rm(uoDataDir, { recursive: true, force: true });
    }
  });
});
