/** How the game talks to the records server. */
export const SERVER_CONFIG = {
  /** How long to wait for the server to answer at start before playing without it, seconds. */
  healthTimeoutSeconds: 3,
  /** How long to wait for any other answer before giving up on it, seconds. */
  requestTimeoutSeconds: 15,
  /**
   * A run's marks are sent when it ends, or sooner once they would pack to this many bytes, so
   * what is unsent always fits in the request sent as the page closes (at most 64 KB).
   */
  marksSendBytes: 48 * 1024,
  /** Most failed sends kept to send again; older ones are dropped beyond this. */
  maxHeldSends: 20,
  /**
   * How often the game tells the server the player is still there while a race is open and the
   * page is visible, seconds. The server counts anyone heard from in the last minute as playing.
   */
  heartbeatSeconds: 30,
};
