import type { AiProvider } from './ai/provider.ts';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import type { Mailer } from './mail/mailer.ts';
import type { LogoDeps, VerifyDeps } from './publishers.ts';

/** What every operation needs; `now` is injectable for tests. */
export interface Ctx {
  config: Config;
  db: Db;
  mailer: Mailer;
  now: () => number;
  log: (message: string) => void;
  /** The AI provider, when the operator turned the option on (src/ai/). */
  ai?: AiProvider;
  /** How publisher domain proofs are looked up; tests replace it. */
  publisherVerify?: VerifyDeps;
  /** How publisher logos are fetched; tests replace it. */
  publisherLogo?: LogoDeps;
}
