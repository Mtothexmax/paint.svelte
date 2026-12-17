// Layer: effects. Public facade for the auto-registered effect system.

export {
	effectById,
	effectCatalog,
	getEffectCatalog,
	loadEffects,
	onEffectsLoaded,
	menuName,
	ADJUSTMENTS_MENU,
	SEGMENTATION_MENU,
	type EffectCatalog,
	type EffectGroup
} from './registry';
export { applyCpuEffect, readActiveLayerPixels, pixelsToSurface } from './cpu/layerIo';
export { applyEffect, applyFilterSwap, renderFilterChain } from './apply';
export { makeGlFilter, ADJUST_GLSL, type GlUniform } from './shaders';
export { asFilterChain, type EffectFilterChain } from './types';
export type {
	CpuImage,
	EffectContext,
	EffectDefinition,
	EffectParam,
	EffectSettings,
	ResolvedEffect
} from './types';