declare module 'sql.js' {
  export type BindParams = Array<string | number | null | Uint8Array>;

  export interface QueryExecResult {
    columns: string[];
    values: Array<Array<string | number | null | Uint8Array>>;
  }

  export class Database {
    constructor(data?: ArrayLike<number> | Buffer | null);
    run(sql: string, params?: BindParams): this;
    exec(sql: string, params?: BindParams): QueryExecResult[];
    export(): Uint8Array;
    close(): void;
  }

  export interface SqlJsStatic {
    Database: typeof Database;
  }

  export default function initSqlJs(): Promise<SqlJsStatic>;
}
