import { setupInputHandlers } from './helpers.js';
import { revealTitle } from './title-reveal.js';

const WEBGL2_SUPPORT_ERROR = 'WebGL 2 is not supported.';
const EXT_SUPPORT_ERROR = 'EXT_color_buffer_float is not supported.';
const DURATION = 6.7;
const D = DURATION / 2;

const UNIFORMS = {
    advection: ['uQuantity', 'uVelocity', 'uDt', 'uTexelSize', 'uDissipation'],
    splat: ['uTarget', 'uAspectRatio', 'uPoint', 'uColor', 'uRadius'],
    divergence: ['uVelocity', 'uTexelSize'],
    pressure: ['uPressure', 'uDivergence', 'uTexelSize'],
    gradient: ['uPressure', 'uVelocity', 'uTexelSize'],
    display: ['uDisplayTexture'],
    copy: ['uSourceTexture'],
};

/**
 * Fetches and loads a shader source file
 * @param {string} url - Path to the shader file
 * @returns {Promise<string>} The shader source code
 */
async function loadShader(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to load shader: ${url}`);
    }
    return response.text();
}

/**
 * Creates and compiles a shader
 * @param {WebGL2RenderingContext} gl
 * @param {number} type - gl.VERTEX_SHADER or gl.FRAGMENT_SHADER
 * @param {string} source - GLSL source code
 * @returns {WebGLShader}
 */
function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('Shader compilation error:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    }

    return shader;
}

/**
 * Creates a shader program from vertex and fragment shaders
 * @param {WebGL2RenderingContext} gl
 * @param {string} vertexSource
 * @param {string} fragmentSource
 * @returns {WebGLProgram}
 */
function createProgram(gl, vertexSource, fragmentSource) {
    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource);

    if (!vertexShader || !fragmentShader) {
        return null;
    }

    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    // Check link status FIRST
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error('Program linking error:', gl.getProgramInfoLog(program));
        gl.deleteProgram(program);
        gl.deleteShader(vertexShader);
        gl.deleteShader(fragmentShader);
        return null;
    }

    gl.detachShader(program, vertexShader);
    gl.detachShader(program, fragmentShader);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);

    return program;
}

/**
 * Creates a full-screen quad VAO
 * @param {WebGL2RenderingContext} gl
 * @returns {WebGLVertexArrayObject}
 */
function createFullScreenQuad(gl) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const positions = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    const indices = new Uint16Array([0, 1, 2, 2, 1, 3]);

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return vao;
}

/**
 * Creates a texture and framebuffer for off-screen rendering
 * @param {WebGL2RenderingContext} gl
 * @param {number} width
 * @param {number} height
 * @param {number} internalFormat
 * @param {number} format
 * @param {number} type
 * @param {Object} [resources] - Optional resource manager for leak accounting
 * @returns {{texture: WebGLTexture, framebuffer: WebGLFramebuffer}}
 */
function createFramebuffer(gl, width, height, internalFormat, format, type, resources) {
    const texture = resources ? resources.trackTexture(gl.createTexture()) : gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, format, type, null);

    const framebuffer = resources
        ? resources.trackFramebuffer(gl.createFramebuffer())
        : gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);

    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error(`Framebuffer is not complete: ${status}`);
    }

    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    return { texture, framebuffer, width, height };
}

/**
 * Creates a pair of framebuffers for ping-pong rendering
 * @param {WebGL2RenderingContext} gl
 * @param {number} width
 * @param {number} height
 * @param {number} internalFormat
 * @param {number} format
 * @param {number} type
 * @param {Object} [resources] - Optional resource manager for leak accounting
 * @returns {{read: Object, write: Object, swap: Function}}
 */
function createPingPongFramebuffers(gl, width, height, internalFormat, format, type, resources) {
    const fboA = createFramebuffer(gl, width, height, internalFormat, format, type, resources);
    const fboB = createFramebuffer(gl, width, height, internalFormat, format, type, resources);

    return {
        read: fboA,
        write: fboB,
        swap: function () {
            [this.read, this.write] = [this.write, this.read];
        },
    };
}

/**
 * Resource accounting used to verify that every resize releases the GPU
 * resources it replaces. Counters are exposed on window.__fluidDebug so an
 * automated test can assert that live counts stay flat across resizes.
 * @param {WebGL2RenderingContext} gl
 * @returns {{trackTexture: Function, trackFramebuffer: Function, destroyTexture: Function, destroyFramebuffer: Function, destroyFbo: Function, destroyPingPong: Function, stats: Object}}
 */
function createResourceManager(gl) {
    const stats = {
        texturesCreated: 0,
        texturesDeleted: 0,
        framebuffersCreated: 0,
        framebuffersDeleted: 0,
        resizes: 0,
    };

    function trackTexture(texture) {
        stats.texturesCreated += 1;
        return texture;
    }

    function trackFramebuffer(framebuffer) {
        stats.framebuffersCreated += 1;
        return framebuffer;
    }

    function destroyTexture(texture) {
        if (texture === null || texture === undefined) {
            return;
        }
        gl.deleteTexture(texture);
        stats.texturesDeleted += 1;
        console.debug('[fluid] deleteTexture', stats.texturesDeleted);
    }

    function destroyFramebuffer(framebuffer) {
        if (framebuffer === null || framebuffer === undefined) {
            return;
        }
        gl.deleteFramebuffer(framebuffer);
        stats.framebuffersDeleted += 1;
        console.debug('[fluid] deleteFramebuffer', stats.framebuffersDeleted);
    }

    /**
     * Releases both the texture and framebuffer of a single off-screen target.
     * @param {{texture: WebGLTexture, framebuffer: WebGLFramebuffer}} fbo
     */
    function destroyFbo(fbo) {
        if (!fbo) {
            return;
        }
        destroyFramebuffer(fbo.framebuffer);
        destroyTexture(fbo.texture);
    }

    /**
     * Releases both sides of a ping-pong pair (4 GL objects total).
     * @param {{read: Object, write: Object}} pair
     */
    function destroyPingPong(pair) {
        if (!pair) {
            return;
        }
        destroyFbo(pair.read);
        destroyFbo(pair.write);
    }

    return {
        trackTexture,
        trackFramebuffer,
        destroyTexture,
        destroyFramebuffer,
        destroyFbo,
        destroyPingPong,
        stats,
    };
}

/**
 * Creates a map of uniform locations from a WebGL program.
 * Automatically strips optional 'u' prefix and converts to camelCase keys.
 *
 * @param {WebGL2RenderingContext} gl - The WebGL rendering context
 * @param {WebGLProgram} program - The compiled and linked shader program
 * @param {string[]} names - Array of uniform names as they appear in the shader
 * @returns {Object.<string, WebGLUniformLocation|null>} Map of camelCase keys to uniform locations
 */
function getUniformMap(gl, program, names) {
    const out = {};
    for (const name of names) {
        const base = name.startsWith('u') ? name.slice(1) : name;
        const key = base.charAt(0).toLowerCase() + base.slice(1);
        const loc = gl.getUniformLocation(program, name);
        out[key] = loc;
    }

    return out;
}

/** Main Application */
async function main() {
    const canvas = document.getElementById('canvas');
    const gl = canvas.getContext('webgl2');

    if (!gl) {
        document.body.innerHTML = `<div class="error">${WEBGL2_SUPPORT_ERROR}</div>`;
        return;
    }
    const ext = gl.getExtension('EXT_color_buffer_float');
    if (!ext) {
        document.body.innerHTML = `<div class="error">${EXT_SUPPORT_ERROR}</div>`;
        return;
    }

    // --- Config ---
    const SIM_RESOLUTION = 128;
    const DYE_RESOLUTION = 512;
    const PRESSURE_ITERATIONS = 20;
    const DT = 0.016;

    const pointer = {
        x: 0.65 * canvas.width,
        y: 0.5 * canvas.height,
        dx: 0,
        dy: 0,
        isDown: false,
        autoAnimation: true,
    };

    try {
        // --- Load Shaders ---
        const [
            vertexSource,
            advectionSource,
            splatSource,
            divergenceSource,
            pressureSource,
            gradientSource,
            displaySource,
            copySource,
        ] = await Promise.all([
            loadShader('src/shaders/basic.vert.glsl'),
            loadShader('src/shaders/advection.frag.glsl'),
            loadShader('src/shaders/splat.frag.glsl'),
            loadShader('src/shaders/divergence.frag.glsl'),
            loadShader('src/shaders/pressure.frag.glsl'),
            loadShader('src/shaders/gradient.frag.glsl'),
            loadShader('src/shaders/display.frag.glsl'),
            loadShader('src/shaders/copy.frag.glsl'),
        ]);

        // --- Create Programs ---
        const advectionProgram = createProgram(gl, vertexSource, advectionSource);
        const splatProgram = createProgram(gl, vertexSource, splatSource);
        const divergenceProgram = createProgram(gl, vertexSource, divergenceSource);
        const pressureProgram = createProgram(gl, vertexSource, pressureSource);
        const gradientProgram = createProgram(gl, vertexSource, gradientSource);
        const displayProgram = createProgram(gl, vertexSource, displaySource);
        const copyProgram = createProgram(gl, vertexSource, copySource);

        // --- Create Geometry ---
        const quadVAO = createFullScreenQuad(gl);

        // --- Resource accounting (leak verification) ---
        const resources = createResourceManager(gl);
        // Expose counters and a field snapshot for automated/headless
        // acceptance tests. snapshotFields() reads the live FBO textures
        // synchronously and returns RGB channel sums so tests can assert that
        // resampled fields carry content and reset fields are explicitly zero.
        window.__fluidDebug = {
            _paused: false,
            setPaused(value) {
                this._paused = Boolean(value);
            },
            get stats() {
                return { ...resources.stats };
            },
            snapshotFields() {
                // Sample several regions (corners + center) so spatially
                // localized fields (e.g. a centered dye splat) are observed.
                const readRgb = (fbo) => {
                    const patch = Math.min(32, fbo.width, fbo.height);
                    const regions = [
                        [0, 0],
                        [Math.max(0, Math.floor(fbo.width / 2 - patch / 2)), Math.max(0, Math.floor(fbo.height / 2 - patch / 2))],
                        [Math.max(0, fbo.width - patch), Math.max(0, fbo.height - patch)],
                    ];
                    let rgbSum = 0;
                    let rgbMax = 0;
                    let glError = 0;
                    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.framebuffer);
                    for (const [x, y] of regions) {
                        const px = new Float32Array(patch * patch * 4);
                        gl.readPixels(x, y, patch, patch, gl.RGBA, gl.FLOAT, px);
                        glError = glError || gl.getError();
                        for (let i = 0; i < px.length; i += 4) {
                            for (let ch = 0; ch < 3; ch++) {
                                rgbSum += Math.abs(px[i + ch]);
                                rgbMax = Math.max(rgbMax, Math.abs(px[i + ch]));
                            }
                        }
                    }
                    return { rgbSum, rgbMax, glError };
                };
                const snap = {
                    simWidth,
                    simHeight,
                    dyeWidth,
                    dyeHeight,
                    velocityRead: readRgb(velocityFboPair.read),
                    velocityWrite: readRgb(velocityFboPair.write),
                    dyeRead: readRgb(dyeFboPair.read),
                    dyeWrite: readRgb(dyeFboPair.write),
                    divergence: readRgb(divergenceFbo),
                    pressureRead: readRgb(pressureFboPair.read),
                    pressureWrite: readRgb(pressureFboPair.write),
                };
                gl.bindFramebuffer(gl.FRAMEBUFFER, null);
                return snap;
            },
        };

        // --- Framebuffer state (rebuilt on every resize) ---
        let simWidth = 0;
        let simHeight = 0;
        let dyeWidth = 0;
        let dyeHeight = 0;
        let velocityFboPair = null;
        let dyeFboPair = null;
        let divergenceFbo = null;
        let pressureFboPair = null;

        const advectionUniforms = getUniformMap(gl, advectionProgram, UNIFORMS.advection);
        const splatUniforms = getUniformMap(gl, splatProgram, UNIFORMS.splat);
        const divergenceUniforms = getUniformMap(gl, divergenceProgram, UNIFORMS.divergence);
        const pressureUniforms = getUniformMap(gl, pressureProgram, UNIFORMS.pressure);
        const gradientUniforms = getUniformMap(gl, gradientProgram, UNIFORMS.gradient);
        const displayUniforms = getUniformMap(gl, displayProgram, UNIFORMS.display);
        const copyUniforms = getUniformMap(gl, copyProgram, UNIFORMS.copy);

        /**
         * Resamples an existing field texture into a new (possibly differently
         * sized) target framebuffer. LINEAR texture filtering performs the
         * actual interpolation, so velocity/dye content survives a resize.
         * @param {WebGLTexture} sourceTexture
         * @param {Object} targetFbo - Target from createFramebuffer()
         */
        function resampleField(sourceTexture, targetFbo) {
            gl.bindVertexArray(quadVAO);
            gl.useProgram(copyProgram);
            gl.viewport(0, 0, targetFbo.width, targetFbo.height);
            gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo.framebuffer);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
            gl.uniform1i(copyUniforms.sourceTexture, 0);
            gl.disable(gl.BLEND);
            gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
        }

        /**
         * Explicitly clears a framebuffer's texture to zero. Used for fields
         * that are allowed to reset (pressure, divergence) and for the unused
         * ping-pong side, guaranteeing the render loop never samples
         * uninitialized GPU memory.
         * @param {Object} fbo
         */
        function clearFbo(fbo) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.framebuffer);
            gl.viewport(0, 0, fbo.width, fbo.height);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
        }

        /**
         * Rebuilds every simulation/dye target for the current canvas size.
         *
         * Order of operations is deliberate: the new, fully initialized set of
         * framebuffers is constructed and populated (resampled or cleared)
         * BEFORE any module-level variable is reassigned, so a render call can
         * never observe a half-initialized state. Only after the swap are the
         * old textures/framebuffers deleted, and deleted objects are
         * immediately unbound so the render loop can never reference them.
         */
        function rebuildFramebuffers() {
            const aspectRatio = gl.canvas.width / gl.canvas.height;
            // Framebuffer dimensions must be integer texel counts; guard
            // against the degenerate 0x0 case while a window is minimized.
            const newSimWidth = Math.max(1, Math.round(SIM_RESOLUTION * aspectRatio));
            const newSimHeight = Math.max(1, SIM_RESOLUTION);
            const newDyeWidth = Math.max(1, Math.round(DYE_RESOLUTION * aspectRatio));
            const newDyeHeight = Math.max(1, DYE_RESOLUTION);

            // 1. Build the complete new set first (old set stays untouched).
            const newVelocityPair = createPingPongFramebuffers(
                gl,
                newSimWidth,
                newSimHeight,
                gl.RG16F,
                gl.RG,
                gl.HALF_FLOAT,
                resources
            );
            const newDyePair = createPingPongFramebuffers(
                gl,
                newDyeWidth,
                newDyeHeight,
                gl.RGBA16F,
                gl.RGBA,
                gl.HALF_FLOAT,
                resources
            );
            const newDivergenceFbo = createFramebuffer(
                gl,
                newSimWidth,
                newSimHeight,
                gl.R16F,
                gl.RED,
                gl.HALF_FLOAT,
                resources
            );
            const newPressurePair = createPingPongFramebuffers(
                gl,
                newSimWidth,
                newSimHeight,
                gl.R16F,
                gl.RED,
                gl.HALF_FLOAT,
                resources
            );

            // 2. Preserve the fields that carry visual state. The active 'read'
            //    texture is resampled into the new 'read' texture at the new
            //    resolution; the inactive 'write' side is zeroed explicitly.
            if (velocityFboPair) {
                resampleField(velocityFboPair.read.texture, newVelocityPair.read);
                clearFbo(newVelocityPair.write);
                resampleField(dyeFboPair.read.texture, newDyePair.read);
                clearFbo(newDyePair.write);
            } else {
                // First allocation: start from a defined all-zero state.
                clearFbo(newVelocityPair.read);
                clearFbo(newVelocityPair.write);
                clearFbo(newDyePair.read);
                clearFbo(newDyePair.write);
            }

            // 3. Pressure may reset, but must be explicitly zeroed rather than
            //    left as uninitialized memory. Divergence is recomputed every
            //    frame but is cleared too, so no stale/undefined texels exist.
            clearFbo(newDivergenceFbo);
            clearFbo(newPressurePair.read);
            clearFbo(newPressurePair.write);

            // 4. Detach anything the GL might still point at, then atomically
            //    swap the module-level references to the initialized new set.
            gl.bindTexture(gl.TEXTURE_2D, null);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);

            const oldVelocityPair = velocityFboPair;
            const oldDyePair = dyeFboPair;
            const oldDivergenceFbo = divergenceFbo;
            const oldPressurePair = pressureFboPair;

            simWidth = newSimWidth;
            simHeight = newSimHeight;
            dyeWidth = newDyeWidth;
            dyeHeight = newDyeHeight;
            velocityFboPair = newVelocityPair;
            dyeFboPair = newDyePair;
            divergenceFbo = newDivergenceFbo;
            pressureFboPair = newPressurePair;

            // 5. Release the old GPU objects (both ping-pong sides plus the
            //    standalone divergence target). Nothing references them now.
            resources.destroyPingPong(oldVelocityPair);
            resources.destroyPingPong(oldDyePair);
            resources.destroyFbo(oldDivergenceFbo);
            resources.destroyPingPong(oldPressurePair);

            resources.stats.resizes += 1;
            console.debug(
                `[fluid] rebuilt framebuffers ${simWidth}x${simHeight} / ${dyeWidth}x${dyeHeight}`,
                window.__fluidDebug.stats
            );
        }

        setupInputHandlers(canvas, pointer);

        function applySplat(x, y, dx, dy, color, radius) {
            gl.bindVertexArray(quadVAO);
            gl.useProgram(splatProgram);
            gl.uniform1f(splatUniforms.aspectRatio, canvas.width / canvas.height);
            gl.uniform2f(splatUniforms.point, x / canvas.width, 1.0 - y / canvas.height);
            gl.uniform1f(splatUniforms.radius, radius);

            // Splat velocity
            gl.bindFramebuffer(gl.FRAMEBUFFER, velocityFboPair.write.framebuffer);
            gl.viewport(0, 0, simWidth, simHeight);
            gl.uniform1i(splatUniforms.target, 0);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, velocityFboPair.read.texture);
            gl.uniform3f(splatUniforms.color, dx, dy, 0.0);
            gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
            velocityFboPair.swap();

            // Splat dye
            gl.bindFramebuffer(gl.FRAMEBUFFER, dyeFboPair.write.framebuffer);
            gl.viewport(0, 0, dyeWidth, dyeHeight);
            gl.uniform1i(splatUniforms.target, 0);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, dyeFboPair.read.texture);
            gl.uniform3f(splatUniforms.color, color.r, color.g, color.b);
            gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
            dyeFboPair.swap();
        }
        let animationTime = 0.6;
        // --- Main Render Loop ---
        function render() {
            // Apply any pending canvas resize before touching a single
            // framebuffer. Multiple resize events within one frame collapse
            // into a single rebuild here, using the latest canvas dimensions,
            // so the simulation never renders a half-initialized state.
            if (resizeQueued) {
                resizeQueued = false;
                rebuildFramebuffers();
            }

            // Test hook: when paused, the loop services resizes (and their
            // rebuild) but runs no simulation pass, letting a test snapshot
            // the freshly rebuilt fields before the solver refills them.
            if (window.__fluidDebug && window.__fluidDebug._paused) {
                requestAnimationFrame(render);
                return;
            }

            gl.bindVertexArray(quadVAO);

            if (pointer.autoAnimation) {
                animationTime += 0.015;

                const effectiveTime = animationTime * Math.PI * 0.3;

                if (effectiveTime >= DURATION) {
                    pointer.autoAnimation = false;
                    const logo = document.getElementById('logo');
                    revealTitle(logo);
                }

                // Create motion
                const newX = (0.5 + 0.25 * Math.cos(effectiveTime)) * canvas.width;
                const newY = (0.55 + 0.3 * Math.sin(effectiveTime) * Math.cos(effectiveTime)) * canvas.height;

                // Calculate velocity
                pointer.dx = 6 * (newX - pointer.x);
                pointer.dy = 6 * (newY - pointer.y);
                pointer.x = newX;
                pointer.y = newY;

                const color = { r: 1.0, g: 0.6, b: 0.1 };
                applySplat(pointer.x, pointer.y, pointer.dx, pointer.dy, color, 0.02);
            }

            // --- Handle user input splats ---
            if (pointer.isDown && (pointer.dx !== 0 || pointer.dy !== 0)) {
                const color = { r: 1.0, g: 0.5, b: 0.1 };
                applySplat(pointer.x, pointer.y, pointer.dx, pointer.dy, color, 0.03);
                pointer.dx = 0;
                pointer.dy = 0;
            }

            gl.disable(gl.BLEND);

            // --- Step 1: Advect velocity ---
            gl.bindFramebuffer(gl.FRAMEBUFFER, velocityFboPair.write.framebuffer);
            gl.viewport(0, 0, simWidth, simHeight);
            gl.useProgram(advectionProgram);

            gl.uniform2f(advectionUniforms.texelSize, 1.0 / simWidth, 1.0 / simHeight);
            gl.uniform1f(advectionUniforms.dt, DT);
            gl.uniform1i(advectionUniforms.velocity, 0);

            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, velocityFboPair.read.texture);
            gl.uniform1i(advectionUniforms.quantity, 0);
            gl.uniform1f(advectionUniforms.dissipation, 0.995);

            gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
            velocityFboPair.swap();

            // --- Step 2: Calculate divergence ---
            gl.bindFramebuffer(gl.FRAMEBUFFER, divergenceFbo.framebuffer);
            gl.viewport(0, 0, simWidth, simHeight);
            gl.useProgram(divergenceProgram);
            gl.uniform2f(divergenceUniforms.texelSize, 1.0 / simWidth, 1.0 / simHeight);
            gl.uniform1i(divergenceUniforms.velocity, 0);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, velocityFboPair.read.texture);
            gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);

            // --- Step 3: Solve pressure (Jacobi iterations) ---
            gl.useProgram(pressureProgram);
            gl.uniform2f(pressureUniforms.texelSize, 1.0 / simWidth, 1.0 / simHeight);
            gl.uniform1i(pressureUniforms.divergence, 1);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, divergenceFbo.texture);

            for (let i = 0; i < PRESSURE_ITERATIONS; i++) {
                gl.bindFramebuffer(gl.FRAMEBUFFER, pressureFboPair.write.framebuffer);
                gl.viewport(0, 0, simWidth, simHeight);
                gl.uniform1i(pressureUniforms.pressure, 0);
                gl.activeTexture(gl.TEXTURE0);
                gl.bindTexture(gl.TEXTURE_2D, pressureFboPair.read.texture);
                gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
                pressureFboPair.swap();
            }

            // --- Step 4: Subtract pressure gradient from velocity ---
            gl.bindFramebuffer(gl.FRAMEBUFFER, velocityFboPair.write.framebuffer);
            gl.viewport(0, 0, simWidth, simHeight);
            gl.useProgram(gradientProgram);
            gl.uniform2f(gradientUniforms.texelSize, 1.0 / simWidth, 1.0 / simHeight);
            gl.uniform1i(gradientUniforms.pressure, 0);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, pressureFboPair.read.texture);
            gl.uniform1i(gradientUniforms.velocity, 1);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, velocityFboPair.read.texture);
            gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
            velocityFboPair.swap();

            // --- Step 5: Advect dye ---
            gl.bindFramebuffer(gl.FRAMEBUFFER, dyeFboPair.write.framebuffer);
            gl.viewport(0, 0, dyeWidth, dyeHeight);
            gl.useProgram(advectionProgram);
            gl.uniform2f(advectionUniforms.texelSize, 1.0 / dyeWidth, 1.0 / dyeHeight);
            gl.uniform1i(advectionUniforms.velocity, 0);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, velocityFboPair.read.texture);
            gl.uniform1i(advectionUniforms.quantity, 1);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, dyeFboPair.read.texture);
            gl.uniform1f(advectionUniforms.dissipation, 0.995);
            gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
            dyeFboPair.swap();

            // --- Step 6: Display pass (render to screen) ---
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
            gl.clearColor(0, 0, 0, 1);
            gl.clear(gl.COLOR_BUFFER_BIT);

            gl.useProgram(displayProgram);
            gl.uniform1i(displayUniforms.displayTexture, 0);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, dyeFboPair.read.texture);
            gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);

            requestAnimationFrame(render);
        }

        // Set by the resize handler and consumed once per animation frame.
        // A burst of resize events (continuous window dragging) flips this
        // repeatedly but results in exactly one rebuild, using the final
        // canvas dimensions — intermediate sizes are never built or rendered.
        let resizeQueued = false;

        function resize() {
            if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
                canvas.width = canvas.clientWidth;
                canvas.height = canvas.clientHeight;
                resizeQueued = true;
            }
        }

        // --- Initialization ---
        resize();
        window.addEventListener('resize', resize);

        requestAnimationFrame(render);
    } catch (error) {
        console.error('Initialization error:', error);
        document.body.innerHTML = `<div class="error">Failed to initialize: ${error.message}</div>`;
    }
}

document.addEventListener('DOMContentLoaded', function () {
    main();
});
