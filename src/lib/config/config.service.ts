import { Inject, Injectable, Logger } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { existsSync, readFileSync } from 'fs';

import { CommonEnv } from './config.dto';

/** The app's validated settings (GatewayEnv or AdminEnv), for @Inject(CONFIG). */
export const CONFIG = Symbol('CONFIG');

/**
 * Validates process.env against `cls`; throws with the list of problems if invalid.
 * `NAME_FILE=/run/secrets/x` reads NAME from that file (Docker secrets); NAME itself wins if set.
 * `module` names the caller in the error log, e.g. 'TypeOrmModule'.
 */
export function loadConfig<T extends object>(cls: new () => T, env: NodeJS.ProcessEnv = process.env, module = 'Config'): T {
  const raw: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(env)) if (v !== undefined && v !== '') raw[k] = v;
  for (const [k, path] of Object.entries(raw)) {
    const name = k.endsWith('_FILE') ? k.slice(0, -5) : undefined;
    if (!name || raw[name] !== undefined) continue;
    try {
      raw[name] = readFileSync(String(path), 'utf8').replace(/\r?\n$/, '');
    } catch (e) {
      throw new Error(`Invalid environment: ${k}: cannot read ${String(path)} (${(e as Error).message})`);
    }
  }
  const config = plainToInstance(cls, raw, { exposeDefaultValues: true });
  const errors = validateSync(config as object, { whitelist: false });
  if (errors.length) {
    const lines = errors.map(e => `${e.property}: ${Object.values(e.constraints ?? {}).join('; ')}`);
    lines.forEach(l => Logger.error(l, module));
    throw new Error(`${module}: invalid environment: ${lines.join(' | ')}`);
  }
  return config;
}

/**
 * Environment config, as in Jalat-Order-Service: `env` holds the app's settings, and a lib
 * validates its own with `validate('TypeOrmModule', TypeOrmConfig)`.
 */
@Injectable()
export class ConfigService<T extends CommonEnv = CommonEnv> {
  constructor(@Inject(CONFIG) readonly env: T) {}

  /**
   * Reads the app's settings before Nest starts (the logger level and port come from them).
   * For local runs outside Docker, a `.env` file in the working directory is read first; values
   * already in the environment win. Containers have no .env and use their environment only.
   */
  static load<T extends CommonEnv>(cls: new () => T): T {
    if (existsSync('.env')) process.loadEnvFile('.env');
    return loadConfig(cls);
  }

  get<K extends keyof T>(key: K): T[K] {
    return this.env[key];
  }

  validate<C extends object>(module: string, cls: new () => C): C {
    return loadConfig(cls, process.env, module);
  }
}
