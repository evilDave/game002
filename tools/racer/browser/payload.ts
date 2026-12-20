import type { BotSettings, Line } from '../driver';

/**
 * What the racer's server sends the page for one stage: the line to drive, the bot's settings, and
 * the game's settings the page must mirror, since it cannot read them from the running game.
 */
export interface RacerPayload {
  stage: string;
  trackKey: string;
  /** The predicted time, seconds. */
  timeS: number;
  line: Line;
  bot: BotSettings;
  game: {
    /** Where the car sits on the start line, metres. */
    start: { x: number; y: number };
    wheelbaseM: number;
    maxSteerAngleRad: number;
    steerHalvingSpeedMps: number;
    keySteerRatePerS: number;
    keyReturnRatePerS: number;
    physicsStepsPerSecond: number;
    maxFrameSeconds: number;
    countdownSeconds: number;
    keysBeforeStartS: number;
    /** The KeyboardEvent code the game takes for each action. */
    keys: {
      accelerate: string;
      brake: string;
      left: string;
      right: string;
      handbrake: string;
      /** Starts a race from the foyer. */
      race: string;
      /** Starts the race again. */
      restart: string;
    };
  };
}
