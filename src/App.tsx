import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Circle, Ellipse, Group, Layer, Line, Rect, Shape, Stage, Text, Transformer } from "react-konva";
import Konva from "konva";
import { Check, ChevronRight, Download, Plus, RotateCcw, Save, Trash2, Undo2 } from "lucide-react";
import { deleteRoom, undoDeletion } from "./deletion";
import type { Deletion } from "./deletion";

type FurnitureKind = "rect" | "circle" | "ellipse";

type FurnitureTemplate = {
  label: string;
  kind: FurnitureKind;
  widthCm: number;
  depthCm: number;
  fill: string;
  stroke: string;
};

export type FurnitureItem = FurnitureTemplate & {
  id: string;
  xCm: number;
  yCm: number;
  rotation: number;
};

type Room = {
  name: string;
  shapeMode: "rectangle" | "fourSides";
  widthCm: number;
  depthCm: number;
  topCm: number;
  rightCm: number;
  bottomCm: number;
  leftCm: number;
};

export type RoomLayout = {
  id: string;
  room: Room;
  items: FurnitureItem[];
};

type StoredLayout = {
  activeRoomId?: string;
  rooms?: RoomLayout[];
  room?: Room;
  items?: FurnitureItem[];
  visibleRoomIds?: string[];
  keepFurnitureInside?: boolean;
};

export type StoredProject = {
  activeRoomId: string;
  rooms: RoomLayout[];
  visibleRoomIds: string[];
  keepFurnitureInside: boolean;
};

type BoundsCm = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  centerX: number;
  centerY: number;
};

type GapMetrics = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  bounds: BoundsCm;
};

type FurnitureGap = {
  id: string;
  label: string;
  horizontalLabel: string;
  horizontalValue: number;
  verticalLabel: string;
  verticalValue: number;
  distanceScore: number;
};

type RoomCanvasLayout = {
  layoutId: string;
  room: Room;
  items: FurnitureItem[];
  scale: number;
  floorX: number;
  floorY: number;
  floorWidth: number;
  floorHeight: number;
  roomWidth: number;
  roomDepth: number;
  floorPoints: number[];
};

const STORAGE_KEY = "room-design-layout-v1";
const MIN_TRANSFORM_SIZE_PX = 8;
const SIZE_RANGE = { min: 1, max: 5000 };
const POSITION_RANGE = { min: -5000, max: 5000 };
const ANGLE_RANGE = { min: -360, max: 360 };
const CANVAS_FONT = '"Hiragino Sans", "Yu Gothic UI", "Yu Gothic", "Noto Sans JP", sans-serif';

const defaultRoom: Room = {
  name: "6畳ワークルーム",
  shapeMode: "rectangle",
  widthCm: 360,
  depthCm: 270,
  topCm: 360,
  rightCm: 270,
  bottomCm: 360,
  leftCm: 270,
};

const templates: FurnitureTemplate[] = [
  { label: "本棚", kind: "rect", widthCm: 90, depthCm: 45, fill: "#f0d3a1", stroke: "#8a5a2b" },
  { label: "つくえ", kind: "rect", widthCm: 120, depthCm: 60, fill: "#b9d6cb", stroke: "#337563" },
  { label: "折りたたみ机", kind: "rect", widthCm: 80, depthCm: 40, fill: "#d7d1ef", stroke: "#6b5aa9" },
  { label: "テレビ台", kind: "rect", widthCm: 150, depthCm: 40, fill: "#c9ccd1", stroke: "#505762" },
  { label: "クッション", kind: "circle", widthCm: 60, depthCm: 60, fill: "#f3a7aa", stroke: "#a9474c" },
  { label: "Yogibo", kind: "ellipse", widthCm: 120, depthCm: 75, fill: "#86b6ee", stroke: "#285d9c" },
];

const customPalette = [
  { name: "うす茶", fill: "#f0d3a1", stroke: "#8a5a2b" },
  { name: "緑", fill: "#b9d6cb", stroke: "#337563" },
  { name: "紫", fill: "#d7d1ef", stroke: "#6b5aa9" },
  { name: "灰色", fill: "#c9ccd1", stroke: "#505762" },
  { name: "赤", fill: "#f3a7aa", stroke: "#a9474c" },
  { name: "青", fill: "#86b6ee", stroke: "#285d9c" },
  { name: "黄", fill: "#f2df73", stroke: "#8a741f" },
  { name: "だいだい", fill: "#f4b37f", stroke: "#9b4f20" },
];

function createRoomLayout(room: Room, items: FurnitureItem[] = []): RoomLayout {
  return {
    id: crypto.randomUUID(),
    room,
    items,
  };
}

function normalizeRoom(room?: Partial<Room>): Room {
  return {
    name: room?.name ?? defaultRoom.name,
    shapeMode: room?.shapeMode === "fourSides" ? "fourSides" : "rectangle",
    widthCm: toFiniteNumber(room?.widthCm, defaultRoom.widthCm),
    depthCm: toFiniteNumber(room?.depthCm, defaultRoom.depthCm),
    topCm: toFiniteNumber(room?.topCm, toFiniteNumber(room?.widthCm, defaultRoom.topCm)),
    rightCm: toFiniteNumber(room?.rightCm, toFiniteNumber(room?.depthCm, defaultRoom.rightCm)),
    bottomCm: toFiniteNumber(room?.bottomCm, toFiniteNumber(room?.widthCm, defaultRoom.bottomCm)),
    leftCm: toFiniteNumber(room?.leftCm, toFiniteNumber(room?.depthCm, defaultRoom.leftCm)),
  };
}

function normalizeItems(items?: FurnitureItem[]) {
  return Array.isArray(items)
    ? items.map((item) => ({
        ...item,
        widthCm: toFiniteNumber(item.widthCm, 0),
        depthCm: toFiniteNumber(item.depthCm, 0),
        xCm: toFiniteNumber(item.xCm, 0),
        yCm: toFiniteNumber(item.yCm, 0),
        rotation: toFiniteNumber(item.rotation, 0),
      }))
    : [];
}

function createDefaultProject(): StoredProject {
  const firstRoom = createRoomLayout(defaultRoom);
  return { activeRoomId: firstRoom.id, rooms: [firstRoom], visibleRoomIds: [firstRoom.id], keepFurnitureInside: true };
}

function loadLayout(): StoredProject {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createDefaultProject();
    }

    const parsed = JSON.parse(raw) as StoredLayout;
    const rooms =
      Array.isArray(parsed.rooms) && parsed.rooms.length > 0
        ? parsed.rooms.map((layout) => ({
            id: layout.id || crypto.randomUUID(),
            room: normalizeRoom(layout.room),
            items: normalizeItems(layout.items),
          }))
        : [createRoomLayout(normalizeRoom(parsed.room), normalizeItems(parsed.items))];
    const activeRoomId = rooms.some((layout) => layout.id === parsed.activeRoomId) ? parsed.activeRoomId! : rooms[0].id;

    return {
      activeRoomId,
      rooms,
      visibleRoomIds: Array.isArray(parsed.visibleRoomIds) ? parsed.visibleRoomIds : rooms.map((layout) => layout.id),
      keepFurnitureInside: parsed.keepFurnitureInside !== false,
    };
  } catch {
    return createDefaultProject();
  }
}

function toFiniteNumber(value: unknown, fallback = 0) {
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) {
    return fallback;
  }
  return numberValue;
}

function roundDecimal(value: number, digits = 1) {
  const multiplier = 10 ** digits;
  return Math.round(value * multiplier) / multiplier;
}

function formatCm(value: number) {
  return `${roundDecimal(value, 1)}cm`;
}

function formatSize(widthCm: number, depthCm: number) {
  return `${roundDecimal(widthCm, 1)}×${formatCm(depthCm)}`;
}

function getRoomPlanSize(room: Room) {
  const widthCm = toFiniteNumber(room.widthCm, 0);
  const depthCm = toFiniteNumber(room.depthCm, 0);
  const topCm = toFiniteNumber(room.topCm, 0);
  const rightCm = toFiniteNumber(room.rightCm, 0);
  const bottomCm = toFiniteNumber(room.bottomCm, 0);
  const leftCm = toFiniteNumber(room.leftCm, 0);
  const isFourSideMode = room.shapeMode === "fourSides";
  const planWidth = isFourSideMode ? Math.max(topCm, bottomCm) : widthCm;
  const planDepth = isFourSideMode ? (leftCm + rightCm) / 2 : depthCm;

  return {
    widthCm,
    depthCm,
    topCm,
    rightCm,
    bottomCm,
    leftCm,
    isFourSideMode,
    planWidth,
    planDepth,
    drawableWidth: Math.max(planWidth, 1),
    drawableDepth: Math.max(planDepth, 1),
  };
}

function getFloorPoints(room: Room, canvas: Pick<RoomCanvasLayout, "floorX" | "floorY" | "floorWidth" | "floorHeight" | "scale">) {
  const size = getRoomPlanSize(room);
  if (!size.isFourSideMode) {
    return [
      canvas.floorX,
      canvas.floorY,
      canvas.floorX + canvas.floorWidth,
      canvas.floorY,
      canvas.floorX + canvas.floorWidth,
      canvas.floorY + canvas.floorHeight,
      canvas.floorX,
      canvas.floorY + canvas.floorHeight,
    ];
  }

  const topWidth = Math.max(size.topCm, 0) * canvas.scale;
  const bottomWidth = Math.max(size.bottomCm, 0) * canvas.scale;
  const topX = canvas.floorX + (canvas.floorWidth - topWidth) / 2;
  const bottomX = canvas.floorX + (canvas.floorWidth - bottomWidth) / 2;

  return [
    topX,
    canvas.floorY,
    topX + topWidth,
    canvas.floorY,
    bottomX + bottomWidth,
    canvas.floorY + canvas.floorHeight,
    bottomX,
    canvas.floorY + canvas.floorHeight,
  ];
}

function getFurnitureBounds(item: FurnitureItem): BoundsCm {
  const width = Math.max(0, item.widthCm);
  const height = Math.max(0, item.depthCm);
  const radians = (item.rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const corners = [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ].map((corner) => ({
    x: item.xCm + corner.x * cos - corner.y * sin,
    y: item.yCm + corner.x * sin + corner.y * cos,
  }));
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);

  return {
    minX,
    minY,
    maxX,
    maxY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
}

function getGapMetrics(item: FurnitureItem, roomWidth: number, roomDepth: number): GapMetrics {
  const bounds = getFurnitureBounds(item);

  return {
    left: roundDecimal(bounds.minX, 1),
    right: roundDecimal(roomWidth - bounds.maxX, 1),
    top: roundDecimal(bounds.minY, 1),
    bottom: roundDecimal(roomDepth - bounds.maxY, 1),
    bounds,
  };
}

function getFurnitureGap(base: FurnitureItem, target: FurnitureItem): FurnitureGap {
  const baseBounds = getFurnitureBounds(base);
  const targetBounds = getFurnitureBounds(target);
  let horizontalLabel = "";
  let horizontalValue = 0;
  let verticalLabel = "";
  let verticalValue = 0;

  if (targetBounds.minX >= baseBounds.maxX) {
    horizontalLabel = "右";
    horizontalValue = targetBounds.minX - baseBounds.maxX;
  } else if (targetBounds.maxX <= baseBounds.minX) {
    horizontalLabel = "左";
    horizontalValue = baseBounds.minX - targetBounds.maxX;
  }

  if (targetBounds.minY >= baseBounds.maxY) {
    verticalLabel = "下";
    verticalValue = targetBounds.minY - baseBounds.maxY;
  } else if (targetBounds.maxY <= baseBounds.minY) {
    verticalLabel = "上";
    verticalValue = baseBounds.minY - targetBounds.maxY;
  }

  return {
    id: target.id,
    label: target.label,
    horizontalLabel,
    horizontalValue: roundDecimal(horizontalValue, 1),
    verticalLabel,
    verticalValue: roundDecimal(verticalValue, 1),
    distanceScore: Math.hypot(Math.max(0, horizontalValue), Math.max(0, verticalValue)),
  };
}

function fitFurnitureInsideRoom(item: FurnitureItem, roomWidth: number, roomDepth: number): FurnitureItem {
  const safeRoomWidth = Math.max(1, roomWidth);
  const safeRoomDepth = Math.max(1, roomDepth);
  let nextItem = {
    ...item,
    widthCm: Math.max(0, item.widthCm),
    depthCm: Math.max(0, item.depthCm),
  };

  const bounds = getFurnitureBounds(nextItem);
  const boundsWidth = Math.max(0, bounds.maxX - bounds.minX);
  const boundsDepth = Math.max(0, bounds.maxY - bounds.minY);
  const scaleToFit = Math.min(
    boundsWidth > safeRoomWidth ? safeRoomWidth / boundsWidth : 1,
    boundsDepth > safeRoomDepth ? safeRoomDepth / boundsDepth : 1,
  );

  if (scaleToFit < 1) {
    const nextWidth = roundDecimal(nextItem.widthCm * scaleToFit, 1);
    const nextDepth = roundDecimal(nextItem.depthCm * scaleToFit, 1);
    nextItem = {
      ...nextItem,
      widthCm: nextWidth,
      depthCm: nextItem.kind === "circle" ? nextWidth : nextDepth,
    };
  }

  const fittedBounds = getFurnitureBounds(nextItem);
  const fittedWidth = fittedBounds.maxX - fittedBounds.minX;
  const fittedDepth = fittedBounds.maxY - fittedBounds.minY;
  let dx = 0;
  let dy = 0;

  if (fittedWidth > safeRoomWidth) {
    dx = (safeRoomWidth - fittedWidth) / 2 - fittedBounds.minX;
  } else if (fittedBounds.minX < 0) {
    dx = -fittedBounds.minX;
  } else if (fittedBounds.maxX > safeRoomWidth) {
    dx = safeRoomWidth - fittedBounds.maxX;
  }

  if (fittedDepth > safeRoomDepth) {
    dy = (safeRoomDepth - fittedDepth) / 2 - fittedBounds.minY;
  } else if (fittedBounds.minY < 0) {
    dy = -fittedBounds.minY;
  } else if (fittedBounds.maxY > safeRoomDepth) {
    dy = safeRoomDepth - fittedBounds.maxY;
  }

  return {
    ...nextItem,
    xCm: roundDecimal(nextItem.xCm + dx, 1),
    yCm: roundDecimal(nextItem.yCm + dy, 1),
  };
}

/** 真ん中を動かさずに向きを変える（xCm・yCm は左上の角なので、そのまま回すと角を軸に大きく振れる） */
function rotateFurniture(item: FurnitureItem, rotation: number): FurnitureItem {
  const before = getFurnitureBounds(item);
  const after = getFurnitureBounds({ ...item, rotation });

  return {
    ...item,
    rotation,
    xCm: roundDecimal(item.xCm + before.centerX - after.centerX, 1),
    yCm: roundDecimal(item.yCm + before.centerY - after.centerY, 1),
  };
}

function isResized(before: FurnitureItem, after: FurnitureItem) {
  return before.widthCm !== after.widthCm || before.depthCm !== after.depthCm;
}

function toStagePoint(canvas: RoomCanvasLayout, item: FurnitureItem) {
  return { x: canvas.floorX + item.xCm * canvas.scale, y: canvas.floorY + item.yCm * canvas.scale };
}

function toRoomPosition(canvas: RoomCanvasLayout, xPx: number, yPx: number) {
  return {
    xCm: roundDecimal((xPx - canvas.floorX) / canvas.scale, 1),
    yCm: roundDecimal((yPx - canvas.floorY) / canvas.scale, 1),
  };
}

function App() {
  const initialLayout = useMemo(loadLayout, []);
  const isTouch = useMemo(() => window.matchMedia("(pointer: coarse)").matches, []);
  const [rooms, setRooms] = useState<RoomLayout[]>(initialLayout.rooms);
  const [activeRoomId, setActiveRoomId] = useState(initialLayout.activeRoomId);
  const [visibleRoomIds, setVisibleRoomIds] = useState<string[]>(initialLayout.visibleRoomIds);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // 動かしている最中の位置。保存は指を離してからで、ここではすき間の表示だけに使う
  const [dragPosition, setDragPosition] = useState<{ id: string; xCm: number; yCm: number } | null>(null);
  const [keepFurnitureInside, setKeepFurnitureInside] = useState(initialLayout.keepFurnitureInside);
  const [isSaveFailed, setIsSaveFailed] = useState(false);
  const [isImageSaved, setIsImageSaved] = useState(false);
  const [notice, setNotice] = useState<{ text: ReactNode; canUndo?: boolean } | null>(null);
  // 消した順。⌘Z を続けて押すと、あとに消したものから戻る
  const [deletions, setDeletions] = useState<Deletion[]>([]);
  const [customTemplate, setCustomTemplate] = useState<FurnitureTemplate>({
    label: "照明器具",
    kind: "rect",
    widthCm: 40,
    depthCm: 40,
    fill: customPalette[6].fill,
    stroke: customPalette[6].stroke,
  });

  const stageWrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const itemRefs = useRef<Record<string, Konva.Group | null>>({});
  const transformerRef = useRef<Konva.Transformer>(null);
  const roomHeadingRef = useRef<HTMLHeadingElement>(null);
  const resetDialogRef = useRef<HTMLDialogElement>(null);
  const cancelResetRef = useRef<HTMLButtonElement>(null);
  const [stageSize, setStageSize] = useState({ width: 900, height: 640 });
  const activeLayout = rooms.find((layout) => layout.id === activeRoomId) ?? rooms[0] ?? createRoomLayout(defaultRoom);
  const room = activeLayout.room;
  const items = activeLayout.items;

  useEffect(() => {
    setVisibleRoomIds((currentIds) => {
      const validIds = currentIds.filter((id) => rooms.some((layout) => layout.id === id));
      return validIds.length > 0 ? validIds : [activeRoomId];
    });
  }, [activeRoomId, rooms]);

  const setRoom = (next: Room | ((current: Room) => Room)) => {
    setRooms((currentRooms) =>
      currentRooms.map((layout) =>
        layout.id === activeRoomId
          ? {
              ...layout,
              room: typeof next === "function" ? (next as (current: Room) => Room)(layout.room) : next,
            }
          : layout,
      ),
    );
  };

  const setItems = (next: FurnitureItem[] | ((current: FurnitureItem[]) => FurnitureItem[])) => {
    setRooms((currentRooms) =>
      currentRooms.map((layout) =>
        layout.id === activeRoomId
          ? {
              ...layout,
              items: typeof next === "function" ? (next as (current: FurnitureItem[]) => FurnitureItem[])(layout.items) : next,
            }
          : layout,
      ),
    );
  };

  useLayoutEffect(() => {
    const wrap = stageWrapRef.current;
    if (!wrap) {
      return;
    }

    const updateSize = () => setStageSize({ width: wrap.clientWidth, height: wrap.clientHeight });
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ activeRoomId, rooms, visibleRoomIds, keepFurnitureInside }));
      setIsSaveFailed(false);
    } catch {
      setIsSaveFailed(true);
    }
  }, [activeRoomId, keepFurnitureInside, rooms, visibleRoomIds]);

  useEffect(() => {
    const selectedNode = selectedId ? itemRefs.current[selectedId] : null;
    if (selectedNode && transformerRef.current) {
      transformerRef.current.nodes([selectedNode]);
      transformerRef.current.getLayer()?.batchDraw();
    } else {
      transformerRef.current?.nodes([]);
    }
  }, [selectedId, items]);

  useEffect(() => {
    if (!isImageSaved) {
      return;
    }

    const timer = window.setTimeout(() => setIsImageSaved(false), 2000);
    return () => window.clearTimeout(timer);
  }, [isImageSaved]);

  useEffect(() => {
    if (!notice) {
      return;
    }

    // 指では、知らせの「元に戻す」だけが戻す手だてなので、長めに出しておく
    const timer = window.setTimeout(() => setNotice(null), notice.canUndo ? 15000 : 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const activeRoomSize = getRoomPlanSize(room);
  const roomWidth = activeRoomSize.widthCm;
  const roomDepth = activeRoomSize.depthCm;
  const topCm = activeRoomSize.topCm;
  const rightCm = activeRoomSize.rightCm;
  const bottomCm = activeRoomSize.bottomCm;
  const leftCm = activeRoomSize.leftCm;
  const isFourSideMode = activeRoomSize.isFourSideMode;
  const drawableRoomWidth = activeRoomSize.drawableWidth;
  const drawableRoomDepth = activeRoomSize.drawableDepth;

  // 部屋より大きい家具は、収めるために縮む。黙って大きさが変わらないように知らせる
  const reportShrunk = (before: FurnitureItem[], after: FurnitureItem[]) => {
    const shrunk = after.filter((item, index) => isResized(before[index], item));
    if (shrunk.length > 0) {
      const names = shrunk.map((item) => `${item.label}（${formatSize(item.widthCm, item.depthCm)}）`).join("、");
      setNotice({ text: `部屋に入りきらないので縮めました\n${names}` });
    } else {
      setNotice((current) => (current?.canUndo ? current : null));
    }
  };

  useEffect(() => {
    if (!keepFurnitureInside) {
      return;
    }

    const nextItems = items.map((item) => fitFurnitureInsideRoom(item, drawableRoomWidth, drawableRoomDepth));
    const hasChanged = nextItems.some(
      (item, index) => item.xCm !== items[index].xCm || item.yCm !== items[index].yCm || isResized(items[index], item),
    );

    if (hasChanged) {
      setItems(nextItems);
      reportShrunk(items, nextItems);
    }
  }, [activeRoomId, drawableRoomDepth, drawableRoomWidth, keepFurnitureInside]);

  const canvasRooms = useMemo<RoomCanvasLayout[]>(() => {
    const visibleRooms = rooms.filter((layout) => visibleRoomIds.includes(layout.id));
    const shownRooms = visibleRooms.length > 0 ? visibleRooms : [activeLayout];
    const isNarrow = stageSize.width < 620;
    // 壁の外に寸法の札が入る余白。狭い画面の左右だけは、札を壁に重ねて図を大きく取る
    const paddingX = isNarrow ? 22 : 84;
    const paddingY = isNarrow ? 34 : 56;
    const roomGap = stageSize.width < 760 ? 24 : 48;
    const sizes = shownRooms.map((layout) => getRoomPlanSize(layout.room));
    const totalWidth = sizes.reduce((sum, size) => sum + size.drawableWidth, 0);
    const maxDepth = Math.max(...sizes.map((size) => size.drawableDepth), 1);
    const availableWidth = stageSize.width - paddingX * 2 - roomGap * Math.max(0, shownRooms.length - 1);
    const availableHeight = stageSize.height - paddingY * 2;
    const scale = Math.max(0.01, Math.min(3, availableWidth / Math.max(totalWidth, 1), availableHeight / maxDepth));
    const totalFloorWidth = totalWidth * scale + roomGap * Math.max(0, shownRooms.length - 1);
    let cursorX = Math.max(paddingX, (stageSize.width - totalFloorWidth) / 2);

    return shownRooms.map((roomLayout, index) => {
      const size = sizes[index];
      const floorWidth = size.drawableWidth * scale;
      const floorHeight = size.drawableDepth * scale;
      const floorY = Math.max(paddingY, (stageSize.height - floorHeight) / 2);
      const canvas = {
        layoutId: roomLayout.id,
        room: roomLayout.room,
        items: roomLayout.items,
        scale,
        floorX: cursorX,
        floorY,
        floorWidth,
        floorHeight,
        roomWidth: size.drawableWidth,
        roomDepth: size.drawableDepth,
        floorPoints: [] as number[],
      };
      canvas.floorPoints = getFloorPoints(roomLayout.room, canvas);
      cursorX += floorWidth + roomGap;
      return canvas;
    });
  }, [activeLayout, rooms, stageSize, visibleRoomIds]);

  const layout =
    canvasRooms.find((canvas) => canvas.layoutId === activeRoomId) ??
    canvasRooms[0] ??
    ({
      layoutId: activeRoomId,
      room,
      items,
      scale: 1,
      floorX: 0,
      floorY: 0,
      floorWidth: drawableRoomWidth,
      floorHeight: drawableRoomDepth,
      roomWidth: drawableRoomWidth,
      roomDepth: drawableRoomDepth,
      floorPoints: [],
    } satisfies RoomCanvasLayout);

  const savedSelectedItem = items.find((item) => item.id === selectedId);
  const selectedItem = savedSelectedItem && { ...savedSelectedItem, ...(dragPosition?.id === selectedId && dragPosition) };
  const selectedGaps = selectedItem ? getGapMetrics(selectedItem, drawableRoomWidth, drawableRoomDepth) : null;
  const selectedFurnitureGaps = selectedItem
    ? items
        .filter((item) => item.id !== selectedItem.id)
        .map((item) => getFurnitureGap(selectedItem, item))
        .sort((a, b) => a.distanceScore - b.distanceScore)
    : [];
  // ほかの部屋の上を運んでいる間は、元の部屋の壁までの線を出さない
  const isSelectedOverRoom =
    selectedGaps !== null &&
    selectedGaps.bounds.centerX >= 0 &&
    selectedGaps.bounds.centerX <= drawableRoomWidth &&
    selectedGaps.bounds.centerY >= 0 &&
    selectedGaps.bounds.centerY <= drawableRoomDepth;
  const savedGaps = savedSelectedItem && getGapMetrics(savedSelectedItem, drawableRoomWidth, drawableRoomDepth);
  const isSelectedOutside =
    savedGaps !== undefined && [savedGaps.left, savedGaps.right, savedGaps.top, savedGaps.bottom].some((gap) => gap < -0.1);
  const roomSummary = isFourSideMode
    ? `上${roundDecimal(topCm, 1)}・右${roundDecimal(rightCm, 1)}・下${roundDecimal(bottomCm, 1)}・左${formatCm(leftCm)}`
    : formatSize(roomWidth, roomDepth);

  // つまみは四隅を基本にし、辺のつまみは家具が画面で十分に大きいときだけ出す（小さい家具がつまみで埋まるため）
  const minSidePx = isTouch ? 72 : 36;
  const enabledAnchors = ["top-left", "top-right", "bottom-left", "bottom-right"];
  if (selectedItem && selectedItem.kind !== "circle") {
    if (selectedItem.widthCm * layout.scale >= minSidePx) {
      enabledAnchors.push("bottom-center", ...(isTouch ? [] : ["top-center"]));
    }
    if (selectedItem.depthCm * layout.scale >= minSidePx) {
      enabledAnchors.push("middle-left", "middle-right");
    }
  }

  const placeInRoom = (item: FurnitureItem, widthCm = drawableRoomWidth, depthCm = drawableRoomDepth) => {
    if (!keepFurnitureInside) {
      return item;
    }

    const placedItem = fitFurnitureInsideRoom(item, widthCm, depthCm);
    reportShrunk([item], [placedItem]);
    return placedItem;
  };

  const addFurniture = (template: FurnitureTemplate) => {
    const offset = items.length * 12;
    const item = placeInRoom({
      ...template,
      id: `${template.label}-${crypto.randomUUID()}`,
      xCm: Math.max(0, roundDecimal(drawableRoomWidth / 2 - template.widthCm / 2 + offset, 1)),
      yCm: Math.max(0, roundDecimal(drawableRoomDepth / 2 - template.depthCm / 2 + offset, 1)),
      rotation: 0,
    });

    setItems((current) => [...current, item]);
    setSelectedId(item.id);
  };

  const addCustomFurniture = () => {
    addFurniture({
      ...customTemplate,
      label: customTemplate.label.trim() || "名称未設定",
      depthCm: customTemplate.kind === "circle" ? customTemplate.widthCm : customTemplate.depthCm,
    });
  };

  const updateItem = (nextItem: FurnitureItem) => {
    const placedItem = placeInRoom(nextItem);
    setItems((current) => current.map((item) => (item.id === placedItem.id ? placedItem : item)));
    return placedItem;
  };

  const handleFurnitureDragEnd = (source: RoomCanvasLayout, item: FurnitureItem, xPx: number, yPx: number) => {
    setDragPosition(null);

    // 家具の真ん中がある部屋に置く。どの部屋の上でもなければ、元の部屋に戻す
    const { centerX, centerY } = getFurnitureBounds({ ...item, ...toRoomPosition(source, xPx, yPx) });
    const centerXPx = source.floorX + centerX * source.scale;
    const centerYPx = source.floorY + centerY * source.scale;
    const target =
      canvasRooms.find(
        (canvas) =>
          centerXPx >= canvas.floorX &&
          centerXPx <= canvas.floorX + canvas.floorWidth &&
          centerYPx >= canvas.floorY &&
          centerYPx <= canvas.floorY + canvas.floorHeight,
      ) ?? source;
    const placedItem = placeInRoom({ ...item, ...toRoomPosition(target, xPx, yPx) }, target.roomWidth, target.roomDepth);

    if (target.layoutId === source.layoutId) {
      setRooms((currentRooms) =>
        currentRooms.map((layout) =>
          layout.id === source.layoutId
            ? {
                ...layout,
                items: layout.items.map((currentItem) => (currentItem.id === item.id ? placedItem : currentItem)),
              }
            : layout,
        ),
      );
      return toStagePoint(target, placedItem);
    }

    setRooms((currentRooms) =>
      currentRooms.map((layout) => {
        if (layout.id === source.layoutId) {
          return { ...layout, items: layout.items.filter((currentItem) => currentItem.id !== item.id) };
        }

        if (layout.id === target.layoutId) {
          return { ...layout, items: layout.items.concat(placedItem) };
        }

        return layout;
      }),
    );
    setActiveRoomId(target.layoutId);
    setSelectedId(item.id);
    return toStagePoint(target, placedItem);
  };

  const project = { rooms, activeRoomId, visibleRoomIds };
  const setProject = (next: typeof project) => {
    setRooms(next.rooms);
    setActiveRoomId(next.activeRoomId);
    setVisibleRoomIds(next.visibleRoomIds);
    if (next.activeRoomId !== activeRoomId) {
      setSelectedId(null);
    }
  };

  const reportDeletion = (deletion: Deletion, name: string) => {
    setDeletions([...deletions, deletion]);
    setNotice({
      // 1 行に入らないときは、「削除しました」の前で折る
      text: (
        <>
          <span className="inline-block">「{name}」を</span>
          <span className="inline-block">削除しました</span>
        </>
      ),
      canUndo: true,
    });
  };

  const deleteSelected = () => {
    const index = items.findIndex((item) => item.id === selectedId);
    if (index < 0) {
      return;
    }

    const item = items[index];
    setItems((current) => current.filter((currentItem) => currentItem.id !== item.id));
    setSelectedId(null);
    reportDeletion({ kind: "item", item, roomId: activeRoomId, index }, item.label);
  };

  const undoLastDeletion = () => {
    const deletion = deletions[deletions.length - 1];
    if (!deletion) {
      return;
    }

    setDeletions(deletions.slice(0, -1));
    setNotice(null);
    if (deletion.kind === "room") {
      setProject(undoDeletion(project, deletion));
      return;
    }

    // 消したあとに部屋を小さくしていたら、いまの大きさに収めて戻す
    const size = getRoomPlanSize(rooms.find((layout) => layout.id === deletion.roomId)!.room);
    const item = placeInRoom(deletion.item, size.drawableWidth, size.drawableDepth);
    setProject(undoDeletion(project, { ...deletion, item }));
    setSelectedId(item.id);
  };

  const resetActiveRoom = () => {
    setRoom(defaultRoom);
    setItems([]);
    setSelectedId(null);
  };

  const saveCopyAndResetActiveRoom = () => {
    const copyRoom = {
      ...room,
      name: `${room.name || "無題の部屋"} 保存コピー`,
    };
    const copiedLayout: RoomLayout = {
      id: crypto.randomUUID(),
      room: copyRoom,
      items: items.map((item) => ({ ...item, id: `${item.label}-${crypto.randomUUID()}` })),
    };

    setRooms((currentRooms) =>
      currentRooms
        .map((layout) => (layout.id === activeRoomId ? { ...layout, room: defaultRoom, items: [] } : layout))
        .concat(copiedLayout),
    );
    setSelectedId(null);
  };

  const addRoom = () => {
    const nextRoom = createRoomLayout({
      ...defaultRoom,
      name: `部屋 ${rooms.length + 1}`,
    });
    setRooms((currentRooms) => currentRooms.concat(nextRoom));
    setActiveRoomId(nextRoom.id);
    setVisibleRoomIds((currentIds) => currentIds.concat(nextRoom.id));
    setSelectedId(null);
  };

  const switchRoom = (id: string) => {
    setActiveRoomId(id);
    setVisibleRoomIds((currentIds) => (currentIds.includes(id) ? currentIds : currentIds.concat(id)));
    setSelectedId(null);
  };

  const hideRoom = (id: string) => {
    const nextIds = visibleRoomIds.filter((currentId) => currentId !== id);
    setVisibleRoomIds(nextIds);
    // いまの部屋を隠したら、見えている部屋に移る（見えない部屋に家具を足してしまわないように）
    if (id === activeRoomId) {
      switchRoom(nextIds[0]);
    }
  };

  const exportCanvasImage = () => {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }

    // つまみは画像に入れない。スマホの小さな図でも、横 1600px ほどの読める画像にする
    transformerRef.current?.hide();
    const dataUrl = stage.toDataURL({ pixelRatio: Math.max(2, 1600 / stage.width()), mimeType: "image/png" });
    transformerRef.current?.show();
    const link = document.createElement("a");
    const fileName = `${(room.name || "room-layout").replace(/[\\/:*?"<>|]/g, "_")}.png`;
    link.href = dataUrl;
    link.download = fileName;
    link.click();
    setIsImageSaved(true);
  };

  const moveRoom = (id: string, direction: -1 | 1) => {
    setRooms((currentRooms) => {
      const fromIndex = currentRooms.findIndex((layout) => layout.id === id);
      const toIndex = fromIndex + direction;

      if (fromIndex < 0 || toIndex < 0 || toIndex >= currentRooms.length) {
        return currentRooms;
      }

      const nextRooms = [...currentRooms];
      const [movedRoom] = nextRooms.splice(fromIndex, 1);
      nextRooms.splice(toIndex, 0, movedRoom);
      return nextRooms;
    });
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : document.body;
      // 入力中や、確認の窓が出ている間は消さない
      if (!target.closest("input, select, dialog") && (event.key === "Delete" || event.key === "Backspace")) {
        deleteSelected();
      }

      // 文字の欄では、打った文字を戻す操作になる
      const isUndo = (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "z";
      if (isUndo && !target.closest("input:not([type='checkbox']), dialog")) {
        event.preventDefault();
        undoLastDeletion();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // 図に触れたら、打ちかけの数字を先に決める（スマホの文字入力も閉じる）
  const leaveField = () => {
    if (document.activeElement instanceof HTMLInputElement) {
      document.activeElement.blur();
    }
  };

  const deselectOnFloor = (event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (event.target === event.target.getStage()) {
      setSelectedId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#eef0e9] text-slate-800">
      <a href="#main" className="skip-link">
        本文へ
      </a>
      <header className="border-b border-stone-300 bg-[#f8f6ef]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 py-2 md:px-5">
          <h1 className="flex items-center gap-2 whitespace-nowrap text-[clamp(16px,5vw,24px)] font-black text-slate-900">
            部屋レイアウト
            <span className="rounded border border-[#9b4f20] px-1.5 text-xs font-bold leading-5 text-[#9b4f20]">Beta</span>
          </h1>
          <button type="button" onClick={exportCanvasImage} className="btn btn-sm btn-line">
            {isImageSaved ? <Check size={18} aria-hidden /> : <Download size={18} aria-hidden />}
            <span aria-live="polite">{isImageSaved ? "保存しました" : "画像を保存"}</span>
          </button>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-[1440px] px-3 pb-10 outline-none md:px-5">
        <p className="py-2 text-sm leading-6 text-slate-600 md:py-3">
          <span className="block text-balance md:inline">実寸の比率で家具を並べて、置き心地を試せます。</span>
          <span className="block text-balance md:inline">配置は、このブラウザーに自動で保存されます。</span>
        </p>
        {isSaveFailed && (
          <p role="alert" className="warning mb-4">
            いまの配置を保存できませんでした。ページを閉じると消えるので、「画像を保存」で残してください。ブラウザーの設定で、サイトのデータの保存を止めていないかも確かめてください。
          </p>
        )}

        <div className="workspace">
          <section className="plan" aria-labelledby="room-name">
            <div className="flex min-h-[62px] items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <h2 id="room-name" ref={roomHeadingRef} tabIndex={-1} className="truncate font-bold text-slate-900">
                  {room.name || "無題の部屋"}
                </h2>
                <p className="truncate text-sm text-slate-600" aria-live="polite">
                  {selectedItem
                    ? `選択中：${selectedItem.label} ${formatSize(selectedItem.widthCm, selectedItem.depthCm)}`
                    : `${roomSummary}・家具 ${items.length}点`}
                </p>
              </div>
              {selectedItem ? (
                <button
                  type="button"
                  onClick={() => {
                    deleteSelected();
                    roomHeadingRef.current?.focus({ preventScroll: true });
                  }}
                  className="btn btn-sm btn-danger"
                >
                  <Trash2 size={18} aria-hidden />
                  削除
                </button>
              ) : (
                !isFourSideMode && (
                  <span className="whitespace-nowrap text-sm text-slate-600">1マス 50cm</span>
                )
              )}
            </div>
            <div ref={stageWrapRef} className="plan-stage">
              <div
                role="img"
                aria-label={`${room.name || "無題の部屋"}の平面図。${roomSummary}。${
                  items.length > 0 ? `${items.map((item) => item.label).join("、")}を置いています。` : "家具はまだありません。"
                }`}
              >
                <Stage
                  ref={stageRef}
                  width={stageSize.width}
                  height={stageSize.height}
                  onMouseDown={leaveField}
                  onTouchStart={leaveField}
                  onClick={deselectOnFloor}
                  onTap={deselectOnFloor}
                >
                  {/* 床は触っても反応しない層に置く。指で図の空いた所を払ったときに、ページが流れるようにするため */}
                  <Layer listening={false}>
                    <Rect x={0} y={0} width={stageSize.width} height={stageSize.height} fill="#dfe4dd" />
                    {canvasRooms.map((roomCanvas) => (
                      <Group key={roomCanvas.layoutId}>
                        <Line
                          points={roomCanvas.floorPoints}
                          closed
                          fill="#f4f3ee"
                          stroke="#b9b6aa"
                          strokeWidth={2}
                          shadowColor="rgba(31,41,55,0.18)"
                          shadowBlur={18}
                          shadowOffsetY={8}
                        />
                        {roomCanvas.room.shapeMode !== "fourSides" && (
                          <Grid
                            x={roomCanvas.floorX}
                            y={roomCanvas.floorY}
                            width={roomCanvas.floorWidth}
                            height={roomCanvas.floorHeight}
                            step={50 * roomCanvas.scale}
                          />
                        )}
                        <Line points={roomCanvas.floorPoints} closed stroke="#9f9a8d" strokeWidth={2} />
                        <Text
                          x={roomCanvas.floorX + 10}
                          y={roomCanvas.floorY + 10}
                          width={Math.max(0, roomCanvas.floorWidth - 20)}
                          text={roomCanvas.room.name || "無題の部屋"}
                          wrap="none"
                          ellipsis
                          fontFamily={CANVAS_FONT}
                          fontSize={13}
                          fontStyle="bold"
                          fill={roomCanvas.layoutId === activeRoomId ? "#285d50" : "#475569"}
                        />
                      </Group>
                    ))}
                  </Layer>

                  <Layer>
                    {/* 家具はどの部屋の床よりも上に描く。部屋から部屋へ運ぶ途中で、床の下に隠れないようにするため */}
                    {canvasRooms.flatMap((roomCanvas) =>
                      roomCanvas.items.map((item) => (
                        <Furniture
                          key={item.id}
                          item={item}
                          scale={roomCanvas.scale}
                          offsetX={roomCanvas.floorX}
                          offsetY={roomCanvas.floorY}
                          isSelected={selectedId === item.id}
                          setNode={(node) => {
                            itemRefs.current[item.id] = node;
                          }}
                          onSelect={() => {
                            setActiveRoomId(roomCanvas.layoutId);
                            setSelectedId(item.id);
                          }}
                          onDragMove={(xPx, yPx) => setDragPosition({ id: item.id, ...toRoomPosition(roomCanvas, xPx, yPx) })}
                          onDragEnd={(xPx, yPx) => handleFurnitureDragEnd(roomCanvas, item, xPx, yPx)}
                          onTransformEnd={(node) => {
                            const nextWidth = Math.max(0, roundDecimal(item.widthCm * node.scaleX(), 1));
                            const nextDepth = Math.max(0, roundDecimal(item.depthCm * node.scaleY(), 1));
                            const placedItem = updateItem({
                              ...item,
                              ...toRoomPosition(roomCanvas, node.x(), node.y()),
                              widthCm: nextWidth,
                              depthCm: item.kind === "circle" ? nextWidth : nextDepth,
                              rotation: roundDecimal(node.rotation(), 1),
                            });

                            node.scale({ x: 1, y: 1 });
                            node.position(toStagePoint(roomCanvas, placedItem));
                          }}
                        />
                      )),
                    )}

                    {selectedGaps && isSelectedOverRoom && (
                      <GapGuides
                        gaps={selectedGaps}
                        scale={layout.scale}
                        offsetX={layout.floorX}
                        offsetY={layout.floorY}
                        roomWidth={drawableRoomWidth}
                        roomDepth={drawableRoomDepth}
                        stageWidth={stageSize.width}
                      />
                    )}

                    <Transformer
                      ref={transformerRef}
                      visible={!selectedId || dragPosition?.id !== selectedId}
                      ignoreStroke
                      padding={isTouch ? 8 : 0}
                      rotateEnabled={selectedItem?.kind !== "circle"}
                      rotateAnchorOffset={isTouch ? 20 : 40}
                      rotationSnaps={[0, 90, 180, 270]}
                      centeredScaling={false}
                      enabledAnchors={enabledAnchors}
                      anchorSize={isTouch ? 14 : 10}
                      anchorStyleFunc={(anchor) => styleAnchor(anchor, isTouch)}
                      borderStroke="#c35f39"
                      anchorStroke="#c35f39"
                      anchorFill="#fff7ed"
                      boundBoxFunc={(oldBox, newBox) => {
                        if (newBox.width < MIN_TRANSFORM_SIZE_PX || newBox.height < MIN_TRANSFORM_SIZE_PX) {
                          return oldBox;
                        }
                        return newBox;
                      }}
                    />
                  </Layer>
                </Stage>
              </div>
              <div role="status">
                {notice && (
                  <div className="plan-notice">
                    <p>{notice.text}</p>
                    {notice.canUndo && (
                      <button
                        type="button"
                        onClick={() => {
                          undoLastDeletion();
                          roomHeadingRef.current?.focus({ preventScroll: true });
                        }}
                        className="btn btn-sm btn-line"
                      >
                        <Undo2 size={18} aria-hidden />
                        元に戻す
                      </button>
                    )}
                  </div>
                )}
              </div>
              {items.length === 0 && layout.floorWidth >= 220 && (
                <p
                  className="plan-hint"
                  style={{ left: layout.floorX, top: layout.floorY, width: layout.floorWidth, height: layout.floorHeight }}
                >
                  「家具を置く」から選ぶと、
                  <br />
                  ここに置けます
                </p>
              )}
            </div>
          </section>

          <div className="panels">
            <Panel title="家具を置く">
              <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-2">
                {templates.map((template) => (
                  <button key={template.label} type="button" onClick={() => addFurniture(template)} className="tile">
                    <FurnitureIcon template={template} />
                    <span>
                      {template.label}
                      <span className="block font-normal text-slate-600">{formatSize(template.widthCm, template.depthCm)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </Panel>

            <Panel title="ほかの家具を作る" defaultOpen={false}>
              <div className="grid gap-3">
                <TextField
                  label="家具の名前"
                  value={customTemplate.label}
                  onChange={(label) => setCustomTemplate((current) => ({ ...current, label }))}
                />
                <div className="choices" role="group" aria-label="家具の形">
                  {[
                    { kind: "rect" as const, label: "四角" },
                    { kind: "circle" as const, label: "円" },
                    { kind: "ellipse" as const, label: "楕円" },
                  ].map((option) => (
                    <button
                      key={option.kind}
                      type="button"
                      aria-pressed={customTemplate.kind === option.kind}
                      onClick={() =>
                        setCustomTemplate((current) => ({
                          ...current,
                          kind: option.kind,
                          depthCm: option.kind === "circle" ? current.widthCm : current.depthCm,
                        }))
                      }
                      className="btn btn-sm"
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 items-start gap-2">
                  <NumberField
                    label={customTemplate.kind === "circle" ? "直径 cm" : "幅 cm"}
                    {...SIZE_RANGE}
                    value={customTemplate.widthCm}
                    onChange={(value) =>
                      setCustomTemplate((current) => ({
                        ...current,
                        widthCm: value,
                        depthCm: current.kind === "circle" ? value : current.depthCm,
                      }))
                    }
                  />
                  <NumberField
                    label="奥行き cm"
                    {...SIZE_RANGE}
                    value={customTemplate.depthCm}
                    disabled={customTemplate.kind === "circle"}
                    onChange={(value) => setCustomTemplate((current) => ({ ...current, depthCm: value }))}
                  />
                </div>
                <div className="grid grid-cols-4 gap-2" role="group" aria-label="家具の色">
                  {customPalette.map((color) => {
                    const isPicked = customTemplate.fill === color.fill;
                    return (
                      <button
                        key={color.fill}
                        type="button"
                        aria-label={color.name}
                        aria-pressed={isPicked}
                        onClick={() => setCustomTemplate((current) => ({ ...current, fill: color.fill, stroke: color.stroke }))}
                        className="btn btn-sm"
                        style={{ backgroundColor: color.fill, borderColor: isPicked ? "#1f2937" : color.stroke }}
                      >
                        {isPicked && <Check size={20} strokeWidth={3} aria-hidden />}
                      </button>
                    );
                  })}
                </div>
                <button type="button" onClick={addCustomFurniture} className="btn btn-fill">
                  <Plus size={18} aria-hidden />
                  この家具を置く
                </button>
              </div>
            </Panel>

            <Panel title="選んだ家具">
              {items.length > 0 ? (
                <div>
                  <label htmlFor="selected-furniture" className="block text-sm font-bold text-slate-600">
                    家具
                  </label>
                  <select
                    id="selected-furniture"
                    value={selectedId ?? ""}
                    onChange={(event) => setSelectedId(event.target.value || null)}
                    className="field mt-1"
                  >
                    <option value="">図の家具を押すか、ここから選ぶ</option>
                    {items.map((item, index) => (
                      <option key={item.id} value={item.id}>{`${index + 1}. ${item.label}`}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <p className="note">家具を置くと、ここで位置・大きさ・向きを変えられます。</p>
              )}
              {selectedItem && selectedGaps && (
                <div className="mt-3 grid gap-3">
                  {isSelectedOutside && (
                    <p className="warning">
                      部屋からはみ出しています（下のマイナスが、はみ出した長さです）。「家具を部屋の中に収める」にチェックを入れると、中に戻ります。
                    </p>
                  )}
                  <div className="grid grid-cols-2 items-start gap-2">
                    {/* 回した家具では xCm・yCm が左上の端と合わないので、壁からの距離で見せて、ずらす分だけ足す */}
                    <NumberField
                      label="左の壁から cm"
                      {...POSITION_RANGE}
                      value={selectedGaps.left}
                      onChange={(value) =>
                        updateItem({ ...selectedItem, xCm: roundDecimal(selectedItem.xCm + value - selectedGaps.left, 1) })
                      }
                    />
                    <NumberField
                      label="上の壁から cm"
                      {...POSITION_RANGE}
                      value={selectedGaps.top}
                      onChange={(value) =>
                        updateItem({ ...selectedItem, yCm: roundDecimal(selectedItem.yCm + value - selectedGaps.top, 1) })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-3 items-start gap-2">
                    <NumberField
                      label="幅 cm"
                      {...SIZE_RANGE}
                      value={selectedItem.widthCm}
                      onChange={(value) =>
                        updateItem({
                          ...selectedItem,
                          widthCm: value,
                          depthCm: selectedItem.kind === "circle" ? value : selectedItem.depthCm,
                        })
                      }
                    />
                    <NumberField
                      label="奥行き cm"
                      {...SIZE_RANGE}
                      value={selectedItem.depthCm}
                      disabled={selectedItem.kind === "circle"}
                      onChange={(value) => updateItem({ ...selectedItem, depthCm: value })}
                    />
                    <NumberField
                      label="向き 度"
                      {...ANGLE_RANGE}
                      value={selectedItem.rotation}
                      disabled={selectedItem.kind === "circle"}
                      onChange={(value) => updateItem(rotateFurniture(selectedItem, value))}
                    />
                  </div>
                  <p className="note">
                    {selectedItem.kind === "circle"
                      ? "図のつまみで、大きさを変えられます。"
                      : "図のつまみは、四角が大きさ、丸が向き。"}
                  </p>
                  <div>
                    <h3 className="mb-1 text-sm font-bold text-slate-600">壁までのすき間</h3>
                    <dl className="grid grid-cols-2 gap-2">
                      <Info label="左" value={formatCm(selectedGaps.left)} tone={selectedGaps.left < 0 ? "warn" : "default"} />
                      <Info label="右" value={formatCm(selectedGaps.right)} tone={selectedGaps.right < 0 ? "warn" : "default"} />
                      <Info label="上" value={formatCm(selectedGaps.top)} tone={selectedGaps.top < 0 ? "warn" : "default"} />
                      <Info label="下" value={formatCm(selectedGaps.bottom)} tone={selectedGaps.bottom < 0 ? "warn" : "default"} />
                    </dl>
                    {selectedItem.rotation % 90 !== 0 && (
                      <p className="note mt-1">斜めの家具は、いちばん外側の角で測ります。</p>
                    )}
                  </div>
                  {selectedFurnitureGaps.length > 0 && (
                    <div>
                      <h3 className="mb-1 text-sm font-bold text-slate-600">ほかの家具までのすき間</h3>
                      <ul className="divide-y divide-stone-300 rounded border border-stone-300 bg-white px-3">
                        {selectedFurnitureGaps.map((gap) => (
                          <li key={gap.id} className="flex flex-wrap justify-between gap-x-3 py-2">
                            <span>{gap.label}</span>
                            <span className="font-bold">
                              {[
                                gap.horizontalLabel && `${gap.horizontalLabel}に ${formatCm(gap.horizontalValue)}`,
                                gap.verticalLabel && `${gap.verticalLabel}に ${formatCm(gap.verticalValue)}`,
                              ]
                                .filter(Boolean)
                                .join("・") || "重なっています"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </Panel>

            <Panel
              title="部屋の設定"
              action={
                <button
                  type="button"
                  onClick={() => {
                    resetDialogRef.current?.showModal();
                    cancelResetRef.current?.focus();
                  }}
                  className="btn btn-sm btn-gray"
                >
                  <RotateCcw size={18} aria-hidden />
                  リセット
                </button>
              }
            >
              <div className="grid gap-3">
                <TextField label="部屋の名前" value={room.name} onChange={(name) => setRoom((current) => ({ ...current, name }))} />
                <div className="choices" role="group" aria-label="部屋の形">
                  <button
                    type="button"
                    aria-pressed={!isFourSideMode}
                    onClick={() => {
                      // もう一度押したときに、入れた大きさを書き換えない
                      if (isFourSideMode) {
                        setRoom((current) => ({
                          ...current,
                          shapeMode: "rectangle",
                          widthCm: Math.max(current.topCm, current.bottomCm),
                          depthCm: roundDecimal((current.leftCm + current.rightCm) / 2, 1),
                        }));
                      }
                    }}
                    className="btn btn-sm"
                  >
                    長方形
                  </button>
                  <button
                    type="button"
                    aria-pressed={isFourSideMode}
                    onClick={() => {
                      if (!isFourSideMode) {
                        setRoom((current) => ({
                          ...current,
                          shapeMode: "fourSides",
                          topCm: current.widthCm,
                          bottomCm: current.widthCm,
                          leftCm: current.depthCm,
                          rightCm: current.depthCm,
                        }));
                      }
                    }}
                    className="btn btn-sm"
                  >
                    四辺を別々に
                  </button>
                </div>
                <div className="grid grid-cols-2 items-start gap-2">
                  {(isFourSideMode
                    ? ([
                        ["上の辺 cm", "topCm"],
                        ["右の辺 cm", "rightCm"],
                        ["下の辺 cm", "bottomCm"],
                        ["左の辺 cm", "leftCm"],
                      ] as const)
                    : ([
                        ["幅 cm", "widthCm"],
                        ["奥行き cm", "depthCm"],
                      ] as const)
                  ).map(([label, side]) => (
                    <NumberField
                      key={side}
                      label={label}
                      {...SIZE_RANGE}
                      value={room[side]}
                      onChange={(value) => setRoom((current) => ({ ...current, [side]: value }))}
                    />
                  ))}
                </div>
                {isFourSideMode && Math.abs(leftCm - rightCm) > 1 && (
                  <p className="warning">
                    左右の辺の長さが違うので、図は奥行きを平均の{formatCm(activeRoomSize.planDepth)}にした台形で描いています。
                  </p>
                )}
              </div>
            </Panel>

            <Panel
              title={`部屋一覧（${rooms.length}）`}
              action={
                <button type="button" onClick={addRoom} className="btn btn-sm btn-line">
                  <Plus size={18} aria-hidden />
                  部屋を追加
                </button>
              }
            >
              <ul className="grid grid-cols-1 gap-2">
                {rooms.map((layout, index) => {
                  const name = layout.room.name || `部屋 ${index + 1}`;
                  const isActive = layout.id === activeRoomId;
                  const isVisible = visibleRoomIds.includes(layout.id);
                  return (
                    <li
                      key={layout.id}
                      className={`flex items-center rounded border ${
                        isActive ? "border-[#337563] bg-[#e7f0eb] shadow-[inset_0_0_0_1px_#337563]" : "border-stone-400 bg-white"
                      }`}
                    >
                      {rooms.length > 1 && (
                        <input
                          type="checkbox"
                          aria-label={`${name}を図に出す`}
                          checked={isVisible}
                          disabled={isVisible && visibleRoomIds.length === 1}
                          onChange={(event) => (event.target.checked ? switchRoom(layout.id) : hideRoom(layout.id))}
                          className="check"
                        />
                      )}
                      <button
                        type="button"
                        aria-current={isActive}
                        onClick={() => switchRoom(layout.id)}
                        className="btn min-h-[60px] min-w-0 flex-1 flex-col items-start gap-0 px-3 py-1.5"
                      >
                        <span className="whitespace-normal break-keep text-left leading-snug">{name}</span>
                        <span className="text-sm font-normal text-slate-600">家具 {layout.items.length}点</span>
                      </button>
                      {rooms.length > 1 && (
                        <button
                          type="button"
                          aria-label={`${name}を削除`}
                          onClick={() => {
                            const [next, deletion] = deleteRoom(project, layout.id);
                            setProject(next);
                            reportDeletion(deletion, name);
                            roomHeadingRef.current?.focus({ preventScroll: true });
                          }}
                          className="btn px-3 text-slate-600"
                        >
                          <Trash2 size={18} aria-hidden />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              {rooms.length > 1 && <p className="note mt-2">チェックを入れた部屋が、図に並びます。家具は部屋から部屋へ動かせます。</p>}
              <label className="mt-2 flex cursor-pointer items-center pr-3 text-[15px]">
                <input
                  type="checkbox"
                  checked={keepFurnitureInside}
                  onChange={(event) => setKeepFurnitureInside(event.target.checked)}
                  className="check"
                />
                家具を部屋の中に収める
              </label>
            </Panel>

            <Panel title="これから追加する予定" defaultOpen={false}>
              <p className="note">3D での表示、部屋どうしの結合、家具の素材の変更</p>
            </Panel>
          </div>
        </div>
      </main>

      <dialog
        ref={resetDialogRef}
        className="dialog"
        aria-labelledby="reset-title"
        onClose={(event) => {
          const choice = event.currentTarget.returnValue;
          event.currentTarget.returnValue = "";
          if (choice === "copy") {
            saveCopyAndResetActiveRoom();
          } else if (choice === "reset") {
            resetActiveRoom();
          }
        }}
      >
        <h2 id="reset-title" className="text-lg font-bold">
          この部屋をリセットしますか？
        </h2>
        <p className="note mt-2">
          部屋の設定と家具の配置が、最初の状態に戻ります。残しておきたいときは、コピーを部屋一覧に保存してからリセットできます。
        </p>
        <form method="dialog" className="mt-5 grid gap-2">
          <button value="copy" className="btn btn-fill">
            <Save size={18} aria-hidden />
            コピーを保存してリセット
          </button>
          <button value="reset" className="btn btn-danger">
            <RotateCcw size={18} aria-hidden />
            保存せずにリセット
          </button>
          <button ref={cancelResetRef} className="btn btn-gray">
            キャンセル
          </button>
        </form>
      </dialog>
    </div>
  );
}

function Panel({
  title,
  action,
  defaultOpen = true,
  children,
}: {
  title: string;
  action?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const bodyId = useId();

  return (
    <section className="card">
      <div className="flex items-center justify-between gap-2">
        <h2>
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={bodyId}
            onClick={() => setIsOpen((current) => !current)}
            className="btn px-1"
          >
            <ChevronRight size={18} className="fold-mark" aria-hidden />
            {title}
          </button>
        </h2>
        {action}
      </div>
      <div id={bodyId} className="fold" data-open={isOpen}>
        <div>
          <div className="pt-2">{children}</div>
        </div>
      </div>
    </section>
  );
}

/** 置いたときの形と大きさを、どの家具も同じ縮尺の小さな図で見せる */
function FurnitureIcon({ template }: { template: FurnitureTemplate }) {
  const width = template.widthCm / 5;
  const height = template.depthCm / 5;
  const paint = { fill: template.fill, stroke: template.stroke, strokeWidth: 1.5 };

  return (
    <svg viewBox="-16 -11 32 22" width="32" height="22" aria-hidden="true">
      {template.kind === "rect" ? (
        <rect x={-width / 2} y={-height / 2} width={width} height={height} rx="1.5" {...paint} />
      ) : (
        <ellipse rx={width / 2} ry={height / 2} {...paint} />
      )}
    </svg>
  );
}

function Info({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "warn" }) {
  return (
    <div className="flex items-baseline justify-between gap-2 rounded border border-stone-300 bg-white px-3 py-2">
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className={`font-bold ${tone === "warn" ? "text-[#a9474c]" : "text-slate-800"}`}>{value}</dd>
    </div>
  );
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-sm font-bold text-slate-600">
      {label}
      <input autoComplete="off" value={value} onChange={(event) => onChange(event.target.value)} className="field mt-1" />
    </label>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  disabled = false,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const id = useId();
  // 打っている途中の文字。Enter を押すか欄を離れるまで図に出さない（「300」の「3」で、家具が 3cm の部屋に合わせて縮んでしまうため）
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? String(value);
  const nextValue = Number(text.normalize("NFKC"));
  const isEmpty = text.trim() === "";
  const isInvalid = !isEmpty && !(nextValue >= min && nextValue <= max);

  const commit = () => {
    if (draft !== null && !isEmpty && !isInvalid) {
      onChange(nextValue);
    }
    setDraft(null);
  };

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-bold text-slate-600">
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        enterKeyHint="done"
        autoComplete="off"
        value={text}
        disabled={disabled}
        aria-invalid={isInvalid}
        aria-describedby={isInvalid ? `${id}-error` : undefined}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing && !isInvalid) {
            commit();
          }
        }}
        className="field mt-1"
      />
      {isInvalid && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-[#a9474c]">
          {min}〜{max} まで
        </p>
      )}
    </div>
  );
}

function Grid({ x, y, width, height, step }: { x: number; y: number; width: number; height: number; step: number }) {
  const lines = [];
  for (let currentX = x + step; currentX < x + width; currentX += step) {
    lines.push(<Rect key={`v-${currentX}`} x={currentX} y={y} width={1} height={height} fill="#dedbd1" />);
  }
  for (let currentY = y + step; currentY < y + height; currentY += step) {
    lines.push(<Rect key={`h-${currentY}`} x={x} y={currentY} width={width} height={1} fill="#dedbd1" />);
  }
  return <>{lines}</>;
}

function GapGuides({
  gaps,
  scale,
  offsetX,
  offsetY,
  roomWidth,
  roomDepth,
  stageWidth,
}: {
  gaps: GapMetrics;
  scale: number;
  offsetX: number;
  offsetY: number;
  roomWidth: number;
  roomDepth: number;
  stageWidth: number;
}) {
  const toPxX = (value: number) => offsetX + value * scale;
  const toPxY = (value: number) => offsetY + value * scale;
  const bounds = gaps.bounds;
  const centerY = Math.min(Math.max(bounds.centerY, 8), roomDepth - 8);
  const centerX = Math.min(Math.max(bounds.centerX, 8), roomWidth - 8);

  return (
    <>
      {gaps.right > 0.5 && (
        <DimensionLine
          x1={toPxX(bounds.maxX)}
          y1={toPxY(centerY)}
          x2={toPxX(roomWidth)}
          y2={toPxY(centerY)}
          label={formatCm(gaps.right)}
          labelX={toPxX(roomWidth) + 44}
          labelY={toPxY(centerY)}
          stageWidth={stageWidth}
        />
      )}
      {gaps.left > 0.5 && (
        <DimensionLine
          x1={toPxX(0)}
          y1={toPxY(centerY)}
          x2={toPxX(bounds.minX)}
          y2={toPxY(centerY)}
          label={formatCm(gaps.left)}
          labelX={toPxX(0) - 44}
          labelY={toPxY(centerY)}
          stageWidth={stageWidth}
        />
      )}
      {gaps.top > 0.5 && (
        <DimensionLine
          x1={toPxX(centerX)}
          y1={toPxY(0)}
          x2={toPxX(centerX)}
          y2={toPxY(bounds.minY)}
          label={formatCm(gaps.top)}
          labelX={toPxX(centerX)}
          labelY={toPxY(0) - 22}
          stageWidth={stageWidth}
        />
      )}
      {gaps.bottom > 0.5 && (
        <DimensionLine
          x1={toPxX(centerX)}
          y1={toPxY(bounds.maxY)}
          x2={toPxX(centerX)}
          y2={toPxY(roomDepth)}
          label={formatCm(gaps.bottom)}
          labelX={toPxX(centerX)}
          labelY={toPxY(roomDepth) + 22}
          stageWidth={stageWidth}
        />
      )}
    </>
  );
}

function DimensionLine({
  x1,
  y1,
  x2,
  y2,
  label,
  labelX,
  labelY,
  stageWidth,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  labelX: number;
  labelY: number;
  stageWidth: number;
}) {
  const isHorizontal = Math.abs(y2 - y1) < Math.abs(x2 - x1);
  const labelWidth = label.length * 8 + 14;
  const labelHeight = 20;
  // 狭い画面では、札が図の外に出て切れないように内側へ寄せる
  const textX = Math.min(Math.max(labelX, labelWidth / 2 + 2), stageWidth - labelWidth / 2 - 2);
  const textY = labelY;
  const tick = 6;

  return (
    <Group listening={false}>
      <Line points={[x1, y1, x2, y2]} stroke="#c35f39" strokeWidth={2} dash={[7, 5]} />
      <Line points={isHorizontal ? [x1, y1 - tick, x1, y1 + tick] : [x1 - tick, y1, x1 + tick, y1]} stroke="#c35f39" strokeWidth={2} />
      <Line points={isHorizontal ? [x2, y2 - tick, x2, y2 + tick] : [x2 - tick, y2, x2 + tick, y2]} stroke="#c35f39" strokeWidth={2} />
      <Rect
        x={textX - labelWidth / 2}
        y={textY - labelHeight / 2}
        width={labelWidth}
        height={labelHeight}
        fill="#fff7ed"
        stroke="#c35f39"
        strokeWidth={1}
        cornerRadius={4}
      />
      <Text
        x={textX - labelWidth / 2}
        y={textY - 6}
        width={labelWidth}
        text={label}
        wrap="none"
        align="center"
        fontFamily={CANVAS_FONT}
        fontSize={12}
        fontStyle="bold"
        fill="#9b4f20"
      />
    </Group>
  );
}

/** 回すつまみを丸くして見分け、指のときは押せる広さを家具の外側へ広げる（内側は家具を動かすために空けておく） */
function styleAnchor(anchor: Konva.Rect, isTouch: boolean) {
  const name = anchor.name();
  const size = anchor.width();

  if (name.includes("rotater")) {
    anchor.cornerRadius(size / 2);
    anchor.fill("#c35f39");
  }

  if (!isTouch) {
    return;
  }

  const reach = 30;
  const [left, right] = name.includes("left") ? [reach, 0] : name.includes("right") ? [0, reach] : [reach / 2, reach / 2];
  const [top, bottom] = name.includes("top") ? [reach, 0] : name.includes("bottom") ? [0, reach] : [reach / 2, reach / 2];
  anchor.hitStrokeWidth(0);
  anchor.hitFunc((context, shape) => {
    context.beginPath();
    context.rect(-left, -top, size + left + right, size + top + bottom);
    context.closePath();
    context.fillStrokeShape(shape);
  });
}

/** 家具を置くときの、少し行き過ぎてから落ち着くばね */
function placeEasing(time: number, begin: number, change: number, duration: number) {
  if (time >= duration) {
    return begin + change;
  }

  const seconds = time / 1000;
  return begin + change * (1 - Math.exp(-15 * seconds) * (Math.cos(13 * seconds) + (15 / 13) * Math.sin(13 * seconds)));
}

function Furniture({
  item,
  scale,
  offsetX,
  offsetY,
  isSelected,
  setNode,
  onSelect,
  onDragMove,
  onDragEnd,
  onTransformEnd,
}: {
  item: FurnitureItem;
  scale: number;
  offsetX: number;
  offsetY: number;
  isSelected: boolean;
  setNode: (node: Konva.Group | null) => void;
  onSelect: () => void;
  onDragMove: (xPx: number, yPx: number) => void;
  /** 置き終わる位置を返す */
  onDragEnd: (xPx: number, yPx: number) => { x: number; y: number };
  onTransformEnd: (node: Konva.Group) => void;
}) {
  const nodeRef = useRef<Konva.Group | null>(null);
  const tweenRef = useRef<Konva.Tween | null>(null);
  const [isLifted, setIsLifted] = useState(false);
  const width = Math.max(0, item.widthCm) * scale;
  const height = Math.max(0, item.depthCm) * scale;
  const x = offsetX + item.xCm * scale;
  const y = offsetY + item.yCm * scale;
  const restRef = useRef({ x, y });
  restRef.current = { x, y };
  const labelFontSize = Math.max(12, Math.min(16, width / 7));
  const shapeProps = {
    fill: item.fill,
    stroke: isSelected ? "#c35f39" : item.stroke,
    strokeWidth: isSelected ? 3 : 2,
    ...(isLifted && { shadowColor: "#1f2937", shadowOpacity: 0.3, shadowBlur: 16, shadowOffsetY: 8 }),
  };

  const stopSettling = () => {
    tweenRef.current?.destroy();
    tweenRef.current = null;
  };

  // 離した所から、置き終わる位置へ落ち着かせる
  const settle = (node: Konva.Group, rest: { x: number; y: number }) => {
    stopSettling();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      node.position(rest);
      return;
    }

    tweenRef.current = new Konva.Tween({
      node,
      ...rest,
      duration: 0.35,
      easing: placeEasing,
      onFinish: () => {
        stopSettling();
        // 落ち着く途中で部屋の並びや大きさが変わっていたら、新しい位置に合わせる
        node.position(restRef.current);
      },
    });
    tweenRef.current.play();
  };

  // 足したばかりの家具（足すと必ず選ばれる）は、少し上から置く
  useEffect(() => {
    if (isSelected && nodeRef.current) {
      nodeRef.current.y(y - 16);
      settle(nodeRef.current, { x, y });
    }
    return stopSettling;
  }, []);

  const setCursor = (cursor: string) => {
    const container = nodeRef.current?.getStage()?.container();
    if (container) {
      container.style.cursor = cursor;
    }
  };

  return (
    <Group
      ref={(node) => {
        nodeRef.current = node;
        setNode(node);
      }}
      x={x}
      y={y}
      width={width}
      height={height}
      rotation={item.rotation}
      draggable
      onMouseDown={onSelect}
      onTouchStart={onSelect}
      onMouseEnter={() => setCursor("grab")}
      onMouseLeave={() => setCursor("")}
      onDragStart={() => {
        stopSettling();
        setIsLifted(true);
        setCursor("grabbing");
      }}
      onDragMove={(event) => onDragMove(event.target.x(), event.target.y())}
      onDragEnd={(event) => {
        setIsLifted(false);
        setCursor("grab");
        settle(event.target as Konva.Group, onDragEnd(event.target.x(), event.target.y()));
      }}
      onTransformEnd={(event) => onTransformEnd(event.target as Konva.Group)}
    >
      {item.kind === "rect" && <Rect width={width} height={height} cornerRadius={4} {...shapeProps} />}
      {item.kind === "circle" && <Circle x={width / 2} y={height / 2} radius={width / 2} {...shapeProps} />}
      {item.kind === "ellipse" && (
        <Ellipse x={width / 2} y={height / 2} radiusX={width / 2} radiusY={height / 2} {...shapeProps} />
      )}
      {/* 小さい家具では名前が形からはみ出す。つまみの枠まで広がらないよう、大きさを持たない図形として描く */}
      <Shape
        listening={false}
        sceneFunc={(context) => {
          context.setAttr("font", `bold ${labelFontSize}px ${CANVAS_FONT}`);
          context.setAttr("textAlign", "center");
          context.setAttr("textBaseline", "middle");
          // 家具の枠線と重なっても読めるように、白く縁取る
          context.setAttr("lineJoin", "round");
          context.setAttr("lineWidth", 4);
          context.setAttr("strokeStyle", "rgba(255, 255, 255, 0.85)");
          context.strokeText(item.label, width / 2, height / 2);
          context.setAttr("fillStyle", "#1f2937");
          context.fillText(item.label, width / 2, height / 2);
        }}
      />
    </Group>
  );
}

export default App;
