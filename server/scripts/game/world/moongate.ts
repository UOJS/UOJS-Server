import { client, item, type Being, type Thing } from '@uojs/server/scripting';

/**
 * A moongate takes whoever steps into it, or uses it from beside it, to
 * where it leads. From Mondain's Legacy on a hidden player who uses one is
 * seen as they go.
 */
function enter(gate: Thing, who: Being): void {
  if (who.isPlayer && !who.isStaff && who.engine.era.atLeast('ml')) {
    const spot = gate.spot;
    const beside =
      spot !== undefined && gate.map === who.map && who.distanceTo({ map: who.map, ...spot }) <= 1;
    if (beside) who.reveal();
  }
  who.engine.enterGate(who, gate);
}

export default item('moongate', {
  graphic: client.moongate,
  everyOne: true,
  onUse: enter,
  onStep: enter,
});
