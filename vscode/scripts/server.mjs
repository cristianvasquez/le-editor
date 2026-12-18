// The folder of the server package: $LE_LANGUAGE_SERVER, else ../server in this repository.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repository = resolve(fileURLToPath(new URL('..', import.meta.url)));

export function serverFolder() {
  if (process.env.LE_LANGUAGE_SERVER) return resolve(process.env.LE_LANGUAGE_SERVER);
  return resolve(repository, '../server');
}
