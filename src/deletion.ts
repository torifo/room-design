import type { FurnitureItem, RoomLayout, StoredProject } from "./App";

type Project = Omit<StoredProject, "keepFurnitureInside">;

/** 消したものと、元あった所 */
export type Deletion =
  | { kind: "item"; item: FurnitureItem; roomId: string; index: number }
  | { kind: "room"; layout: RoomLayout; index: number; wasActive: boolean; wasVisible: boolean };

/** 部屋を消す。いまの部屋なら、図に出ている別の部屋へ移る（無ければ、となりの部屋を図に出す） */
export function deleteRoom({ rooms, activeRoomId, visibleRoomIds }: Project, id: string): [Project, Deletion] {
  const index = rooms.findIndex((layout) => layout.id === id);
  const rest = rooms.filter((layout) => layout.id !== id);
  const visible = visibleRoomIds.filter((visibleId) => visibleId !== id);
  const wasActive = id === activeRoomId;
  const nextId = wasActive ? visible[0] ?? rest[Math.max(0, index - 1)].id : activeRoomId;

  return [
    { rooms: rest, activeRoomId: nextId, visibleRoomIds: show(visible, nextId) },
    { kind: "room", layout: rooms[index], index, wasActive, wasVisible: visibleRoomIds.includes(id) },
  ];
}

/** 消したものを、元あった所へ戻す。消したあとに変えた所は、そのまま残す */
export function undoDeletion({ rooms, activeRoomId, visibleRoomIds }: Project, deletion: Deletion): Project {
  const insert = <T>(list: T[], value: T) => [...list.slice(0, deletion.index), value, ...list.slice(deletion.index)];

  if (deletion.kind === "item") {
    const { item, roomId } = deletion;
    return {
      rooms: rooms.map((layout) => (layout.id === roomId ? { ...layout, items: insert(layout.items, item) } : layout)),
      activeRoomId: roomId,
      visibleRoomIds: show(visibleRoomIds, roomId),
    };
  }

  const { layout, wasActive, wasVisible } = deletion;
  return {
    rooms: insert(rooms, layout),
    activeRoomId: wasActive ? layout.id : activeRoomId,
    visibleRoomIds: wasVisible ? show(visibleRoomIds, layout.id) : visibleRoomIds,
  };
}

function show(visibleRoomIds: string[], id: string) {
  return visibleRoomIds.includes(id) ? visibleRoomIds : [...visibleRoomIds, id];
}
