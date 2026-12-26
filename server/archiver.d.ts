declare module 'archiver' {
  import type { Writable } from 'node:stream';

  export default function archiver(format: 'zip' | 'tar', options?: ZipArchiveOptions): ZipArchive;

  export interface ZipArchiveOptions {
    zlib?: { level?: number };
    store?: boolean;
    forceZip64?: boolean;
    comment?: string;
  }

  export interface ZipEntryData {
    name: string;
    date?: Date;
    store?: boolean;
    comment?: string;
  }

  export class ZipArchive {
    constructor(options?: ZipArchiveOptions);
    pipe(destination: Writable): this;
    append(source: string | Buffer, data: ZipEntryData): this;
    file(filePath: string, data: ZipEntryData): this;
    finalize(): Promise<void>;
    on(event: 'warning', listener: (err: Error & { code?: string }) => void): this;
    on(event: 'error', listener: (err: Error) => void): this;
    on(event: string, listener: (...args: unknown[]) => void): this;
  }
}
