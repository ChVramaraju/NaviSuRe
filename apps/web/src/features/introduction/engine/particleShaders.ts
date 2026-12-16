export const PARTICLE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uConnect;
  uniform float uGuide;
  uniform float uAssemble;
  uniform float uRevealFade;
  uniform float uScatter;
  uniform float uPixelRatio;
  uniform float uPointScale;
  uniform float uTargetScale;
  uniform float uTargetOffsetX;
  uniform float uTargetOffsetY;
  uniform float uFadeIn;

  attribute vec3 aConnectPos;
  attribute vec3 aGuidePos;
  attribute vec3 aTargetPos;
  attribute vec3 aInitialColor;
  attribute vec3 aGuideColor;
  attribute vec3 aTargetColor;
  attribute float aSeed;
  attribute float aZone;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vAssemble;
  varying float vSparkle;
  varying float vDepthBoost;

  // 25% calmer divergence-free multi-octave 3D curl field preserving geometric sculpture crispness
  vec3 curlFlow(vec3 p, float t, float seed) {
    float ph = seed * 6.28318;
    vec3 q = p * 1.42 + vec3(t * 0.33, -t * 0.27, t * 0.21);
    float cx = sin(q.y * 1.85 + t * 1.0 + ph) - cos(q.z * 1.65 - t * 0.86);
    float cy = sin(q.z * 1.75 - t * 0.9 + ph * 0.5) - cos(q.x * 1.95 + t * 0.94);
    float cz = sin(q.x * 1.55 + t * 0.82) - cos(q.y * 1.85 - t * 0.98 + ph * 0.3);

    vec3 q2 = p * 3.1 + vec3(-t * 0.46, t * 0.40, ph * 0.35);
    float fx = sin(q2.y + q2.z) * 0.36;
    float fy = cos(q2.z - q2.x) * 0.36;
    float fz = sin(q2.x + q2.y) * 0.36;

    return vec3(cx + fx, cy + fy, cz + fz) * 0.45;
  }

  vec3 rotateYVec(vec3 p, float angle) {
    float s = sin(angle);
    float c = cos(angle);
    return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
  }

  void main() {
    float slowTime = uTime * 0.75; // Exact 25% reduced speed

    // Tight noise discipline keeps sculpted sphere, constellation web & 3D shield crisp without blobbing
    float macroDriftAmp = mix(0.095, 0.045, smoothstep(0.0, 1.0, uGuide)) * (1.0 - smoothstep(0.14, 0.88, uAssemble));

    // Cohesive stream wave staggering across zones
    float zoneDelay = aZone * 0.045 + fract(aSeed * 3.0) * 0.11;
    float localAssemble = clamp((uAssemble - zoneDelay) / (1.0 - 0.155), 0.0, 1.0);
    float assembleEase = localAssemble * localAssemble * (3.0 - 2.0 * localAssemble);

    vec3 scaledTarget = vec3(
      aTargetPos.x * uTargetScale + uTargetOffsetX,
      aTargetPos.y * uTargetScale + uTargetOffsetY,
      aTargetPos.z
    );

    vec3 pos = scaledTarget;
    float midFlight = sin(assembleEase * 3.14159265);
    if (assembleEase < 0.999) {
      float freePhase = 1.0 - smoothstep(0.05, 0.90, uAssemble);
      float swirlAngle = slowTime * 0.16 * freePhase;
      vec3 baseEmergence = rotateYVec(position, swirlAngle);
      vec3 baseConnect = rotateYVec(aConnectPos, swirlAngle * 0.82);
      vec3 baseGuide = rotateYVec(aGuidePos, sin(slowTime * 0.65) * 0.08 * freePhase);

      vec3 p12 = mix(baseEmergence, baseConnect, smoothstep(0.0, 1.0, uConnect));
      vec3 p23 = mix(p12, baseGuide, smoothstep(0.0, 1.0, uGuide));
      vec3 macroFlow = macroDriftAmp > 0.001 ? curlFlow(p23, slowTime, aSeed) * macroDriftAmp : vec3(0.0);

      // Cohesive angular spiral arms sorted by zone + angular arm (zero center smear during Scene 4)
      float laneTheta = atan(aTargetPos.y, aTargetPos.x);
      float armAngle = laneTheta + aZone * 1.0472;
      vec2 radialDir = vec2(cos(armAngle), sin(armAngle));
      vec2 tangentDir = vec2(-radialDir.y, radialDir.x);
      vec3 convergenceArc = vec3(
        tangentDir * (0.48 + 0.16 * aZone) + radialDir * (0.22 + 0.12 * cos(laneTheta * 2.0 + slowTime * 0.7)),
        0.48 * sin(laneTheta * 2.0 + aZone * 1.4) + 0.06 * (aSeed - 0.5)
      ) * midFlight;

      pos = mix(p23 + macroFlow, scaledTarget, assembleEase) + convergenceArc;
    }

    // Gentle living micro-breath kept active throughout particle hold (25% calmer speed)
    float holdAlive = smoothstep(0.75, 1.0, localAssemble) * (1.0 - uScatter);
    vec3 microBreath = vec3(
      sin(slowTime * 1.65 + aSeed * 18.84 + aTargetPos.y * 3.0) * 0.0020,
      cos(slowTime * 1.45 + aSeed * 15.70 + aTargetPos.x * 2.5) * 0.0020,
      sin(slowTime * 1.90 + aSeed * 12.56) * 0.010
    ) * holdAlive;
    pos += microBreath;

    // Scene 7 graceful outward release directly into landing view
    if (uScatter > 0.001) {
      vec3 outDir = normalize(vec3(pos.x, pos.y + 0.12, 0.45) + vec3(0.001));
      pos += outDir * (uScatter * uScatter * (1.35 + aSeed * 2.1));
      pos += curlFlow(pos, slowTime + 1.5, aSeed) * (uScatter * 0.45);
      pos.z -= uScatter * 1.8;
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Structural Scene 1-3 color choreography transitioning into calibrated Image 2 brand hues
    vec3 connectGoldMix = mix(aInitialColor, mix(aInitialColor, vec3(0.847, 0.725, 0.569), 0.35), smoothstep(0.0, 1.0, uConnect));
    vec3 stageColor = mix(connectGoldMix, aGuideColor, smoothstep(0.05, 0.85, uGuide));

    float targetLum = dot(aTargetColor, vec3(0.299, 0.587, 0.114));
    vec3 luminousTarget = aTargetColor;
    if (aZone > 1.5) {
      // Tagline + flanking rules: crisp Warm Ivory text strokes & vivid Champagne Gold flanking rules
      float isGold = step(0.10, aTargetColor.r - aTargetColor.b);
      luminousTarget = mix(vec3(0.98, 0.96, 0.935), vec3(0.95, 0.79, 0.48), isGold);
    } else if (aZone > 0.5) {
      // NaviSuRe wordmark: keep warm gold paper-plane glowing while lifting dark navy letters cleanly into cobalt-sapphire
      float isPlaneGold = step(0.15, aTargetColor.r - aTargetColor.b);
      vec3 liftedLetter = max(aTargetColor * 2.4 + vec3(0.18, 0.38, 0.70), vec3(0.30, 0.56, 0.96));
      luminousTarget = mix(liftedLetter, vec3(0.98, 0.76, 0.34), isPlaneGold);
    } else {
      // NSR emblem: preserve bright gold road/check-shield/sun-rays & cobalt-violet gradients while lifting deep family/hand/bars
      luminousTarget = mix(
        aTargetColor * 1.18,
        max(aTargetColor * 2.15 + vec3(0.18, 0.34, 0.62), vec3(0.30, 0.54, 0.90)),
        smoothstep(0.38, 0.08, targetLum)
      );
    }

    // Snap-lock energy shimmer + dynamic mid-flight blaze (25% calmed cadence)
    float lockPulse = exp(-pow((localAssemble - 0.92) * 14.0, 2.0)) * (1.0 - uRevealFade) * (1.0 - uScatter);
    float holdShimmer = 1.0 + holdAlive * 0.12 * sin(slowTime * 2.4 + aSeed * 25.13);
    float kineticGlow = 1.0 + midFlight * 0.22 + lockPulse * 0.20;
    vColor = mix(stageColor, clamp(luminousTarget * holdShimmer, 0.0, 1.0), smoothstep(0.02, 0.52, localAssemble)) * kineticGlow;
    vColor = clamp(vColor, 0.0, 1.0);

    // Depth luminosity gradient: foreground feels closer and richer without flattening 3D z-layers
    float depthNorm = smoothstep(-6.2, -3.6, mvPosition.z);
    vDepthBoost = mix(0.96, 1.24, depthNorm);

    // Selective intense starlight scintillation (26% of particles, 25% calmer rate) + lock snap pulse
    float spark = 0.0;
    if (fract(aSeed * 17.31) > 0.74) {
      float wave = 0.5 + 0.5 * sin(slowTime * 1.8 + aSeed * 62.8318);
      float w2 = wave * wave;
      float zoneRestraint = aZone > 1.5 ? 0.34 : (aZone > 0.5 ? 0.78 : 1.0);
      spark = (w2 * w2) * zoneRestraint;
    }
    vSparkle = spark + lockPulse * 0.42;

    // Crisper jewel-sized points so 2.3x particle density solidifies silhouettes cleanly
    float zoneSize = aZone > 1.5 ? 0.46 : (aZone > 0.5 ? 0.68 : 0.86);
    float baseSize = mix(17.5, 17.8 * zoneSize, assembleEase);
    float flightBurst = 1.0 + midFlight * 0.28 + lockPulse * 0.16;
    float sparkleSizeBoost = 1.0 + spark * mix(0.18, 0.08, assembleEase);
    gl_PointSize = clamp((baseSize * flightBurst * sparkleSizeBoost * uPointScale * uPixelRatio) / max(0.75, -mvPosition.z), 1.45, 22.0);

    float depthFade = smoothstep(-9.0, 0.5, mvPosition.z);
    float emergenceFade = mix(0.76, 1.0, assembleEase);
    float revealDissolve = 1.0 - smoothstep(0.0, 0.92, uRevealFade);
    vAlpha = uFadeIn * depthFade * emergenceFade * (1.0 - uScatter * 0.96) * revealDissolve;
    vAssemble = assembleEase;
  }
`;

export const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vAssemble;
  varying float vSparkle;
  varying float vDepthBoost;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    // Dreamy glowing orbs in free flight; razor-sharp jewel pin-cores when locked into logo typography
    float innerRadius = mix(0.05, 0.24, vAssemble);
    float core = smoothstep(0.5, innerRadius, dist);

    // Cheap quadratic pin-core dome inside radius 0.26 (avoids extra smoothstep calls)
    float hot = max(0.0, 1.0 - dist * 3.85);
    float hotCore = hot * hot;

    // Hue-preserving luminous core boost + energetic sparkle glint + soft outer halo
    vec3 liftedHue = vColor * (1.14 * vDepthBoost + hotCore * (0.28 + vSparkle * 0.44));
    vec3 sparkleHighlight = vec3(0.99, 0.94, 0.82) * (hotCore * vSparkle * 0.24);
    vec3 finalColor = clamp(liftedHue + sparkleHighlight, 0.0, 1.0);

    float haloLift = 1.0 + (0.12 + 0.24 * vSparkle) * (1.0 - 0.42 * vAssemble);
    float alpha = clamp(core * haloLift * vAlpha, 0.0, 1.0);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

export const CONSTELLATION_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying float vPulse;

  vec3 rotateYVec(vec3 p, float angle) {
    float s = sin(angle);
    float c = cos(angle);
    return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
  }

  void main() {
    float slowTime = uTime * 0.75;
    vec3 p = rotateYVec(position, slowTime * 0.131);
    vPulse = 0.58 + 0.42 * sin(slowTime * 2.85 + position.x * 3.4 - position.y * 2.6);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

export const CONSTELLATION_FRAGMENT_SHADER = /* glsl */ `
  uniform float uLineOpacity;
  uniform vec3 uColor;
  varying float vPulse;

  void main() {
    float alpha = uLineOpacity * vPulse;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;
