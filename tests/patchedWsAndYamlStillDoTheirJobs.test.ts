// Defensive regression for the patched ws and js-yaml copies. These checks use ordinary
// connect / send / receive and ordinary YAML documents. They do not send crafted frames
// or oversized YAML.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { WebSocketServer, WebSocket } from 'ws';
import { load } from 'js-yaml';

const require = createRequire(import.meta.url);

describe('patched ws and js-yaml still do their normal jobs', () => {
  it('the installed ws is the patched release and can connect, send and receive', async () => {
    expect(require('ws/package.json').version).toMatch(/^8\.23\./);
    const server = createServer();
    const wss = new WebSocketServer({ server });
    const received: string[] = [];
    wss.on('connection', (socket) => {
      socket.on('message', (data) => {
        received.push(String(data));
        socket.send('pong:' + String(data));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as AddressInfo).port;
    const client = new WebSocket(`ws://127.0.0.1:${port}`);
    try {
      await new Promise<void>((resolve, reject) => {
        client.once('open', () => resolve());
        client.once('error', reject);
      });
      const reply = new Promise<string>((resolve, reject) => {
        client.once('message', (data) => resolve(String(data)));
        client.once('error', reject);
      });
      client.send('hello-navbharat');
      expect(await reply).toBe('pong:hello-navbharat');
      expect(received).toEqual(['hello-navbharat']);
    } finally {
      client.close();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('the installed js-yaml is the patched 4.x release and parses an ordinary document', () => {
    expect(require('js-yaml/package.json').version).toBe('4.3.3');
    const doc = load('name: NavBharatAI\nsteps:\n  - id: boot\n    ok: true\n') as { name: string; steps: Array<{ id: string; ok: boolean }> };
    expect(doc.name).toBe('NavBharatAI');
    expect(doc.steps).toEqual([{ id: 'boot', ok: true }]);
  });
});
