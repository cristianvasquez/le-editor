// The VS Code client: it starts dist/server.cjs for the .le files on the disk.
// The server registers its own file watcher (**/*.{le,pl}), thus the client adds none.
import type { ExtensionContext } from 'vscode';
import {
  LanguageClient,
  type LanguageClientOptions,
  type ServerOptions,
  TransportKind,
} from 'vscode-languageclient/node';

let client: LanguageClient | undefined;

export async function activate(context: ExtensionContext): Promise<void> {
  const module = context.asAbsolutePath('dist/server.cjs');
  const serverOptions: ServerOptions = {
    run: { module, transport: TransportKind.ipc },
    debug: { module, transport: TransportKind.ipc },
  };
  // The server serves only file: documents.
  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ scheme: 'file', language: 'le' }],
  };
  client = new LanguageClient('le', 'Logical English', serverOptions, clientOptions);
  await client.start();
}

export async function deactivate(): Promise<void> {
  const stopping = client;
  client = undefined;
  await stopping?.stop();
}
