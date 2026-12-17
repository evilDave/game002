import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Where the local records server (`wrangler dev`) listens while developing. */
const LOCAL_SERVER_PORT = 8788;
/** Requests under this path go to the records server; everything else is the game's own files. */
const SERVER_PATH = '/api';
/** Local settings for the records server, which git ignores. */
const LOCAL_SETTINGS_FILE = '.dev.vars';
/** Lets the dev menu clear the local server's records; never set on the deployed server. */
const LOCAL_SETTINGS = 'ALLOW_CLEAR=1\n';

/**
 * Runs the records server locally (Cloudflare's `wrangler dev`) alongside the Vite dev server, so
 * `npm start` gives the whole game, shared records included, at one address.
 */
function localRecordsServer(): Plugin {
  let server: ChildProcess | undefined;
  const stop = () => {
    server?.kill('SIGINT');
    server = undefined;
  };
  return {
    name: 'local-records-server',
    // Only for the dev server: not for builds, nor when Vitest loads this file to run the tests.
    apply: (_config, { command }) => command === 'serve' && !process.env.VITEST,
    configureServer(vite) {
      // wrangler.jsonc serves the built game from dist/, and wrangler will not start without it.
      mkdirSync('dist', { recursive: true });
      if (!existsSync(LOCAL_SETTINGS_FILE)) writeFileSync(LOCAL_SETTINGS_FILE, LOCAL_SETTINGS);
      server = spawn(
        'wrangler',
        ['dev', '--port', String(LOCAL_SERVER_PORT), '--show-interactive-dev-session=false'],
        {
          // node_modules/.bin is on the PATH under npm scripts.
          stdio: ['ignore', 'inherit', 'inherit'],
          env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
        },
      );
      server.on('error', (error) => vite.config.logger.error(`Records server: ${error.message}`));
      vite.httpServer?.on('close', stop);
      process.on('exit', stop);
      // Node does not run 'exit' handlers when a signal ends it, which would leave the server
      // running after Vite has gone.
      for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
        process.once(signal, () => {
          stop();
          process.exit();
        });
      }
    },
  };
}

export default defineConfig({
  // Relative asset paths, so the build works at any URL path (GitHub Pages serves it at /game002/).
  base: './',
  plugins: [localRecordsServer()],
  server: {
    open: true,
    proxy: {
      [SERVER_PATH]: { target: `http://localhost:${LOCAL_SERVER_PORT}` },
    },
  },
  build: {
    // Babylon.js is large; avoid a warning on every build.
    chunkSizeWarningLimit: 2000,
  },
});
