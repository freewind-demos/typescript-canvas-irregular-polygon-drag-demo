# Canvas：不规则多边形拖动与点在多边形内判断

## 简介

在 2D Canvas 上绘制一块**带洞的不规则区域**：外轮廓为**简单多边形**（边不自交），`holes` 可含**一个或多个**洞（本 demo 仅**一个**矩形洞；每个洞为简单闭合多边形。若某洞误放在外轮廓外，绘制与命中时会用**洞环重心**是否在外轮廓内来过滤，见下文）。用**射线法**判断指针是否落在「着色区域」内：仅在内按下时可拖曳，拖曳时按指针位移**平移**外轮廓与 `holes` 中的全部顶点（含被过滤未画的洞环）。实现思路与「可拖圆形」类似，只是把「到圆心距离 ≤ 半径」换成「点在带洞多边形内」的判断。

## 快速开始

### 环境要求

- Node.js（建议 18+）
- pnpm

### 运行

在仓库根目录进入本 demo 目录（若在 `freewind-demos` 集合中，路径一般为 `freewind-demos/typescript-canvas-irregular-polygon-drag-demo`）：

```bash
cd typescript-canvas-irregular-polygon-drag-demo
pnpm install
pnpm dev
```

浏览器会打开画布（默认 `600×400`），可拖曳红色填充区域（外轮廓减去洞）。

## 概念讲解

### 第一部分：外轮廓与洞怎么画

外边界顶点按顺序存入 `outer`，每个洞的顶点存入 `holes` 数组的一项。在一次 `beginPath()` 里先画外环（`moveTo` 第一点、`lineTo` 后续点、`closePath()`），再只对 **`holesContainedInOuter` 筛出的洞**用 `moveTo` 起新子路径，同样 `lineTo` 并 `closePath()`（重心不在外轮廓内的洞环不加入路径，避免「外岛」实心）。填充时使用 **`fill('evenodd')`**：奇偶规则下，外轮廓与有效洞组成的复合路径会得到「外减洞」的视觉效果；命中与绘制使用同一套洞环（见第三部分）。

### 第二部分：射线法（单环：点在简单多边形内）

对平面上的一个点 `p`，向右（x 正方向）作一条**水平射线**，统计这条射线与**某一闭合环**各边的**交点个数**（水平边常跳过以避免歧义，本 demo 对 `dy === 0` 的边 `continue`）。

- 若交点个数为**奇数**，认为点在该环的**有界内部**（对简单多边形即「内部」）；
- 若为**偶数**，认为在该环所围区域的**外部**。

核心循环与 `src/main.ts` 中 `pointInPolygon(p, vertices)` 一致：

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

### 第三部分：带洞时的命中（算法相对「单多边形」的变化）

**单连通、无洞时**：只需对 `outer` 调用一次 `pointInPolygon`。

**有洞时**：射线法仍然**每次只针对一个闭合环**；带洞区域的判定在 demo 里拆成两步（**非**把洞与外轮廓合并成一条自交折线再射一次线）：

1. 若 `pointInPolygon(p, outer)` 为假，点在外，不可拖。
2. 若对**任一**洞环 `pointInPolygon(p, hole)` 为真，点在洞内，视为未命中（与透明洞一致），不可拖。
3. 仅当在外轮廓内且不在任一**有效**洞内，才命中。有效洞 = `holesContainedInOuter(poly)`：洞环**重心**落在外轮廓内（与绘制时加入路径的洞一致）。

对应代码（与 `src/main.ts` 一致；`Point`、`IrregularPolygon` 类型见源码）：

```typescript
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

function holesContainedInOuter(poly: IrregularPolygon): Point[][] {
  return poly.holes.filter((hole) => {
    if (hole.length < 3) return false;
    return pointInPolygon(ringCentroid(hole), poly.outer);
  });
}

function pointInPolygonWithHoles(p: Point, poly: IrregularPolygon): boolean {
  if (!pointInPolygon(p, poly.outer)) return false;
  for (const hole of holesContainedInOuter(poly)) {
    if (pointInPolygon(p, hole)) return false;
  }
  return true;
}
```

洞与洞须**互不相交**；若洞很多，可对洞先做包围盒再调用射线法以减次数（本 demo 未做优化）。

### 第四部分：拖曳

在 `mousedown` 时若 `pointInPolygonWithHoles` 为真，进入拖曳状态，并记录 `lastDragCanvasPos`。`mousemove` 时用位移 `(dx, dy)` 对 **`outer` 的每个顶点**以及 **`poly.holes` 里每个洞的每个顶点**执行 `x += dx; y += dy`（含未参与绘制的洞环数据），整块一起平移。

### 第五部分：坐标与 CSS 缩放

画布可能有 CSS 显示尺寸与 `width`/`height` 属性不一致的情况，需用 `getBoundingClientRect` 把 `clientX/clientY` 换算到与 `canvas` 内部像素一致的坐标，否则命中判断会错位。本 demo 使用 `getCanvasPos` 换算方式。

## 完整示例

可运行代码见仓库内 `src/main.ts` 与 `index.html`。初始外轮廓为 L 形与台阶组合；**一个**矩形洞，位于**底部实心臂内**（洞必须落在外轮廓实际填充区域内部，见下条）。

## 注意事项

- **洞与「外岛」错觉**：`fill('evenodd')` 下，若某个洞的闭合环**整体落在外轮廓填充区域之外**，奇偶规则会把它当成**另一块独立实心**，看起来像旁边多出来两座「岛」，而不是多边形内部的洞。本 L 形在 `y > 30` 时左边界约为 `x = -10`，其**左侧**并不属于该多边形内部；若把洞放在 `x < -10` 的条带里，就会出现这种错觉。真洞应放在外轮廓射线法判定的**内部**区域。
- **绘制时去掉外岛**：`src/main.ts` 里对洞环做过滤——仅当**洞环重心**落在外轮廓内时，才把该环加入 `beginPath` 与命中逻辑；重心在外的环不再参与 `fill('evenodd')`，视觉上就不会多出那块「外面的岛」（与可拖区域一致）。
- 外轮廓与每个洞都应为**简单多边形**（边不自交）。自交多边形用射线法需更谨慎的规则或换用绕数（winding number）等算法。
- 点在边上的边界情况，不同实现可能算内或算外；对拖曳交互通常可接受。
- 若仅需与 `fill` 完全一致，也可用 `Path2D` + `isPointInPath()`，由浏览器按填充规则判断；本 demo 对单环显式实现射线法，带洞则用「外轮廓 + 逐有效洞」组合，便于对照理解。
- 绘制与奇偶填充：`fill('evenodd')` 与上述「先外后排除洞」的命中在正确构图下应对齐；若只用 `nonzero` 填充，需注意外环与洞环的绕向约定。

## 完整讲解（中文）

这个 demo 要做三件事：画出一块**中间能挖空**的不规则色块、判断鼠标是不是点在**可着色区域**里、在区域内按下时拖动整块（外圈和洞一起动）。

画带洞图形，就是先按顺序给定**外圈**顶点，再给定每个**洞**自己的一圈顶点。浏览器里把外环与**通过重心检测的有效洞**画进同一条路径里，用 **`evenodd`** 填充，就会得到「外面一块、中间透明洞」的效果。

判断「点是不是在可拖区域里」，无洞时只要对**外轮廓**做一次**射线法**：从鼠标往右画一条水平线，数和多边形边碰了几次，奇数次算在形内，偶数次算在形外。有洞以后，**算法上的变化**是：光判断在外轮廓里还不够，还要对**每个有效洞**再跑一次射线法——若点落在某个洞里面，虽然它也在外轮廓的「大口袋」里，但应该算在洞外（不能拖），所以要排除。也就是说：**命中 = 在外轮廓内，且不在任何一个有效洞内**。每一段仍然是对一个简单闭合环做射线法，没有改成「一条射线直接处理带洞折线」。

拖动时，上一帧和这一帧的鼠标位移要加到**所有顶点**上：外圈和 `poly.holes` 里**所有**洞的顶点都要加同样的 `dx、dy`（含未参与绘制的洞环），这样洞和边的相对位置不变，整块一起动。

浏览器里还要注意画布可能被 CSS 缩放了，要把屏幕坐标换算成画布像素，否则命中会偏。

本 demo 故意用 L 形、台阶和**一处**矩形洞，让形状有凹角也有洞，方便你验证光标和拖动是否和眼睛看到的一致。

若洞的位置放错（整洞环在外轮廓外），以前用 `evenodd` 会直接多画一块「外岛」。现在代码里用**洞环重心是否在外轮廓内**过滤：重心在外的环**不参与** `beginPath` 与扣洞命中，画面上不再多出那块岛，和「岛不可拖」一致。数据里仍可保留无效洞顶点，`translatePolygon` 仍会平移它们；若希望数据与画面完全一致，可在业务侧只存有效洞。

重心判据能去掉典型的「整环在外」外岛；若洞与外轮廓相交等复杂情况，需另做几何校验，本 demo 不覆盖。
