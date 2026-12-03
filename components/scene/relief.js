// Shared shading for the two relief busts (HeroDavid.jsx, ThinkerBust.jsx), the parts that make
// them read as solid carved stone rather than a picture:
//   - soft self-shadows: from each point a ray is marched towards the light over the height map
//     (the blue of the volume map), so curls, brows, nose and beard throw shadows that move as
//     the light and the head turn
//   - ambient occlusion: hollows in the volume, and dark crevices in the carving, get less light
//   - a gloss: a broad soft sheen and a tight polished highlight
// Coordinates: uv across the bust; heights are in units of the bust's height (aspect = w / h).
export const RELIEF_GLSL = /* glsl */ `
  // a direction from view space into the bust's own frame (r is a pure rotation)
  vec3 toLocal(mat3 r, vec3 v){ return vec3(dot(r[0], v), dot(r[1], v), dot(r[2], v)); }

  float reliefShadow(sampler2D nrm, vec2 uv, vec3 L, float depth, float aspect){
    float h0 = texture2D(nrm, uv).b * depth;
    vec2 dir = vec2(L.x / aspect, L.y);
    float res = 1.0;
    float t = 0.003;
    for (int i = 0; i < 16; i++) {
      vec2 u = uv + dir * t;
      if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) break;
      float hs = texture2D(nrm, u, 0.5).b * depth;
      float z = h0 + L.z * t + 0.002;
      res = min(res, clamp(7.0 * (z - hs) / t, 0.0, 1.0));
      t *= 1.28;
    }
    return res * res * (3.0 - 2.0 * res);
  }

  float reliefAO(sampler2D nrm, vec2 uv, float depth){
    float h = texture2D(nrm, uv).b;
    float a = texture2D(nrm, uv, 2.5).b - h;
    float b = texture2D(nrm, uv, 4.5).b - h;
    return clamp(1.0 - max(0.0, a) * 2.2 - max(0.0, b) * 1.1, 0.45, 1.0);
  }

  // soft sheen plus a tight polished highlight (Blinn-Phong), view along +z
  float reliefGloss(vec3 n, vec3 L, float soft, float sharp){
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float nh = max(dot(n, H), 0.0);
    return pow(nh, 18.0) * soft + pow(nh, 90.0) * sharp;
  }
`;
