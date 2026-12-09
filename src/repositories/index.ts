import { ApiKeyRepository } from './api-key.repository';
import { PlaceIndexRepository } from './place-index.repository';

export { ApiKeyRepository } from './api-key.repository';
export { PlaceIndexRepository } from './place-index.repository';
export * from './interfaces/api-key.interface';
export * from './interfaces/place-index.interface';

/** Every repository; lib/typeorm provides them to the whole app. */
export const REPOSITORIES = [ApiKeyRepository, PlaceIndexRepository];
