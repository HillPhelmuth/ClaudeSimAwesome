// Skin: a physical material extended with light scattering, pores, a sweat film, live damage and impact ripples.
import * as THREE from 'three'
import { procTextures } from './proc.js'

export const IMPACTS = 4
export function makeShared() {
  return {
    uTime: { value: 0 }, uSweat: { value: 0 }, uFlush: { value: 0 }, uFp: { value: 0 },
    uImpP: { value: Array.from({ length: IMPACTS }, () => new THREE.Vector4(0, -9, 0, 9)) }, // resting point, age
    uImpD: { value: Array.from({ length: IMPACTS }, () => new THREE.Vector4()) }, // direction, strength
  }
}
export const RIPPLE = `
  uniform vec4 uImpP[${IMPACTS}]; uniform vec4 uImpD[${IMPACTS}];
  vec3 fleshRipple(vec3 p, vec3 n){
    vec3 o = vec3(0.0);
    for (int i = 0; i < ${IMPACTS}; i++) {
      float s = uImpD[i].w; if (s <= 0.0) continue;
      float d = distance(p, uImpP[i].xyz), t = uImpP[i].w;
      float front = smoothstep(0.0, 0.05, t * 3.2 - d + 0.05);
      float wave = sin(d * 95.0 - t * 62.0) * exp(-d * 13.0) * exp(-t * 7.5) * front;
      o += normalize(n * 0.7 + uImpD[i].xyz * 0.3) * wave * s * 0.0075;
      o += uImpD[i].xyz * exp(-d * d * 420.0) * exp(-t * 26.0) * s * 0.017;
    }
    return o;
  }`

export function skinMaterial({ map, normalMap, specMap, damage, shared, region = 'body', tone = 1, sss = 1, hairColor = 0, beard = 0 }) {
  const P = procTextures()
  const bead = P.sweat.clone(); bead.repeat.set(region === 'head' ? 9 : 16, region === 'head' ? 9 : 16); bead.needsUpdate = true
  const m = new THREE.MeshPhysicalMaterial({ map, normalMap, roughness: 0.52, metalness: 0, specularIntensity: 0.85, clearcoat: 1, clearcoatRoughness: 0.2, clearcoatNormalMap: bead, clearcoatNormalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 0.9 })
  m.normalScale.set(region === 'head' ? 0.75 : 1.35, region === 'head' ? 0.75 : 1.35)
  m.defines = { ...m.defines, SKIN_HEAD: region === 'head' ? 1 : 0 }
  m.customProgramCacheKey = () => `skin-${region}`
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uDmg: damage.uniform, uSpec: { value: specMap }, uPores: { value: P.pores }, uNoise: { value: P.noise }, uTone: { value: tone }, uSss: { value: sss }, uHairC: { value: new THREE.Color(hairColor) }, uBeard: { value: beard } })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDmg; attribute float crease; varying vec3 vRest, vRestN; varying float vHair, vBeard, vCr;\n#if SKIN_HEAD == 1\nattribute float hair, beard; attribute vec3 mPos, mNor;\n#endif\n${RIPPLE}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n#if SKIN_HEAD == 1\nobjectNormal = normalize(objectNormal + mNor);\n#endif')
      .replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>
        vRest = position; vRestN = normal; vCr = crease; vHair = 0.0; vBeard = 0.0;
        #if SKIN_HEAD == 1
        vHair = hair; vBeard = beard; transformed += mPos;
        #endif
        float swell = texture2D(uDmg, uv).g;
        transformed += objectNormal * swell * swell * (3.0 - 2.0 * swell) * (SKIN_HEAD == 1 ? 0.0105 : 0.004);
        transformed += fleshRipple(position, objectNormal);`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uDmg, uSpec, uPores, uNoise; uniform vec3 uHairC; uniform float uBeard; uniform float uSweat, uFlush, uFp, uTone, uSss, uTime; varying vec3 vRest, vRestN; varying float vHair, vBeard, vCr;
        vec4 gD; vec3 gSmoothN; float gBlood, gWet;`)
      .replace('#include <map_fragment>', `#if SKIN_HEAD == 0
        if (uFp > 0.5 && vRest.y > 1.44 && abs(vRest.x) < 0.13) discard; // nobody sees his own neck
        #endif
        #include <map_fragment>
        gD = texture2D(uDmg, vMapUv);
        vec3 nz = texture2D(uNoise, vRest.xy * 6.0 + vRest.z * 2.0).rgb, nf = mix(texture2D(uNoise, vRest.xy * 38.0).rgb, texture2D(uNoise, vRest.zy * 38.0).rgb, smoothstep(0.4, 0.7, abs(vRestN.x)));
        diffuseColor.rgb *= uTone;
        diffuseColor.rgb = mix(diffuseColor.rgb, uHairC * 0.6, smoothstep(0.0, 1.0, vHair) * 0.82);
        float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
        // exertion brings blood to the surface unevenly
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 0.78, 0.74), uFlush * (0.35 + 0.65 * nz.r));
        diffuseColor.rgb *= vCr > 0.0 ? mix(vec3(1.0), vec3(0.36, 0.25, 0.23), min(vCr * 1.25, 1.0)) : vec3(1.0 - vCr * 0.16);
        float br = clamp(gD.r * (0.75 + 0.5 * nz.g), 0.0, 1.0);
        vec3 red = diffuseColor.rgb * vec3(0.92, 0.56, 0.55) + vec3(0.012, 0.0, 0.001);
        // living skin is never one colour: ruddy patches, cooler hollows, shaved-beard shadow
        diffuseColor.rgb *= mix(vec3(0.9, 0.84, 0.82), vec3(1.07, 1.05, 1.04), nz.g) * mix(0.93, 1.06, nf.g);
        // finer still: mottling the size of a fingertip, and the odd freckle
        vec3 nm = mix(texture2D(uNoise, vRest.xy * 15.0 + 0.31).rgb, texture2D(uNoise, vRest.zy * 15.0 + 0.31).rgb, smoothstep(0.4, 0.7, abs(vRestN.x)));
        diffuseColor.rgb *= mix(vec3(0.94, 0.9, 0.89), vec3(1.05, 1.06, 1.06), nm.r); diffuseColor.rgb *= 1.0 - 0.2 * smoothstep(0.73, 0.8, nf.b) * smoothstep(0.45, 0.6, nm.g);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.63, 0.68), uBeard * vBeard * (0.45 + 0.75 * nf.b));
        vec3 plum = diffuseColor.rgb * vec3(0.36, 0.2, 0.3) + vec3(0.008, 0.0, 0.007);
        diffuseColor.rgb = mix(diffuseColor.rgb, red, smoothstep(0.02, 0.5, br) * 0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, plum, smoothstep(0.42, 0.95, br) * 0.85);
        // stretched, shiny skin over swelling
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 0.72, 0.74), smoothstep(0.2, 0.9, gD.g) * 0.6);
        // open cut: dark wet split with a raw rim
        float cut = smoothstep(0.35, 0.7, gD.a);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.035, 0.03), smoothstep(0.08, 0.35, gD.a) * 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.004, 0.004), cut);
        // blood film: thin edges stain, thick centres go nearly black-red
        gBlood = smoothstep(0.06, 0.4, gD.b + (nf.r - 0.5) * 0.14 * step(0.02, gD.b));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * vec3(0.72, 0.1, 0.08), vec3(0.085, 0.004, 0.003), smoothstep(0.2, 0.8, gD.b + (nf.g - 0.5) * 0.5)), gBlood * (0.72 + 0.24 * nz.r));`)
      .replace('#include <roughnessmap_fragment>', `
        float spc = texture2D(uSpec, vMapUv).g;
        float roughnessFactor = roughness * mix(1.16, 0.8, spc) * (1.0 + 0.25 * max(vCr, 0.0));
        roughnessFactor *= mix(0.84, 1.2, nm.b);
        roughnessFactor = mix(roughnessFactor, 0.34, smoothstep(0.2, 0.8, gD.g) * 0.7);
        gWet = clamp(uSweat * (0.45 + 0.95 * smoothstep(0.25, 0.7, nz.b)), 0.0, 1.0);
        roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.74, gWet);
        roughnessFactor = mix(roughnessFactor, 0.28, gBlood * 0.8);`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', `
        gSmoothN = nonPerturbedNormal;
        mapN.xy *= normalScale * (1.0 - 0.6 * smoothstep(0.2, 0.8, gD.g));
        vec2 pUv = vMapUv * (SKIN_HEAD == 1 ? 15.0 : 26.0);
        float pd = 1.0 / (1.0 + 5.0 * length(fwidth(pUv)));
        mapN.xy += (texture2D(uPores, pUv).xy * 2.0 - 1.0) * (SKIN_HEAD == 1 ? 0.4 : 0.55) * pd * (1.0 - 0.75 * gBlood);
        // relief of cuts and blood edges
        vec2 px = vec2(1.0 / 1024.0, 0.0);
        float hC = gD.b * 0.35 - gD.a * 1.3;
        float hX = dot(texture2D(uDmg, vMapUv + px.xy).ba, vec2(0.35, -1.3)), hY = dot(texture2D(uDmg, vMapUv + px.yx).ba, vec2(0.35, -1.3));
        mapN.xy += vec2(hC - hX, hC - hY) * 1.6;`))
      .replace('#include <clearcoat_normal_fragment_maps>', `
        vec3 ccN = texture2D(clearcoatNormalMap, vClearcoatNormalMapUv).xyz * 2.0 - 1.0;
        ccN.xy *= clearcoatNormalScale * smoothstep(0.1, 0.8, gWet) * (1.0 - gBlood);
        clearcoatNormal = normalize(tbn2 * ccN);
        clearcoatNormal = normalize(mix(clearcoatNormal, normal, 0.35));`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        float beadH = texture2D(clearcoatNormalMap, vClearcoatNormalMapUv).a;
        material.clearcoat = clamp(gWet * (0.34 + 0.9 * beadH) * (1.0 - 0.97 * smoothstep(0.0, 0.1, vHair)) + gBlood * 0.75, 0.0, 1.0);
        material.specularColor *= 1.0 - 0.9 * smoothstep(0.0, 0.12, vHair);
        material.clearcoatRoughness = mix(mix(0.36, 0.17, gWet), 0.12, gBlood);`)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `vec3 irradiance = dotNL * directLight.color;
        // scattering: long red paths blur the surface detail and wrap past the terminator, blue barely does
        vec3 sL = directLight.direction;
        float nr = dot(normalize(mix(gSmoothN, geometryNormal, 0.35)), sL), ng = dot(normalize(mix(gSmoothN, geometryNormal, 0.7)), sL), nb = dot(geometryNormal, sL);
        vec3 wr = vec3(0.34, 0.13, 0.07) * uSss * (1.0 - 0.8 * gBlood);
        vec3 sN = clamp((vec3(nr, ng, nb) + wr) / (1.0 + wr), 0.0, 1.0);
        vec3 skinIrr = mix(sN, sN * sN * (3.0 - 2.0 * sN), 0.25) * directLight.color;`)
        .replace('reflectedLight.directDiffuse += irradiance * diffuseBRDF', 'reflectedLight.directDiffuse += skinIrr * diffuseBRDF'))
  }
  return m
}
