import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * Opens a player's bank box when asked ("bank"), and answers "balance",
 * "withdraw" and "check". What a bank is, and what those words do, is the
 * server's trade; this says who is a banker. Sells a contract of
 * employment, for a player vendor, and a commodity deed; and from Age of
 * Shadows on, with the vendor system of that era, a vendor rental contract; and from Endless Journey
 * (Publish 106) a commission contract of employment (game/economy/player-vendors.ts).
 */
export default creature(
  'banker',
  townsperson('the banker', 0, {
    banker: true,
    sells: [
      { item: 'contract of employment', price: 1252, stock: 20 },
      { item: 'vendor rental contract', price: 1252, stock: 20, since: 'aos' },
      { item: 'commission contract of employment', price: 28127, stock: 20, since: 'ej' },
      { item: 'commodity deed', price: 5, stock: 20 },
    ],
  }),
);
