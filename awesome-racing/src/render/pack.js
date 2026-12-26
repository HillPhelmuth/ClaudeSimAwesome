// Squeezes bright values into 0..1 before anti-aliasing averages them, so a dark edge against bright sky stays smooth.
export const PACK = /* glsl */ `
  uniform float uKey;
  vec3 pack(vec3 c){ c = max(c, 0.0) * uKey; return c / (1.0 + max(c.r, max(c.g, c.b))); }
  vec3 unpack(vec3 c){ return c / (max(1.0 - max(c.r, max(c.g, c.b)), 0.0015) * uKey); }`
