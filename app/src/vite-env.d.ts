/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the RUMU narrator backend, set when the app is built. Unset or empty: the
   *  written report is shown as unavailable and no request code path exists. */
  readonly VITE_RUMU_API?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
