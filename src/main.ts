interface Point {
  x: number;
  y: number;
}

interface IrregularPolygon {
  /** 顶点按顺序连接成封闭多边形（逆时针或顺时针均可，但需为简单多边形、不自交） */
  vertices: Point[];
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

/** 相对画布中心的不规则多边形（凸凹均可，边不相交） */
const initialOffsets: Point[] = [
  { x: 0, y: -78 },
  { x: 62, y: -28 },
  { x: 52, y: 48 },
  { x: -12, y: 82 },
  { x: -68, y: 42 },
  { x: -58, y: -22 },
  { x: -22, y: -58 },
];

const polygon: IrregularPolygon = {
  vertices: initialOffsets.map((o) => ({ x: cx + o.x, y: cy + o.y })),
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

function translatePolygon(poly: IrregularPolygon, dx: number, dy: number): void {
  for (const v of poly.vertices) {
    v.x += dx;
    v.y += dy;
  }
}

function drawPolygonPath(context: CanvasRenderingContext2D, poly: IrregularPolygon): void {
  const vs = poly.vertices;
  if (vs.length === 0) {
    return;
  }
  context.beginPath();
  context.moveTo(vs[0].x, vs[0].y);
  for (let i = 1; i < vs.length; i++) {
    context.lineTo(vs[i].x, vs[i].y);
  }
  context.closePath();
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
  context.fill();

  context.shadowColor = poly.color;
  context.shadowBlur = 20;
  drawPolygonPath(context, poly);
  context.fill();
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
  context.fill();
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
  canvasEl.style.cursor = pointInPolygon(pos, polygon.vertices) ? 'grab' : 'default';
}

canvasEl.addEventListener('mousedown', (e: MouseEvent) => {
  const pos = getCanvasPos(e, canvasEl);
  if (pointInPolygon(pos, polygon.vertices)) {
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
