/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** Address of the game server, e.g. http://localhost:3001. */
    readonly VITE_SERVER_URL?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
