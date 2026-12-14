import { EventEmitter } from "node:events";

const emitter = new EventEmitter();
emitter.setMaxListeners(100);

export function emitUnitEvent(unitId, eventName, payload) {
  if (!unitId) return;
  emitter.emit(`unit:${unitId}`, { event: eventName, data: payload, ts: Date.now() });
}

export function subscribeUnitEvents(unitId, handler) {
  const channel = `unit:${unitId}`;
  emitter.on(channel, handler);
  return () => emitter.off(channel, handler);
}
