import { BufferUtil } from "./buffer-util";
import { Camera } from "./camera";
import { Color } from "./Color";
import { Rect } from "./rect";
import { ShapePipeline } from "./shape-pipeline";

const MAX_SHAPES = 12000;
const FLOATS_PER_VERTEX = 8;
const FLOATS_PER_SHAPE = FLOATS_PER_VERTEX * 4;

export class ShapeRenderer {
  private pipeline!: ShapePipeline;
  private indexBuffer!: GPUBuffer;
  private camera!: Camera;
  private projectionBuffer!: GPUBuffer;
  private renderPass!: GPURenderPassEncoder;

  private vertexData = new Float32Array(MAX_SHAPES * FLOATS_PER_SHAPE);
  private shapeCount = 0;
  private vertexBuffers: GPUBuffer[] = [];

  constructor(
    private device: GPUDevice,
    width: number,
    height: number,
  ) {
    this.camera = new Camera(width, height);
  }

  public initialize(
    canvasFormat: GPUTextureFormat,
    bloomFormat: GPUTextureFormat,
  ) {
    this.projectionBuffer = BufferUtil.createUniformBuffer(
      new Float32Array(16),
      this.device,
    );
    this.pipeline = ShapePipeline.create(
      this.device,
      this.projectionBuffer,
      canvasFormat,
      bloomFormat,
    );

    const indices = new Uint16Array(MAX_SHAPES * 6);
    for (let i = 0; i < MAX_SHAPES; i++) {
      let v = i * 4;
      indices.set([v, v + 1, v + 2, v + 1, v + 2, v + 3], i * 6);
    }
    this.indexBuffer = BufferUtil.createIndexBuffer(indices, this.device);
  }

  public begin(renderPass: GPURenderPassEncoder) {
    this.renderPass = renderPass;
    this.shapeCount = 0;
    this.camera.update();
    this.device.queue.writeBuffer(
      this.projectionBuffer,
      0,
      this.camera.projectionViewMatrix as Float32Array,
    );
  }

  private addGenericShape(rect: Rect, color: Color, type: number) {
    if (this.shapeCount >= MAX_SHAPES) {
      this.flush();
    }

    let i = this.shapeCount * FLOATS_PER_SHAPE;
    const { x, y, width: w, height: h } = rect;

    const vertices = [
      x,
      y,
      0,
      0, // TL
      x + w,
      y,
      1,
      0, // TR
      x,
      y + h,
      0,
      1, // BL
      x + w,
      y + h,
      1,
      1, // BR
    ];

    for (let j = 0; j < 4; j++) {
      let offset = i + j * FLOATS_PER_VERTEX;
      let vIdx = j * 4;
      this.vertexData[offset + 0] = vertices[vIdx + 0];
      this.vertexData[offset + 1] = vertices[vIdx + 1];
      this.vertexData[offset + 2] = vertices[vIdx + 2];
      this.vertexData[offset + 3] = vertices[vIdx + 3];
      this.vertexData[offset + 4] = color.r;
      this.vertexData[offset + 5] = color.g;
      this.vertexData[offset + 6] = color.b;
      this.vertexData[offset + 7] = type;
    }
    this.shapeCount++;
  }

  public drawRect(rect: Rect, color: Color) {
    this.addGenericShape(rect, color, 0.0);
  }

  public drawCircle(rect: Rect, color: Color) {
    this.addGenericShape(rect, color, 1.0);
  }

  /**
   * Draws a border with a rotating opening.
   * @param rect Boundary area
   * @param borderWidth Thickness of the line
   * @param gapSize The length of the opening (normalized 0 to 1, where 1 is full perimeter)
   * @param gapProgress The position of the gap center (normalized 0 to 1, rotates clockwise)
   * @param borderColor Color of the border
   */
  public drawRotatingOutline(
    rect: Rect,
    borderWidth: number,
    gapSize: number,
    gapProgress: number,
    borderColor: Color,
  ) {
    const { x, y, width: w, height: h } = rect;
    const perimeter = 2 * (w + h);
    const gapLen = perimeter * gapSize;
    const gapCenter = (gapProgress % 1) * perimeter;

    const gapStart = (gapCenter - gapLen / 2 + perimeter) % perimeter;
    const gapEnd = (gapCenter + gapLen / 2 + perimeter) % perimeter;

    // Helper to determine if a point on the perimeter is inside the gap
    const isInGap = (dist: number) => {
      if (gapStart < gapEnd) return dist > gapStart && dist < gapEnd;
      return dist > gapStart || dist < gapEnd;
    };

    // We divide the perimeter into segments (Top, Right, Bottom, Left)
    // and draw only the parts NOT in the gap.
    // For simplicity and performance, we check 1-pixel steps or break into logical chunks.

    const drawSegment = (
      startDist: number,
      endDist: number,
      edge: "t" | "r" | "b" | "l",
    ) => {
      // This is a simplified version: If gap falls within this edge, we split the edge draw.
      for (let d = startDist; d < endDist; d += 1) {
        // Step by 1 pixel for accuracy
        if (!isInGap(d)) {
          let sx = 0,
            sy = 0,
            sw = 1,
            sh = 1;
          if (edge === "t") {
            sx = x + (d - startDist);
            sy = y;
            sw = 1;
            sh = borderWidth;
          }
          if (edge === "r") {
            sx = x + w - borderWidth;
            sy = y + (d - startDist);
            sw = borderWidth;
            sh = 1;
          }
          if (edge === "b") {
            sx = x + w - (d - startDist);
            sy = y + h - borderWidth;
            sw = 1;
            sh = borderWidth;
          }
          if (edge === "l") {
            sx = x;
            sy = y + h - (d - startDist);
            sw = borderWidth;
            sh = 1;
          }
          this.drawRect(new Rect(sx, sy, sw, sh), borderColor);
        }
      }
    };

    drawSegment(0, w, "t"); // Top
    drawSegment(w, w + h, "r"); // Right
    drawSegment(w + h, 2 * w + h, "b"); // Bottom
    drawSegment(2 * w + h, perimeter, "l"); // Left
  }

  public flush() {
    if (this.shapeCount === 0) return;

    let vBuffer = this.vertexBuffers.pop();
    if (!vBuffer) {
      vBuffer = BufferUtil.createVertexBuffer(this.vertexData, this.device);
    }

    this.device.queue.writeBuffer(
      vBuffer,
      0,
      this.vertexData.subarray(0, this.shapeCount * FLOATS_PER_SHAPE),
    );

    this.renderPass.setPipeline(this.pipeline.pipeline);
    this.renderPass.setBindGroup(0, this.pipeline.projectionViewBindGroup);
    this.renderPass.setVertexBuffer(0, vBuffer);
    this.renderPass.setIndexBuffer(this.indexBuffer, "uint16");
    this.renderPass.drawIndexed(this.shapeCount * 6);

    this.shapeCount = 0;
    this.vertexBuffers.push(vBuffer);
  }
}
