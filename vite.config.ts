import { spawn, type ChildProcess } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { firstFreePort } from './scripts/devPorts.ts';

/**
 * The first port to try for the local records server (`wrangler dev`) while developing. Each
 * checkout of the repo takes the first free one from here upwards, so several can run at once.
 */
const LOCAL_SERVER_FIRST_PORT = 8788;
/** The first port to try for the records server's devtools inspector (wrangler's own default). */
const LOCAL_INSPECTOR_FIRST_PORT = 9229;
/** Requests under this path go to the records server; everything else is the game's own files. */
const SERVER_PATH = '/api';
/** Local settings for the records server, which git ignores. */
const LOCAL_SETTINGS_FILE = '.dev.vars';
/**
 * Local settings each checkout's `.dev.vars` needs, added when missing. `ALLOW_CLEAR` lets the dev
 * menu clear the local server's records, and is never set on the deployed server. The admin page's
 * local password is `admin`; the deployed one is a secret (see the Cloudflare deploy workflow).
 */
const LOCAL_SETTINGS = { ALLOW_CLEAR: '1', ADMIN_PASSWORD: 'admin' };
/** The GitHub Pages build has no server, so no admin page. */
const PAGES_TARGET = 'pages';

/**
 * Runs the records server locally (Cloudflare's `wrangler dev`) alongside the Vite dev server, so
 * `npm start` gives the whole game, shared records included, at one address. The server gets the
 * first free port from 8788, so each checkout's game reaches its own server and not another's.
 */
function localRecordsServer(): Plugin {
  let server: ChildProcess | undefined;
  let serverPort = LOCAL_SERVER_FIRST_PORT;
  let inspectorPort = LOCAL_INSPECTOR_FIRST_PORT;
  const stop = () => {
    server?.kill('SIGINT');
    server = undefined;
  };
  return {
    name: 'local-records-server',
    // Only for the dev server: not for builds, nor when Vitest loads this file to run the tests.
    apply: (_config, { command }) => command === 'serve' && !process.env.VITEST,
    async config() {
      serverPort = await firstFreePort(LOCAL_SERVER_FIRST_PORT);
      inspectorPort = await firstFreePort(LOCAL_INSPECTOR_FIRST_PORT, { taken: [serverPort] });
      return {
        server: { proxy: { [SERVER_PATH]: { target: `http://localhost:${serverPort}` } } },
      };
    },
    configureServer(vite) {
      // wrangler.jsonc serves the built game from dist/, and wrangler will not start without it.
      mkdirSync('dist', { recursive: true });
      addMissingLocalSettings();
      server = spawn(
        'wrangler',
        [
          'dev',
          '--port',
          String(serverPort),
          '--inspector-port',
          String(inspectorPort),
          '--show-interactive-dev-session=false',
        ],
        {
          // node_modules/.bin is on the PATH under npm scripts.
          stdio: ['ignore', 'inherit', 'inherit'],
          env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
        },
      );
      server.on('error', (error) => vite.config.logger.error(`Records server: ${error.message}`));
      // Say so when the server stops on its own, or the game would go on without it unnoticed.
      const running = server;
      running.on('exit', (code) => {
        if (server === running && code !== 0) {
          vite.config.logger.error(`Records server stopped (exit code ${code}).`);
        }
      });
      // One line under Vite's own addresses, saying where this checkout's game and server are.
      const printUrls = vite.printUrls.bind(vite);
      vite.printUrls = () => {
        printUrls();
        const game = vite.resolvedUrls?.local[0] ?? '(see above)';
        vite.config.logger.info(
          `  Game: ${game}  Records server: http://localhost:${serverPort}/ (inspector port ${inspectorPort})`,
        );
      };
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

/** Adds each local setting `.dev.vars` lacks, keeping what is there. */
function addMissingLocalSettings(): void {
  if (!existsSync(LOCAL_SETTINGS_FILE)) writeFileSync(LOCAL_SETTINGS_FILE, '');
  const kept = readFileSync(LOCAL_SETTINGS_FILE, 'utf8');
  const has = (name: string) => new RegExp(`^${name}=`, 'm').test(kept);
  const missing = Object.entries(LOCAL_SETTINGS).filter(([name]) => !has(name));
  if (missing.length === 0) return;
  const start = kept === '' || kept.endsWith('\n') ? '' : '\n';
  appendFileSync(
    LOCAL_SETTINGS_FILE,
    start + missing.map(([name, value]) => `${name}=${value}\n`).join(''),
  );
}

export default defineConfig({
  // Relative asset paths, so the build works at any URL path (GitHub Pages serves it at /game002/).
  base: './',
  plugins: [localRecordsServer()],
  server: {
    open: true,
  },
  build: {
    // Babylon.js is large; avoid a warning on every build.
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      // The game, and the admin page (see admin/index.html), except on GitHub Pages.
      input:
        process.env.VITE_DEPLOY_TARGET === PAGES_TARGET
          ? { game: 'index.html' }
          : { game: 'index.html', admin: 'admin/index.html' },
    },
  },
});
