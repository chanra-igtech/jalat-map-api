import { Request } from 'express';

import { ApiKeyRecord } from '@repositories';

/** A request that passed ApiKeyGuard: the key and its id are attached. */
export type AuthedRequest = Request & { id?: string; apiKey?: ApiKeyRecord; apiKeyId?: string };
