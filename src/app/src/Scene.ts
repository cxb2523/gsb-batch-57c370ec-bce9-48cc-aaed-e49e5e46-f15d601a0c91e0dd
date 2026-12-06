import { vec3 } from 'gl-matrix';

import fragmentShaderPostSource from './shaders/post/fragment.glsl';
import vertexShaderPostSource from './shaders/post/vertex.glsl';

import { globalState } from './utils/globalState';
import { ShaderProgram } from './lib/ShaderProgram';
import { Mesh } from './lib/Mesh';
import { Camera } from './lib/Camera';
import { lerp } from './utils/lerp';
import { TexturesManager } from './lib/TexturesManager';
import { GeometriesManager } from './lib/GeometriesManager';

import { Objects3D } from './Components/Objects3D';

export const POST_PROCESS_TEXTURE_NAME = 'postProcessTexture';

export class Scene {
  private gl: WebGL2RenderingContext | null = null;
  private camera = new Camera();

  private texturesManager;
  private geometriesManager;

  private objects3D: Objects3D | null = null;

  private postProcessShaderProgram: ShaderProgram | null = null;
  private postProcessMesh: Mesh | null = null;

  private destroyed = false;

  constructor() {
    if (globalState.canvasEl) {
      this.gl = globalState.canvasEl.getContext('webgl2');
    }
    if (!this.gl) throw new Error('WebGL2 not supported');

    this.texturesManager = new TexturesManager({ gl: this.gl });
    this.geometriesManager = new GeometriesManager();

    this.init();
  }

  private postProcess() {
    const { gl } = this;
    if (!gl || this.destroyed) return;

    // The framebuffer texture is created at the current drawing buffer size.
    const { width, height } = gl.canvas;

    const frameBufferTexture = this.texturesManager.createFrameBufferTexture(
      width,
      height,
      POST_PROCESS_TEXTURE_NAME
    );

    if (!frameBufferTexture) {
      // The manager guarantees no half-built object was cached on failure.
      // Rendering falls back to the default framebuffer (direct to screen).
      console.error(
        'Post process framebuffer could not be created; rendering directly to the screen.'
      );
    }

    this.postProcessShaderProgram = new ShaderProgram({
      gl: this.gl,
      fragmentCode: fragmentShaderPostSource,
      vertexCode: vertexShaderPostSource,
      texturesManager: this.texturesManager,
      texturesToUse: [
        {
          textureSrc: POST_PROCESS_TEXTURE_NAME,
          uniformName: 'u_image',
        },
      ],
      uniforms: {
        u_time: globalState.uTime,
        u_resolution: globalState.stageSize,
      },
    });

    this.postProcessMesh = new Mesh({
      gl,
      shaderProgram: this.postProcessShaderProgram,
      geometry: this.geometriesManager.getGeometry('plane'),
    });
  }

  private async init() {
    if (!this.gl) return;

    await this.geometriesManager.addObjectsToLoad([
      '/public/assets/models/f22/f22.obj',
      '/public/assets/models/efa/efa.obj',
    ]);

    // Plane made out of two triangles
    const planeVertices = [-0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0];
    const planeTexcoords = [0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1];

    this.geometriesManager.addGeometry({
      geometryUrl: 'plane',
      geometryObject: { vertices: planeVertices, texcoords: planeTexcoords, normals: [] },
    });

    await this.texturesManager.addTexturesToLoad([
      '/public/assets/models/f22/f22.webp',
      '/public/assets/models/efa/efa.webp',
    ]);

    if (this.destroyed) return;

    this.objects3D = new Objects3D({
      gl: this.gl,
      texturesManager: this.texturesManager,
      camera: this.camera,
      geometriesManager: this.geometriesManager,
    });

    this.postProcess();
  }

  private render() {
    const gl = this.gl;
    if (!gl || this.destroyed) return;

    // Render to post process texture when a valid framebuffer is available.
    const textureObj = this.texturesManager.getTextureObj(POST_PROCESS_TEXTURE_NAME);
    const hasValidFrameBuffer = Boolean(textureObj && textureObj.frameBuffer);

    if (hasValidFrameBuffer && textureObj) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, textureObj.frameBuffer as WebGLFramebuffer);
      // The offscreen pass must use exactly the texture's dimensions.
      gl.viewport(0, 0, textureObj.width, textureObj.height);
    } else {
      // Fallback: render the scene straight into the default framebuffer.
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    }

    // Clear the canvas and depth buffer
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    // Lerp mouse position
    const mouse2DTarget = globalState.mouse2DTarget.value;
    const mouse2DCurrent = globalState.mouse2DCurrent.value;
    mouse2DCurrent[0] = lerp(mouse2DCurrent[0], mouse2DTarget[0], 0.053 * globalState.slowDownFactor.value);
    mouse2DCurrent[1] = lerp(mouse2DCurrent[1], mouse2DTarget[1], 0.053 * globalState.slowDownFactor.value);

    // Update camera
    this.camera.updateViewMatrix({
      target: vec3.fromValues(mouse2DCurrent[0] * -0.25, mouse2DCurrent[1] * 0.05, -1),
    });

    this.objects3D?.update();

    // Post process 2nd part: always restore the default framebuffer before
    // drawing the fullscreen plane, so no stale framebuffer binding remains.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);

    // Only run post processing when the offscreen texture actually exists.
    // Its size matches the drawing buffer, so sampling and the fullscreen
    // plane render at identical dimensions.
    if (hasValidFrameBuffer) {
      this.postProcessShaderProgram?.use();
      this.postProcessMesh?.render({
        camera: this.camera,
      });
    }

    // Defensive: leave no texture bound behind after the frame.
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  public update() {
    this.render();
  }

  public onResize() {
    const canvas = globalState.canvasEl;
    if (!canvas || !this.gl || this.destroyed) return;

    // Physical drawing buffer size = CSS size * device pixel ratio.
    const w = Math.round(globalState.stageSize.value[0] * globalState.pixelRatio.value);
    const h = Math.round(globalState.stageSize.value[1] * globalState.pixelRatio.value);

    if (w <= 0 || h <= 0) return;

    // Sets only the resolution of the canvas. Either dimension changing means
    // the drawing buffer (and therefore the framebuffer) must be resized.
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    this.gl.viewport(0, 0, w, h);

    this.camera.updateProjectionMatrix({
      fov: Math.PI / 3,
      aspect_ratio: w / h,
      near: 0.1,
      far: 20,
    });

    // Reallocate every framebuffer texture to the new drawing buffer size.
    this.texturesManager.resize();

    // If the framebuffer texture never existed (e.g. creation failed during
    // init), retry at the new size once the post process pipeline exists.
    if (
      this.postProcessShaderProgram &&
      !this.texturesManager.hasTexture(POST_PROCESS_TEXTURE_NAME)
    ) {
      this.texturesManager.createFrameBufferTexture(w, h, POST_PROCESS_TEXTURE_NAME);
    }

    // Never leave an offscreen framebuffer bound after a resize.
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
  }

  public destroy() {
    // Idempotent: repeated destruction must never throw.
    if (this.destroyed) return;
    this.destroyed = true;

    // Release the post process shader program and fullscreen plane mesh.
    this.postProcessMesh?.destroy();
    this.postProcessShaderProgram?.destroy();
    this.postProcessMesh = null;
    this.postProcessShaderProgram = null;

    this.objects3D?.destroy();
    this.objects3D = null;

    this.geometriesManager?.destroy();
    // Releases every cached texture plus the framebuffer, its color texture
    // and its depth renderbuffer.
    this.texturesManager?.destroy();

    if (this.gl) {
      this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
      this.gl.bindTexture(this.gl.TEXTURE_2D, null);
    }
  }
}
