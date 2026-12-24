// Calls to the AI model per UTC day, for all users together. This is about what Cloudflare's free
// daily allowance covers, so a paid plan cannot run up a surprise bill (#27).
export const DAILY_AI_CALLS = 60;

/** Durable Object that counts the day's calls: one instance, so parallel requests cannot slip by. */
export class DailyLimit {
  constructor({ storage }) {
    this.storage = storage;
  }

  /** Answers whether one more call is allowed, and counts it if so. */
  async fetch() {
    const today = new Date().toISOString().slice(0, 10);
    const saved = await this.storage.get('usage');
    const calls = saved?.day === today ? saved.calls : 0;
    const allowed = calls < DAILY_AI_CALLS;
    if (allowed) await this.storage.put('usage', { day: today, calls: calls + 1 });
    return Response.json(allowed);
  }
}
