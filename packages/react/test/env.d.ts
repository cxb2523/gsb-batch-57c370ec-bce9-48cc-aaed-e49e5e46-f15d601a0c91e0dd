interface ImportMetaEnv {
  readonly VITE_PEER?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.css?raw' {
  const text: string;
  export default text;
}
