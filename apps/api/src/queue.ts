/**
 * Runs jobs strictly one after another (rule 3: the Registry does not support parallel registrations).
 *
 * A job is the whole operation, not just the HTTP call: "read current version → PUT → check the
 * chain → save" must not interleave with another job, or two updates could both claim version n+1.
 * Never call `run()` from inside a job: it would wait for itself.
 */
export class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private waiting = 0;

  run<T>(job: () => Promise<T>): Promise<T> {
    this.waiting++;
    const result = this.tail.then(job);
    // The next job starts after this one settles, whether it succeeded or failed.
    this.tail = result.then(
      () => this.waiting--,
      () => this.waiting--,
    );
    return result;
  }

  /** Jobs queued or running. */
  get size(): number {
    return this.waiting;
  }
}
