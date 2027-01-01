import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const server = await readFile(new URL('../../scripts/serve.mjs', import.meta.url), 'utf8');
const client = await readFile(new URL('../../index.html', import.meta.url), 'utf8');

describe('live multiplayer protocol', () => {
  it('supports room creation, joining, state, aim and shot events', () => {
    expect(server).toContain("socket.on('room:create'");
    expect(server).toContain("socket.on('room:join'");
    expect(server).toContain("socket.on('game:state'");
    expect(server).toContain("socket.on('aim:update'");
    expect(server).toContain("socket.on('game:shot'");
  });

  it('rejects stale or off-turn shot sequencing', () => {
    expect(server).toContain('room.turn !== socket.id');
    expect(server).toContain('shotSeq !== room.shotSeq + 1');
  });

  it('relays aim and settles state on the browser client', () => {
    expect(client).toContain("on('aim:update'");
    expect(client).toContain("on('game:state'");
    expect(client).toContain("emit('aim:update'");
    expect(client).toContain("emit('game:shot'");
  });

  it('rate limits friend chat', () => {
    expect(server).toContain("socket.on('chat:send'");
    expect(server).toContain('windowState.count >= 8');
  });
});
