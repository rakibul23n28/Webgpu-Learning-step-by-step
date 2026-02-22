import { vec2 } from "gl-matrix";
import { Content } from "./content";
import { MusicContent } from "./music-content";
import { SpriteRenderer } from "./sprite-renderer";
import { InputManager } from "./input-manager";
import { EffectsFactory } from "./effects-factory";
import { Texture } from "./texture";
import { ShapeRenderer } from "./shape-renderer";

export class Engine {
  private context!: GPUCanvasContext;
  private device!: GPUDevice;
  private renderPass!: GPURenderPassEncoder;
  private canvas!: HTMLCanvasElement;

  public spriteRenderer!: SpriteRenderer;
  public shapeRenderer!: ShapeRenderer;
  public inputManager!: InputManager;
  public effectsfactory!: EffectsFactory;

  public gameBounds = vec2.create();
  public onUpdate: (dt: number) => void = () => {};
  public onDraw: (commandEncoder: GPUCommandEncoder) => void = () => {};

  private destinationTexture: GPUTexture | null = null;
  private destinationTexture2: GPUTexture | null = null;

  // Simplified Timing Logic
  private lastTime = 0;
  private firstFrameRendered = false;
  private isPaused = true;

  public setDestinationTexture(texture: GPUTexture | null) {
    this.destinationTexture = texture;
  }

  public setDestinationTexture2(texture: GPUTexture | null) {
    this.destinationTexture2 = texture;
  }

  public getCanvasTexture(): GPUTexture {
    return this.context.getCurrentTexture();
  }

  public async initialize() {
    this.canvas = document.getElementById("gpu-canvas") as HTMLCanvasElement;
    this.canvas.classList.add("animated-border");

    this.canvas.style.border = "4px solid white";
    this.canvas.style.borderRadius = "20px";
    this.canvas.style.boxSizing = "border-box";
    this.context = this.canvas.getContext("webgpu") as GPUCanvasContext;

    if (!this.context) throw new Error("WebGPU not supported");

    this.gameBounds[0] = this.canvas.width;
    this.gameBounds[1] = this.canvas.height;

    const adapter = await navigator.gpu.requestAdapter({
      powerPreference: "high-performance",
    });
    if (!adapter) throw new Error("No suitable GPU adapter found");

    this.device = await adapter.requestDevice();

    await Content.initialize(this.device);
    await MusicContent.initialize();

    const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
    const bloomFormat = "bgra8unorm";

    this.context.configure({
      device: this.device,
      format: canvasFormat,
    });

    const bloomTexWrapper = await Texture.createEmptyTexture(
      this.device,
      this.canvas.width,
      this.canvas.height,
      bloomFormat,
    );
    this.destinationTexture2 = bloomTexWrapper.texture;

    this.shapeRenderer = new ShapeRenderer(
      this.device,
      this.canvas.width,
      this.canvas.height,
    );
    this.shapeRenderer.initialize(canvasFormat, bloomFormat);

    this.spriteRenderer = new SpriteRenderer(
      this.device,
      this.canvas.width,
      this.canvas.height,
    );
    this.spriteRenderer.initialize(canvasFormat, bloomFormat);

    this.inputManager = new InputManager();
    this.effectsfactory = new EffectsFactory(
      this.device,
      this.canvas.width,
      this.canvas.height,
    );
  }

  public draw() {
    const now = performance.now();
    if (this.lastTime === 0) this.lastTime = now;
    const dt = now - this.lastTime;
    this.lastTime = now;

    // --- Logic for Manual Start via Enter Key ---
    if (this.firstFrameRendered && this.isPaused) {
      // ONLY start if Enter key is pressed
      if (this.inputManager.isKeyDown("Enter")) {
        this.isPaused = false;
        console.log("Game Started!");
      } else {
        // Keep the loop alive so we can check for input, but skip update/draw
        window.requestAnimationFrame(() => this.draw());
        return;
      }
    }

    // --- Main Game Loop ---
    this.onUpdate(dt);

    const commandEncoder = this.device.createCommandEncoder();

    const mainView = this.destinationTexture
      ? this.destinationTexture.createView()
      : this.context.getCurrentTexture().createView();

    this.renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: mainView,
          clearValue: { r: 0, g: 0.07, b: 0.12, a: 1.0 },
          loadOp: "clear",
          storeOp: "store",
        },
        {
          view: this.destinationTexture2!.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1.0 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });

    this.spriteRenderer.framepass(this.renderPass);
    this.shapeRenderer.begin(this.renderPass);

    this.onDraw(commandEncoder);

    this.spriteRenderer.flameEnd();
    this.shapeRenderer.flush();

    this.renderPass.end();

    this.device.queue.submit([commandEncoder.finish()]);

    // Flag the first frame as done so the pause logic kicks in for the next loop
    if (!this.firstFrameRendered) {
      this.firstFrameRendered = true;
      console.log("First frame rendered. Press ENTER to play.");
    }

    window.requestAnimationFrame(() => this.draw());
  }
}
