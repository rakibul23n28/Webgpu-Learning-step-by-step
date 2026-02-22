import { SoundManager } from "./sound-manager";

export class MusicContent {
  private static initialized = false;

  /** Load all game sounds here (call once) */
  public static async initialize() {
    if (this.initialized) return;

    SoundManager.load("bounce", "Music/ballHit.wav");
    // SoundManager.load("fire", "Music/fire.wav");

    this.initialized = true;
  }
}
