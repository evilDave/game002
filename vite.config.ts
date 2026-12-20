import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { hashPagesPassword, type PagesPasswordHash } from './src/admin/pagesPassword.ts';
import { firstFreePort } from './scripts/devPorts.ts';
import { tailnetHost } from './scripts/tailnet.ts';

/**
 * The first port to try for the game's dev server (Vite's own default). Each checkout takes the
 * first free one from here upwards, as for the records server.
 */
const GAME_FIRST_PORT = 5173;
/**
 * The first port to try for the local records server (`wrangler dev`) while developing. Each
 * checkout of the repo takes the first free one from here upwards, so several can run at once.
 */
const LOCAL_SERVER_FIRST_PORT = 8788;
/** The first port to try for the records server's devtools inspector (wrangler's own default). */
const LOCAL_INSPECTOR_FIRST_PORT = 9229;
/** Requests under this path go to the records server; everything else is the game's own files. */
const SERVER_PATH = '/api';
/**
 * Settings for the local records server, passed to `wrangler dev` as variables, which win over any
 * in a `.dev.vars` file, so a stale or copied one cannot change them. `ALLOW_CLEAR` lets the dev
 * menu clear the local server's records, and is never set on the deployed server. The admin
 * password is always `admin` locally; the deployed one is a secret (see the Cloudflare deploy
 * workflow).
 */
const LOCAL_SETTINGS = { ALLOW_CLEAR: '1', ADMIN_PASSWORD: 'admin' };
/**
 * The local session cookie's name, before the records server's port. Cookies ignore ports, so each
 * checkout's server names its own, and signing in to one does not sign out of another. The server
 * sends it without `Secure`, so plain `http` keeps it (see `LOCAL_ADMIN_COOKIE` in server/env.ts).
 */
const LOCAL_COOKIE_PREFIX = 'game002_admin_';
/** The GitHub Pages build, which has no server and checks its admin password in the browser. */
const PAGES_TARGET = 'pages';
/** The Pages build's admin password, from the GitHub secret of the same name (deploy.yml). */
const PAGES_PASSWORD_VARIABLE = 'PAGES_ADMIN_PASSWORD';

/**
 * Runs the records server locally (Cloudflare's `wrangler dev`) alongside the Vite dev server, so
 * `npm start` gives the whole game, shared records included, at one address. The server gets the
 * first free port from 8788, so each checkout's game reaches its own server and not another's.
 *
 * The game is served on every network address, not only this machine's, so a phone on the same
 * tailnet can play it: `npm start` prints a link by this machine's Tailscale name. The records
 * server stays on this machine; the phone reaches it through the game's address (`/api`).
 */
function localRecordsServer(): Plugin {
  let server: ChildProcess | undefined;
  let serverPort = LOCAL_SERVER_FIRST_PORT;
  let inspectorPort = LOCAL_INSPECTOR_FIRST_PORT;
  let gamePort = GAME_FIRST_PORT;
  let tailnet: string | null = null;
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
      // Chosen here rather than by Vite, whose own check misses a server on another checkout
      // listening only on localhost when this one listens on every address.
      gamePort = await firstFreePort(GAME_FIRST_PORT, { taken: [serverPort, inspectorPort] });
      tailnet = tailnetHost();
      return {
        server: {
          host: true,
          port: gamePort,
          strictPort: true,
          // Vite refuses requests addressed to a name it does not know.
          allowedHosts: tailnet ? [tailnet] : [],
          proxy: { [SERVER_PATH]: { target: `http://localhost:${serverPort}` } },
        },
      };
    },
    configureServer(vite) {
      // wrangler.jsonc serves the built game from dist/, and wrangler will not start without it.
      mkdirSync('dist', { recursive: true });
      server = spawn(
        'wrangler',
        [
          'dev',
          '--port',
          String(serverPort),
          '--inspector-port',
          String(inspectorPort),
          '--show-interactive-dev-session=false',
          ...Object.entries({
            ...LOCAL_SETTINGS,
            LOCAL_ADMIN_COOKIE: `${LOCAL_COOKIE_PREFIX}${serverPort}`,
          }).flatMap(([name, value]) => ['--var', `${name}:${value}`]),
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
      // Under Vite's own addresses, where this checkout's game and server are, and the game's
      // link for a phone on the tailnet.
      const printUrls = vite.printUrls.bind(vite);
      vite.printUrls = () => {
        printUrls();
        const game = `http://localhost:${gamePort}/`;
        const phone = tailnet ? `http://${tailnet}:${gamePort}/` : '(Tailscale is not running)';
        vite.config.logger.info(
          `  Game: ${game}  Records server: http://localhost:${serverPort}/ (inspector port ${inspectorPort})\n` +
            `  Game through Tailscale, for a phone: ${phone}`,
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

/**
 * The Pages build's admin password as a salted hash, for the browser to check (decision 37): null
 * in every other build. A Pages build without the password has no sign-in, and so no dev menu.
 */
async function pagesPassword(): Promise<PagesPasswordHash | null> {
  if (process.env.VITE_DEPLOY_TARGET !== PAGES_TARGET) return null;
  const password = process.env[PAGES_PASSWORD_VARIABLE];
  if (password) return hashPagesPassword(password);
  console.warn(
    `No ${PAGES_PASSWORD_VARIABLE}: this Pages build has no admin sign-in, and no dev menu.`,
  );
  return null;
}

export default defineConfig(async () => ({
  // Relative asset paths, so the build works at any URL path (GitHub Pages serves it at /game002/).
  base: './',
  plugins: [localRecordsServer()],
  define: { __PAGES_PASSWORD__: JSON.stringify(await pagesPassword()) },
  server: {
    open: true,
  },
  build: {
    // Babylon.js is large; avoid a warning on every build.
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      // The game, and the admin page (see admin/index.html).
      input: { game: 'index.html', admin: 'admin/index.html' },
    },
  },
}));
