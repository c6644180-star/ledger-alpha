import React, { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'

const QUAD_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

/**
 * GPU Bake Pass 1: Seamless 8K Accretion Disk Magnetohydrodynamic Plasma Texture (8192 × 2048).
 * R = crisp multi-band filament density
 * G = ultra-fine sheared plasma streaks
 * B = incandescent shockwave arcs
 * A = dark dust gap absorption mask
 */
const BAKE_DISK_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;

const float TAU = 6.28318530718;

float hash3(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
      mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x),
      f.y
    ),
    mix(
      mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
      mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x),
      f.y
    ),
    f.z
  );
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 6; i++) {
    v += a * noise3(p);
    p = p * 2.07 + vec3(13.7, 29.3, 7.1);
    a *= 0.49;
  }
  return v;
}

float ridge3(vec3 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 5; i++) {
    float n = 1.0 - abs(noise3(p) * 2.0 - 1.0);
    v += a * n * n;
    p = p * 2.13 + vec3(5.9, 17.4, 23.1);
    a *= 0.47;
  }
  return v;
}

void main() {
  float ang = vUv.x * TAU;
  float r = vUv.y;

  float twist = r * 12.0;
  float ca = cos(ang + twist), sa = sin(ang + twist);
  float ca2 = cos(ang * 2.0 + twist * 1.6), sa2 = sin(ang * 2.0 + twist * 1.6);
  float ca3 = cos(ang * 3.0 + twist * 2.3), sa3 = sin(ang * 3.0 + twist * 2.3);

  float warp = fbm3(vec3(ca * 1.8, sa * 1.8, r * 16.0)) * 0.06;
  float rw = r + warp;

  float b1 = pow(0.5 + 0.5 * sin(rw * 48.0 + fbm3(vec3(ca * 1.1, sa * 1.1, r * 9.0)) * 4.4), 1.5);
  float b2 = pow(0.5 + 0.5 * sin(rw * 124.0 + fbm3(vec3(ca2 * 1.8, sa2 * 1.8, r * 22.0)) * 5.2), 1.85);
  float b3 = pow(0.5 + 0.5 * sin(rw * 280.0 + noise3(vec3(ca3 * 3.0, sa3 * 3.0, r * 44.0)) * 3.8), 2.15);

  float gap1 = smoothstep(0.16, 0.72, 0.5 + 0.5 * sin(rw * 22.0 + 0.8 + warp * 12.0));
  float gap2 = smoothstep(0.12, 0.62, 0.5 + 0.5 * sin(rw * 65.0 - 1.4 + warp * 18.0));

  float streakLow  = fbm3(vec3(ca * 1.4, sa * 1.4, r * 36.0));
  float streakHigh = ridge3(vec3(ca2 * 2.6, sa2 * 2.6, r * 72.0));
  float micro      = ridge3(vec3(ca3 * 3.8, sa3 * 3.8, r * 132.0));

  float filament = mix(b1 * 0.56 + b2 * 0.44, b3, 0.30);
  filament *= mix(0.26, 1.0, gap1) * mix(0.42, 1.0, gap2);
  filament *= (0.46 + 0.84 * streakLow);

  float density = clamp(filament * 1.10, 0.0, 1.0);
  float streaks = clamp(streakHigh * 0.68 + micro * 0.32, 0.0, 1.0);
  float hotArcs = smoothstep(0.50, 0.95, streakHigh * (0.45 + 0.55 * b2) * gap1);
  float dust    = clamp((1.0 - gap1) * 0.72 + (1.0 - streakLow) * 0.38, 0.0, 1.0);

  gl_FragColor = vec4(density, streaks, hotArcs, dust);
}
`

/**
 * GPU Bake Pass 2: Seamless 8K Deep-Space Milky Way, Nebula & Starfield Skybox (8192 × 4096).
 * Deep sapphire-cobalt emission clouds, subtle violet wisps, warm copper galactic core,
 * dark Great Rift dust lanes, and 4-layer pinpoint blackbody stars (zero olive/green mud).
 */
const BAKE_SKY_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
      mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x),
      f.y
    ),
    mix(
      mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
      mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x),
      f.y
    ),
    f.z
  );
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 6; i++) {
    v += a * noise3(p);
    p = p * 2.04 + vec3(11.3, 23.7, 7.1);
    a *= 0.5;
  }
  return v;
}

vec3 starLayer(vec2 uv, float cols, float rows, float threshold, float sizeScale, float seed, bool spikes) {
  vec2 grid = vec2(cols, rows);
  vec2 gv = fract(uv * grid) - 0.5;
  vec2 id = floor(uv * grid);
  float rnd = hash21(id + seed);
  if (rnd < threshold) return vec3(0.0);

  vec2 jitter = vec2(hash21(id * 1.7 + seed + 3.1), hash21(id * 2.3 + seed + 7.7)) - 0.5;
  vec2 diff = gv - jitter * 0.58;
  float d = length(diff);

  float mag = pow(fract(rnd * 97.31), 2.5);
  float radius = mix(0.042, 0.14, mag) * sizeScale;
  float core = smoothstep(radius, 0.0, d);
  float halo = exp(-d * (16.0 / sizeScale)) * mag * 0.45;

  float crossSpike = 0.0;
  if (spikes && mag > 0.72) {
    crossSpike = (exp(-abs(diff.y) * 56.0) * exp(-abs(diff.x) * 7.5) +
                  exp(-abs(diff.x) * 56.0) * exp(-abs(diff.y) * 7.5)) * (mag - 0.65) * 1.1;
  }

  float temp = fract(rnd * 53.7);
  vec3 cWarm = vec3(1.00, 0.78, 0.56);
  vec3 cPure = vec3(0.98, 0.99, 1.00);
  vec3 cBlue = vec3(0.60, 0.80, 1.00);
  vec3 col = temp < 0.30
    ? mix(cWarm, cPure, temp / 0.30)
    : mix(cPure, cBlue, (temp - 0.30) / 0.70);

  return col * (core * 1.65 + halo + crossSpike) * mix(0.35, 1.75, mag);
}

void main() {
  float lon = vUv.x * TAU;
  float lat = (vUv.y - 0.5) * PI;
  vec3 dir = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));

  // Sweeping diagonal Milky Way galactic plane
  vec3 gDir = dir;
  float ct = cos(0.54), st = sin(0.54);
  gDir = vec3(gDir.x, gDir.y * ct - gDir.z * st, gDir.y * st + gDir.z * ct);
  float cy = cos(-0.28), sy = sin(-0.28);
  gDir = vec3(gDir.x * cy - gDir.z * sy, gDir.y, gDir.x * sy + gDir.z * cy);

  float plane = exp(-abs(gDir.y) * 4.8);
  float wide  = exp(-abs(gDir.y) * 1.85);

  float n1 = fbm3(gDir * 2.6 + vec3(1.7, -2.3, 4.1));
  float n2 = fbm3(gDir * 6.2 + vec3(n1 * 1.7));
  float n3 = fbm3(dir * 4.1 + vec3(-3.4, 5.2, 1.9));
  float rift = smoothstep(0.38, 0.76, fbm3(gDir * 5.0 + vec3(7.1, 1.3, -2.8)));

  // Pure deep midnight obsidian cosmos
  vec3 col = vec3(0.0014, 0.0020, 0.0055);

  // Rich sapphire-cobalt & deep indigo Milky Way clouds
  vec3 blueNeb   = vec3(0.025, 0.068, 0.190) * wide * smoothstep(0.30, 0.88, n1);
  vec3 cyanGas   = vec3(0.032, 0.105, 0.245) * plane * smoothstep(0.48, 0.90, n2);
  vec3 violetNeb = vec3(0.062, 0.026, 0.135) * wide * smoothstep(0.44, 0.92, n3);
  vec3 coreWarm  = vec3(0.145, 0.068, 0.026) * pow(plane, 2.2) * smoothstep(0.42, 0.90, n1 * 0.7 + n2 * 0.3);

  col += (blueNeb + cyanGas + violetNeb + coreWarm) * (1.0 - rift * plane * 0.80);

  // Subtle magenta-blue nebula pocket away from band
  float pocket = smoothstep(0.58, 0.94, fbm3(dir * 3.4 + vec3(4.2, -5.8, 2.1)));
  col += vec3(0.048, 0.032, 0.125) * pocket * 0.75;

  // Multi-density pinpoint 8K starfield (concentrated along Milky Way)
  float boost = mix(1.0, 0.956, plane);
  col += starLayer(vUv, 220.0, 110.0, 0.974 * boost, 1.0, 11.7, false) * 0.95;
  col += starLayer(vUv, 520.0, 260.0, 0.980 * boost, 0.92, 43.3, false) * 0.82;
  col += starLayer(vUv, 980.0, 490.0, 0.986 * boost, 0.85, 97.1, false) * 0.60;
  col += starLayer(vUv, 68.0, 34.0, 0.984, 1.25, 173.9, true) * 1.45;

  // Milky Way micro star dust
  float dust = pow(hash21(floor(vUv * vec2(2000.0, 1000.0))), 24.0);
  col += vec3(0.86, 0.92, 1.0) * dust * (0.08 + 0.85 * plane) * (1.0 - rift * 0.65);

  gl_FragColor = vec4(clamp(col, 0.0, 3.5), 1.0);
}
`

/**
 * GPU Bake Pass 3: Hyper-Realistic Seamless Exoplanet Surface + Cloud Texture (4096 × 2048).
 * R = continent / crater elevation
 * G = ocean / ice basin mask
 * B = swirling high-altitude cloud bands
 * A = fine rocky surface micro-relief
 */
const BAKE_PLANET_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash3(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
      mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x),
      f.y
    ),
    mix(
      mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
      mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x),
      f.y
    ),
    f.z
  );
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 6; i++) {
    v += a * noise3(p);
    p = p * 2.06 + vec3(17.3, 9.1, 23.7);
    a *= 0.5;
  }
  return v;
}

float ridge3(vec3 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 5; i++) {
    float n = 1.0 - abs(noise3(p) * 2.0 - 1.0);
    v += a * n * n;
    p = p * 2.12 + vec3(3.1, 19.7, 11.9);
    a *= 0.48;
  }
  return v;
}

void main() {
  float lon = vUv.x * TAU;
  float lat = (vUv.y - 0.5) * PI;
  vec3 p = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));

  float cont = fbm3(p * 2.4 + vec3(1.2, -0.8, 3.4));
  float mtns = ridge3(p * 6.8 + vec3(cont * 1.3));
  float elev = clamp(cont * 0.68 + mtns * 0.36, 0.0, 1.0);
  float ocean = smoothstep(0.50, 0.42, cont);

  // Swirling high-altitude atmospheric cyclone cloud bands
  vec3 warp = vec3(fbm3(p * 3.1 + vec3(4.2, 1.1, 2.7)), fbm3(p * 3.1 + vec3(8.5, 3.4, 6.2)), 0.0);
  float band = fbm3(vec3(p.x * 2.4 + warp.x * 1.4, p.y * 5.8 + warp.y * 0.7, p.z * 2.4));
  float wisps = fbm3(p * 11.0 + warp * 1.8);
  float clouds = smoothstep(0.46, 0.84, band * 0.68 + wisps * 0.36);

  float micro = ridge3(p * 18.0 + vec3(2.1, 5.4, 8.7));

  gl_FragColor = vec4(elev, ocean, clouds, micro);
}
`

/**
 * Scene 1: Fullscreen 8K Deep-Space Milky Way + Compact Schwarzschild GR Black Hole.
 */
const BLACK_HOLE_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec2 vUv;

uniform vec2 uRes;
uniform float uTime;
uniform float uScrollNorm;
uniform float uDim;
uniform float uBhOpacity;
uniform vec2 uCenterOffset;
uniform float uScale;
uniform sampler2D uDiskTex;
uniform sampler2D uSkyTex;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

vec3 acesFilm(vec3 x) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec2 dirToEquirect(vec3 d) {
  return vec2(atan(d.z, d.x) / TAU + 0.5, asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5);
}

float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

vec4 sampleAccretionDisk(vec3 hit, vec3 rayDir, float tNow) {
  float r = length(hit.xz);
  float rIn = 2.30;
  float rOut = 6.85;
  if (r < rIn || r > rOut) return vec4(0.0);

  // Feathered inner edge removes any seam tick on the horizon equator
  float innerEdge = smoothstep(rIn, rIn + 0.56, r);
  float outerEdge = pow(1.0 - smoothstep(rIn + 0.85, rOut, r), 1.55);
  float radialEnv = innerEdge * outerEdge;
  if (radialEnv <= 0.002) return vec4(0.0);

  float rNorm = clamp((r - rIn) / (rOut - rIn), 0.0, 1.0);
  float ang = atan(hit.z, hit.x);

  float omega = 1.68 / pow(max(r, 1.4), 1.15);
  float u1 = fract(ang / TAU + tNow * omega * 0.105);
  float u2 = fract(ang / TAU + tNow * omega * 0.064 + 0.43);

  vec4 tA = texture2D(uDiskTex, vec2(u1, rNorm));
  vec4 tB = texture2D(uDiskTex, vec2(u2, clamp(rNorm * 1.06, 0.0, 1.0)));

  float density = mix(tA.r, tB.r, 0.36);
  float streaks = mix(tA.g, tB.g, 0.44);
  float hotArcs = max(tA.b, tB.b * 0.82);
  float dust    = mix(tA.a, tB.a, 0.38);

  float fine = smoothstep(0.06, 0.92, density * 0.78 + streaks * 0.36);

  vec3 tang = normalize(vec3(-hit.z, 0.0, hit.x));
  float doppler = clamp(dot(tang, -rayDir), -1.0, 1.0);
  float beam = mix(0.32, 2.08, pow(doppler * 0.5 + 0.5, 1.75));

  float innerHeat = pow(1.0 - rNorm, 1.25);
  float temp = clamp(innerHeat * 0.94 + fine * 0.30 + hotArcs * 0.34, 0.0, 1.38);

  // Photorealistic Interstellar blackbody ramp with cool sapphire-white Doppler highlight
  vec3 cEdge    = vec3(0.24, 0.036, 0.012);
  vec3 cCrimson = vec3(0.76, 0.16, 0.035);
  vec3 cOrange  = vec3(1.00, 0.44, 0.075);
  vec3 cGold    = vec3(1.00, 0.78, 0.34);
  vec3 cWhite   = vec3(1.00, 0.96, 0.90);
  vec3 cSapphire= vec3(0.78, 0.88, 1.00);

  vec3 col = mix(cEdge, cCrimson, smoothstep(0.06, 0.32, temp));
  col = mix(col, cOrange, smoothstep(0.28, 0.62, temp));
  col = mix(col, cGold, smoothstep(0.58, 0.88, temp * (0.72 + 0.28 * beam)));
  col = mix(col, cWhite, smoothstep(0.86, 1.20, temp * beam * 0.78));
  col = mix(col, cSapphire, smoothstep(1.10, 1.50, temp * beam * 0.86) * 0.28);

  float dustDarken = mix(1.0, 0.36, dust * smoothstep(0.20, 0.90, rNorm));
  float alpha = clamp(radialEnv * (0.10 + 0.88 * fine + 0.32 * hotArcs), 0.0, 0.94);
  vec3 emission = col * beam * dustDarken * (0.46 + 1.28 * fine + 0.70 * hotArcs) * radialEnv;

  return vec4(emission, alpha);
}

void main() {
  float minDim = min(uRes.x, uRes.y);
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / minDim;

  // Compact telephoto framing + smooth multi-layer scroll parallax
  vec2 bhCenter = uCenterOffset + vec2(0.0, uScrollNorm * 0.24);
  vec2 pUv = uv - bhCenter;

  float camDist = 29.0 * uScale + uScrollNorm * 3.6;
  float camPitch = 0.145 + uScrollNorm * 0.08;
  float camYaw = uTime * 0.008 + uScrollNorm * 0.14;

  vec3 ro = vec3(
    camDist * sin(camYaw) * cos(camPitch),
    camDist * sin(camPitch),
    camDist * cos(camYaw) * cos(camPitch)
  );

  vec3 fwd = normalize(-ro);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  vec3 up = cross(fwd, right);

  float roll = -0.18;
  float cr = cos(roll), sr = sin(roll);
  vec3 rRoll = right * cr + up * sr;
  vec3 uRoll = -right * sr + up * cr;

  float fov = 2.28;
  vec3 rd = normalize(fwd * fov + pUv.x * rRoll + pUv.y * uRoll);

  vec3 L = cross(ro, rd);
  float h2 = dot(L, L);

  vec3 pos = ro;
  vec3 vel = rd;
  vec3 accum = vec3(0.0);
  float trans = 1.0;
  bool captured = false;
  bool escaped = false;
  float closestR = 100.0;
  int crossings = 0;

  for (int i = 0; i < 200; i++) {
    vec3 prevPos = pos;
    float r2 = dot(pos, pos);
    float r = sqrt(r2);
    closestR = min(closestR, r);

    if (r <= 1.04) {
      captured = true;
      break;
    }
    if (r > 42.0 && dot(pos, vel) > 0.0) {
      escaped = true;
      break;
    }

    float planeDist = abs(pos.y);
    float dt = clamp(min(0.068 * r, max(0.024, planeDist * 0.42 + 0.018)), 0.020, 0.44);

    float invR5 = 1.0 / (r2 * r2 * r + 0.0001);
    vec3 acc = -1.5 * h2 * pos * invR5;

    vec3 velMid = vel + acc * (0.5 * dt);
    pos += velMid * dt;
    float r2b = dot(pos, pos);
    float rb = sqrt(r2b);
    vec3 accB = -1.5 * h2 * pos / (r2b * r2b * rb + 0.0001);
    vel = velMid + accB * (0.5 * dt);

    if ((prevPos.y > 0.0 && pos.y <= 0.0) || (prevPos.y < 0.0 && pos.y >= 0.0)) {
      float frac = prevPos.y / (prevPos.y - pos.y);
      vec3 hit = mix(prevPos, pos, clamp(frac, 0.0, 1.0));
      vec4 disk = sampleAccretionDisk(hit, normalize(vel), uTime);
      float orderAtten = crossings == 0 ? 1.0 : crossings == 1 ? 0.88 : 0.62;
      accum += trans * disk.rgb * orderAtten * uBhOpacity;
      trans *= (1.0 - disk.a * orderAtten * uBhOpacity);
      crossings++;
      if (trans < 0.012) break;
    }
  }

  // Only emit photon ring and skybox for rays that cleanly ESCAPED the photon sphere.
  // Trapped/stalled rays near r ~ 1.5 are part of the pitch-black shadow — zero grey crescent tear!
  vec3 bg = vec3(0.0);
  if (escaped && !captured) {
    float photonDiff = abs(closestR - 1.56);
    float razorRing = exp(-photonDiff * 42.0) * 1.15;
    float fineEdge  = exp(-max(closestR - 1.54, 0.0) * 16.0) * 0.14;
    accum += trans * vec3(1.0, 0.84, 0.60) * (razorRing + fineEdge) * uBhOpacity;

    // Subtle horizontal anamorphic star glint strictly outside the event horizon shadow
    float outsideShadow = smoothstep(1.62, 2.25, closestR);
    float flareDist = length(vec2((pUv.x + 0.10) * 0.36, pUv.y * 18.0));
    float anamorphic = exp(-flareDist * 6.5) * 0.11 * uBhOpacity * outsideShadow;
    accum += vec3(0.55, 0.72, 1.0) * anamorphic * trans;

    // Sample 8K deep-space Milky Way skybox (slowest parallax layer!)
    vec3 skyDir = normalize(vel);
    float sPitch = uScrollNorm * 0.028;
    float csp = cos(sPitch), ssp = sin(sPitch);
    skyDir = vec3(skyDir.x, skyDir.y * csp - skyDir.z * ssp, skyDir.y * ssp + skyDir.z * csp);
    float sYaw = uTime * 0.0025 + uScrollNorm * 0.020;
    float csy = cos(sYaw), ssy = sin(sYaw);
    skyDir = vec3(skyDir.x * csy - skyDir.z * ssy, skyDir.y, skyDir.x * ssy + skyDir.z * csy);
    bg = texture2D(uSkyTex, dirToEquirect(skyDir)).rgb * trans * 1.15;
  }

  vec3 col = (accum + bg) * uDim;
  col = acesFilm(col * 1.04);
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
  col += (ign(gl_FragCoord.xy) - 0.5) * (0.75 / 255.0);

  gl_FragColor = vec4(col, 1.0);
}
`

/**
 * Scene 2A: Real 3D Rotating Exoplanet Surface Shader sampling GPU-baked planetary map.
 */
const PLANET_VERT = `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;

void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vPosW = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const PLANET_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;

uniform sampler2D uPlanetTex;
uniform float uTime;
uniform float uOpacity;
uniform vec3 uLightDir;

void main() {
  vec2 surfUv = vec2(fract(vUv.x + uTime * 0.0045), vUv.y);
  vec2 cloudUv = vec2(fract(vUv.x + uTime * 0.0085 + 0.19), vUv.y);

  vec4 s = texture2D(uPlanetTex, surfUv);
  vec4 c = texture2D(uPlanetTex, cloudUv);

  float elev = s.r;
  float ocean = s.g;
  float clouds = c.b;
  float micro = s.a;

  // Hyper-realistic slate-basalt continents, deep sapphire oceans, icy polar caps
  vec3 cOceanDeep = vec3(0.012, 0.042, 0.115);
  vec3 cOceanEdge = vec3(0.025, 0.095, 0.215);
  vec3 cLandDark  = vec3(0.065, 0.072, 0.092);
  vec3 cLandHigh  = vec3(0.195, 0.185, 0.175);
  vec3 cPolar     = vec3(0.68, 0.78, 0.90);

  vec3 landCol = mix(cLandDark, cLandHigh, smoothstep(0.32, 0.88, elev * 0.8 + micro * 0.25));
  vec3 oceanCol = mix(cOceanDeep, cOceanEdge, smoothstep(0.0, 0.8, 1.0 - ocean));
  vec3 base = mix(landCol, oceanCol, ocean);

  float polarMask = smoothstep(0.66, 0.92, abs(vUv.y - 0.5) * 2.0 + elev * 0.12);
  base = mix(base, cPolar, polarMask * 0.72);

  // Crisp cloud deck shadows & sunlit white-blue clouds
  vec3 cloudCol = vec3(0.84, 0.90, 0.98);
  base = mix(base, base * 0.62, smoothstep(0.28, 0.65, clouds) * 0.45);
  base = mix(base, cloudCol, clouds * 0.76);

  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vPosW);
  vec3 L = normalize(uLightDir);

  float ndl = dot(N, L);
  float diff = smoothstep(-0.18, 0.92, ndl);

  // Subtle warm-amber accretion bounce + cool sapphire Rayleigh rim
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
  vec3 sunColor = vec3(1.0, 0.86, 0.70);
  vec3 rimColor = vec3(0.24, 0.56, 1.00);

  // Specular glint on liquid ocean surfaces
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 42.0) * ocean * (1.0 - clouds * 0.8) * smoothstep(0.0, 0.4, ndl);

  vec3 lit = base * (0.025 + 1.08 * diff * sunColor);
  lit += vec3(0.88, 0.92, 1.0) * spec * 0.42;
  lit += rimColor * fresnel * smoothstep(-0.28, 0.62, ndl) * 0.88;
  lit += vec3(0.09, 0.24, 0.62) * fresnel * 0.22;

  lit = pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2));
  gl_FragColor = vec4(lit, uOpacity);
}
`

/**
 * Scene 2B: Luminous Rayleigh Atmospheric Limb Halo Shader (BackSide sphere).
 */
const ATMOS_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vNormalW;
varying vec3 vPosW;

uniform vec3 uLightDir;
uniform float uOpacity;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vPosW);
  vec3 L = normalize(uLightDir);

  float rim = pow(clamp(0.72 - dot(-N, V), 0.0, 1.0), 3.4);
  float sunMask = smoothstep(-0.35, 0.75, dot(-N, L));
  vec3 col = mix(vec3(0.14, 0.36, 0.92), vec3(0.45, 0.78, 1.0), sunMask);
  float alpha = rim * (0.16 + 0.84 * sunMask) * uOpacity;

  gl_FragColor = vec4(col, alpha);
}
`

/**
 * Scene 2C: Foreground 3D Parallax Starfield Particles.
 */
const STAR_VERT = `
attribute float aSize;
attribute float aPhase;
attribute float aTint;

uniform float uTime;
uniform float uPixelRatio;
uniform float uScrollY;

varying float vAlpha;
varying float vTint;

void main() {
  vec3 p = position;
  // Scroll parallax: foreground stars drift smoothly past the deep cosmos
  p.y = mod(p.y + uScrollY * 0.012 + 12.0, 24.0) - 12.0;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float twinkle = 0.65 + 0.35 * sin(uTime * 1.4 + aPhase);
  vAlpha = twinkle * 0.78;
  vTint = aTint;
  gl_PointSize = aSize * uPixelRatio * (18.0 / max(-mv.z, 2.0));
}
`

const STAR_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying float vAlpha;
varying float vTint;

void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float glow = smoothstep(0.5, 0.0, d);
  vec3 col = mix(vec3(0.70, 0.84, 1.0), vec3(1.0, 0.92, 0.82), vTint);
  gl_FragColor = vec4(col, glow * glow * vAlpha);
}
`

function bakeTexture(renderer, fragSrc, width, height, wrapS) {
  const rt = new THREE.WebGLRenderTarget(width, height, {
    wrapS,
    wrapT: THREE.ClampToEdgeWrapping,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
    stencilBuffer: false,
    type: THREE.UnsignedByteType,
  })
  rt.texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy() || 1, 8)

  const s = new THREE.Scene()
  const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const g = new THREE.PlaneGeometry(2, 2)
  const m = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT,
    fragmentShader: fragSrc,
    depthWrite: false,
    depthTest: false,
  })
  s.add(new THREE.Mesh(g, m))

  const prev = renderer.getRenderTarget()
  renderer.setRenderTarget(rt)
  renderer.render(s, c)
  renderer.setRenderTarget(prev)

  g.dispose()
  m.dispose()
  return rt
}

function createParallaxStars(count = 1100) {
  const geo = new THREE.BufferGeometry()
  const pos = new Float32Array(count * 3)
  const size = new Float32Array(count)
  const phase = new Float32Array(count)
  const tint = new Float32Array(count)

  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 34
    pos[i * 3 + 1] = (Math.random() - 0.5) * 24
    pos[i * 3 + 2] = -2 - Math.random() * 18
    size[i] = Math.random() < 0.08 ? 1.8 + Math.random() * 1.2 : 0.7 + Math.random() * 0.9
    phase[i] = Math.random() * Math.PI * 2
    tint[i] = Math.random()
  }

  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
  geo.setAttribute('aTint', new THREE.BufferAttribute(tint, 1))

  const mat = new THREE.ShaderMaterial({
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uScrollY: { value: 0 },
    },
  })

  return new THREE.Points(geo, mat)
}

/**
 * Full-page hyper-realistic 8K Three.js Space Scene:
 *  - GPU-baked 8K (8192×4096) Milky Way nebula & starfield skybox
 *  - GPU-baked 8K (8192×2048) accretion disk plasma powering a compact Schwarzschild GR black hole
 *  - Real 3D rotating atmospheric exoplanet with Rayleigh blue limb scattering
 *  - Multi-layer 3D foreground starfield driven by smooth scroll parallax
 */
export function SpaceScene({ mode = 'login', calmMode = false, onTelemetry }) {
  const containerRef = useRef(null)
  const [fallback, setFallback] = useState(false)
  const modeRef = useRef(mode)
  const calmRef = useRef(calmMode)

  useEffect(() => {
    modeRef.current = mode
    calmRef.current = calmMode
  }, [mode, calmMode])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      })
    } catch {
      setFallback(true)
      return
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const maxTexSize = renderer.capabilities.maxTextureSize || 2048
    const isSmall = window.innerWidth < 768
    const lowMem = typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory < 4

    let skyW = Math.min(maxTexSize, 8192)
    if (isSmall || lowMem) skyW = Math.min(skyW, 4096)
    const skyH = skyW >= 8192 ? 4096 : skyW >= 4096 ? 2048 : 1024

    const diskW = skyW
    const diskH = diskW >= 8192 ? 2048 : diskW >= 4096 ? 1024 : 512

    const planetW = skyW >= 8192 ? 4096 : 2048
    const planetH = planetW / 2

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.autoClear = false
    renderer.domElement.className = 'spaceCanvas'
    renderer.domElement.setAttribute('aria-hidden', 'true')
    container.appendChild(renderer.domElement)

    const diskRT = bakeTexture(renderer, BAKE_DISK_FRAG, diskW, diskH, THREE.RepeatWrapping)
    const skyRT = bakeTexture(renderer, BAKE_SKY_FRAG, skyW, skyH, THREE.RepeatWrapping)
    const planetRT = bakeTexture(renderer, BAKE_PLANET_FRAG, planetW, planetH, THREE.RepeatWrapping)

    if (typeof onTelemetry === 'function') {
      onTelemetry({
        tier: skyW >= 8192 ? '8K' : skyW >= 4096 ? '4K' : '2K',
        skyRes: `${skyW}×${skyH}`,
        diskRes: `${diskW}×${diskH}`,
        planetRes: `${planetW}×${planetH}`,
      })
    }

    // Scene 1: 8K Milky Way + Compact Schwarzschild GR Black Hole
    const bgScene = new THREE.Scene()
    const bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const quadGeo = new THREE.PlaneGeometry(2, 2)
    const bhMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: BLACK_HOLE_FRAG,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uRes: { value: new THREE.Vector2(renderer.domElement.width, renderer.domElement.height) },
        uTime: { value: 0 },
        uScrollNorm: { value: 0 },
        uDim: { value: 1.0 },
        uBhOpacity: { value: 1.0 },
        uCenterOffset: { value: new THREE.Vector2(-0.22, 0.08) },
        uScale: { value: 1.0 },
        uDiskTex: { value: diskRT.texture },
        uSkyTex: { value: skyRT.texture },
      },
    })
    bgScene.add(new THREE.Mesh(quadGeo, bhMat))

    // Scene 2: Real 3D Atmospheric Exoplanet + 3D Parallax Starfield
    const fgScene = new THREE.Scene()
    const fgCam = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100)
    fgCam.position.set(0, 0, 10)

    const starField = createParallaxStars(isSmall ? 650 : 1100)
    starField.material.uniforms.uPixelRatio.value = renderer.getPixelRatio()
    fgScene.add(starField)

    const planetGroup = new THREE.Group()
    const lightDir = new THREE.Vector3(0.45, 0.65, 0.58).normalize()

    const planetGeo = new THREE.SphereGeometry(2.35, 96, 64)
    const planetMat = new THREE.ShaderMaterial({
      vertexShader: PLANET_VERT,
      fragmentShader: PLANET_FRAG,
      transparent: true,
      uniforms: {
        uPlanetTex: { value: planetRT.texture },
        uTime: { value: 0 },
        uOpacity: { value: 0.96 },
        uLightDir: { value: lightDir },
      },
    })
    planetGroup.add(new THREE.Mesh(planetGeo, planetMat))

    const atmosGeo = new THREE.SphereGeometry(2.62, 64, 48)
    const atmosMat = new THREE.ShaderMaterial({
      vertexShader: PLANET_VERT,
      fragmentShader: ATMOS_FRAG,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uLightDir: { value: lightDir },
        uOpacity: { value: 0.92 },
      },
    })
    planetGroup.add(new THREE.Mesh(atmosGeo, atmosMat))
    planetGroup.rotation.z = 0.24
    fgScene.add(planetGroup)

    let targetScrollPx = 0
    let smoothScrollPx = 0
    const smoothOffset = new THREE.Vector2(-0.22, 0.08)
    let smoothScale = 1.04
    let smoothDim = 1.0
    let smoothPlanetAlpha = 0.95

    const onScroll = () => {
      targetScrollPx = window.scrollY || 0
    }
    const onResize = () => {
      const w = Math.max(1, window.innerWidth)
      const h = Math.max(1, window.innerHeight)
      const pr = Math.min(window.devicePixelRatio || 1, 1.75)
      renderer.setPixelRatio(pr)
      renderer.setSize(w, h)
      bhMat.uniforms.uRes.value.set(renderer.domElement.width, renderer.domElement.height)
      starField.material.uniforms.uPixelRatio.value = pr
      fgCam.aspect = w / h
      fgCam.updateProjectionMatrix()
    }
    const onContextLost = (e) => {
      e.preventDefault()
      setFallback(true)
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    renderer.domElement.addEventListener('webglcontextlost', onContextLost)

    let raf = 0
    let simTime = reducedMotion ? 1.5 : 0
    let lastTs = performance.now()

    const renderFrame = (now) => {
      if (document.hidden) {
        lastTs = now
        raf = requestAnimationFrame(renderFrame)
        return
      }

      const dt = Math.min((now - lastTs) * 0.001, 0.05)
      lastTs = now
      if (!reducedMotion) simTime += dt

      const vh = Math.max(window.innerHeight, 1)
      const isWide = window.innerWidth >= 960
      const activeMode = modeRef.current
      const isCalm = calmRef.current

      let destX = 0
      let destY = 0.08
      let destScale = 1.02
      let destDim = 1.02
      let destPlanetAlpha = 0.92
      let planetBaseX = -5.4
      let planetBaseY = -4.25

      if (activeMode === 'login') {
        if (isWide) {
          destX = -0.22
          destY = 0.08
          destScale = 1.06
          planetBaseX = -6.0
          planetBaseY = -4.65
        } else {
          destX = 0
          destY = 0.24
          destScale = 1.24
          planetBaseX = -2.4
          planetBaseY = -5.4
        }
        destDim = 1.06
        destPlanetAlpha = 0.94
      } else if (activeMode === 'chart') {
        destX = isWide ? 0.28 : 0.12
        destY = 0.16
        destScale = 1.18
        destDim = isCalm ? 0.18 : 0.34
        destPlanetAlpha = isCalm ? 0.15 : 0.42
        planetBaseX = -6.8
        planetBaseY = -4.8
      } else if (activeMode === 'alerts') {
        destX = isWide ? 0.22 : 0
        destY = 0.12
        destScale = 1.12
        destDim = isCalm ? 0.18 : 0.46
        destPlanetAlpha = isCalm ? 0.18 : 0.56
        planetBaseX = -6.4
        planetBaseY = -4.6
      } else {
        // portfolio / onboard
        destX = isWide ? 0.20 : 0.06
        destY = 0.12
        destScale = 1.12
        destDim = isCalm ? 0.18 : 0.50
        destPlanetAlpha = isCalm ? 0.18 : 0.60
        planetBaseX = -6.2
        planetBaseY = -4.55
      }

      const k = Math.min(dt * 4.2, 1.0)
      smoothScrollPx += (targetScrollPx - smoothScrollPx) * k
      const scrollNorm = Math.min(smoothScrollPx / vh, 2.5)

      smoothOffset.x += (destX - smoothOffset.x) * k
      smoothOffset.y += (destY - smoothOffset.y) * k
      smoothScale += (destScale - smoothScale) * k
      smoothDim += (destDim - smoothDim) * k
      smoothPlanetAlpha += (destPlanetAlpha - smoothPlanetAlpha) * k

      bhMat.uniforms.uTime.value = simTime
      bhMat.uniforms.uScrollNorm.value = scrollNorm
      bhMat.uniforms.uDim.value = smoothDim
      bhMat.uniforms.uCenterOffset.value.copy(smoothOffset)
      bhMat.uniforms.uScale.value = smoothScale

      starField.material.uniforms.uTime.value = simTime
      starField.material.uniforms.uScrollY.value = smoothScrollPx

      // Planet drifts subtly upward on scroll for rich 3D parallax depth
      planetGroup.position.set(
        isWide ? planetBaseX : planetBaseX * 0.65,
        planetBaseY + scrollNorm * 1.15,
        1.2
      )
      planetGroup.rotation.y = simTime * 0.035
      planetMat.uniforms.uTime.value = simTime
      planetMat.uniforms.uOpacity.value = smoothPlanetAlpha
      atmosMat.uniforms.uOpacity.value = smoothPlanetAlpha * 0.9

      renderer.clear()
      renderer.render(bgScene, bgCam)
      renderer.clearDepth()
      renderer.render(fgScene, fgCam)

      if (!reducedMotion) raf = requestAnimationFrame(renderFrame)
    }

    raf = requestAnimationFrame(renderFrame)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost)
      quadGeo.dispose()
      bhMat.dispose()
      diskRT.dispose()
      skyRT.dispose()
      planetRT.dispose()
      planetGeo.dispose()
      planetMat.dispose()
      atmosGeo.dispose()
      atmosMat.dispose()
      starField.geometry.dispose()
      starField.material.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  if (fallback) {
    return (
      <div className="spaceFallback" aria-hidden="true">
        <div className="spaceFallback__glow" />
        <div className="spaceFallback__planet" />
      </div>
    )
  }

  return (
    <div className={`spaceBackdrop spaceBackdrop--${mode}`} aria-hidden="true">
      <div ref={containerRef} className="spaceStage" />
      <div className="spaceScrim" />
    </div>
  )
}
