// A small LSP client for the tests: it starts the server as a process and
// speaks JSON-RPC with Content-Length frames on stdin and stdout.
import { type ChildProcess, spawn } from 'node:child_process';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface Position {
  line: number;
  character: number;
}
export interface Range {
  start: Position;
  end: Position;
}
export interface Diagnostic {
  range: Range;
  severity: number;
  source: string;
  message: string;
}
interface Message {
  id?: number;
  method?: string;
  params?: any;
  result?: any;
  error?: { message: string };
}

export const uriOf = (path: string) => pathToFileURL(path).href;

/** The position of `needle` in `text`, plus `delta` characters. */
export function positionOf(text: string, needle: string, delta = 0): Position {
  const at = text.indexOf(needle);
  if (at < 0) throw new Error(`${needle} is not in the text`);
  const before = text.slice(0, at + delta).split('\n');
  return { line: before.length - 1, character: before[before.length - 1].length };
}

/** The text of a range. */
export function textOf(text: string, range: Range): string {
  const lines = text.split('\n');
  const offset = (p: Position) => lines.slice(0, p.line).reduce((n, line) => n + line.length + 1, 0) + p.character;
  return text.slice(offset(range.start), offset(range.end));
}

export class Client {
  private buffer = Buffer.alloc(0);
  private nextId = 1;
  private pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  private versions = new Map<string, number>();
  readonly diagnostics = new Map<string, Diagnostic[]>();
  readonly logs: Array<{ type: number; message: string }> = [];
  private waiters: Array<() => void> = [];
  private constructor(private readonly process: ChildProcess) {
    process.stdout!.on('data', (chunk: Buffer) => this.receive(chunk));
  }

  /** Starts the server with these arguments (default: --stdio). */
  static async start(server: string, capabilities: object = {}, args = ['--stdio']): Promise<Client> {
    const child = spawn(process.execPath, [server, ...args], {
      cwd: dirname(server),
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    const client = new Client(child);
    await client.request('initialize', { processId: process.pid, rootUri: null, capabilities });
    client.notify('initialized', {});
    return client;
  }

  private receive(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      const header = this.buffer.indexOf('\r\n\r\n');
      if (header < 0) return;
      const length = Number(/Content-Length: (\d+)/i.exec(this.buffer.subarray(0, header).toString())![1]);
      if (this.buffer.length < header + 4 + length) return;
      const message: Message = JSON.parse(this.buffer.subarray(header + 4, header + 4 + length).toString('utf8'));
      this.buffer = this.buffer.subarray(header + 4 + length);
      this.handle(message);
    }
  }

  private handle(message: Message): void {
    if (message.method && message.id !== undefined) {
      this.send({ id: message.id, result: null });
    } else if (message.method === 'textDocument/publishDiagnostics') {
      this.diagnostics.set(message.params.uri, message.params.diagnostics);
    } else if (message.method === 'window/logMessage') {
      this.logs.push(message.params);
    } else if (message.id !== undefined) {
      const pending = this.pending.get(message.id);
      this.pending.delete(message.id);
      if (message.error) pending?.reject(new Error(message.error.message));
      else pending?.resolve(message.result);
    }
    for (const waiter of this.waiters) waiter();
  }

  private send(message: object): void {
    const body = JSON.stringify({ jsonrpc: '2.0', ...message });
    this.process.stdin!.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
  }

  request<T = any>(method: string, params: unknown): Promise<T> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.send({ id, method, params });
    });
  }

  notify(method: string, params: unknown): void {
    this.send({ method, params });
  }

  /** Waits until `test` is true. It is tested after each message. */
  until(test: () => boolean, timeout = 5000): Promise<void> {
    return new Promise((resolve, reject) => {
      const check = () => {
        if (!test()) return;
        clearTimeout(timer);
        this.waiters = this.waiters.filter((waiter) => waiter !== check);
        resolve();
      };
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((waiter) => waiter !== check);
        reject(new Error('timeout'));
      }, timeout);
      this.waiters.push(check);
      check();
    });
  }

  /** Waits for diagnostics of `uri` that pass `test`, and gives them. */
  async diagnosticsOf(uri: string, test: (diagnostics: Diagnostic[]) => boolean = () => true): Promise<Diagnostic[]> {
    await this.until(() => this.diagnostics.has(uri) && test(this.diagnostics.get(uri)!));
    return this.diagnostics.get(uri)!;
  }

  open(path: string, text: string): string {
    const uri = uriOf(path);
    this.diagnostics.delete(uri);
    this.versions.set(uri, 1);
    this.notify('textDocument/didOpen', { textDocument: { uri, languageId: 'le', version: 1, text } });
    return uri;
  }

  change(path: string, text: string): void {
    const uri = uriOf(path);
    const version = (this.versions.get(uri) ?? 1) + 1;
    this.versions.set(uri, version);
    this.notify('textDocument/didChange', { textDocument: { uri, version }, contentChanges: [{ text }] });
  }

  close(path: string): void {
    this.notify('textDocument/didClose', { textDocument: { uri: uriOf(path) } });
  }

  definition(path: string, position: Position) {
    return this.request('textDocument/definition', { textDocument: { uri: uriOf(path) }, position });
  }

  references(path: string, position: Position, includeDeclaration: boolean) {
    return this.request<Array<{ uri: string; range: Range }> | null>('textDocument/references', {
      textDocument: { uri: uriOf(path) },
      position,
      context: { includeDeclaration },
    });
  }

  async stop(): Promise<void> {
    await this.request('shutdown', null);
    this.notify('exit', null);
    await new Promise((resolve) =>
      this.process.exitCode !== null ? resolve(null) : this.process.once('exit', resolve),
    );
  }
}
