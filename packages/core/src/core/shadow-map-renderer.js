import { vec3, mat4 } from 'gl-matrix';
import RenderTarget from './rt';
import Perspective from '../cameras/perspective';
import Orthographic from '../cameras/orthographic';

class ShadowMapRenderer {
    constructor(props = {}) {
        // size of texture
        this.width = props.width || 1024;
        this.height = props.height || 1024;

        // create render target
        const { width, height } = this;
        this.rt = new RenderTarget({ width, height });

        // matrices
        this.matrices = {
            view: mat4.create(),
            shadow: mat4.create(),
            bias: mat4.fromValues(
                0.5,
                0.0,
                0.0,
                0.0,
                0.0,
                0.5,
                0.0,
                0.0,
                0.0,
                0.0,
                0.5,
                0.0,
                0.5,
                0.5,
                0.5,
                1.0
            ),
        };

        // origin of directional light
        this.camera = new Perspective({
            fov: 60,
            near: 1,
            far: 1000,
        });

        this.camera = new Orthographic();
        this.camera.position.z = 1; // TODO: remove this when fix lookAt bug on gl-matrix
        this.updateCameraMatrix(this.width, this.height);
        this.setLightOrigin(props.light || vec3.fromValues(100, 250, 500));
    }

    /**
     * Updates the orthographic shadow camera projection so its frustum
     * aspect matches the shadow render target dimensions. The square
     * defaults (left/right/top/bottom = +/-1) are preserved for square
     * targets; non-square targets scale the horizontal extent instead of
     * stretching shadow coordinates.
     */
    updateCameraMatrix(width = this.width, height = this.height) {
        const aspect = width / height;
        const halfHeight = (this.camera.top - this.camera.bottom) / 2;
        const centerY = (this.camera.top + this.camera.bottom) / 2;

        this.camera.left = -halfHeight * aspect;
        this.camera.right = halfHeight * aspect;
        this.camera.bottom = centerY - halfHeight;
        this.camera.top = centerY + halfHeight;

        this.camera.updateCameraMatrix();
    }

    /**
     * Resizes the shadow map render target and keeps the shadow camera
     * projection and shadow matrix on the same size rhythm as the rest of
     * the post-processing chain. The shadow matrix is recomputed from the
     * current light origin so shadow coordinates do not drift after a
     * resize.
     */
    setSize(width, height) {
        this.width = width;
        this.height = height;

        this.rt.setSize(width, height);
        this.updateCameraMatrix(width, height);
        this.setLightOrigin(this.camera.position.data);
    }

    // move the camera to the light position
    setLightOrigin(vec) {
        // CAMERA

        // update camera position
        vec3.copy(this.camera.position.data, vec);

        // update view matrix
        mat4.identity(this.matrices.view);
        mat4.lookAt(
            this.matrices.view,
            this.camera.position.data,
            this.camera.target,
            this.camera.up
        );

        // SHADOW
        mat4.identity(this.matrices.shadow);
        mat4.multiply(
            this.matrices.shadow,
            this.camera.matrices.projection,
            this.matrices.view
        );
        mat4.multiply(
            this.matrices.shadow,
            this.matrices.bias,
            this.matrices.shadow
        );
    }

    /*
    TODO:
    maybe create a program just for shadows. this avoids having to change program
    in complex scenes just to write for the depth buffer.
    find a way to bypass the changeProgram on the renderer to accomodate this.
    */
}

export default ShadowMapRenderer;
