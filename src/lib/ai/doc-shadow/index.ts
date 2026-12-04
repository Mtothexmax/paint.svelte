// Layer: ai. Public surface of the document-shadow-removal feature.
// UI code imports from here — never from the inner modules directly.

export {
	DOC_SHADOW_MODEL,
	QUALITY_LABEL,
	QUALITY_LONG_SIDE,
	DEFAULT_DOC_SHADOW_QUALITY
} from './models';
export type { DocShadowQuality, DocShadowModel } from './models';
export { hasCachedDocShadowModel } from './cache';
export { removeDocumentShadows, releaseDocShadowSession } from './service';
export type { DocShadowProgress, DocShadowPhase, RemoveDocShadowOptions } from './service';
export { detectBackend } from '../background-removal/model-loader';
export { BackgroundRemovalError as AiModelError } from '../background-removal/types';
