// Layer: ai. Public surface of AI upscaling. UI imports from here only.

export { UPSCALE_MODELS, DEFAULT_UPSCALE_MODEL, MAX_OUTPUT_SIDE } from './models';
export type { UpscaleModel, UpscaleModelId } from './models';
export { hasCachedUpscaleModel, upscaleDocument, releaseUpscaleSession } from './service';
export type { UpscaleProgress, UpscalePhase, UpscaleOptions } from './service';
export { detectBackend } from '../background-removal/model-loader';
export { BackgroundRemovalError as AiModelError } from '../background-removal/types';
