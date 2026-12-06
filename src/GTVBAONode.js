import {
	NodeMaterial,
	NodeUpdateType,
	QuadMesh,
	RedFormat,
	RendererUtils,
	RGBAFormat,
	Vector2
} from 'three/webgpu';
import { passTexture, reference, uniform } from 'three/tsl';
import { getGtvbaoContextSignature } from './GTVBAOContextSignature.js';
import {
	GTVBAO_VARIANT_LIMITS,
	getGtvbaoDebugVariantKey,
	isGtvbaoDebugEnabled
} from './GTVBAODebugModes.js';
import GTVBAODepthPrefilter from './GTVBAODepthPrefilter.js';
import { createGtvbaoFragmentNode, getGtvbaoFragmentVariantKey, isAoIntensityFastPath, isExpFactorFastPath } from './GTVBAOFragmentNode.js';
import { GTVBAONodeBase } from './GTVBAONodeBase.js';
import { GTVBAO_PASS_NAMES } from './GTVBAOPassNames.js';
import { createGtvbaoRenderTarget } from './GTVBAORenderTarget.js';
import { GTVBAO_SECTOR_MEASURE_OPTIONS, normalizeGtvbaoSectorMeasure } from './GTVBAOSectorMeasure.js';
import { createGtvbaoDepthAwareAo, createGtvbaoDepthAwareAoFromBuffers, setGtvbaoUpsampleJitterPhase } from './GTVBAOUpsample.js';
import { createGtvbaoVariantValue as createVariantValue, normalizeGtvbaoBool as normalizeBool, normalizeGtvbaoInt as normalizeInt, normalizeGtvbaoNumber as normalizeNumber } from './GTVBAOVariantValue.js';
const _quadMesh = /*@__PURE__*/ new QuadMesh();
const _size = /*@__PURE__*/ new Vector2();
const _temporalRotations = [ 60, 300, 180, 240, 120, 0 ];
const _spatialOffsets = [ 0, 0.5, 0.25, 0.75 ];
const MATERIAL_CACHE_LIMIT = 8;
// The AO resolution is a runtime, uniform-driven input: a scale change resizes
// the targets and the depth MIP chain but never changes the shader variant.
const normalizeGtvbaoResolutionScale = ( value, fallback = 1 ) => {
	const nextValue = Number( value );
	return Number.isFinite( nextValue ) && nextValue > 0 ? nextValue : fallback;
};
let _rendererState;
class GTVBAONode extends GTVBAONodeBase {
	static get type() {
		return 'GTVBAONode';
	}
	constructor( depthNode, normalNode, camera, options = {} ) {
		super( 'vec4' );
		this.depthNode = depthNode;
		this.normalNode = normalNode;
		this.normalEncoding = options.normalEncoding ?? 'view';
		this.updateBeforeType = NodeUpdateType.FRAME;
		this.sliceCount = createVariantValue( this, options.sliceCount ?? 2, normalizeInt( GTVBAO_VARIANT_LIMITS.sliceCount ) );
		this.stepCount = createVariantValue( this, options.stepCount ?? 8, normalizeInt( GTVBAO_VARIANT_LIMITS.stepCount ) );
		this.radius = uniform( options.radius ?? 3, 'float' );
		this.thickness = uniform( options.thickness ?? 0.12, 'float' );
		this._aoIntensityNode = uniform( options.aoIntensity ?? 1, 'float' );
		this.aoIntensity = createVariantValue( this, options.aoIntensity ?? 1, normalizeNumber( 1 ), { mirrorNode: this._aoIntensityNode, shouldRebuild: ( previousValue, nextValue ) => isAoIntensityFastPath( previousValue ) !== isAoIntensityFastPath( nextValue ) } );
		this._expFactorNode = uniform( options.expFactor ?? 2, 'float' );
		this.expFactor = createVariantValue( this, options.expFactor ?? 2, normalizeNumber( 2 ), { mirrorNode: this._expFactorNode, shouldRebuild: ( previousValue, nextValue ) => isExpFactorFastPath( previousValue ) !== isExpFactorFastPath( nextValue ) } );
		this.useScreenSpaceSampling = createVariantValue( this, options.useScreenSpaceSampling ?? true, normalizeBool );
		this.useLinearThickness = createVariantValue( this, options.useLinearThickness ?? true, normalizeBool );
		this.linearThicknessScale = uniform( options.linearThicknessScale ?? 100, 'float' );
		this.maxThickness = uniform( options.maxThickness ?? 0.35, 'float' );
		this.sectorMeasure = createVariantValue( this, options.sectorMeasure ?? GTVBAO_SECTOR_MEASURE_OPTIONS.Cosine, normalizeGtvbaoSectorMeasure );
		this.usePerspectiveCorrectSlice = createVariantValue( this, options.usePerspectiveCorrectSlice ?? true, normalizeBool );
		this.useDepthMips = createVariantValue( this, options.useDepthMips ?? true, normalizeBool );
		this.debugMode = createVariantValue(
			this,
			options.debugMode ?? 0,
			normalizeInt( GTVBAO_VARIANT_LIMITS.debugMode ),
			{
				// Rebuild only when the AO shader variant changes; raw AO shares shader
				// 0. Every transition that flips the active target between the AO and
				// debug render targets must notify, so the target is resized and its
				// texture republished even when the shader is reused.
				shouldRebuild: ( previousValue, nextValue ) => getGtvbaoDebugVariantKey( previousValue ) !== getGtvbaoDebugVariantKey( nextValue ),
				shouldNotify: ( previousValue, nextValue ) => isGtvbaoDebugEnabled( previousValue ) !== isGtvbaoDebugEnabled( nextValue ) || getGtvbaoDebugVariantKey( previousValue ) !== getGtvbaoDebugVariantKey( nextValue )
			}
		);
		this.useTemporalFiltering = options.useTemporalFiltering ?? true;
		// Private storage + accessor: changing the scale must synchronize the
		// targets, the depth MIP chain and the upsample gate even when the drawing
		// buffer itself did not change.
		this._resolutionScale = normalizeGtvbaoResolutionScale( options.resolutionScale ?? 1 );
		// Consumers built through createDepthAwareAo upsample the reduced-resolution
		// AO by depth; the uniform gates it per frame, since it needs the linear-depth
		// MIPs and does nothing useful at full resolution.
		this.useDepthAwareUpsample = options.useDepthAwareUpsample ?? true;
		// Width in AO texels of per-pixel, per-frame jitter of the depth-aware
		// upsample footprint. Active only with useTemporalFiltering and while the
		// depth-aware upsample is active. Lets a temporal resolve (TRAA) integrate
		// neighboring AO texels, removing most coarse flicker at resolutionScale
		// 0.5 and below at the cost of slightly softer AO. Around 2 is reasonable;
		// 0 disables.
		this.upsampleJitter = options.upsampleJitter ?? 0;
		this._upsampleEnabled = uniform( 0 );
		this._upsampleJitter = uniform( 0 );
		this._upsampleJitterPhase = uniform( new Vector2() );
		this._onVariantChange = null;
		this._variantBatchDepth = 0;
		this._batchedVariantNotify = false;
		this._batchedVariantRebuild = false;
		this._resolution = uniform( new Vector2() );
		this._halfProjScale = uniform( 1 );
		this._temporalDirection = uniform( 0 );
		this._temporalOffset = uniform( 0 );
		this._cameraProjectionMatrixInverse = uniform( camera.projectionMatrixInverse );
		this._cameraNear = reference( 'near', 'float', camera );
		this._cameraFar = reference( 'far', 'float', camera );
		this._camera = camera;
		this._isOrthographicCamera = camera.isOrthographicCamera === true;
		this._depthPrefilter = new GTVBAODepthPrefilter( this.depthNode, this._cameraNear, this._cameraFar, this.maxThickness, this._isOrthographicCamera );
		this._aoRenderTarget = createGtvbaoRenderTarget( GTVBAO_PASS_NAMES.ao, RedFormat );
		this._debugRenderTarget = createGtvbaoRenderTarget( GTVBAO_PASS_NAMES.debug, RGBAFormat );
		this._material = new NodeMaterial();
		this._material.name = GTVBAO_PASS_NAMES.ao;
		// One compiled material per variant avoids recompiling AO when switching back
		// or rebuilding a consumer; a bound keeps slider sweeps from accumulating pipelines.
		// Depth/normal node identities and primitive context flags invalidate the cache;
		// object/function entries are per-build nodes and closures, not deterministic AO inputs.
		this._materials = new Map();
		this._materialInputs = null;
		this._fragmentContext = null;
		this._logarithmicDepthBuffer = false;
		// The AO target uses LinearFilter, so consumers sampling at full resolution get
		// hardware bilinear upsampling for free when resolutionScale < 1. Note that
		// GTVBAODenoiseNode sizes itself from this texture, so denoising intentionally
		// runs at AO resolution (its radius is in AO texels) before the bilinear upscale.
		this._textureNode = passTexture( this, this._getActiveRenderTarget().texture );
		this._lastSize = { aoWidth: 0, aoHeight: 0, projectionScale: - 1, targetIsDebug: null };
		// The drawing buffer reported by the last setSize(), so a variant or scale
		// change between frames can resynchronize the targets without waiting for
		// the next updateBefore().
		this._canvasWidth = 0;
		this._canvasHeight = 0;
		this._disposed = false;
	}
	get resolutionScale() {
		return this._resolutionScale;
	}
	set resolutionScale( value ) {
		const nextValue = normalizeGtvbaoResolutionScale( value, this._resolutionScale );
		if ( nextValue === this._resolutionScale ) return;
		this._resolutionScale = nextValue;
		// A scale change is uniform-driven: resize the targets and the depth MIP
		// chain in place, refresh the upsample gate, but leave the shader variant
		// (and therefore the consumers' pipeline) alone.
		this._syncRenderState();
	}
	setVariantChangeCallback( callback ) {
		this._onVariantChange = callback;
	}
	batchVariantChanges( callback ) {
		this._variantBatchDepth ++;
		try {
			return callback();
		} finally {
			this._variantBatchDepth --;
			if ( this._variantBatchDepth === 0 && this._batchedVariantNotify ) {
				const rebuild = this._batchedVariantRebuild;
				this._batchedVariantNotify = false;
				this._batchedVariantRebuild = false;
				this._markVariantDirty( rebuild );
			}
		}
	}
	_markVariantDirty( rebuildMaterial = true ) {
		if ( this._disposed ) return;
		// A variant change can flip the active target (debug mode) or toggle the
		// depth MIP chain and the upsample flag. Synchronize the targets before
		// publishing the selected format, since r186 infers float for RedFormat
		// and vec4 for RGBAFormat when compiling texture samples.
		this._syncRenderState();
		if ( this._variantBatchDepth > 0 ) {
			this._batchedVariantNotify = true;
			this._batchedVariantRebuild ||= rebuildMaterial;
			return;
		}
		if ( rebuildMaterial ) {
			this.needsUpdate = true;
			this._refreshMaterialFragmentNode();
		}
		if ( this._onVariantChange !== null ) this._onVariantChange();
	}
	_syncRenderState() {
		if ( this._disposed ) return;
		const target = this._getActiveRenderTarget();
		// Publish the selected texture first so consumers rebuilding in the same
		// turn see the correct format.
		this._textureNode.value = target.texture;
		if ( this._canvasWidth > 0 && this._canvasHeight > 0 ) this.setSize( this._canvasWidth, this._canvasHeight );
		// The upsample uniform is otherwise refreshed per frame; update it now so a
		// consumer rebuilt between frames does not read a stale gate.
		this._upsampleEnabled.value = this.isDepthAwareUpsampleActive() ? 1 : 0;
	}
	_refreshMaterialFragmentNode() {
		if ( this._fragmentContext === null ) {
			this._material.needsUpdate = true;
			return;
		}
		const previousMaterial = this._material;
		let previousMaterialDisposed = false;
		const inputs = this._materialInputs;
		const contextSignature = getGtvbaoContextSignature( this._fragmentContext );
		if ( inputs === null || inputs.depthNode !== this.depthNode || inputs.normalNode !== this.normalNode || inputs.contextSignature !== contextSignature ) {
			for ( const material of this._materials.values() ) {
				material.dispose();
				previousMaterialDisposed ||= material === previousMaterial;
			}
			this._materials.clear();
			this._materialInputs = { depthNode: this.depthNode, normalNode: this.normalNode, contextSignature };
		}
		const key = getGtvbaoFragmentVariantKey( this, this._logarithmicDepthBuffer );
		let material = this._materials.get( key );
		if ( material !== undefined ) {
			this._materials.delete( key );
			this._materials.set( key, material );
		} else {
			material = new NodeMaterial();
			material.name = GTVBAO_PASS_NAMES.ao;
			material.fragmentNode = createGtvbaoFragmentNode( this, this._logarithmicDepthBuffer, this._fragmentContext );
			this._materials.set( key, material );
			while ( this._materials.size > MATERIAL_CACHE_LIMIT ) {
				const oldestKey = this._materials.keys().next().value;
				const oldestMaterial = this._materials.get( oldestKey );
				oldestMaterial.dispose();
				previousMaterialDisposed ||= oldestMaterial === previousMaterial;
				this._materials.delete( oldestKey );
			}
		}
		if ( previousMaterial !== material && ! previousMaterialDisposed && ! [ ...this._materials.values() ].includes( previousMaterial ) ) previousMaterial.dispose();
		this._material = material;
	}
	_getActiveRenderTarget() {
		return isGtvbaoDebugEnabled( this.debugMode.value ) ? this._debugRenderTarget : this._aoRenderTarget;
	}
	getTextureNode() {
		return this._textureNode;
	}
	// Linear-depth MIP chain at AO resolution; level 0 doubles as the depth
	// source for GTVBAODenoiseNode. Only refreshed while useDepthMips is on.
	getDepthMipNodes() {
		return this._depthPrefilter.mipTextureNodes;
	}
	/** The AO texture read at a lit fragment, upsampled by depth while enabled. */
	createDepthAwareAo( aoTexture, fragment ) {
		return createGtvbaoDepthAwareAo( this, aoTexture, fragment );
	}
	/** The same for a full-screen quad, reconstructing the fragment from the pre-pass buffers. */
	createDepthAwareAoFromBuffers( aoTexture, depthTexture, normalTexture, screenUv ) {
		return createGtvbaoDepthAwareAoFromBuffers( this, aoTexture, depthTexture, normalTexture, screenUv );
	}
	isDepthAwareUpsampleActive() {
		return this.useDepthAwareUpsample && this.useDepthMips.value && this.resolutionScale < 1;
	}
	setSize( width, height ) {
		this._canvasWidth = width;
		this._canvasHeight = height;
		const renderTarget = this._getActiveRenderTarget();
		const targetIsDebug = renderTarget === this._debugRenderTarget;
		const aoWidth = Math.max( 1, Math.round( width * this.resolutionScale ) );
		const aoHeight = Math.max( 1, Math.round( height * this.resolutionScale ) );
		// Depth MIPs are rebuilt at the current AO resolution whenever they are on,
		// and released (back to 1x1 placeholders) whenever they are off. The
		// prefilter dedupes on its own size, so a no-op frame allocates nothing.
		if ( this.useDepthMips.value ) this._depthPrefilter.setSize( aoWidth, aoHeight, width, height );
		else this._depthPrefilter.release();
		const projectionScale = this._camera.projectionMatrix.elements[ 5 ];
		const last = this._lastSize;
		if (
			last.aoWidth === aoWidth &&
			last.aoHeight === aoHeight &&
			last.projectionScale === projectionScale &&
			last.targetIsDebug === targetIsDebug
		) {
			// The uniforms being just updated by the same computed values keeps them
			// current without touching the targets.
			this._resolution.value.set( aoWidth, aoHeight );
			this._halfProjScale.value = aoHeight * projectionScale * 0.25;
			return;
		}
		last.aoWidth = aoWidth;
		last.aoHeight = aoHeight;
		last.projectionScale = projectionScale;
		last.targetIsDebug = targetIsDebug;
		this._resolution.value.set( aoWidth, aoHeight );
		// Re-entering the active state always reallocates at the current size: a
		// target shrunk to 1x1 is rebuilt here, never reused at its old dimensions.
		renderTarget.setSize( aoWidth, aoHeight );
		const inactiveRenderTarget = targetIsDebug ? this._aoRenderTarget : this._debugRenderTarget;
		if ( inactiveRenderTarget.width !== 1 || inactiveRenderTarget.height !== 1 ) inactiveRenderTarget.setSize( 1, 1 );
		this._halfProjScale.value = aoHeight * projectionScale * 0.25;
	}
	updateBefore( frame ) {
		const { renderer } = frame;
		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );
		const size = renderer.getDrawingBufferSize( _size );
		this.setSize( size.width, size.height );
		if ( this.useTemporalFiltering === true ) {
			const frameId = frame.frameId;
			this._temporalDirection.value = _temporalRotations[ frameId % 6 ] / 360;
			this._temporalOffset.value = _spatialOffsets[ frameId % 4 ];
		} else {
			this._temporalDirection.value = 1;
			this._temporalOffset.value = 1;
		}
		if ( this.useDepthMips.value ) this._depthPrefilter.compute( renderer );
		// The uniform may still hold a stale value if the gate changed without a
		// variant notification (resolutionScale, useDepthAwareUpsample, ...).
		this._upsampleEnabled.value = this.isDepthAwareUpsampleActive() ? 1 : 0;
		const jitterActive = this.useTemporalFiltering === true && this.isDepthAwareUpsampleActive();
		this._upsampleJitter.value = jitterActive ? this.upsampleJitter : 0;
		setGtvbaoUpsampleJitterPhase( this._upsampleJitterPhase.value, frame.frameId );
		_quadMesh.material = this._material;
		const renderTarget = this._getActiveRenderTarget();
		_quadMesh.name = renderTarget === this._debugRenderTarget ? GTVBAO_PASS_NAMES.debug : GTVBAO_PASS_NAMES.ao;
		renderer.setRenderTarget( renderTarget );
		// resetRendererState() enables autoClear, so the quad pass itself clears the
		// target via loadOp; an explicit renderer.clear() would cost an extra render pass.
		// Background pixels are discarded and keep this white (unoccluded) clear.
		renderer.setClearColor( 0xffffff, 1 );
		_quadMesh.render( renderer );
		RendererUtils.restoreRendererState( renderer, _rendererState );
	}
	setup( builder ) {
		this._logarithmicDepthBuffer = builder.renderer.logarithmicDepthBuffer === true && ! this._isOrthographicCamera;
		this._depthPrefilter.setLogarithmicDepthBuffer( this._logarithmicDepthBuffer );
		this._fragmentContext = builder.getSharedContext();
		// Re-entering the pipeline must not reuse a target left at 1x1; the
		// per-frame setSize rebuilds it, and refreshing the gate here keeps the
		// first frame from sampling a stale upsample flag.
		this._upsampleEnabled.value = this.isDepthAwareUpsampleActive() ? 1 : 0;
		this._refreshMaterialFragmentNode();
		return this._textureNode;
	}
	dispose() {
		if ( this._disposed ) return;
		this._disposed = true;
		this._depthPrefilter.dispose();
		this._aoRenderTarget.dispose();
		this._debugRenderTarget.dispose();
		// _material may be a view onto a cached entry, or a placeholder not yet
		// inserted into _materials; the Set makes each material disposed once.
		const materials = new Set( this._materials.values() );
		materials.add( this._material );
		for ( const material of materials ) material.dispose();
		this._materials.clear();
	}
}
export default GTVBAONode;
export const gtvbao = ( depthNode, normalNode, camera, options ) => new GTVBAONode( depthNode, normalNode, camera, options );
export { GTVBAO_DEBUG_MODE_OPTIONS, GTVBAO_VARIANT_LIMITS, getGtvbaoDebugVariantKey, isGtvbaoDebugEnabled, isGtvbaoTemporalJitterDebug } from './GTVBAODebugModes.js';
export { GTVBAO_SECTOR_MEASURE_OPTIONS } from './GTVBAOSectorMeasure.js';
