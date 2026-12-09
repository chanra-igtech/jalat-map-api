import { SetMetadata } from '@nestjs/common';

import { Scope } from '@repositories';

export const SCOPE = 'jalat:scope';
/** The API-key scope an endpoint needs. Endpoints without it are public (health, metrics, docs). */
export const RequireScope = (scope: Scope) => SetMetadata(SCOPE, scope);
