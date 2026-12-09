import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * api.keys: API keys for the gateway, owned by this repo. The admin service creates the table
 * (API_KEYS_SCHEMA in repositories/interfaces/api-key.interface.ts); TypeORM never synchronizes it.
 */
@Entity({ schema: 'api', name: 'keys' })
export class ApiKeyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('text')
  name: string;

  /** The first 10 characters of the key, shown so people can tell keys apart. */
  @Column('text')
  prefix: string;

  /** HMAC-SHA256 of the key with API_KEY_PEPPER. The key itself is never stored. */
  @Column('text', { name: 'key_hash', unique: true })
  keyHash: string;

  @Column('text', { array: true })
  scopes: string[];

  @Column('int', { name: 'rate_limit_per_minute', default: 600 })
  rateLimitPerMinute: number;

  @Column('text', { name: 'allowed_origins', array: true, nullable: true })
  allowedOrigins: string[] | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column('timestamptz', { name: 'expires_at', nullable: true })
  expiresAt: Date | null;

  @Column('timestamptz', { name: 'revoked_at', nullable: true })
  revokedAt: Date | null;

  @Column('timestamptz', { name: 'last_used_at', nullable: true })
  lastUsedAt: Date | null;
}
