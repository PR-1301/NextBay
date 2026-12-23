import { EventEmitter } from "node:events";

const emitter = new EventEmitter();
emitter.setMaxListeners(100);

export function emitUnitEvent(unitId, eventName, payload) {
  if (!unitId) return;
  emitter.emit(`unit:${unitId}`, { event: eventName, data: payload, ts: Date.now() });
}

/** Ends the live updates of a company that lost access. Its app is told first, so it can show why. */
export function closeUnitStreams(unitId) {
  emitUnitEvent(unitId, "approval:changed", {});
  emitter.emit(`close:${unitId}`);
}

export function onStreamClose(unitId, handler) {
  const channel = `close:${unitId}`;
  emitter.on(channel, handler);
  return () => emitter.off(channel, handler);
}

export function subscribeUnitEvents(unitId, handler) {
  const channel = `unit:${unitId}`;
  emitter.on(channel, handler);
  return () => emitter.off(channel, handler);
}
