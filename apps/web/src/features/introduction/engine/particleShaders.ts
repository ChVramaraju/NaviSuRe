export const PARTICLE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uConnect;
  uniform float uGuide;
  uniform float uAssemble;
  uniform float uScatter;
  uniform float uPixelRatio;
  uniform float uPointScale;
  uniform float uTargetScale;
  uniform float uFadeIn;

  attribute vec3 aConnectPos;
  attribute vec3 aGuidePos;
  attribute vec3 aTargetPos;
  attribute vec3 aInitialColor;
  attribute vec3 aTargetColor;
  attribute float aSeed;
  attribute float aZone;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vAssemble;
  varying float vSparkle;
  varying float vDepthBoost;

  // Divergence-free multi-octave 3D trigonometric curl field for continuous organic motion
  vec3 curlFlow(vec3 p, float t, float seed) {
    float ph = seed * 6.28318;
    vec3 q = p * 1.15 + vec3(t * 0.24, -t * 0.19, t * 0.16);
    float cx = sin(q.y * 1.7 + t * 0.9 + ph) - cos(q.z * 1.5 - t * 0.75);
    float cy = sin(q.z * 1.6 - t * 0.8 + ph * 0.5) - cos(q.x * 1.8 + t * 0.85);
    float cz = sin(q.x * 1.4 + t * 0.7) - cos(q.y * 1.7 - t * 0.95 + ph * 0.3);

    vec3 q2 = p * 2.4 + vec3(-t * 0.31, t * 0.27, ph * 0.2);
    float fx = sin(q2.y + q2.z) * 0.35;
    float fy = cos(q2.z - q2.x) * 0.35;
    float fz = sin(q2.x + q2.y) * 0.35;

    return vec3(cx + fx, cy + fy, cz + fz) * 0.55;
  }

  vec3 rotateYVec(vec3 p, float angle) {
    float s = sin(angle);
    float c = cos(angle);
    return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
  }

  void main() {
    // Organic curl displacement scales smoothly from lush 3D flow down to zero while locked, keeping subtle micro-breath
    float macroDriftAmp = mix(0.24, 0.17, smoothstep(0.0, 1.0, uGuide)) * (1.0 - smoothstep(0.15, 0.94, uAssemble));

    // Slight stream staggering across zones & seeds, finishing cleanly by uAssemble = 1.0
    float zoneDelay = aZone * 0.045 + aSeed * 0.085;
    float localAssemble = clamp((uAssemble - zoneDelay) / (1.0 - 0.13), 0.0, 1.0);
    float assembleEase = localAssemble * localAssemble * (3.0 - 2.0 * localAssemble);

    vec3 scaledTarget = vec3(
      aTargetPos.x * uTargetScale,
      aTargetPos.y * uTargetScale,
      aTargetPos.z
    );

    vec3 pos = scaledTarget;
    if (assembleEase < 0.999) {
      float freePhase = 1.0 - smoothstep(0.05, 0.88, uAssemble);
      float swirlAngle = uTime * 0.11 * freePhase;
      vec3 baseEmergence = rotateYVec(position, swirlAngle);
      vec3 baseConnect = rotateYVec(aConnectPos, swirlAngle * 0.72);
      vec3 baseGuide = rotateYVec(aGuidePos, sin(uTime * 0.45) * 0.08 * freePhase);

      vec3 p12 = mix(baseEmergence, baseConnect, smoothstep(0.0, 1.0, uConnect));
      vec3 p23 = mix(p12, baseGuide, smoothstep(0.0, 1.0, uGuide));
      vec3 macroFlow = macroDriftAmp > 0.001 ? curlFlow(p23, uTime, aSeed) * macroDriftAmp : vec3(0.0);

      // Sweeping helical tangential impulse mid-convergence so particles arc gracefully into place
      float midFlight = sin(assembleEase * 3.14159265);
      vec2 tangentXY = vec2(-p23.y, p23.x);
      vec3 convergenceArc = vec3(tangentXY * (0.28 + aSeed * 0.18), 0.32 * (aSeed - 0.5)) * midFlight;

      pos = mix(p23 + macroFlow, scaledTarget, assembleEase) + convergenceArc;
    }

    // Subtle living micro-breath kept active throughout the 5s+ Scene 6 particle hold (never zero!)
    float holdAlive = smoothstep(0.75, 1.0, localAssemble) * (1.0 - uScatter);
    vec3 microBreath = vec3(
      sin(uTime * 1.65 + aSeed * 18.84 + aTargetPos.y * 3.0) * 0.0022,
      cos(uTime * 1.45 + aSeed * 15.70 + aTargetPos.x * 2.5) * 0.0022,
      sin(uTime * 1.90 + aSeed * 12.56) * 0.012
    ) * holdAlive;
    pos += microBreath;

    // Scene 7 graceful outward release directly into landing view
    if (uScatter > 0.001) {
      vec3 outDir = normalize(vec3(pos.x, pos.y + 0.12, 0.45) + vec3(0.001));
      pos += outDir * (uScatter * uScatter * (1.35 + aSeed * 2.1));
      pos += curlFlow(pos, uTime + 1.5, aSeed) * (uScatter * 0.55);
      pos.z -= uScatter * 1.8;
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Calibrated luminous color mapping preserving exact Image 2 gradients on dark #171213 stage
    vec3 goldGuidance = vec3(0.847, 0.725, 0.569);
    vec3 stageColor = mix(aInitialColor, goldGuidance, uGuide * 0.52 * (1.0 - assembleEase));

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

    // Subtle living starlight pulse during the 5s hold without hurting gradient fidelity
    float holdShimmer = 1.0 + holdAlive * 0.09 * sin(uTime * 2.4 + aSeed * 25.13);
    vColor = mix(stageColor, clamp(luminousTarget * holdShimmer, 0.0, 1.0), smoothstep(0.18, 0.84, localAssemble));

    // Depth luminosity gradient: foreground feels closer and richer without flattening 3D z-layers
    float depthNorm = smoothstep(-6.2, -3.6, mvPosition.z);
    vDepthBoost = mix(0.95, 1.15, depthNorm);

    // Selective gentle sparkle evaluated ONLY for ~12% of particles (zero pow/trig cost on the remaining 88%)
    float spark = 0.0;
    if (fract(aSeed * 17.31) > 0.88) {
      float wave = 0.5 + 0.5 * sin(uTime * 1.45 + aSeed * 62.8318);
      float w2 = wave * wave;
      float zoneRestraint = aZone > 1.5 ? 0.30 : (aZone > 0.5 ? 0.72 : 1.0);
      spark = (w2 * w2) * zoneRestraint;
    }
    vSparkle = spark;

    // Calibrated point sizes preserved at baseline footprint + subtle breathing on active sparkles
    float zoneSize = aZone > 1.5 ? 0.58 : (aZone > 0.5 ? 0.82 : 0.98);
    float baseSize = mix(19.5, 22.8 * zoneSize, assembleEase);
    float sparkleSizeBoost = 1.0 + spark * mix(0.12, 0.05, assembleEase);
    gl_PointSize = clamp((baseSize * sparkleSizeBoost * uPointScale * uPixelRatio) / max(0.8, -mvPosition.z), 1.85, 23.0);

    float depthFade = smoothstep(-9.0, 0.5, mvPosition.z);
    float emergenceFade = mix(0.76, 1.0, assembleEase);
    vAlpha = uFadeIn * depthFade * emergenceFade * (1.0 - uScatter * 0.96);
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

    // Dreamy glowing orbs in free flight; sharper bright luminous pin-cores when locked into logo typography
    float innerRadius = mix(0.06, 0.25, vAssemble);
    float core = smoothstep(0.5, innerRadius, dist);

    // Cheap quadratic pin-core dome inside radius 0.26 (avoids extra smoothstep calls)
    float hot = max(0.0, 1.0 - dist * 3.85);
    float hotCore = hot * hot;

    // Hue-preserving luminous core boost + soft selective sparkle glint + subtle outer glow lift
    vec3 liftedHue = vColor * (1.10 * vDepthBoost + hotCore * (0.22 + vSparkle * 0.32));
    vec3 sparkleHighlight = vec3(0.99, 0.94, 0.82) * (hotCore * vSparkle * 0.18);
    vec3 finalColor = clamp(liftedHue + sparkleHighlight, 0.0, 1.0);

    float haloLift = 1.0 + (0.08 + 0.18 * vSparkle) * (1.0 - 0.45 * vAssemble);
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
    vec3 p = rotateYVec(position, uTime * 0.079);
    vPulse = 0.78 + 0.22 * sin(uTime * 1.9 + position.x * 2.5 + position.y * 2.1);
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
