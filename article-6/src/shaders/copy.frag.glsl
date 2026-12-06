#version 300 es
precision highp float;

in vec2 vUV;
out vec4 outColor;

uniform sampler2D uSourceTexture;

void main() {
    // LINEAR filtering on the source texture performs the resampling when the
    // source and target textures have different dimensions (e.g. after a resize).
    outColor = texture(uSourceTexture, vUV);
}
