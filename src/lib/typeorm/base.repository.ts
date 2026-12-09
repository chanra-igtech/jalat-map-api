import { EntityTarget, ObjectLiteral, Repository } from 'typeorm';

/**
 * Repository with raw SQL helpers, as in Jalat-Order-Service. Custom methods are prefixed with `$`
 * so they never clash with TypeORM's own (create, update, find, ...).
 */
export class BaseRepository<T extends ObjectLiteral> extends Repository<T> {
  constructor(target: EntityTarget<T>, dataSource: { createEntityManager(): Repository<T>['manager'] }) {
    super(target, dataSource.createEntityManager());
  }

  /**
   * Runs SQL with named parameters (`:name`); an array stays one parameter (e.g. `:ids::bigint[]`).
   *
   * @see https://github.com/typeorm/typeorm/issues/556#issuecomment-317459125
   */
  async $runSQL<R = unknown>(sql: string, params: ObjectLiteral = {}): Promise<R> {
    const [q, p] = this.manager.connection.driver.escapeQueryWithParameters(sql, params, {});
    return this.query(q, p);
  }
}
