// Serves the bot to a game page, on this machine only:
//
//   npm run racer:serve
//
// It prints the line to paste into the page's console. The bot's modules are made from their
// TypeScript on each request, and a stage's line is read from its saved file on each request, so a
// new search result needs no restart. Any page may load them (the live game is https, and Chrome
// lets an https page load from 127.0.0.1).

import { createServer, type ServerResponse } from 'node:http';
import { firstFreePort } from '../../scripts/devPorts';
import { readBestLine } from './bestLine';
import { browserModule, racerPayload } from './browserScript';
import { RACER_CONFIG } from './config';
import { loadStage, stageIds } from './stage';

const HOST = '127.0.0.1';

function reply(response: ServerResponse, status: number, type: string, body: string): void {
  response.writeHead(status, {
    'Content-Type': `${type}; charset=utf-8`,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    // Chrome asks before a public page reaches a server on this machine.
    'Access-Control-Allow-Private-Network': 'true',
  });
  response.end(body);
}

const server = createServer((request, response) => {
  if (request.method === 'OPTIONS') return reply(response, 204, 'text/plain', '');
  const path = new URL(request.url ?? '/', `http://${HOST}`).pathname;
  try {
    const module = browserModule(path);
    if (module !== null) return reply(response, 200, 'text/javascript', module);
    const lineMatch = /^\/lines\/([\w-]+)\.json$/.exec(path);
    if (lineMatch) {
      const stage = loadStage(lineMatch[1]);
      const best = readBestLine(stage);
      if (!best.file) {
        return reply(response, 404, 'text/plain', `No line for "${stage.id}": ${best.reason}.`);
      }
      console.log(`Sent the line for "${stage.id}" (${best.file.timeS.toFixed(2)} s).`);
      return reply(
        response,
        200,
        'application/json',
        JSON.stringify(racerPayload(stage, best.file)),
      );
    }
    reply(response, 404, 'text/plain', 'Not found.');
  } catch (error) {
    reply(response, 500, 'text/plain', error instanceof Error ? error.message : String(error));
  }
});

const port = await firstFreePort(RACER_CONFIG.serverFirstPort);
server.listen(port, HOST, () => {
  const address = `http://${HOST}:${port}`;
  console.log(`Racer server: ${address}  (stages: ${stageIds().join(', ')})`);
  console.log("In the game page's console, with the stage chosen in the foyer (or in a race):");
  console.log(`  run = await (await import('${address}/browser/racer.js')).drive('<stage>')`);
  console.log('then watch run.status: countdown, driving, done (or failed, with run.error).');
});
