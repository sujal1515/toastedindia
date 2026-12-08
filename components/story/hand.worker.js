import { buildHand } from "./handMesh";
self.onmessage = (e) => {
  const h = buildHand(e.data?.cell);
  self.postMessage(h, [h.position.buffer, h.normal.buffer, h.index.buffer, h.closedPosition.buffer, h.closedNormal.buffer]);
};
