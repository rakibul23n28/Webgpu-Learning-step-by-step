import { vec2 } from "gl-matrix";
import { Content } from "./content";
import { Engine } from "./engine";
import { Rect } from "./rect";
import { Color } from "./Color";
import { ShapeManager } from "./shape-manager";

const engine = new Engine();

engine.initialize().then(async () => {
  const [width, height] = engine.gameBounds;

  let shapeManager: ShapeManager;

  const initGame = () => {
    // Define the play area: centered with 100px padding from screen edges
    const centerX = width / 2;
    const centerY = height / 2;
    const playAreaWidth = 300;
    const playAreaHeight = 300;
    const playAreaX = centerX - playAreaWidth / 2;
    const playAreaY = centerY - playAreaHeight / 2;
    const playArea = new Rect(
      playAreaX,
      playAreaY,
      playAreaWidth,
      playAreaHeight,
    );
    shapeManager = new ShapeManager(playArea, width, height);
  };

  initGame();

  // Create bloom effect for that neon glow
  const bloomEffect = await engine.effectsfactory.createBloomEffect();

  engine.onUpdate = (dt: number) => {
    shapeManager.update(dt);
  };

  engine.onDraw = (commandEncoder: GPUCommandEncoder) => {
    // 1. Redirect engine rendering to the bloom effect's input textures
    // This ensures everything drawn inside 'onDraw' (until bloomEffect.draw) gets the glow
    engine.setDestinationTexture(bloomEffect.sceneTexture.texture);
    engine.setDestinationTexture2(bloomEffect.brightnessTexture.texture);

    // 2. Clear the frame / Begin drawing
    // The shapeRenderer.begin() is usually called inside engine.draw loop or here
    // In your setup, we can call the draw methods directly if engine handles 'begin'

    // 3. Draw the Game logic
    // This will now draw: Background -> Shapes -> Border Outline
    // engine.spriteRenderer.drawString(
    //   Content.spriteFont,
    //   `{${shapeManager.countShape}}`,
    //   vec2.fromValues(10, 10),
    //   new Color(1, 1, 1),
    //   0.7,
    // );
    shapeManager.draw(engine.shapeRenderer);
    // 4. Composite the scene and bloom textures back to the screen
    // This takes the results of the draws above and renders them to the canvas
    bloomEffect.draw(engine.getCanvasTexture().createView(), commandEncoder);
  };

  // Start the render loop
  engine.draw();
});
