/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL put into QR codes; exposed through `envPrefix` in vite.config.ts. Empty = current origin. */
  readonly PUBLIC_BASE_URL?: string;
}
