# Canvas：不规则多边形拖动与点在多边形内判断

## 简介

在 2D Canvas 上绘制一个**不规则简单多边形**（边不自交），用**射线法**判断指针是否在多边形内部，仅在内部按下时可拖曳，拖曳时按指针位移**平移**整个多边形。实现方式与「可拖圆形」demo 类似，只是把「到圆心距离 ≤ 半径」换成「射线法」。

## 快速开始

### 环境要求

- Node.js（建议 18+）
- pnpm

### 运行

```bash
cd typescript-canvas-irregular-polygon-drag-demo
pnpm install
pnpm dev
```

## 概念讲解

### 第一部分：多边形怎么画

顶点按顺序存入数组，用 `moveTo` 第一个点、`lineTo` 后续点，最后 `closePath()` 再 `fill()`。顶点顺序决定了边的连接方式，必须形成一条闭合环路。

### 第二部分：射线法（点在多边形内）

对平面上的一个点 `p`，向右（x 正方向）作一条**水平射线**，统计这条射线与多边形各边的**交点个数**（注意：一般约定只统计严格穿过边的情形，水平边需单独处理，本 demo 跳过水平边以避免歧义）。

- 若交点个数为**奇数**，认为点在多边形**内部**；
- 若为**偶数**，认为在**外部**。

这就是常见的 even-odd 规则在简单多边形上的实现。代码里对每条边 `(i, j)`，若射线与该边所在直线相交且交点在 `p` 右侧，则翻转 `inside` 标志。

核心循环逻辑如下（与 `src/main.ts` 中一致）：

```typescript
function pointInPolygon(p: Point, vertices: Point[]): boolean {
  const n = vertices.length;
  if (n < 3) return false;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = vertices[i].x, yi = vertices[i].y;
    const xj = vertices[j].x, yj = vertices[j].y;
    const dy = yj - yi;
    if (dy === 0) continue;
    if ((yi > p.y) === (yj > p.y)) continue;
    const xIntersect = xi + ((p.y - yi) / dy) * (xj - xi);
    if (p.x < xIntersect) inside = !inside;
  }
  return inside;
}
```

### 第三部分：拖曳

在 `mousedown` 时若 `pointInPolygon` 为真，进入拖曳状态，并记录当前画布坐标 `lastDragCanvasPos`。`mousemove` 时用当前坐标与上一帧坐标之差 `(dx, dy)`，对所有顶点执行 `x += dx; y += dy`。这样形状不会「跳到」指针中心，而是跟随指针移动，手感与常见拖曳一致。

### 第四部分：坐标与 CSS 缩放

画布可能有 CSS 显示尺寸与 `width`/`height` 属性不一致的情况，需用 `getBoundingClientRect` 把 `clientX/clientY` 换算到与 `canvas` 内部像素一致的坐标，否则命中判断会错位。本 demo 使用与圆形 demo 相同的 `getCanvasPos` 换算方式。

## 完整示例

可运行代码见仓库内 `src/main.ts` 与 `index.html`。

## 注意事项

- 多边形应为**简单多边形**（边不相交）。自交多边形用射线法需要更谨慎的规则或换用绕数（winding number）等算法。
- 点在边上的边界情况，不同实现可能算内或算外；对拖曳交互通常可接受。
- 若仅需与 `fill` 完全一致，也可用 `Path2D` + `CanvasRenderingContext2D.isPointInPath()`，由浏览器按填充规则判断；本 demo 显式实现射线法便于对照理解。

## 完整讲解（中文）

这个 demo 要做三件事：画出一块不规则的色块、判断鼠标是不是点在色块里、在色块里按下时拖动整块。

画不规则多边形，就是按顺序给定一圈顶点，用线段把它们首尾接起来。我们这里用七个顶点，故意做得不对称，这样一眼能看出不是矩形或正多边形。

判断「点是不是在里边」，圆形可以用距离，多边形常用**射线法**。想象从鼠标位置往右画一条水平射线，看这条线和多边形的边碰了几次。每穿过一条边，就在「内」「外」之间切换一次，所以最后碰了奇数次就是在里面，偶数次就是在外面。程序里对每一条边算：这条边和那条水平射线有没有交点，交点是不是在鼠标右边，如果是，就把「在内」的标志翻一下。水平边容易造成重复计数，所以代码里跳过 `dy === 0` 的边，这是常见简化写法。

拖动的时候，不要每一帧都把整个图形中心对齐到鼠标（那样也可以，但手感不同）。这里记录上一帧鼠标在画布上的位置，这一帧用当前位置减去上一帧位置得到位移，把所有顶点都加上这个位移，图形就平滑地跟着走了。

浏览器里还要注意画布可能被 CSS 缩放了，所以要把屏幕上的鼠标坐标换算成画布自己的像素坐标，否则你会感觉「明明点在形外，却还能拖」或者光标样式不对。
