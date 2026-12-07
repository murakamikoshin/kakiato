declare const __ARTIFACT_URL__: string;
/** 公開後に決まるアーティファクトのURL（ビルド時に埋め込む） */
export const ARTIFACT_URL: string = typeof __ARTIFACT_URL__ === "string" ? __ARTIFACT_URL__ : "";
