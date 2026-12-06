interface Constructor {
  gl: WebGL2RenderingContext | null;
}

interface TextureObject {
  width: number;
  height: number;
  textureIndex: number;
  frameBuffer?: WebGLFramebuffer;
  texture: WebGLTexture;
  depthBuffer?: WebGLRenderbuffer;
}

interface LoadTexture {
  gl: WebGL2RenderingContext | null;
  url: string;
  textureIndex: number;
}

export class TexturesManager {
  private gl: WebGL2RenderingContext | null = null;
  private isReady = false;
  private startedLoading = false;
  private destroyed = false;
  private loadedTextures: Map<string, TextureObject> = new Map();

  constructor(props: Constructor) {
    const { gl } = props;

    this.gl = gl;
    if (!this.gl) return;
  }

  public getTextureObj(textureUrl: string) {
    if (this.destroyed) return null;
    const textureObject = this.loadedTextures.get(textureUrl);
    if (!this.isReady) return null;
    if (!textureObject) {
      console.error(`Texture not found. ${textureUrl} `);
      return null;
    }
    return textureObject;
  }

  /**
   * Presence check that does not log errors. Used by callers that legitimately
   * need to distinguish "not created yet" from an unexpected missing asset.
   */
  public hasTexture(textureUrl: string) {
    if (this.destroyed) return false;
    return this.loadedTextures.has(textureUrl);
  }

  /**
   * Deletes every GL resource owned by a texture object.
   * Safe to call with partially built objects and null handles.
   */
  private deleteTextureObject(textureObject: Partial<TextureObject> | undefined | null) {
    const gl = this.gl;
    if (!gl || !textureObject) return;

    if (textureObject.texture) {
      gl.deleteTexture(textureObject.texture);
    }
    if (textureObject.frameBuffer) {
      gl.deleteFramebuffer(textureObject.frameBuffer);
    }
    if (textureObject.depthBuffer) {
      gl.deleteRenderbuffer(textureObject.depthBuffer);
    }
  }

  /**
   * Restores the relevant binding points to their default targets so that
   * no call site can accidentally keep operating on framebuffer resources.
   */
  private resetBindings() {
    const gl = this.gl;
    if (!gl) return;
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.src = url;

      const onLoaded = () => {
        resolve(image);
      };

      if (image.complete) {
        onLoaded();
      } else {
        image.onload = onLoaded;
        image.onerror = function () {
          console.error('Failed to load texture image:', url);
          reject(new Error(`Failed to load texture image: ${url}`));
        };
      }
    });
  }

  private async loadTexture(props: LoadTexture) {
    const { gl, url, textureIndex } = props;

    if (!gl) {
      console.error('WebGL context or shader program is not available.');
      return null;
    }

    let image: HTMLImageElement;
    try {
      image = await this.loadImage(url);
    } catch (error) {
      // Nothing was allocated yet, and nothing must end up in the cache.
      return null;
    }

    // Create and bind the texture
    const texture = gl.createTexture();
    if (!texture) {
      console.error('Unable to create texture.');
      return null;
    }

    try {
      gl.bindTexture(gl.TEXTURE_2D, texture);

      const mode = gl.REPEAT; // or gl.CLAMP_TO_EDGE

      // Set the texture parameters
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mode);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, mode);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      // Upload the image to the texture
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);

      // Generate mipmaps
      const isPowerOfTwo = (value: number) => {
        return (value & (value - 1)) == 0;
      };
      if (isPowerOfTwo(image.width) && isPowerOfTwo(image.height)) {
        gl.generateMipmap(gl.TEXTURE_2D);
      }

      // Only cache the texture once every step above succeeded.
      const textureObject: TextureObject = {
        texture,
        height: image.height,
        width: image.width,
        textureIndex,
      };
      this.loadedTextures.set(url, textureObject);

      // Unbind the texture
      gl.bindTexture(gl.TEXTURE_2D, null);

      return textureObject;
    } catch (error) {
      // Never leave a half-built texture behind, in the cache or on the GPU.
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.deleteTexture(texture);
      this.loadedTextures.delete(url);
      console.error('Failed to upload texture to GPU:', url, error);
      return null;
    }
  }

  public createFrameBufferTexture(width: number, height: number, name: string) {
    const gl = this.gl;
    if (!gl) {
      console.error('Cannot create frame buffer texture, WebGL context not available.');
      return null;
    }

    if (!width || !height || width <= 0 || height <= 0) {
      console.error(`Cannot create frame buffer texture with invalid size: ${width} x ${height}.`);
      return null;
    }

    // If an entry with this name already exists (recreation), release the old
    // resources first so no stale, old-sized object can survive in the cache.
    const existing = this.loadedTextures.get(name);
    if (existing) {
      this.deleteTextureObject(existing);
      this.loadedTextures.delete(name);
    }

    const frameBuffer = gl.createFramebuffer();
    if (!frameBuffer) {
      console.error('Cannot create frame buffer for frame buffer texture.');
      this.resetBindings();
      return null;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer);

    // Create and set up the color texture
    const texture = gl.createTexture();
    if (!texture) {
      console.error('Cannot create frame buffer texture.');
      gl.deleteFramebuffer(frameBuffer);
      this.resetBindings();
      return null;
    }

    const depthBuffer = gl.createRenderbuffer();
    if (!depthBuffer) {
      console.error('Cannot create depth renderbuffer.');
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(frameBuffer);
      this.resetBindings();
      return null;
    }

    try {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);

      // Create and set up the depth renderbuffer
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthBuffer);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthBuffer);

      // Check if the framebuffer is complete
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error(`Framebuffer is not complete. Status: ${status}`);
      }

      // Everything succeeded: cache the complete object only now, so a failed
      // creation can never leave a half-built object in the cache.
      const textureObject: TextureObject = {
        width,
        height,
        textureIndex: 0,
        frameBuffer,
        texture,
        depthBuffer,
      };
      this.loadedTextures.set(name, textureObject);

      this.resetBindings();
      return textureObject;
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
      // Roll back every resource allocated above and keep the cache clean.
      this.resetBindings();
      gl.deleteTexture(texture);
      gl.deleteRenderbuffer(depthBuffer);
      gl.deleteFramebuffer(frameBuffer);
      this.loadedTextures.delete(name);
      return null;
    }
  }

  /**
   * Reallocates the storage of every framebuffer-backed texture in place to the
   * given drawing buffer size. The same GL objects are kept (so shader texture
   * bindings stay valid), only their backing storage is replaced.
   *
   * Entries that already match the requested size are skipped. On failure the
   * affected entry is fully removed from the cache instead of lingering at an
   * old, invalid size.
   */
  private resizeFrameBufferTextures(width: number, height: number) {
    const gl = this.gl;
    if (!gl) {
      console.error('Cannot resize frame buffer texture.');
      return;
    }

    if (!width || !height || width <= 0 || height <= 0) {
      console.error(`Cannot resize frame buffer texture to invalid size: ${width} x ${height}.`);
      return;
    }

    this.loadedTextures.forEach((textureObject, name) => {
      // Don't do anything if the texture does not have a frame buffer etc.
      if (!textureObject.frameBuffer || !textureObject.depthBuffer) return;

      // Skip entries already at the current size: no old-size residue and no
      // pointless reallocation.
      if (textureObject.width === width && textureObject.height === height) return;

      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, textureObject.frameBuffer);

        // Resize the color texture storage
        gl.bindTexture(gl.TEXTURE_2D, textureObject.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

        // Resize the depth renderbuffer storage
        gl.bindRenderbuffer(gl.RENDERBUFFER, textureObject.depthBuffer);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);

        // Make sure the reallocated framebuffer is still complete before
        // accepting the new dimensions.
        const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        if (status !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error(`Resized framebuffer is not complete. Status: ${status}`);
        }

        // Record the new size only after a successful reallocation.
        textureObject.width = width;
        textureObject.height = height;
      } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        // Drop the broken entry entirely rather than keeping a stale-sized,
        // invalid object around for later lookups.
        this.resetBindings();
        this.deleteTextureObject(textureObject);
        this.loadedTextures.delete(name);
      } finally {
        this.resetBindings();
      }
    });
  }

  public async addTexturesToLoad(texturesToLoad: string[]) {
    if (!this.gl) {
      return console.error('WebGL context not available for TexturesManager.');
    }

    if (this.destroyed) {
      return console.error('TexturesManager has been destroyed. Cannot load textures.');
    }

    if (this.startedLoading) {
      console.error('TexturesManager already started loading textures. Cannot add more textures.');
      return;
    }

    this.startedLoading = true;

    const promises = texturesToLoad.map((textureUrl, key) => {
      return this.loadTexture({
        gl: this.gl,
        url: textureUrl,
        textureIndex: key,
      });
    });

    return Promise.allSettled(promises).then(() => {
      this.isReady = true;
      Promise.resolve();
    });
  }

  public destroy() {
    // Idempotent: repeated destruction must never throw.
    if (this.destroyed) return;
    this.destroyed = true;

    this.loadedTextures.forEach((textureObject) => {
      this.deleteTextureObject(textureObject);
    });
    this.loadedTextures.clear();
    this.resetBindings();
  }

  public resize() {
    if (!this.gl || this.destroyed) return;
    const width = this.gl.drawingBufferWidth || 0;
    const height = this.gl.drawingBufferHeight || 0;
    this.resizeFrameBufferTextures(width, height);
  }
}
