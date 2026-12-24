import assert from "node:assert/strict";
import { test } from "node:test";
import { deleteRoom, undoDeletion } from "./deletion.ts";

const room = (id, ...items) => ({ id, room: { name: id }, items: items.map((itemId) => ({ id: itemId })) });
const [living, bedroom, study] = [room("living"), room("bedroom", "bed", "desk", "shelf"), room("study")];

test("いまの部屋を消すと図に出ている部屋へ移り、戻すと家具・並び・図の出し方まで元どおりになる", () => {
  const before = { rooms: [living, bedroom, study], activeRoomId: "bedroom", visibleRoomIds: ["bedroom", "study"] };
  const [after, deletion] = deleteRoom(before, "bedroom");
  assert.deepEqual(after, { rooms: [living, study], activeRoomId: "study", visibleRoomIds: ["study"] });

  const restored = undoDeletion(after, deletion);
  assert.deepEqual({ ...restored, visibleRoomIds: restored.visibleRoomIds.toSorted() }, before);
});

test("図に出ていた部屋が無くなるときは、となりの部屋を出す", () => {
  const [after] = deleteRoom({ rooms: [living, bedroom, study], activeRoomId: "study", visibleRoomIds: ["study"] }, "study");
  assert.deepEqual(after, { rooms: [living, bedroom], activeRoomId: "bedroom", visibleRoomIds: ["bedroom"] });
});

test("隠していた部屋は、いまの部屋を変えずに、隠したまま戻る", () => {
  const before = { rooms: [living, bedroom], activeRoomId: "living", visibleRoomIds: ["living"] };
  assert.deepEqual(undoDeletion(...deleteRoom(before, "bedroom")), before);
});

test("家具・その部屋の順に消しても、逆の順に戻すと、あいだに足したものを残して元の場所へ戻る", () => {
  const [bed, desk, shelf] = bedroom.items;
  const withoutDesk = {
    rooms: [living, { ...bedroom, items: [bed, shelf] }],
    activeRoomId: "bedroom",
    visibleRoomIds: ["living", "bedroom"],
  };
  const [withoutRoom, roomDeletion] = deleteRoom(withoutDesk, "bedroom");
  const added = { ...withoutRoom, rooms: [...withoutRoom.rooms, study] };
  const deskDeletion = { kind: "item", item: desk, roomId: "bedroom", index: 1 };
  const restored = undoDeletion(undoDeletion(added, roomDeletion), deskDeletion);
  assert.deepEqual(restored.rooms, [living, bedroom, study]);
  assert.equal(restored.activeRoomId, "bedroom");
});
