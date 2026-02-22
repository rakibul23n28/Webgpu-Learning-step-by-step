import { vec2 } from "gl-matrix";
import { Color } from "./Color";
import { Rect } from "./rect";
import { ShapeRenderer } from "./shape-renderer";
import { SoundManager } from "./sound-manager";

const SIZE = 8;

export class ShapeEntity {
  public position: vec2;
  public velocity: vec2;
  public size: number;
  public color: Color;

  // Reusable Rect to avoid GC pressure during draw calls
  private static readonly DRAW_RECT = new Rect(0, 0, 0, 0);

  // Pre-calculated base speed to avoid division in the update loop
  public speed: number = 0.5;

  constructor(
    x: number,
    y: number,
    color: Color,
    private gameHeight: number,
    private gameWidth: number,
  ) {
    this.position = vec2.fromValues(x, y);
    this.size = SIZE + Math.random() * 2;
    this.color = color;

    // Direct initialization of velocity using a random unit vector
    const angle = Math.random() * Math.PI * 2;
    const moveMagnitude = 0.5;
    this.velocity = vec2.fromValues(
      Math.cos(angle) * moveMagnitude,
      Math.sin(angle) * moveMagnitude,
    );
  }

  // Getters remain for external logic, but internal logic uses vec2 directly
  get x(): number {
    return this.position[0];
  }
  get y(): number {
    return this.position[1];
  }

  /**
   * Updates position and handles collisions.
   * @returns true if the entity hit the bottom boundary.
   */
  public update(dt: number, boundary: Rect): boolean {
    // 1. Move: position += velocity * (speed * dt)
    vec2.scaleAndAdd(
      this.position,
      this.position,
      this.velocity,
      this.speed * dt,
    );

    let hitBottom = false;
    let collided = false;

    // 2. Horizontal Boundary (minX/maxX)
    const maxX = boundary.x + boundary.width - this.size;
    if (this.position[0] <= boundary.x) {
      this.position[0] = boundary.x;
      this.velocity[0] *= -1;
      collided = true;
    } else if (this.position[0] >= maxX) {
      this.position[0] = maxX;
      this.velocity[0] *= -1;
      collided = true;
    }

    // 3. Vertical Boundary (minY/maxY)
    const maxY = boundary.y + boundary.height - this.size;
    if (this.position[1] <= boundary.y) {
      this.position[1] = boundary.y;
      this.velocity[1] *= -1;
      collided = true;
    } else if (this.position[1] >= maxY) {
      this.position[1] = maxY;
      this.velocity[1] *= -1;
      collided = true;
      hitBottom = true;
    }

    // 4. Sound Trigger (Single call per update to save overhead)
    if (collided) {
      SoundManager.playFor("bounce", 0.1, 1.0);
    }

    return hitBottom;
  }

  /**
   * Renders the entity using a reused Rect instance to save memory.
   */
  public draw(shapeRenderer: ShapeRenderer): void {
    const r = ShapeEntity.DRAW_RECT;
    r.x = this.position[0];
    r.y = this.position[1];
    r.width = this.size;
    r.height = this.size;

    shapeRenderer.drawCircle(r, this.color);
  }
}
