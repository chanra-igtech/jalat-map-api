import { AdminUnitEntity } from './admin-unit.entity';
import { ApiKeyEntity } from './api-key.entity';
import { CommonPlaceSyncEntity } from './common-place-sync.entity';
import { CommonPlaceEntity } from './common-place.entity';
import { IndexInfoEntity } from './index-info.entity';

export * from './admin-unit.entity';
export * from './api-key.entity';
export * from './common-place-sync.entity';
export * from './common-place.entity';
export * from './index-info.entity';

/** Every entity, for the TypeORM connection and TypeOrmModule.forFeature. */
export const ENTITIES = [AdminUnitEntity, ApiKeyEntity, CommonPlaceEntity, CommonPlaceSyncEntity, IndexInfoEntity];
