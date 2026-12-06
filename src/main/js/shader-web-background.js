/*
 * Copyright 2020  Kazimierz Pogoda
 *
 * This file is part of shader-web-background.
 *
 * shader-web-background is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * shader-web-background is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with shader-web-background.  If not, see <https://www.gnu.org/licenses/>.
 */

"use strict";

const
  VERTEX_SHADER_SCRIPT_TYPE = "x-shader/x-vertex",
  FRAGMENT_SHADER_SCRIPT_TYPE = "x-shader/x-fragment",
  CANVAS_ELEMENT_ID = "shader-web-background",
  FALLBACK_CLASS = "shader-web-background-fallback",
  VERTEX_ATTRIBUTE = "V",
  DEFAULT_VERTEX_SHADER = "attribute vec2 V;void main(){gl_Position=vec4(V,0,1);}",
  /** @type {!TextureInitializer} */
  DEFAULT_TEXTURE_INITIALIZER = (gl, ctx) => {
    ctx.initHalfFloatRGBATexture(ctx.width, ctx.height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  },
  /** @type {!ErrorHandler} */
  DEFAULT_ON_ERROR = (error, canvas) => {
    console.warn("shader-web-background cannot shade, adding fallback CSS classes");
    document.documentElement.classList.add(FALLBACK_CLASS);
    canvas.classList.add(FALLBACK_CLASS);
    if (error instanceof shaderWebBackground.GlError) {
      console.warn("Not sufficient WebGL support:", error);
    } else {
      throw error;
    }
  };

/**
 * @param {*} condition
 * @param {!string} message
 */
function check(condition, message) {
  if (!condition) throw new shaderWebBackground.ConfigError(message);
}

/**
 * @param {*} canvas
 * @return {!HTMLCanvasElement}
 */
function checkIfCanvas(canvas) {
  check(canvas instanceof HTMLCanvasElement, "config.canvas must be instance of canvas");
  return /** @type {!HTMLCanvasElement} */ (canvas);
}

/**
 * @return {!HTMLCanvasElement}
 */
function newBackgroundCanvas() {
  const canvas =
    /** @type {!HTMLCanvasElement} */ (document.createElement("canvas"));
  const style = canvas.style;
  canvas.id = CANVAS_ELEMENT_ID;
  style.width = "100vw";
  style.height = "100vh";
  style.position = "fixed";
  style.top = "0";
  style.left = "0";
  style.zIndex = -9999;
  return canvas;
}

/**
 * @param {!string} type
 * @param {!string} id
 * @return {!string}
 */
const scriptSpec = (type, id) => "<script type=\"" + type + "\" id=\"" + id + "\">";

/**
 * @param {!Element} element
 * @param {!string} type
 * @param {!string} id
 */
function checkScript(element, type, id) {
  check(
    (element instanceof HTMLScriptElement)
      && (element.type === type),
    "Shader source element of id \"" + id + "\" "
      + "should be of type: " + scriptSpec(type, id)
  );
}

/**
 * @param {!string} id
 * @return {!string}
 */
function getFragmentShaderSource(id) {
  const element = document.getElementById(id);
  check(element, "Missing shader source: " + scriptSpec(FRAGMENT_SHADER_SCRIPT_TYPE, id));
  checkScript(/** @type {!Element} */ (element), FRAGMENT_SHADER_SCRIPT_TYPE, id);
  return element.text;
}

/**
 * @param {!string} id
 * @return {!string}
 */
function getVertexShaderSource(id) {
  const vertexShaderId = id + "Vertex";
  const element = document.getElementById(vertexShaderId);
  if (element) {
    checkScript(element, VERTEX_SHADER_SCRIPT_TYPE, vertexShaderId);
    return element.text;
  }
  return DEFAULT_VERTEX_SHADER;
}

/**
 * @param {!string} eventType
 * @param {!function()} call
 */
function doOrWaitFor(eventType, call) {
  if ((document.readyState !== "loading")) {
    call();
  } else {
    window.addEventListener(eventType, call);
  }
}

/**
 * @typedef {{
 *   location: !WebGLUniformLocation,
 *   setter:   !UniformSetter
 * }}
 */
var Uniform;

class Renderer {

  /**
   * @param {!GlWrapper} glWrapper
   * @param {!Context} context
   * @param {!Program} program
   * @param {!Array<!Uniform>} uniforms
   */
  constructor(glWrapper, context, program, uniforms) {
    this.program = program;
    const gl = glWrapper.gl;
    this.fillUniforms = () => {
      for (const uniform of uniforms) {
        uniform.setter(gl, uniform.location, context);
      }
    }
    this.draw = () => {
      glWrapper.drawQuad(program.vertexAttributeLocation);
      glWrapper.unbindTextures();
    }
  }

  render() {
    this.program.draw(
      this.fillUniforms,
      this.draw
    );
  }

}

/**
 * @param {!HTMLCanvasElement} canvas
 * @param {!Object} contextAttrs
 * @return {!GlWrapper}
 * @throws {shaderWebBackground.GlError}
 */
function initCanvas(canvas, contextAttrs) {
  try {
    return new GlWrapper(canvas, contextAttrs);
  } catch (/** @type {!Error} */ error) {
    throw new shaderWebBackground.GlError(error.message);
  }
}

/**
 * @param {!GlWrapper} wrapper
 * @param {!string} id
 * @param {!string} vertexShaderSource
 * @param {!string} fragmentShaderSource
 * @return {!WebGLProgram}
 * @throws {shaderWebBackground.ConfigError}
 */
function initProgram(wrapper, id, vertexShaderSource, fragmentShaderSource) {
  try {
    return wrapper.initProgram(id, vertexShaderSource, fragmentShaderSource)
  } catch (/** @type {!Error} */ error) {
    throw new shaderWebBackground.ConfigError(error.message);
  }
}

/**
 * Builds a brand new rendering pipeline: offscreen double buffers,
 * compiled programs and renderers for all the configured shaders.
 *
 * All the GL resources created by a failed build attempt are released
 * before the original error is rethrown, so a failed build never leaves
 * behind a half initialized renderer.
 *
 * @param {!GlWrapper} wrapper
 * @param {!Context} context
 * @param {!Object<string, !Shader>} shaders
 * @return {{
 *   buffers: !Object<string, !DoubleBuffer>,
 *   renderers: !Array<!Renderer>,
 *   programs: !Array<!WebGLProgram>
 * }}
 * @throws {shaderWebBackground.ConfigError}
 */
function buildPipeline(wrapper, context, shaders) {
  /** @type {!Object<string, !DoubleBuffer>} */
  const buffers = {};
  /** @type {!Array<!Renderer>} */
  const renderers = [];
  /** @type {!Array<!WebGLProgram>} */
  const programs = [];
  /** @type {!Array<!DoubleBuffer>} */
  const createdBuffers = [];
  const programCountBeforeBuild = wrapper.programs.length;
  try {
    const imageShaderIndex = Object.keys(shaders).length - 1;
    let index = 0;
    for (const id in shaders) {

      if (index++ < imageShaderIndex) {
        const textureInitializer = shaders[id].texture || DEFAULT_TEXTURE_INITIALIZER;
        const buffer = wrapper.newDoubleBuffer(() => {
          textureInitializer(wrapper.gl, context);
        });
        buffers[id] = buffer;
        createdBuffers.push(buffer);
      }

      const rawProgram = initProgram(
        wrapper,
        id,
        getVertexShaderSource(id),
        getFragmentShaderSource(id)
      );
      programs.push(rawProgram);
      const program = wrapper.wrapProgram(
        id,
        rawProgram,
        VERTEX_ATTRIBUTE,
        buffers[id]
      );

      const uniformSetters =
        (shaders[id].uniforms) || /** @type {!UniformSetters} */ ({});
      var extraUniforms = Object.keys(uniformSetters);
      for (const spec of program.uniformSpecs) {
        check(
          uniformSetters[spec.name],
          "No configuration for uniform \"" + spec.name
            + "\" defined in shader \"" + id + "\""
        );
        extraUniforms = extraUniforms.filter(name => name !== spec.name);
      }

      if (extraUniforms.length !== 0) {
        console.warn(
          "Extra uniforms configured for shader \"" + id
            + "\", which are not present in the shader code "
            + "- might have been removed by GLSL compiler if not used: " + extraUniforms.join(", ")
        );
      }

      /** @type {!Array<!Uniform>} */
      const uniforms = program.uniformSpecs.map(spec => ({
        /** @type {!WebGLUniformLocation} */
        location: spec.location,
        /** @type {!UniformSetter} */
        setter: uniformSetters[spec.name]
      }));

      renderers.push(
        new Renderer(wrapper, context, program, uniforms)
      );

    }
    return {buffers, renderers, programs};
  } catch (/** @type {!Error} */ error) {
    // rollback everything created during this failed attempt
    for (const buffer of createdBuffers) {
      buffer.release();
    }
    const failedPrograms = wrapper.programs.splice(programCountBeforeBuild);
    wrapper.releasePrograms(failedPrograms);
    throw /** @type {!Error} */ (error);
  }
}

/**
 * @param {!HTMLCanvasElement} canvas
 * @param {!Object<string, !Shader>} shaders
 * @param {function(Context)|undefined} onInit
 * @param {function(!number, !number, Context=)|undefined} onResize
 * @param {function(Context)|undefined} onBeforeFrame
 * @param {function(Context)|undefined} onAfterFrame
 * @param {!ErrorHandler} onError
 * @return {Context}
 */
function doShade(canvas, shaders, onInit, onResize, onBeforeFrame, onAfterFrame, onError) {

  // in the future it should be configurable as well
  const contextAttrs = {
    antialias: false,
    depth: false,
    alpha: false
  };
  /** @type {!GlWrapper} */
  let glWrapper = initCanvas(canvas, contextAttrs);

  /** @type {!Object<string, !DoubleBuffer>} */
  let buffers = {};
  /** @type {!Array<!Renderer>} */
  let renderers = [];
  /** @type {!Array<!WebGLProgram>} */
  let programs = [];

  // animation loop state
  /** @type {!number} */
  let loopGeneration = 0;
  /** @type {!number} */
  let rafId = 0;
  /** @type {!boolean} */
  let running = false;
  /** @type {!boolean} */
  let contextLost = false;
  // becomes true once the initial onInit/onResize sequence has run,
  // therefore onInit is never invoked again during subsequent rebuilds
  /** @type {!boolean} */
  let initialized = false;

  /** @type {Context} */
  const context = {
    gl: glWrapper.gl,
    canvas: canvas,
    width: 0,
    height: 0,
    cssPixelRatio: 0,
    cssWidth: 0,
    cssHeight: 0,
    /** @type {!function(!number, !number): !boolean} */
    isOverShader: (x, y) => {
      const rect = canvas.getBoundingClientRect();
      return (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom);
    },
    /*
      gl_FragCoord contains floating point values aligned with the middle of a pixel,
      therefore we are adjust our coordinates by half to make them match
     */
    /** @type {!function(!number): !number} */
    toShaderX: (x) =>
      (x - canvas.getBoundingClientRect().left)
      * context.cssPixelRatio + .5,
    /** @type {!function(!number): !number} */
    toShaderY: (y) =>
      (canvas.height - (y - canvas.getBoundingClientRect().top)
      * context.cssPixelRatio) - .5,
    /** @type {!function(): boolean} */
    maybeResize: () => {
      if ((context.cssWidth !== canvas.clientWidth)
        || (context.cssHeight !== canvas.clientHeight)
      ) {
        // a size change rebuilds the whole pipeline at the new dimensions
        // and notifies via onResize, exactly like the former resize path
        rebuild(true);
        return true;
      }
      return false;
    },
    /** @type {!function()} */
    resize: () => {
      rebuild(false);
    },
    /** @type {!function()} */
    rebuild: () => {
      rebuild(true);
    },
    /** @type {!TextureBinder} */
    texture: (loc, tex) => glWrapper.bindTexture(loc, tex),
    buffers: {},
    /** @type {!function(!number, !number)} */
    initHalfFloatRGBATexture: (width, height) => {
      glWrapper.texImage2DHalfFloatRGBA(width, height);
    }
  };

  /**
   * Recomputes the canvas drawing buffer size, updates the context
   * dimensions and (re)initializes all the offscreen textures.
   */
  function applySize() {
    const
      pixelRatio = window.devicePixelRatio || 1,
      cssWidth   = canvas.clientWidth,
      cssHeight  = canvas.clientHeight,
      width      = Math.floor(cssWidth  * pixelRatio),
      height     = Math.floor(cssHeight * pixelRatio);

    canvas.width  = width;
    canvas.height = height;

    context.width         = width;
    context.height        = height;
    context.cssPixelRatio = pixelRatio;
    context.cssWidth      = cssWidth;
    context.cssHeight     = cssHeight;

    glWrapper.updateViewportSize();

    for (const renderer of renderers) {
      renderer.program.init(width, height);
    }
  }

  /**
   * Releases all the GL resources of the given pipeline.
   *
   * Releases the offscreen double buffers and the given (previous
   * generation) programs. Used for same-context rebuilds where the wrapper
   * itself stays alive, so it must not touch programs of the new pipeline.
   *
   * @param {!GlWrapper} wrapper
   * @param {!Object<string, !DoubleBuffer>} pipelineBuffers
   * @param {!Array<!WebGLProgram>} pipelinePrograms
   */
  function releasePipeline(wrapper, pipelineBuffers, pipelinePrograms) {
    for (const id in pipelineBuffers) {
      pipelineBuffers[id].release();
    }
    wrapper.releasePrograms(pipelinePrograms);
  }

  /**
   * Stops the current animation loop. All the already scheduled
   * requestAnimationFrame callbacks become no-ops thanks to the
   * loop generation token.
   */
  function stopLoop() {
    running = false;
    loopGeneration++;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  /**
   * (Re)starts the animation loop.
   */
  function startLoop() {
    if (running || contextLost) {
      return;
    }
    running = true;
    const generation = loopGeneration;
    const animate = () => {
      // stale callback of a previous loop generation - do nothing,
      // the new generation is driving the animation already
      if (generation !== loopGeneration) {
        return;
      }
      rafId = 0;
      if (contextLost) {
        running = false;
        return;
      }
      // a size change rebuilds the pipeline and bumps the loop generation,
      // in such case this stale callback must not render any frame
      context.maybeResize();
      if (generation !== loopGeneration) {
        return;
      }
      if (onBeforeFrame) {
        onBeforeFrame(context);
      }
      for (const renderer of renderers) {
        renderer.render();
      }
      if (onAfterFrame) {
        onAfterFrame(context);
      }
      if (generation === loopGeneration && running && !contextLost) {
        rafId = requestAnimationFrame(animate);
      }
    };
    rafId = requestAnimationFrame(animate);
  }

  /**
   * Recreates the whole rendering pipeline at the current configuration:
   * double buffers, framebuffers, textures and compiled programs.
   *
   * On success the previous GL resources are released only after the new
   * pipeline compiles, and the animation loop stays stopped while the
   * swap happens, so no stale texture is ever used for drawing. On
   * failure the previous renderer keeps working (or the loop stays
   * stopped after a context loss) and another rebuild can be attempted
   * later - no half initialized renderer remains.
   *
   * @param {boolean} notifyResize - trigger the onResize callback
   */
  function rebuild(notifyResize) {
    // no GL available while the context is lost - the restored event
    // performs the rebuild, and before the first init the load handler does
    if (contextLost || !initialized) {
      return;
    }
    const previousWrapper = glWrapper;
    const previousBuffers = buffers;
    const previousPrograms = programs;
    const previousRenderers = renderers;
    try {
      // stop rendering before touching any GL resource, so no frame can
      // be drawn with textures being torn down
      stopLoop();

      const pipeline = buildPipeline(previousWrapper, context, shaders);

      // the new pipeline compiled successfully - only now tear down the old one
      releasePipeline(previousWrapper, previousBuffers, previousPrograms);

      buffers = pipeline.buffers;
      renderers = pipeline.renderers;
      programs = pipeline.programs;

      // swap the buffers object in place to preserve the context identity
      // and all the references captured by uniform setters
      for (const id in context.buffers) {
        delete context.buffers[id];
      }
      for (const id in buffers) {
        context.buffers[id] = buffers[id];
      }

      applySize();

      // rebuild never calls onInit - only the very first initialization does.
      // onResize on the other hand is the lifecycle hook of every rebuild.
      if (notifyResize && onResize) {
        onResize(context.width, context.height, context);
      }

      startLoop();
    } catch (/** @type {!Error} */ error) {
      // the failed build already rolled back its own resources, while the
      // previous renderer is untouched and remains ready for another attempt
      onError(error, canvas);
      if (!contextLost && previousRenderers.length !== 0) {
        startLoop();
      }
    }
  }

  // build the initial pipeline synchronously, so configuration and shader
  // compilation problems are reported exactly like before
  const initialPipeline = buildPipeline(glWrapper, context, shaders);
  buffers = initialPipeline.buffers;
  renderers = initialPipeline.renderers;
  programs = initialPipeline.programs;
  for (const id in buffers) {
    context.buffers[id] = buffers[id];
  }

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    contextLost = true;
    // suspend the animation loop until the context is restored
    stopLoop();
  });

  canvas.addEventListener("webglcontextrestored", () => {
    contextLost = false;
    // firstTime marks the case where the context was lost before the
    // deferred load-time initialization ever ran
    const firstTime = !initialized;
    /** @type {?GlWrapper} */
    let newWrapper = null;
    try {
      stopLoop();
      // the restored context needs a brand new wrapper - all previous
      // GL object handles are invalid now
      newWrapper = initCanvas(canvas, contextAttrs);

      const pipeline = buildPipeline(newWrapper, context, shaders);

      // On context loss the implementation already freed every GL object,
      // and by the time "webglcontextrestored" fires the context is live
      // again. Explicitly deleting the stale handles would only raise
      // INVALID_OPERATION, therefore the previous wrapper is simply dropped.
      glWrapper = newWrapper;
      buffers = pipeline.buffers;
      renderers = pipeline.renderers;
      programs = pipeline.programs;

      for (const id in context.buffers) {
        delete context.buffers[id];
      }
      for (const id in buffers) {
        context.buffers[id] = buffers[id];
      }
      context.gl = newWrapper.gl;

      applySize();

      if (firstTime) {
        // the context returned before the first load handler could run,
        // so perform the first-time initialization here; onInit still runs
        // exactly once in the whole renderer lifetime
        if (onInit) {
          onInit(context);
        }
        initialized = true;
      }
      // onResize is the lifecycle hook of every (re)build, including the
      // first one and every context restoration
      if (onResize) {
        onResize(context.width, context.height, context);
      }

      // the frame counter is owned by the page callbacks, which keep
      // their state across context loss - animation simply continues
      startLoop();
    } catch (/** @type {!Error} */ error) {
      // no half initialized renderer: the failed build already rolled back
      // the programs and buffers it created. The context itself is alive,
      // so keep the new wrapper and report through onError; the loop stays
      // stopped (the previous renderers reference handles which vanished
      // with the lost context), and a later rebuild() succeeds against the
      // live context once the underlying problem (e.g. a broken shader)
      // has been fixed. The previous wrapper is dropped without calling its
      // release() - those GL names are no longer valid on this context.
      if (newWrapper) {
        glWrapper = newWrapper;
        context.gl = newWrapper.gl;
        buffers = {};
        renderers = [];
        programs = [];
      }
      onError(error, canvas);
    }
  });

  // we will start animation only when everything is loaded
  doOrWaitFor("load", () => {
    if (contextLost) {
      return;
    }
    try {
      applySize();
      if (!initialized) {
        if (onInit) {
          onInit(context);
        }
        initialized = true;
      }
      if (onResize) {
        onResize(context.width, context.height, context);
      }
      startLoop();
    } catch (/** @type {!Error} */ error) {
      onError(error, canvas);
    }
  });

  return context;
};

/**
 * @param {Config} config
 * @throws {shaderWebBackground.ConfigError}
 * @throws {shaderWebBackground.GlError}
 */
function shade(config) {
  // first we need to validate all the configuration
  check(config, "Missing config argument");

  const canvas = (config.canvas)
    ? checkIfCanvas(config.canvas)
    : newBackgroundCanvas();

  check(config.shaders, "No shaders specified in config");

  try {
    const ctx = doShade(
      canvas,
      config.shaders,
      config.onInit,
      config.onResize,
      config.onBeforeFrame,
      config.onAfterFrame,
      config.onError || DEFAULT_ON_ERROR
    );
    if (!config.canvas) {
      doOrWaitFor("DOMContentLoaded", () => {
        document.body.appendChild(canvas);
      });
    }
    return ctx;
  } catch (/** @type {!Error} */ error) {
    (config.onError || DEFAULT_ON_ERROR)(error, canvas);
  }
}

/** @suppress {checkTypes} to redefine the type declared in externs */
shaderWebBackground.Error = class extends Error {
  /** @param {!string} message */
  constructor(message) {
    super(message);
    this.name = "shaderWebBackground.Error";
  }
};

/** @suppress {checkTypes} to redefine the type declared in externs */
shaderWebBackground.ConfigError = class extends shaderWebBackground.Error {
  /** @param {!string} message */
  constructor(message) {
    super(message);
    this.name = "shaderWebBackground.ConfigError";
  }
};

/** @suppress {checkTypes} to redefine the type declared in externs */
shaderWebBackground.GlError = class extends shaderWebBackground.Error {
  /** @param {!string} message */
  constructor(message) {
    super(message);
    this.name = "shaderWebBackground.GlError";
  }
};

/** @suppress {missingSourcesWarnings} to redefine the function declared in externs */
shaderWebBackground.shade = shade;
