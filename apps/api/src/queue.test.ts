import { describe, expect, it } from 'vitest';
import { SerialQueue } from './queue.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('SerialQueue', () => {
  it('never runs two jobs at the same time and keeps their order', async () => {
    const queue = new SerialQueue();
    const log: string[] = [];
    let running = 0;
    let maxRunning = 0;
    const job = (name: string, ms: number) => async () => {
      running++;
      maxRunning = Math.max(maxRunning, running);
      log.push(`start ${name}`);
      await sleep(ms);
      log.push(`end ${name}`);
      running--;
      return name;
    };

    const results = await Promise.all([queue.run(job('a', 30)), queue.run(job('b', 5)), queue.run(job('c', 1))]);

    expect(results).toEqual(['a', 'b', 'c']);
    expect(maxRunning).toBe(1);
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);
  });

  it('keeps going after a job fails, and the failure reaches only its caller', async () => {
    const queue = new SerialQueue();
    const failing = queue.run(async () => {
      throw new Error('Registry down');
    });
    const next = queue.run(async () => 'ok');

    await expect(failing).rejects.toThrow('Registry down');
    await expect(next).resolves.toBe('ok');
    expect(queue.size).toBe(0);
  });
});
