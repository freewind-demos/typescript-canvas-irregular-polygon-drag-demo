interface Point {
  x: number;
  y: number;
}

interface IrregularPolygon {
  /** 外边界：简单闭合多边形 */
  outer: Point[];
  /**
   * 洞：每个洞为简单闭合多边形，须完全落在外轮廓「填充区域」内部，洞与洞不相交。
   * 若洞的环整体落在外轮廓之外，Canvas evenodd 会把它画成单独一块实心（像外岛的错觉）。
   * 命中：在外轮廓内且不在任一洞内（对轮廓与各洞分别做射线法）。
   */
  holes: Point[][];
  color: string;
}

const canvasMaybe = document.getElementById('canvas');
if (!canvasMaybe || !(canvasMaybe instanceof HTMLCanvasElement)) {
  throw new Error('未找到 id 为 canvas 的元素');
}
const canvasEl: HTMLCanvasElement = canvasMaybe;

const ctxMaybe = canvasEl.getContext('2d');
if (!ctxMaybe) {
  throw new Error('无法获取 2D 渲染上下文');
}
const ctx: CanvasRenderingContext2D = ctxMaybe;

const cw = canvasEl.width;
const ch = canvasEl.height;
const cx = cw / 2;
const cy = ch / 2;

/**
 * 相对画布中心的简单多边形：含 L 形内凹、类 Z 的台阶与多处 reflex 顶点，用于压测射线法与拖曳。
 * （正交折线闭合，边不相交）
 */
const outerOffsets: Point[] = [
  { x: -90, y: -80 },
  { x: 30, y: -80 },
  { x: 30, y: -30 },
  { x: 60, y: -30 },
  { x: 60, y: 0 },
  { x: 90, y: 0 },
  { x: 90, y: 80 },
  { x: -10, y: 80 },
  { x: -10, y: 30 },
  { x: -90, y: 30 },
];

/**
 * 底部实心臂内的唯一矩形洞（相对中心）。
 * 须满足 x > -10：外轮廓在 y∈(30,80) 时左缘为 x=-10，其左侧不在多边形内，洞若放在左侧会被画成「外岛」。
 */
const holeOffsets: Point[] = [
  { x: 4, y: 44 },
  { x: 72, y: 44 },
  { x: 72, y: 72 },
  { x: 4, y: 72 },
];

const polygon: IrregularPolygon = {
  outer: outerOffsets.map((o) => ({ x: cx + o.x, y: cy + o.y })),
  holes: [holeOffsets.map((o) => ({ x: cx + o.x, y: cy + o.y }))],
  color: '#e94560',
};

let isDragging = false;
let lastDragCanvasPos: Point | null = null;

/**
 * 射线法（ray casting / even-odd rule）：判断点是否在简单多边形内部。
 * 从点 p 向右发射一条水平射线，统计与多边形边的交点个数；奇数次为内，偶数次为外。
 */
function pointInPolygon(p: Point, vertices: Point[]): boolean {
  const n = vertices.length;
  if (n < 3) {
    return false;
  }
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = vertices[i].x;
    const yi = vertices[i].y;
    const xj = vertices[j].x;
    const yj = vertices[j].y;
    const dy = yj - yi;
    if (dy === 0) {
      continue;
    }
    if ((yi > p.y) === (yj > p.y)) {
      continue;
    }
    const xIntersect = xi + ((p.y - yi) / dy) * (xj - xi);
    if (p.x < xIntersect) {
      inside = !inside;
    }
  }
  return inside;
}

/** 洞环重心（用于判断整环是否在外轮廓内） */
function ringCentroid(vertices: Point[]): Point {
  let sx = 0;
  let sy = 0;
  for (const v of vertices) {
    sx += v.x;
    sy += v.y;
  }
  const n = vertices.length;
  return { x: sx / n, y: sy / n };
}

/**
 * 只保留「洞环重心在外轮廓内」的洞，用于绘制与命中。
 * 若某洞环整体落在外轮廓外，evenodd 会多画一块独立实心（外岛）；不加入复合路径即可不画出来。
 */
function holesContainedInOuter(poly: IrregularPolygon): Point[][] {
  return poly.holes.filter((hole) => {
    if (hole.length < 3) {
      return false;
    }
    return pointInPolygon(ringCentroid(hole), poly.outer);
  });
}

/** 带洞区域：在外轮廓内且不在任一洞内（各环均为简单多边形时成立） */
function pointInPolygonWithHoles(p: Point, poly: IrregularPolygon): boolean {
  if (!pointInPolygon(p, poly.outer)) {
    return false;
  }
  for (const hole of holesContainedInOuter(poly)) {
    if (pointInPolygon(p, hole)) {
      return false;
    }
  }
  return true;
}

function translatePolygon(poly: IrregularPolygon, dx: number, dy: number): void {
  for (const v of poly.outer) {
    v.x += dx;
    v.y += dy;
  }
  for (const hole of poly.holes) {
    for (const v of hole) {
      v.x += dx;
      v.y += dy;
    }
  }
}

function appendClosedRing(context: CanvasRenderingContext2D, vertices: Point[]): void {
  if (vertices.length < 3) {
    return;
  }
  context.moveTo(vertices[0].x, vertices[0].y);
  for (let i = 1; i < vertices.length; i++) {
    context.lineTo(vertices[i].x, vertices[i].y);
  }
  context.closePath();
}

function drawPolygonPath(context: CanvasRenderingContext2D, poly: IrregularPolygon): void {
  if (poly.outer.length < 3) {
    return;
  }
  context.beginPath();
  appendClosedRing(context, poly.outer);
  for (const hole of holesContainedInOuter(poly)) {
    appendClosedRing(context, hole);
  }
}

/** 静止时：带光晕 */
function drawIdle(
  context: CanvasRenderingContext2D,
  cv: HTMLCanvasElement,
  poly: IrregularPolygon,
): void {
  context.clearRect(0, 0, cv.width, cv.height);

  drawPolygonPath(context, poly);
  context.fillStyle = poly.color;
  context.fill('evenodd');

  context.shadowColor = poly.color;
  context.shadowBlur = 20;
  drawPolygonPath(context, poly);
  context.fill('evenodd');
  context.shadowBlur = 0;
}

/** 拖动中：单层填充、无 shadow */
function drawDragging(
  context: CanvasRenderingContext2D,
  cv: HTMLCanvasElement,
  poly: IrregularPolygon,
): void {
  context.clearRect(0, 0, cv.width, cv.height);
  context.shadowBlur = 0;
  drawPolygonPath(context, poly);
  context.fillStyle = poly.color;
  context.fill('evenodd');
}

/**
 * 指针坐标换算到 canvas 像素坐标（与 path/clearRect 一致）。
 */
function getCanvasPos(e: MouseEvent, cv: HTMLCanvasElement): Point {
  const rect = cv.getBoundingClientRect();
  const rw = rect.width || 1;
  const rh = rect.height || 1;
  const sx = cv.width / rw;
  const sy = cv.height / rh;
  return {
    x: (e.clientX - rect.left) * sx,
    y: (e.clientY - rect.top) * sy,
  };
}

function setCanvasCursor(e: MouseEvent): void {
  if (isDragging) {
    canvasEl.style.cursor = 'grabbing';
    return;
  }
  const pos = getCanvasPos(e, canvasEl);
  canvasEl.style.cursor = pointInPolygonWithHoles(pos, polygon) ? 'grab' : 'default';
}

canvasEl.addEventListener('mousedown', (e: MouseEvent) => {
  const pos = getCanvasPos(e, canvasEl);
  if (pointInPolygonWithHoles(pos, polygon)) {
    isDragging = true;
    lastDragCanvasPos = pos;
  }
  setCanvasCursor(e);
});

canvasEl.addEventListener('mousemove', (e: MouseEvent) => {
  if (isDragging && lastDragCanvasPos !== null) {
    const pos = getCanvasPos(e, canvasEl);
    const dx = pos.x - lastDragCanvasPos.x;
    const dy = pos.y - lastDragCanvasPos.y;
    lastDragCanvasPos = pos;
    translatePolygon(polygon, dx, dy);
    drawDragging(ctx, canvasEl, polygon);
    setCanvasCursor(e);
    return;
  }
  setCanvasCursor(e);
});

canvasEl.addEventListener('mouseup', (e: MouseEvent) => {
  const wasDragging = isDragging;
  isDragging = false;
  lastDragCanvasPos = null;
  if (wasDragging) {
    drawIdle(ctx, canvasEl, polygon);
  }
  setCanvasCursor(e);
});

canvasEl.addEventListener('mouseleave', () => {
  const wasDragging = isDragging;
  isDragging = false;
  lastDragCanvasPos = null;
  if (wasDragging) {
    drawIdle(ctx, canvasEl, polygon);
  }
  canvasEl.style.cursor = 'default';
});

drawIdle(ctx, canvasEl, polygon);
