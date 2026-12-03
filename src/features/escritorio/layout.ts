// Geometria da planta: salas em duas fileiras com um corredor no meio, portas
// voltadas para o corredor e rotas que passam sempre pelo corredor.
import { DIRECAO_ID, type Agent, type Room } from "./types";

export interface Point {
  x: number;
  y: number;
}
export interface RoomBox {
  room: Room;
  x: number;
  y: number;
  w: number;
  h: number;
  top: boolean;
  door: Point;
}
export interface OfficeLayout {
  w: number;
  h: number;
  corridorY: number;
  corridor: { x: number; y: number; w: number; h: number };
  rooms: RoomBox[];
  seats: Record<string, Point>;
  desks: Record<string, Point>;
  reception: Point;
  inbox: Point;
}

const RW = 250,
  RH = 190,
  CH = 70,
  PAD = 14;

export function computeLayout(rooms: Room[], agents: Agent[]): OfficeLayout {
  const ordered = [
    ...rooms.filter((r) => r.tipo === "recepcao"),
    ...rooms.filter((r) => r.tipo === "trabalho"),
    ...rooms.filter((r) => r.tipo === "direcao"),
  ];
  const cols = Math.max(2, Math.ceil(ordered.length / 2));
  const w = cols * RW + PAD * 2;
  const h = RH * 2 + CH + PAD * 2;
  const corridorY = PAD + RH + CH / 2;
  const boxes: RoomBox[] = ordered.map((room, i) => {
    const top = i < cols;
    const c = top ? i : i - cols;
    const x = PAD + c * RW;
    const y = top ? PAD : PAD + RH + CH;
    return { room, x, y, w: RW, h: RH, top, door: { x: x + RW / 2, y: top ? y + RH : y } };
  });
  const seats: Record<string, Point> = {};
  const desks: Record<string, Point> = {};
  let reception: Point = { x: 0, y: 0 };
  let inbox: Point = { x: 0, y: 0 };
  for (const b of boxes) {
    if (b.room.tipo === "recepcao") {
      reception = { x: b.x + b.w / 2, y: b.top ? b.y + 92 : b.y + b.h - 92 };
      continue;
    }
    if (b.room.tipo === "direcao") {
      const seat = { x: b.x + b.w / 2, y: b.top ? b.y + 80 : b.y + 96 };
      seats[DIRECAO_ID] = seat;
      desks[DIRECAO_ID] = { x: seat.x, y: b.top ? seat.y - 24 : seat.y + 24 };
      inbox = { x: seat.x - 40, y: b.top ? seat.y + 26 : seat.y - 26 };
      continue;
    }
    const inRoom = agents.filter((a) => a.salaId === b.room.id);
    inRoom.forEach((a, i) => {
      const col = i % 3,
        row = Math.floor(i / 3);
      const x = b.x + 45 + col * 80;
      const y = b.top ? b.y + 84 + row * 62 : b.y + b.h - 70 - row * 62;
      seats[a.id] = { x, y };
      desks[a.id] = { x, y: b.top ? y - 40 : y + 24 };
    });
  }
  return {
    w,
    h,
    corridorY,
    corridor: { x: PAD, y: PAD + RH, w: cols * RW, h: CH },
    rooms: boxes,
    seats,
    desks,
    reception,
    inbox,
  };
}

export function roomAt(l: OfficeLayout, p: Point) {
  return (
    l.rooms.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) ?? null
  );
}

/** Rota por pontos: sai da sala pela porta, anda no corredor e entra pela porta da sala de destino. */
export function route(l: OfficeLayout, from: Point, to: Point): Point[] {
  const a = roomAt(l, from),
    b = roomAt(l, to);
  if (a && b && a === b) {
    const aisle = a.top ? a.y + a.h - 22 : a.y + 22;
    return [{ x: from.x, y: aisle }, { x: to.x, y: aisle }, to];
  }
  const pts: Point[] = [];
  if (a) {
    const aisle = a.top ? a.y + a.h - 22 : a.y + 22;
    pts.push({ x: from.x, y: aisle }, { x: a.door.x, y: aisle }, { x: a.door.x, y: l.corridorY });
  } else pts.push({ x: from.x, y: l.corridorY });
  if (b) {
    const aisle = b.top ? b.y + b.h - 22 : b.y + 22;
    pts.push({ x: b.door.x, y: l.corridorY }, { x: b.door.x, y: aisle }, { x: to.x, y: aisle }, to);
  } else pts.push(to);
  return pts;
}

/** Ponto ao lado da mesa de quem recebe uma entrega. */
export function dropPoint(l: OfficeLayout, agentId: string): Point | null {
  const s = l.seats[agentId];
  if (!s) return null;
  const b = roomAt(l, s);
  return { x: s.x + 26, y: b?.top ? s.y + 10 : s.y - 10 };
}
