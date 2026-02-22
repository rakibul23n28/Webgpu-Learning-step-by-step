export class Rect {
  constructor(
    public x: number,
    public y: number,
    public width: number,
    public height: number,
  ) {}

  /**
   * Updates the rectangle's values without creating a new object.
   * Essential for performance in update/draw loops.
   */
  public set(x: number, y: number, width: number, height: number): this {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    return this;
  }

  /**
   * Returns a new Rect instance with the same values.
   */
  public copy(): Rect {
    return new Rect(this.x, this.y, this.width, this.height);
  }

  /**
   * Helper to check if a point is within this rectangle.
   */
  public contains(px: number, py: number): boolean {
    return (
      px >= this.x &&
      px <= this.x + this.width &&
      py >= this.y &&
      py <= this.y + this.height
    );
  }
}
