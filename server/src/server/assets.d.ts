// scripts/build.mjs puts these files in dist/server.cjs (esbuild loaders binary and text).
declare module '*.wasm' {
  const bytes: Uint8Array;
  export default bytes;
}
declare module '*.scm' {
  const text: string;
  export default text;
}
