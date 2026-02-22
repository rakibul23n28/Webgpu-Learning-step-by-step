import { ShapeEntity } from "./shape-entity";
import { ShapeRenderer } from "./shape-renderer";
import { Color } from "./Color";
import { Rect } from "./rect";

const MAX_SHAPES = 10000;

export class ShapeManager {
  private shapes: ShapeEntity[] = [];
  public borderWidth: number = 1; // Increased slightly for visibility
  public openingSize: number = 0.25;
  public rotationSpeed: number = 0.0002;
  private gapRotation: number = 0;

  private static readonly REUSABLE_RECT = new Rect(0, 0, 0, 0);
  private static readonly ESCAPE_RECT = new Rect(-5000, -5000, 10000, 10000);
  private static readonly BORDER_COLOR = new Color(0.0, 0.9, 1.0, 1.0);
  private static readonly BG_COLOR = new Color(0, 0, 0, 1.0);

  constructor(
    private boundary: Rect,
    private gameWidth: number,
    private gameHeight: number,
  ) {
    this.spawnShape(
      this.boundary.x + this.boundary.width / 2,
      this.boundary.y + this.boundary.height / 2,
    );
  }

  private spawnShape(x: number, y: number) {
    if (this.shapes.length >= MAX_SHAPES) return;
    const randomColor = new Color(
      Math.random(),
      Math.random(),
      Math.random(),
      1.0,
    );
    this.shapes.push(
      new ShapeEntity(x, y, randomColor, this.gameHeight, this.gameWidth),
    );
  }

  public get countShape(): number {
    return this.shapes.length;
  }

  private isInGap(
    dist: number,
    perimeter: number,
    shapeSize: number = 0,
  ): boolean {
    if (this.openingSize <= 0) return false;
    const gapLen = perimeter * this.openingSize;
    const center = (this.gapRotation % 1) * perimeter;
    const effectiveGap = Math.max(0, gapLen - shapeSize);

    const start = center - effectiveGap / 2;
    const end = center + effectiveGap / 2;

    if (start < 0) {
      return dist > start + perimeter || dist < end;
    } else if (end > perimeter) {
      return dist > start || dist < end - perimeter;
    }
    return dist > start && dist < end;
  }

  private getExactDistOnPerimeter(px: number, py: number): number {
    const { x, y, width: w, height: h } = this.boundary;
    const cx = Math.max(x, Math.min(x + w, px));
    const cy = Math.max(y, Math.min(y + h, py));

    const dTop = Math.abs(cy - y);
    const dBottom = Math.abs(cy - (y + h));
    const dLeft = Math.abs(cx - x);
    const dRight = Math.abs(cx - (x + w));

    const minDist = Math.min(dTop, dBottom, dLeft, dRight);
    if (minDist === dTop) return cx - x;
    if (minDist === dRight) return w + (cy - y);
    if (minDist === dBottom) return w + h + (x + w - cx);
    return w + h + w + (y + h - cy);
  }

  private drawRotatingBorder(shapeRenderer: ShapeRenderer, color: Color) {
    const { x, y, width: w, height: h } = this.boundary;
    const perimeter = 2 * (w + h);
    const segmentCount = 200;
    const step = perimeter / segmentCount;
    const r = ShapeManager.REUSABLE_RECT;
    const bw = this.borderWidth;

    for (let i = 0; i < segmentCount; i++) {
      const dist = i * step;
      if (!this.isInGap(dist, perimeter, 0)) {
        // Precise side calculations to ensure alignment
        if (dist < w) {
          // Top Side
          const sw = Math.min(step, w - dist);
          r.set(x + dist, y, sw, bw);
        } else if (dist < w + h) {
          // Right Side
          const offset = dist - w;
          const sh = Math.min(step, h - offset);
          r.set(x + w - bw, y + offset, bw, sh);
        } else if (dist < 2 * w + h) {
          // Bottom Side
          const offset = dist - (w + h);
          const sw = Math.min(step, w - offset);
          r.set(x + w - offset - sw, y + h - bw, sw, bw);
        } else {
          // Left Side
          const offset = dist - (2 * w + h);
          const sh = Math.min(step, h - offset);
          r.set(x, y + h - offset - sh, bw, sh + 0.5);
        }
        shapeRenderer.drawRect(r, color);
      }
    }
  }

  public update(dt: number): void {
    this.gapRotation += dt * this.rotationSpeed;
    const { x, y, width: w, height: h } = this.boundary;
    const perimeter = 2 * (w + h);

    const innerBoundary = ShapeManager.REUSABLE_RECT;
    innerBoundary.set(
      x + this.borderWidth,
      y + this.borderWidth,
      w - this.borderWidth * 2,
      h - this.borderWidth * 2,
    );

    for (let i = this.shapes.length - 1; i >= 0; i--) {
      const shape = this.shapes[i];
      const pos = shape.position;

      // 1. Off-screen Cleanup
      if (
        pos[0] < -200 ||
        pos[0] > this.gameWidth + 200 ||
        pos[1] < -200 ||
        pos[1] > this.gameHeight + 200
      ) {
        this.shapes[i] = this.shapes[this.shapes.length - 1];
        this.shapes.pop();
        continue;
      }

      // 2. World Border Hit Detection -> Spawn 2
      const hitWorldX = pos[0] <= 0 || pos[0] >= this.gameWidth - shape.size;
      const hitWorldY = pos[1] <= 0 || pos[1] >= this.gameHeight - shape.size;

      if (hitWorldX || hitWorldY) {
        this.spawnShape(x + w / 2, y + h / 2);
        this.spawnShape(x + w / 2, y + h / 2);
        this.shapes[i] = this.shapes[this.shapes.length - 1];
        this.shapes.pop();
        continue;
      }

      // 3. Wall Collision / Gap Logic
      const minX = innerBoundary.x;
      const maxX = innerBoundary.x + innerBoundary.width - shape.size;
      const minY = innerBoundary.y;
      const maxY = innerBoundary.y + innerBoundary.height - shape.size;

      const isOutside =
        pos[0] < minX - 1 ||
        pos[0] > maxX + 1 ||
        pos[1] < minY - 1 ||
        pos[1] > maxY + 1;

      if (isOutside) {
        shape.update(dt, ShapeManager.ESCAPE_RECT);
      } else {
        const nextX = pos[0] + shape.velocity[0] * dt * shape.speed;
        const nextY = pos[1] + shape.velocity[1] * dt * shape.speed;
        const isHittingWall =
          nextX <= minX || nextX >= maxX || nextY <= minY || nextY >= maxY;

        if (isHittingWall) {
          const dist = this.getExactDistOnPerimeter(
            nextX + shape.size / 2,
            nextY + shape.size / 2,
          );
          if (this.isInGap(dist, perimeter, shape.size)) {
            shape.update(dt, ShapeManager.ESCAPE_RECT);
          } else {
            shape.update(dt, innerBoundary);
          }
        } else {
          shape.update(dt, innerBoundary);
        }
      }
    }

    if (this.shapes.length === 0) {
      this.spawnShape(x + w / 2, y + h / 2);
    }
  }

  public draw(shapeRenderer: ShapeRenderer): void {
    shapeRenderer.drawRect(this.boundary, ShapeManager.BG_COLOR);

    for (let i = 0; i < this.shapes.length; i++) {
      this.shapes[i].draw(shapeRenderer);
    }

    this.drawRotatingBorder(shapeRenderer, ShapeManager.BORDER_COLOR);
  }
}
