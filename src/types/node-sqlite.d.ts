/**
 * Deklarasi tipe TypeScript minimal untuk modul bawaan Node.js `node:sqlite`
 * (tersedia sejak Node.js v22.5+ dan v25+).
 *
 * File ini memastikan proyek tetap lolos pengecekan TypeScript meskipun
 * `@types/node` masih versi 20.
 */
declare module "node:sqlite" {
  /** Hasil operasi `INSERT`, `UPDATE`, atau `DELETE` pada `StatementSync.run`. */
  export interface StatementResultingChanges {
    changes: number | bigint;
    lastInsertRowid: number | bigint;
  }

  /** Objek prepared statement sinkron dari `DatabaseSync.prepare`. */
  export interface StatementSync {
    all(...params: unknown[]): unknown[];
    get(...params: unknown[]): unknown;
    run(...params: unknown[]): StatementResultingChanges;
  }

  /** Kelas koneksi database SQLite sinkron bawaan Node.js. */
  export class DatabaseSync {
    constructor(location: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
