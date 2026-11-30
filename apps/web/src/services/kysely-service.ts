import sqlite3InitModule, {
  SAHPoolUtil,
  Sqlite3Static,
  type BindableValue,
  type Database,
} from '@sqlite.org/sqlite-wasm';
import sqlite3WasmUrl from '@sqlite.org/sqlite-wasm/sqlite3.wasm?url';
import {
  CompiledQuery,
  type DatabaseConnection,
  type Dialect,
  type Driver,
  Kysely,
  type QueryResult,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
} from 'kysely';

import { KyselyBuildOptions, KyselyService } from '@colanode/client/services';
import {
  isCorruptError,
  retryWhileLocked,
} from '@colanode/web/lib/local-store';
import { WebFileSystem } from '@colanode/web/services/file-system';

const configureSqliteWasmUrl = () => {
  const globalState = globalThis as typeof globalThis & {
    sqlite3InitModuleState?: {
      wasmFilename?: string;
    };
  };
  const sqliteState = globalState.sqlite3InitModuleState ?? {};
  sqliteState.wasmFilename = sqlite3WasmUrl;
  globalState.sqlite3InitModuleState = sqliteState;
};

interface WebKyselyServiceOptions {
  // Called once per database file the first time SQLite refuses to read it.
  onCorrupt?: (path: string, error: unknown) => void;
}

export class WebKyselyService implements KyselyService {
  private readonly pools: Map<string, SAHPoolUtil> = new Map();
  private readonly reportedCorrupt = new Set<string>();
  private readonly onCorrupt?: (path: string, error: unknown) => void;
  private sqlite3?: Sqlite3Static;

  constructor(options: WebKyselyServiceOptions = {}) {
    this.onCorrupt = options.onCorrupt;
  }

  public reportCorrupt(path: string, error: unknown): void {
    if (this.reportedCorrupt.has(path)) {
      return;
    }

    this.reportedCorrupt.add(path);
    this.onCorrupt?.(path, error);
  }

  public build<T>(options: KyselyBuildOptions): Kysely<T> {
    const dialect = new SqliteWasmDialect(this, options);

    return new Kysely<T>({
      dialect,
    });
  }

  public async delete(path: string): Promise<void> {
    const pool = this.pools.get(path);
    if (pool) {
      await pool.removeVfs();
      this.pools.delete(path);
    } else {
      const sqlite3 = await this.getSqlite3();
      const pool = await sqlite3.installOpfsSAHPoolVfs({
        name: this.buildVfsName(path),
      });

      pool.removeVfs();
    }
  }

  // Opens the pool of files a database lives in. Two things here keep a start
  // right after a reload, or right after another tab closed, from costing the
  // user their local copy:
  //
  // - The previous owner's file handles are released a moment AFTER its lock
  //   is, so the first attempt can find a file still held. That is waited
  //   out instead of being treated as a failure.
  // - `preserveOnInitFailure`: left to its default, the library answers a
  //   failed start by deleting the pool's directory, the databases with it.
  //   A file that is merely busy must never be a reason to delete anything.
  //
  // A failed start is cached per pool name by the library, hence
  // `forceReinitIfPreviouslyFailed` on every attempt but the first.
  public async buildPool(path: string): Promise<SAHPoolUtil> {
    const sqlite3 = await this.getSqlite3();
    const name = this.buildVfsName(path);
    const pool = await retryWhileLocked((attempt) => {
      // Built apart from the call: the typings of this release leave out
      // `forceReinitIfPreviouslyFailed`, which the library does read.
      const options = {
        name,
        preserveOnInitFailure: true,
        forceReinitIfPreviouslyFailed: attempt > 0,
      };

      return sqlite3.installOpfsSAHPoolVfs(options);
    });

    this.pools.set(path, pool);
    return pool;
  }

  private async getSqlite3(): Promise<Sqlite3Static> {
    if (!this.sqlite3) {
      configureSqliteWasmUrl();
      this.sqlite3 = await sqlite3InitModule();
    }

    return this.sqlite3;
  }

  private buildVfsName(path: string): string {
    return path.replace(/\//g, '_').split('.')[0]!;
  }
}

export class SqliteWasmDialect implements Dialect {
  private readonly kysely: WebKyselyService;
  private readonly options: KyselyBuildOptions;

  constructor(kysely: WebKyselyService, options: KyselyBuildOptions) {
    this.kysely = kysely;
    this.options = options;
  }

  createAdapter = () => new SqliteAdapter();
  createDriver = () => new SqliteWasmDriver(this.kysely, this.options);
  createIntrospector = (db: Kysely<unknown>) => new SqliteIntrospector(db);
  createQueryCompiler = () => new SqliteQueryCompiler();
}

class SqliteWasmDriver implements Driver {
  private readonly fs = new WebFileSystem();
  private readonly mutex = new ConnectionMutex();
  private readonly kysely: WebKyselyService;
  private readonly options: KyselyBuildOptions;

  private database?: Database;
  private connection?: DatabaseConnection;

  constructor(kysely: WebKyselyService, options: KyselyBuildOptions) {
    this.kysely = kysely;
    this.options = options;
  }

  async init(): Promise<void> {
    const pool = await this.kysely.buildPool(this.options.path);

    if (this.options.readonly) {
      const databaseExists = await this.fs.exists(this.options.path);
      if (databaseExists) {
        const databaseContent = await this.fs.readFile(this.options.path);
        await pool.importDb(this.buildImportDbPath(), databaseContent);
      }
    }

    this.database = new pool.OpfsSAHPoolDb(this.options.path);
    this.connection = new SqliteConnection(this.database, (error) => {
      if (isCorruptError(error)) {
        this.kysely.reportCorrupt(this.options.path, error);
      }
    });
  }

  async acquireConnection(): Promise<DatabaseConnection> {
    await this.mutex.lock();
    return this.connection!;
  }

  async beginTransaction(connection: DatabaseConnection): Promise<void> {
    await connection.executeQuery(CompiledQuery.raw('begin'));
  }

  async commitTransaction(connection: DatabaseConnection): Promise<void> {
    await connection.executeQuery(CompiledQuery.raw('commit'));
  }

  async rollbackTransaction(connection: DatabaseConnection): Promise<void> {
    await connection.executeQuery(CompiledQuery.raw('rollback'));
  }

  async releaseConnection(): Promise<void> {
    this.mutex.unlock();
  }

  async destroy(): Promise<void> {
    try {
      this.database?.close();
    } catch {
      // Ignore errors
    }
  }

  private buildImportDbPath(): string {
    return this.options.path.startsWith('/')
      ? this.options.path
      : '/' + this.options.path;
  }
}

class SqliteConnection implements DatabaseConnection {
  private readonly database: Database;
  private readonly onError: (error: unknown) => void;

  constructor(database: Database, onError: (error: unknown) => void) {
    this.database = database;
    this.onError = onError;
  }

  executeQuery<O>(compiledQuery: CompiledQuery): Promise<QueryResult<O>> {
    const sql = compiledQuery.sql;
    const parameters = compiledQuery.parameters as readonly BindableValue[];
    const columns: string[] = [];

    let result: unknown[] | unknown[][];
    try {
      result = this.database.exec({
        sql: sql,
        bind: parameters,
        returnValue: 'resultRows',
        rowMode: 'array',
        columnNames: columns,
      });
    } catch (error) {
      // The caller still gets the error; this only lets the owner of the
      // database learn that the file itself is the problem.
      this.onError(error);
      throw error;
    }

    const rows = this.convertRowsToObjects(result, columns);
    return Promise.resolve({ rows: rows as O[] });
  }

  // eslint-disable-next-line require-yield
  async *streamQuery<R>(): AsyncIterableIterator<QueryResult<R>> {
    throw new Error(
      'Sqlite wasm driver only supports streaming of select queries'
    );
  }

  private isArrayOfArrays(rows: unknown[] | unknown[][]): rows is unknown[][] {
    return !rows.some((row) => !Array.isArray(row));
  }

  private convertRowsToObjects(
    rows: unknown[] | unknown[][],
    columns: string[]
  ): Record<string, unknown>[] {
    let checkedRows: unknown[][];

    if (this.isArrayOfArrays(rows)) {
      checkedRows = rows;
    } else {
      checkedRows = [rows];
    }

    return checkedRows.map((row) => {
      const rowObj = {} as Record<string, unknown>;
      columns.forEach((column, columnIndex) => {
        rowObj[column] = row[columnIndex];
      });

      return rowObj;
    });
  }
}

class ConnectionMutex {
  private promise?: Promise<void>;
  private resolve?: () => void;

  async lock(): Promise<void> {
    while (this.promise) {
      await this.promise;
    }

    this.promise = new Promise((resolve) => {
      this.resolve = resolve;
    });
  }

  unlock(): void {
    const resolve = this.resolve;

    this.promise = undefined;
    this.resolve = undefined;

    resolve?.();
  }
}
