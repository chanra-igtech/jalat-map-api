import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

/** Values of USER_DB_URL that mean "no User Service database" (the stack's placeholder secret). */
export const USER_DB_DISABLED = ['', 'none', 'off', 'disabled'];

/** The User Service database (read-only), for the common places sync. */
export class UserDbConfig {
  /**
   * postgresql://<read-only user>:<password>@<host>:5432/<database>, usually from
   * USER_DB_URL_FILE (a Docker secret). Unset or 'none': the sync is off.
   */
  @IsOptional()
  @IsString()
  USER_DB_URL?: string;

  /** Queries running longer are cancelled. */
  @Type(() => Number)
  @IsInt()
  @Min(1_000)
  @Max(300_000)
  USER_DB_STATEMENT_TIMEOUT_MS: number = 30_000;
}
