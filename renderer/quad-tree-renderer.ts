import { mat4, vec3 } from 'gl-matrix';
import { BehaviorSubject } from 'rxjs';
import { distinctUntilChanged, switchMap, debounceTime } from 'rxjs/operators';
import { isEqual } from 'lodash-es';

import { Geometry, Gpu, Mesh, ShaderProgram, Camera } from '../graphics';
import { createPlane } from '../graphics/mesh';
import { Cubemap } from '../graphics/gpu';
import { OceanField } from '../ocean';
import { ThreadWorker } from '../utils';
import { AABB } from './aabb';
import { Frustum } from './frustum';

import vs from './programs/tile-vertex.glsl';
import fs from './programs/fragment.glsl';

export interface QuadTreeOceanRendererSettings {
  size: number;
  maxTiers: number;
  minWaterLevel: number;
  maxWaterLevel: number;
  tileResolution: number;
  distanceFactor: number;
  fixed: boolean;
  wired: boolean;
}

export const defaultSettings: Readonly<QuadTreeOceanRendererSettings> = {
  size: 1e4,
  maxTiers: 10,
  minWaterLevel: -10.0,
  maxWaterLevel: 10.0,
  tileResolution: 128,
  distanceFactor: 2.5,
  fixed: true,
  wired: false,
};

interface Tile {
  aabb: AABB;
  level: number;
}

export type ThreadWorkerInput = QuadTreeOceanRendererSettings;

/**
 * Minimal contract the renderer needs from its mesh producer. `ThreadWorker`
 * satisfies it structurally, and so can a fake worker used to drive the
 * settings stream deterministically.
 */
export interface QuadTreeMeshWorker {
  process(input: ThreadWorkerInput): Promise<Mesh>;
}

interface MeshResult {
  mesh: Mesh;
  settings: QuadTreeOceanRendererSettings;
}

/**
 * Produces the tile mesh for the given settings, caching results inside the
 * executing context.
 *
 * The cache key contains *both* the resolution and the wireframe flag because
 * `createPlane` emits different index data (and therefore a different mesh) for
 * each combination. Keying on the resolution alone would hand a wireframe
 * request the cached triangle mesh (and vice versa), and the cached mesh would
 * then be uploaded with the wrong primitive type.
 *
 * It lives on `globalThis` (rather than `self`) so the very same function can
 * run either inside the worker or on the calling thread as a fallback.
 */
export const createQuadTreeTileMesh = (input: ThreadWorkerInput): Mesh => {
  const cache: Map<string, Mesh> =
    (globalThis as any)['quadTreeOceanRendererCache'] ??
    ((globalThis as any)['quadTreeOceanRendererCache'] = new Map<string, Mesh>());

  const key = `${input.tileResolution}:${input.wired}`;

  if (!cache.has(key)) {
    cache.set(key, createPlane(input.tileResolution, input.wired));
  }

  return cache.get(key);
};

// Allow the default worker procedure to call `createQuadTreeTileMesh` after it
// is serialized into the worker scope. Harmless outside a browser.
ThreadWorker.registerGlobal('createQuadTreeTileMesh', createQuadTreeTileMesh);

const primitiveType = (wired: boolean): GLenum => {
  if (typeof WebGL2RenderingContext === 'undefined') {
    // Numeric values match the WebGL enum constants; keeps the module usable
    // from a non-WebGL host (tests with a fake Gpu).
    return wired ? 0x0001 /* LINES */ : 0x0004 /* TRIANGLES */;
  }
  return wired
    ? WebGL2RenderingContext.LINES
    : WebGL2RenderingContext.TRIANGLES;
};

export class QuadTreeOceanRenderer {
  private readonly shader: ShaderProgram;
  private readonly worker: QuadTreeMeshWorker;
  private readonly settings$ =
    new BehaviorSubject<QuadTreeOceanRendererSettings>({
      ...defaultSettings,
    });
  private geometry: Geometry;
  private frustum: Frustum;

  public constructor(
    private readonly gpu: Gpu,
    /**
     * Mesh producer, defaulting to a dedicated thread worker. Injecting one
     * lets callers (e.g. tests) drive the asynchronous settings stream with a
     * deterministic fake.
     */
    worker?: QuadTreeMeshWorker
  ) {
    this.shader = this.gpu.createShaderProgram(vs, fs);
    this.worker = worker ?? this.createDefaultWorker();

    this.settings$
      .pipe(
        debounceTime(10),
        distinctUntilChanged(isEqual),
        switchMap((settings) =>
          this.worker.process(settings).then(
            (mesh: Mesh): MeshResult | null => ({ mesh, settings }),
            (error: any): MeshResult | null => {
              // A failed rebuild must not tear down the working geometry; the
              // previous one keeps rendering until a later attempt succeeds.
              console.warn(
                'QuadTreeOceanRenderer: mesh rebuild failed, keeping previous geometry',
                error
              );
              return null;
            }
          )
        )
      )
      .subscribe((result) => {
        if (result) {
          this.commitGeometry(result.mesh, result.settings);
        }
      });
  }

  private createDefaultWorker(): QuadTreeMeshWorker {
    try {
      return new ThreadWorker<ThreadWorkerInput, Mesh>(
        (input) => createQuadTreeTileMesh(input)
      );
    } catch (error) {
      // No `Worker`/`Blob` in this host (e.g. a test runner). Fall back to
      // generating meshes synchronously on the calling thread.
      return {
        process: (input) => Promise.resolve(createQuadTreeTileMesh(input)),
      };
    }
  }

  /**
   * Swaps in a freshly created geometry, leaving the current one in place on
   * any failure.
   *
   * The new geometry is created *before* the old one is destroyed and is only
   * published once creation has succeeded, so:
   *  - the render loop never observes a destroyed or half-built geometry;
   *  - if `createGeometry` throws, the previously working geometry is kept and
   *    keeps being drawn.
   */
  private commitGeometry(
    mesh: Mesh,
    settings: QuadTreeOceanRendererSettings
  ): void {
    let geometry: Geometry;
    try {
      geometry = this.gpu.createGeometry(mesh, primitiveType(settings.wired));
    } catch (error) {
      console.warn(
        'QuadTreeOceanRenderer: geometry creation failed, keeping previous geometry',
        error
      );
      return;
    }

    const previous = this.geometry;
    this.geometry = geometry;
    if (previous) {
      this.gpu.destroyGeometry(previous);
    }
  }

  public render(camera: Camera, oceanField: OceanField, env: Cubemap) {
    // Refresh the frustum every frame. Its projection parameters are baked
    // into `cornersLocal` at construction, so only re-transforming it would
    // keep culling against the first frame's fov/aspect/near/far.
    if (!this.frustum) {
      this.frustum = new Frustum(camera);
    } else {
      this.frustum.update(camera);
    }

    this.gpu.setViewport(
      0,
      0,
      this.gpu.context.canvas.width,
      this.gpu.context.canvas.height
    );
    this.gpu.setProgram(this.shader);
    this.gpu.setProgramTextures(
      this.shader,
      [
        'dx_hy_dz_dxdz0',
        'sx_sz_dxdx_dzdz0',
        'dx_hy_dz_dxdz1',
        'sx_sz_dxdx_dzdz1',
        'dx_hy_dz_dxdz2',
        'sx_sz_dxdx_dzdz2',
      ],
      oceanField.dataMaps
    );
    this.gpu.setProgramCubemap(this.shader, 'env', env, 6);
    for (let i = 0; i < oceanField.params.cascades.length; i++) {
      this.gpu.setProgramVariable(
        this.shader,
        `sizes[${i}]`,
        'float',
        oceanField.params.cascades[i].size
      );
      this.gpu.setProgramVariable(
        this.shader,
        `croppinesses[${i}]`,
        'float',
        oceanField.params.cascades[i].croppiness
      );
    }
    this.gpu.setProgramVariable(
      this.shader,
      'foamSpreading',
      'float',
      oceanField.params.foamSpreading
    );
    this.gpu.setProgramVariable(
      this.shader,
      'foamContrast',
      'float',
      oceanField.params.foamContrast
    );
    this.gpu.setProgramVariable(this.shader, 'viewMat', 'mat4', camera.view);
    this.gpu.setProgramVariable(
      this.shader,
      'projMat',
      'mat4',
      camera.projection
    );
    this.gpu.setProgramVariable(this.shader, 'pos', 'vec3', camera.position);

    if (this.geometry) {
      const tiles = this.generateTiles(this.frustum);
      const settings = this.getSettings();

      for (const tile of tiles) {
        this.renderTile(tile, this.geometry, settings);
      }
    }
  }

  private renderTile(
    tile: Tile,
    geometry: Geometry,
    settings: QuadTreeOceanRendererSettings
  ) {
    const { aabb, level } = tile;
    const scale = settings.size / 2 ** level;
    const offset = vec3.fromValues(
      (aabb.min[0] + aabb.max[0]) * 0.5,
      0.0,
      (aabb.min[2] + aabb.max[2]) * 0.5
    );
    const transform = mat4.create();
    mat4.fromTranslation(transform, offset);

    this.gpu.setProgramVariable(this.shader, 'scale', 'float', scale);
    this.gpu.setProgramVariable(this.shader, 'worldMat', 'mat4', transform);
    this.gpu.drawGeometry(geometry);
  }

  private generateTiles(frustum: Frustum) {
    const {
      size,
      minWaterLevel,
      maxWaterLevel,
      distanceFactor,
      maxTiers,
      fixed,
    } = this.getSettings();

    const offsetX = fixed ? frustum.origin[0] : 0.0;
    const offsetZ = fixed ? frustum.origin[2] : 0.0;

    const queue: Tile[] = [
      {
        aabb: new AABB(
          vec3.fromValues(
            -size * 0.5 + offsetX,
            minWaterLevel,
            -size * 0.5 + offsetZ
          ),
          vec3.fromValues(
            size * 0.5 + offsetX,
            maxWaterLevel,
            size * 0.5 + offsetZ
          )
        ),
        level: 0,
      },
    ];
    const tiles: Tile[] = [];

    while (queue.length) {
      const { aabb, level } = queue.shift();
      if (frustum.testAABB(aabb)) {
        const distance = aabb.distance(frustum.origin);
        const size = Math.abs(aabb.max[0] - aabb.min[0]);

        if (level === maxTiers || distance * distanceFactor > size) {
          tiles.push({ aabb, level });
        } else {
          // subdivide
          const aabb0 = new AABB(
            aabb.min,
            vec3.fromValues(
              aabb.min[0] + size * 0.5,
              maxWaterLevel,
              aabb.min[2] + size * 0.5
            )
          );
          const aabb1 = new AABB(
            vec3.fromValues(
              aabb.min[0],
              minWaterLevel,
              aabb.min[2] + size * 0.5
            ),
            vec3.fromValues(
              aabb.min[0] + size * 0.5,
              maxWaterLevel,
              aabb.max[2]
            )
          );
          const aabb2 = new AABB(
            vec3.fromValues(
              aabb.min[0] + size * 0.5,
              minWaterLevel,
              aabb.min[2] + size * 0.5
            ),
            aabb.max
          );
          const aabb3 = new AABB(
            vec3.fromValues(
              aabb.min[0] + size * 0.5,
              minWaterLevel,
              aabb.min[2]
            ),
            vec3.fromValues(
              aabb.max[0],
              maxWaterLevel,
              aabb.min[2] + size * 0.5
            )
          );
          queue.push(
            { aabb: aabb0, level: level + 1 },
            { aabb: aabb1, level: level + 1 },
            { aabb: aabb2, level: level + 1 },
            { aabb: aabb3, level: level + 1 }
          );
        }
      }
    }

    return tiles;
  }

  public getSettings(): Readonly<QuadTreeOceanRendererSettings> {
    return this.settings$.value;
  }

  public setSettings(settings: Partial<QuadTreeOceanRendererSettings>): void {
    this.settings$.next({ ...this.settings$.value, ...settings });
  }
}
