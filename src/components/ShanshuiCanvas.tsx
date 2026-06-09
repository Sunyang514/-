import React, { useRef, useEffect, useState } from "react";
import { AtmosphereConfig, TimeOfDay, InkStroke } from "../types";
import { shanshuiSynth } from "../utils/audio";

interface ShanshuiCanvasProps {
  config: AtmosphereConfig;
  inkStrokes: InkStroke[];
  onAddStroke: (stroke: InkStroke) => void;
  paintMode: boolean;
  brushColor: string;
  brushSize: number;
}

// Particle for the cloud flow effect
interface MistParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radiusX: number;
  radiusY: number;
  alpha: number;
  targetAlpha: number;
  offsetY: number; // For sine wave path
  speedScale: number;
}

// Active ripple wave
interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  speed: number;
}

export const ShanshuiCanvas: React.FC<ShanshuiCanvasProps> = ({
  config,
  inkStrokes,
  onAddStroke,
  paintMode,
  brushColor,
  brushSize,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // States to keep track of dynamic elements
  const [dimensions, setDimensions] = useState({ width: 800, height: 500 });
  
  // Animation refs to bypass React re-render lag
  const stateRef = useRef({
    time: 0,
    mists: [] as MistParticle[],
    ripples: [] as Ripple[],
    horseNeckAngle: 0, // 0 = alert, 1 = drinking
    isHorseDrinking: false,
    horseTimer: 0,
    horseXOffset: 0,
    horseDirection: -1,
    activeDrawing: null as InkStroke | null,
    windPhase: 0,
    // Cached values to avoid redundant instantiation in render loop (Issue 2)
    cachedSkyGradient: null as CanvasGradient | null,
    cachedTimeOfDay: null as TimeOfDay | null,
    cachedHeight: 0,
    // Cached mountain coordinate values to avoid triple Math.sin overhead (Issue 1)
    mountainCache: {} as Record<string, number[]>,
  });

  // Keep configuration in a ref so the animation loop always reads latest values
  const configRef = useRef(config);
  useEffect(() => {
    configRef.current = config;
  }, [config]);

  // Track size of parent container
  useEffect(() => {
    if (!containerRef.current) return;

    const resizeObserver = new ResizeObserver((entries) => {
      for (let entry of entries) {
        const { width, height } = entry.contentRect;
        // Make sure size is reasonable
        setDimensions({
          width: Math.max(640, Math.floor(width)),
          height: Math.max(400, Math.floor(height)),
        });
      }
    });

    resizeObserver.observe(containerRef.current);
    return () => resizeObserver.disconnect();
  }, []);

  // Set up background sound speed variations on wind speed change
  useEffect(() => {
    if (config.soundscapesEnabled) {
      shanshuiSynth.setWindSpeed(config.windSpeed);
    }
  }, [config.windSpeed, config.soundscapesEnabled]);

  // Handle user triggering horse drink animation from parent
  useEffect(() => {
    if (config.horseState === "drinking" && !stateRef.current.isHorseDrinking) {
      triggerHorseDrinking();
    }
  }, [config.horseState]);

  // Trigger horse drinking sequence
  const triggerHorseDrinking = () => {
    const s = stateRef.current;
    if (s.isHorseDrinking) return;
    s.isHorseDrinking = true;
    s.horseTimer = 0;
    
    // Play subtle guzheng pluck for focus
    if (configRef.current.soundscapesEnabled) {
      shanshuiSynth.playPluck(196.00); // Sol tone
    }
  };

  // Generate Cloud Mist Particles
  const initMists = (width: number, height: number) => {
    const particles: MistParticle[] = [];
    const count = 30;
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * width,
        y: height * 0.2 + Math.random() * height * 0.25,
        vx: (0.1 + Math.random() * 0.3),
        vy: (Math.random() * 0.04 - 0.02),
        radiusX: 70 + Math.random() * 110,
        radiusY: 25 + Math.random() * 35,
        alpha: Math.random() * 0.35,
        targetAlpha: 0.12 + Math.random() * 0.25,
        offsetY: Math.random() * 100,
        speedScale: 0.6 + Math.random() * 0.8,
      });
    }
    stateRef.current.mists = particles;
  };

  // Initialize once size is determined
  useEffect(() => {
    stateRef.current.mountainCache = {};
    stateRef.current.cachedSkyGradient = null;
    initMists(dimensions.width, dimensions.height);
  }, [dimensions.width, dimensions.height]);

  const handleCanvasInteraction = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
    isStart: boolean,
    isEnd: boolean,
    isMove: boolean
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Get event coordinates relative to canvas bounding box
    const rect = canvas.getBoundingClientRect();
    const getCoords = () => {
      if ("touches" in e) {
        if (e.touches.length === 0) return null;
        return {
          x: e.touches[0].clientX - rect.left,
          y: e.touches[0].clientY - rect.top,
        };
      } else {
        return {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        };
      }
    };

    const coords = getCoords();
    if (!coords) return;

    const s = stateRef.current;
    const currentConfig = configRef.current;

    // A. BRUSH MODE: Painting custom calligraphy ink
    if (paintMode) {
      if (isStart) {
        s.activeDrawing = {
          id: Math.random().toString(),
          points: [{ x: coords.x, y: coords.y, pressure: 1.0 }],
          color: brushColor,
          width: brushSize,
          alpha: 1.0,
        };
        if (currentConfig.soundscapesEnabled) {
          shanshuiSynth.playPluck(); // Harmonize paint with music plucks
        }
      } else if (isMove && s.activeDrawing) {
        const lastPt = s.activeDrawing.points[s.activeDrawing.points.length - 1];
        // Only insert if cursor moved significantly to avoid dense coordinate traps
        const dist = Math.hypot(coords.x - lastPt.x, coords.y - lastPt.y);
        if (dist > 3) {
          s.activeDrawing.points.push({ x: coords.x, y: coords.y, pressure: 0.8 + Math.random() * 0.3 });
        }
      } else if (isEnd && s.activeDrawing) {
        onAddStroke(s.activeDrawing);
        s.activeDrawing = null;
      }
      return;
    }

    // B. WORLD NATURE INTERACTION MODE (Zen / Touch ripples & sounds)
    if (isStart) {
      // 1. Check if user clicked the horse bounding area (trigger drink animation)
      const horseX = dimensions.width * 0.82;
      const horseY = dimensions.height * 0.77;
      const dToHorse = Math.hypot(coords.x - horseX, coords.y - horseY);
      
      if (dToHorse < 65) {
        triggerHorseDrinking();
        return;
      }

      // 2. Trigger ripples on lake click
      const horizon = dimensions.height * 0.62;
      if (coords.y >= horizon - 20) {
        s.ripples.push({
          x: coords.x,
          y: coords.y,
          radius: 1,
          maxRadius: 80 + Math.random() * 120,
          alpha: 0.7,
          speed: 1.5 + Math.random() * 1.5,
        });
        
        // Play traditional splash synthesizer sound!
        if (currentConfig.soundscapesEnabled) {
          shanshuiSynth.playWaterSplash();
          shanshuiSynth.playPluck(); // Ambient musical harmony
        }
      }
    }
  };

  // MAIN DRAWING LOOP (60fps requestAnimationFrame)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    let animId: number;

    const render = () => {
      const { width, height } = dimensions;
      const currentConfig = configRef.current;
      const s = stateRef.current;

      // Update timer parameters
      s.time += 0.015;
      s.windPhase += 0.01 + currentConfig.windSpeed * 0.04;

      // Pre-calculate expensive trigonometric values used multiple times across loops
      const cosWindAngle = Math.cos(currentConfig.windAngle);
      const sinWindAngle = Math.sin(currentConfig.windAngle);

      // --- 1. SET COLOR PALETTE BY TIME OF DAY (時辰雅色) ---
      let skyGradient = s.cachedSkyGradient;
      if (!skyGradient || s.cachedTimeOfDay !== currentConfig.timeOfDay || s.cachedHeight !== height) {
        skyGradient = ctx.createLinearGradient(0, 0, 0, height);
        switch (currentConfig.timeOfDay) {
          case TimeOfDay.DAWN: // 晨曦: 烟粉/晨雾灰
            skyGradient.addColorStop(0, "#cbd5e1");
            skyGradient.addColorStop(0.5, "#e2e8f0");
            skyGradient.addColorStop(1, "#f1f5f9");
            break;
          case TimeOfDay.NOON: // 午间: 宣纸微黄/浓重墨色
            skyGradient.addColorStop(0, "#f3f0e8");
            skyGradient.addColorStop(0.7, "#fcfaf2");
            skyGradient.addColorStop(1, "#f7f5eb");
            break;
          case TimeOfDay.GOLDEN: // 暮色: 琥珀金/落木紫
            skyGradient.addColorStop(0, "#e8d3ba");
            skyGradient.addColorStop(0.4, "#f3e1cb");
            skyGradient.addColorStop(1, "#f5ebe0");
            break;
          case TimeOfDay.NIGHT: // 烟夜: 深黛/乌墨
            skyGradient.addColorStop(0, "#0b131f");
            skyGradient.addColorStop(0.5, "#0f172a");
            skyGradient.addColorStop(1, "#1e293b");
            break;
        }
        s.cachedSkyGradient = skyGradient;
        s.cachedTimeOfDay = currentConfig.timeOfDay;
        s.cachedHeight = height;
      }

      let mountainColor1 = "rgba(43, 62, 70, 0.9)"; // Distant wash
      let mountainColor2 = "rgba(28, 41, 48, 0.9)"; // Mid wash
      let mountainColor3 = "rgba(18, 28, 32, 1.0)";  // Near land
      let landColor = "rgba(10, 16, 20, 1.0)";
      let mistColor = "rgba(240, 243, 245, 0.65)";
      let waterColor = "rgba(225, 230, 235, 1.0)";
      let strokeColor = "rgba(15, 20, 25, 0.35)";
      let sunMoonColor = "rgba(255, 255, 255, 0.8)";
      let isNight = false;

      switch (currentConfig.timeOfDay) {
        case TimeOfDay.DAWN: // 晨曦: 烟粉/晨雾灰
          mountainColor1 = "rgba(67, 85, 96, 0.75)";
          mountainColor2 = "rgba(45, 62, 71, 0.85)";
          mountainColor3 = "rgba(30, 44, 51, 1.0)";
          landColor = "rgba(21, 31, 36, 1.0)";
          mistColor = "rgba(248, 241, 244, 0.7)";
          waterColor = "#e8ecef";
          sunMoonColor = "rgba(253, 186, 116, 0.4)"; // Soft peach sun
          break;
        case TimeOfDay.NOON: // 午间: 宣纸微黄/浓重墨色
          mountainColor1 = "rgba(120, 128, 115, 0.62)";
          mountainColor2 = "rgba(80, 88, 82, 0.85)";
          mountainColor3 = "rgba(35, 40, 36, 1.0)";
          landColor = "rgba(20, 24, 21, 1.0)";
          mistColor = "rgba(245, 242, 235, 0.85)";
          waterColor = "#f5f2e9";
          sunMoonColor = "rgba(242, 237, 222, 0.7)";
          break;
        case TimeOfDay.GOLDEN: // 暮色: 琥珀金/落木紫
          mountainColor1 = "rgba(102, 76, 85, 0.7)";
          mountainColor2 = "rgba(74, 52, 60, 0.85)";
          mountainColor3 = "rgba(41, 28, 33, 1.0)";
          landColor = "rgba(25, 16, 20, 1.0)";
          mistColor = "rgba(253, 244, 230, 0.65)";
          waterColor = "#efdfcc";
          sunMoonColor = "rgba(251, 146, 60, 0.52)"; // Large slow sunset
          break;
        case TimeOfDay.NIGHT: // 烟夜: 深黛/乌墨
          isNight = true;
          mountainColor1 = "rgba(30, 41, 59, 0.6)";
          mountainColor2 = "rgba(15, 23, 42, 0.82)";
          mountainColor3 = "rgba(8, 10, 18, 1.0)";
          landColor = "rgba(2, 4, 8, 1.0)";
          mistColor = "rgba(200, 210, 225, 0.12)";
          waterColor = "#111827";
          strokeColor = "rgba(255, 255, 255, 0.1)";
          sunMoonColor = "rgba(254, 240, 138, 0.95)"; // Bright ink moon
          break;
      }

      // Fill canvas background
      ctx.fillStyle = skyGradient;
      ctx.fillRect(0, 0, width, height);

      // --- 2. DRAW CELESTIAL SOURCE (Suns / Moons / Inscriptions) ---
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      if (isNight) {
        // Exquisite Chinese scroll crescent moon with halo
        ctx.shadowColor = "rgba(254, 240, 138, 0.4)";
        ctx.shadowBlur = 40;
        ctx.fillStyle = sunMoonColor;
        ctx.arc(width * 0.72, height * 0.15, 20, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // High-altitude traditional peach/pastel blurred sun or clouds
        ctx.shadowColor = sunMoonColor;
        ctx.shadowBlur = 45;
        ctx.fillStyle = sunMoonColor;
        ctx.arc(width * 0.22, height * 0.18, 25, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // --- 3. DYNAMIC SHAPE WATERFALL MOUNTAINS (青山重嶂) ---
      const getCachedMountain = (key: string, seedY: number, amplitude: number, freq: number) => {
        if (!s.mountainCache[key]) {
          const points: number[] = [];
          for (let x = 0; x <= width + 10; x += 5) {
            const sinVal = Math.sin(x * freq + seedY) * amplitude;
            const noiseVal = Math.sin(x * 0.05 + seedY * 0.5) * (amplitude * 0.22);
            const extraVal = Math.sin(x * 0.002 + seedY) * (amplitude * 0.4);
            points.push(seedY + sinVal + noiseVal + extraVal);
          }
          s.mountainCache[key] = points;
        }
        return s.mountainCache[key];
      };

      const drawMountainRange = (
        key: string,
        seedY: number, 
        amplitude: number, 
        freq: number, 
        fillColor: string, 
        isReflected = false,
        reflectionDisplacement = 0
      ) => {
        ctx.save();
        if (isReflected) {
          ctx.globalAlpha = isNight ? 0.2 : 0.35;
          ctx.translate(0, height * 1.24 + reflectionDisplacement);
          ctx.scale(1, -1);
        }
        
        ctx.fillStyle = fillColor;
        ctx.beginPath();
        ctx.moveTo(0, height);
        
        const pts = getCachedMountain(key, seedY, amplitude, freq);
        for (let idx = 0; idx < pts.length; idx++) {
          const x = idx * 5;
          if (x > width) break;
          ctx.lineTo(x, pts[idx]);
        }
        
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      const horizonY = height * 0.62;

      // Far Mountains
      drawMountainRange("far", horizonY - 140, 32, 0.005, mountainColor1);
      
      // --- 4. CLOUD STREAMER SYSTEM: ELEMENT 1 (云雾浩渺) ---
      const drawClouds = (drawEven: boolean) => {
        ctx.save();
        ctx.fillStyle = mistColor;
        ctx.shadowColor = mistColor;
        ctx.shadowBlur = 25;

        // Influence cloud velocity using wind variables
        const currentWindForce = currentConfig.windSpeed * cosWindAngle;
        
        s.mists.forEach((mist, idx) => {
          if ((idx % 2 === 0) !== drawEven) return;

          // Float horizontally
          const effectiveVx = mist.vx * (1.0 + currentConfig.mistSpeed * 3.0) + (currentWindForce * 1.8);
          mist.x += effectiveVx;
          
          // Hover drift vertically
          mist.y += Math.sin(s.time * 0.2 + mist.offsetY) * 0.05 + mist.vy;

          // Wrap boundaries elegantly
          if (mist.x - mist.radiusX > width) {
            mist.x = -mist.radiusX;
            mist.y = height * 0.15 + Math.random() * height * 0.35;
          } else if (mist.x + mist.radiusX < 0) {
            mist.x = width + mist.radiusX;
          }

          // Ease alpha
          mist.alpha += (mist.targetAlpha - mist.alpha) * 0.02;

          // Draw fluffy watercolor shape using radial gradient ellipse
          ctx.globalAlpha = mist.alpha * currentConfig.mistDensity;
          ctx.beginPath();
          ctx.ellipse(mist.x, mist.y, mist.radiusX, mist.radiusY, 0, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      };

      // Draw distant clouds behind intermediate ridge (no allocation)
      drawClouds(true);

      // Midrange Mountains
      drawMountainRange("mid", horizonY - 80, 24, 0.009, mountainColor2);

      // Draw fore-ground clouds for high altitude layering depth (no allocation)
      drawClouds(false);

      // Near Hills (Islet formations)
      drawMountainRange("near", horizonY - 20, 10, 0.015, mountainColor3);

      // Distant Shoreline spits and brushwork
      ctx.fillStyle = landColor;
      ctx.beginPath();
      ctx.ellipse(width * 0.25, horizonY, width * 0.2, 10, 0, 0, Math.PI * 2);
      ctx.ellipse(width * 0.78, horizonY + 8, width * 0.3, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // --- 5. WATER REFLECTIONS AND LAKE (镜水明澜) ---
      // Distort reflections underneath using current ripples
      const getReflectionDistortionAt = (x: number, yInLake: number) => {
        let distortion = 0;
        const targetY = yInLake + horizonY;
        
        // Sum up interference coordinates from active ripples (optimized with box filter + raw math)
        s.ripples.forEach((rp) => {
          const dx = x - rp.x;
          if (Math.abs(dx) > rp.radius + 30) return; // Fast early escape
          const dy = targetY - rp.y;
          if (Math.abs(dy) > rp.radius + 30) return; // Fast early escape
          
          const dist = Math.sqrt(dx * dx + dy * dy);
          const rDiff = dist - rp.radius;
          
          // If ripple boundary intersects coordinate, deform path using decaying cosine wave
          if (Math.abs(rDiff) < 30) {
            const waveFactor = (30 - Math.abs(rDiff)) / 30;
            distortion += Math.sin(rDiff * 0.6) * waveFactor * rp.alpha * 7;
          }
        });

        // Ambient wind current ripples
        distortion += Math.cos(x * 0.08 + s.time * 2.8) * (0.5 + currentConfig.windSpeed * 1.5);
        return distortion * (1.0 - (yInLake / height)); // Reduce distortion at profound depths
      };

      // Fill basic lake surface color matching sky gradient
      ctx.fillStyle = waterColor;
      ctx.fillRect(0, horizonY, width, height - horizonY);

      // Draw mirrored mountain reflections onto lake surface dynamically!
      ctx.save();
      ctx.globalAlpha = isNight ? 0.15 : 0.28;
      
      // We will perform pixel-wise reflection distortion on a small scale OR
      // draw distorted reflection contours. Let's paint beautiful wavy reflection overlays.
      ctx.fillStyle = mountainColor2;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      
      // Reuse pre-generated Midrange mountain points!
      const midPts = getCachedMountain("mid", horizonY - 80, 24, 0.009);
      for (let x = 0; x <= width; x += 10) {
        const distort = getReflectionDistortionAt(x, 25);
        // Find cached point index (x / 5)
        const cacheIdx = Math.floor(x / 5);
        const mountainY = midPts[Math.min(cacheIdx, midPts.length - 1)];
        // Calculate mountain profile mirroring (offset from seedY)
        const sinVal = mountainY - (horizonY - 80);
        let pReflectedY = horizonY + (sinVal * 0.35) + distort;
        ctx.lineTo(x, pReflectedY);
      }
      ctx.lineTo(width, horizonY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Mirror landscape/willows reflected base
      ctx.save();
      ctx.globalAlpha = isNight ? 0.25 : 0.38;
      ctx.fillStyle = mountainColor3;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      
      // Reuse pre-generated Near mountain points!
      const nearPts = getCachedMountain("near", horizonY - 20, 10, 0.015);
      for (let x = 0; x <= width; x += 8) {
        const distort = getReflectionDistortionAt(x, 15);
        // Find cached point index
        const cacheIdx = Math.floor(x / 5);
        const mountainY = nearPts[Math.min(cacheIdx, nearPts.length - 1)];
        // Calculate mountain profile mirroring (offset from seedY)
        const sinVal = mountainY - (horizonY - 20);
        let pReflectedY = horizonY + (sinVal * 0.5) + distort;
        ctx.lineTo(x, pReflectedY);
      }
      ctx.lineTo(width, horizonY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // --- 5.5 CELESTIAL SOURCE WATER REFLECTION (日月印水) ---
      ctx.save();
      const refX = isNight ? width * 0.72 : width * 0.22;
      const refY = isNight ? height * 0.15 : height * 0.18;
      
      // Calculate mirrored Y coordinate with perspective compression
      const reflectedY = horizonY + (horizonY - refY) * 0.65;
      const baseRadius = isNight ? 20 : 25;
      
      // Define a drawing style that mimics ink bleeding/distorting in water
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // 1. Draw vertical shimmering light column trail (水面微光余晖)
      for (let y = horizonY + 1; y < height; y += 3.5) {
        const depthInLake = y - horizonY;
        const distort = getReflectionDistortionAt(refX, depthInLake);
        
        // The column spreads out and fades as it goes down, peak brightness around reflectedY
        const distToBody = Math.abs(y - reflectedY);
        const intensityFactor = Math.max(0, 1.0 - distToBody / (baseRadius * 3.5));
        const trailWidth = (isNight ? 12 : 18) * (0.2 + intensityFactor * 0.8) * (1.0 - (y - horizonY) / (height - horizonY) * 0.4);
        
        if (trailWidth > 0.5) {
          // Add rhythmic shimmer based on wind speed and time
          const wavePhase = s.time * (6.0 + currentConfig.windSpeed * 4.0) + y * 0.12;
          const shimmer = 0.5 + Math.sin(wavePhase) * 0.35;
          ctx.globalAlpha = (isNight ? 0.38 : 0.24) * shimmer * (1.0 - (y - horizonY) / (height - horizonY) * 0.3);
          ctx.strokeStyle = sunMoonColor;
          ctx.lineWidth = 1.6;
          
          ctx.beginPath();
          ctx.moveTo(refX + distort * 1.6 - trailWidth, y);
          ctx.lineTo(refX + distort * 1.6 + trailWidth, y);
          ctx.stroke();
        }
      }

      // 2. Draw main reflected disk of Sun/Moon (水镜映轮)
      const rx = baseRadius * 1.35;
      const ry = baseRadius * 0.38; // 3.5:1 perspective compression ratio
      
      for (let dy = -ry; dy <= ry; dy += 1.5) {
        const y = reflectedY + dy;
        if (y < horizonY || y > height) continue;
        
        const depthInLake = y - horizonY;
        const normY = dy / ry;
        const halfW = rx * Math.sqrt(Math.max(0, 1.0 - normY * normY));
        
        const distort = getReflectionDistortionAt(refX, depthInLake);
        const wavePhase = s.time * (8.0 + currentConfig.windSpeed * 5.0) + y * 0.2;
        const shimmer = 0.65 + Math.sin(wavePhase) * 0.25;
        
        ctx.globalAlpha = (isNight ? 0.68 : 0.42) * shimmer * (1.0 - Math.abs(normY) * 0.28);
        ctx.strokeStyle = sunMoonColor;
        ctx.lineWidth = 2.0;
        
        ctx.beginPath();
        ctx.moveTo(refX + distort * 1.8 - halfW, y);
        ctx.lineTo(refX + distort * 1.8 + halfW, y);
        ctx.stroke();
      }
      ctx.restore();

      // --- 6. SWAYING WILLOWS & REEDS ELEMENTS: ELEMENT 3 (杨柳依依) ---
      // Dynamic joint-angle wind math
      // Trunk drawing with heavy calligraphy charcoal-like brushes
      const drawTrunk = (bx: number, by: number, scale: number) => {
        ctx.save();
        ctx.strokeStyle = landColor;
        ctx.lineWidth = 14 * scale;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(bx, by);
        
        // Sway the trunk slightly based on wind
        const trunkSway = Math.cos(s.windPhase * 0.5) * (3 * scale) * currentConfig.windSpeed;
        
        // Quad curve for trunk curve
        ctx.quadraticCurveTo(
          bx - 10 * scale + trunkSway * 0.5, 
          by - 60 * scale, 
          bx - 15 * scale + trunkSway, 
          by - 120 * scale
        );
        ctx.stroke();

        // Branches
        ctx.lineWidth = 6 * scale;
        ctx.beginPath();
        ctx.moveTo(bx - 15 * scale + trunkSway, by - 120 * scale);
        
        // Left Branch
        ctx.quadraticCurveTo(
          bx - 45 * scale, 
          by - 150 * scale, 
          bx - 70 * scale + trunkSway * 1.5, 
          by - 175 * scale
        );
        ctx.moveTo(bx - 15 * scale + trunkSway, by - 120 * scale);
        
        // Right Branch
        ctx.quadraticCurveTo(
          bx + 15 * scale, 
          by - 145 * scale, 
          bx + 40 * scale + trunkSway * 1.2, 
          by - 180 * scale
        );
        ctx.stroke();
        ctx.restore();
      };

      // Detailed joints swaying simulation for dangling branches!
      const drawSwayingWillowStrings = (
        rootX: number, 
        rootY: number, 
        length: number, 
        count: number, 
        scale: number
      ) => {
        ctx.save();
        const foliageColor = currentConfig.timeOfDay === TimeOfDay.NIGHT 
          ? "rgba(16, 28, 36, 0.85)" 
          : "rgba(34, 58, 48, 0.85)";
        
        ctx.strokeStyle = foliageColor;
        ctx.fillStyle = foliageColor;

        // Render multiple hanging vines with multi-segment joints
        for (let i = 0; i < count; i++) {
          // Fan out anchors around root coordinates
          const angleOffset = (i / (count - 1) - 0.5) * 1.6;
          const startX = rootX + Math.sin(angleOffset) * 20 * scale;
          const startY = rootY + Math.cos(angleOffset) * 10 * scale;

          let cx = startX;
          let cy = startY;
          
          ctx.lineWidth = 0.9 * scale;
          ctx.beginPath();
          ctx.moveTo(cx, cy);

          const segments = 6;
          const segLen = (length / segments) * scale;
          
          // Drag states for segments to make them sway dynamically
          const points: { x: number; y: number }[] = [{ x: cx, y: cy }];

          for (let j = 1; j <= segments; j++) {
            // Sway equation: Sine of time offsets + wind vector amplification
            const delay = j * 0.28;
            const cosWindPhaseDelay = Math.cos(s.windPhase - delay);
            // Align sway coordinate offset to directional orientation
            const swayAmp = (3.5 + Math.sin(s.time * 2.1 - delay + i) * 2.0) * currentConfig.windSpeed * (j * 1.1) * scale;
            const windOffset = cosWindAngle * (1.5 + currentConfig.windSpeed * 4.5) * (j * 1.5) * scale;
            
            cx += Math.sin(angleOffset + cosWindPhaseDelay * 0.1) * segLen + windOffset + cosWindPhaseDelay * swayAmp;
            cy += Math.cos(angleOffset) * segLen * 0.92;
            
            points.push({ x: cx, y: cy });
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();

          // Render leafy drapes along joint lines (OPTIMIZED: No save/restore matrix translations)
          const leafSizeWidth = 4.2 * scale;
          const leafSizeHeight = 2.0 * scale;
          ctx.globalAlpha = 0.85;

          points.forEach((pt, k) => {
            if (k === 0) return;
            const prev = points[k - 1];

            // Paint canvas ellipse angle using pt center directly
            const angle = Math.atan2(pt.y - prev.y, pt.x - prev.x);
            const angleLeft = angle + Math.PI / 4;

            // Left leaf
            ctx.beginPath();
            ctx.ellipse(pt.x, pt.y, leafSizeWidth, leafSizeHeight, angleLeft, 0, Math.PI * 2);
            ctx.fill();

            // Right leaf (angleLeft - Math.PI / 2)
            ctx.beginPath();
            ctx.ellipse(pt.x, pt.y, leafSizeWidth, leafSizeHeight, angleLeft - Math.PI / 2, 0, Math.PI * 2);
            ctx.fill();
          });
        }
        ctx.restore();
      };

      // Big Willow (Left islet)
      const willowX1 = width * 0.22;
      const willowY1 = horizonY + 5;
      drawTrunk(willowX1, willowY1, 1.0);
      drawSwayingWillowStrings(willowX1 - 70, willowY1 - 175, 115, 8, 1.0);
      drawSwayingWillowStrings(willowX1 + 40, willowY1 - 180, 110, 8, 1.0);

      // Sibling Willow (Middle islet)
      const willowX2 = width * 0.38;
      const willowY2 = horizonY + 12;
      drawTrunk(willowX2, willowY2, 0.75);
      drawSwayingWillowStrings(willowX2 - 45, willowY2 - 130, 85, 6, 0.75);
      drawSwayingWillowStrings(willowX2 + 30, willowY2 - 135, 90, 6, 0.75);

      // --- Mirror Willow Reflection ---
      ctx.save();
      ctx.globalAlpha = isNight ? 0.08 : 0.15;
      ctx.translate(0, horizonY * 2);
      ctx.scale(1, -1);
      
      // Distort slightly using horizontal sweep
      const refSway = Math.sin(s.time * 1.5) * 8 * currentConfig.windSpeed;
      ctx.translate(refSway, 0);

      drawTrunk(willowX1, horizonY - 5, 0.82);
      drawSwayingWillowStrings(willowX1 - 55, horizonY - 145, 95, 6, 0.8);
      drawSwayingWillowStrings(willowX1 + 30, horizonY - 150, 90, 6, 0.8);
      ctx.restore();

      // Shore rush / Grass on Left and Right islets (摇曳小草)
      const drawReeds = (bx: number, by: number, count: number, maxH: number) => {
        ctx.save();
        const grassColor = currentConfig.timeOfDay === TimeOfDay.NIGHT 
          ? "rgba(10, 20, 28, 0.9)" 
          : "rgba(22, 38, 28, 0.9)";
        ctx.strokeStyle = grassColor;
        ctx.fillStyle = grassColor;

        for (let i = 0; i < count; i++) {
          const rx = bx + (i - count / 2) * 4;
          const h = (maxH * 0.6) + Math.random() * (maxH * 0.5);
          
          // Bending math
          const delay = i * 0.15;
          const windSway = Math.sin(s.time * 2.8 - delay) * (2.5 * currentConfig.windSpeed);
          const windBend = Math.cos(currentConfig.windAngle) * (4 * currentConfig.windSpeed);

          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(rx, by);
          ctx.quadraticCurveTo(
            rx + windBend * 0.5, 
            by - h * 0.5, 
            rx + windBend + windSway, 
            by - h
          );
          ctx.stroke();
        }
        ctx.restore();
      };

      // Draw grasses on islets
      drawReeds(width * 0.14, horizonY + 6, 12, 18);
      drawReeds(willowX1 + 10, horizonY + 8, 8, 14);
      drawReeds(width * 0.62, horizonY + 14, 10, 16);
      drawReeds(width * 0.92, horizonY + 12, 14, 18);

      // --- 7. DYNAMIC WHITE HORSE: ELEMENT 2 (白马饮溪) ---
      // Position white horse dynamically rigged based on drinking/neck bend angle
      const runHorsePhysics = () => {
        // Handle walking / movement in grazing state (幽行悠步)
        if (currentConfig.horseState === "grazing" && !s.isHorseDrinking) {
          // Walk speed: update offset by walk direction
          const walkSpeed = 0.22;
          s.horseXOffset += s.horseDirection * walkSpeed;
          
          // Limits of walking shoreline: let it walk between -50px and +25px
          if (s.horseXOffset < -50) {
            s.horseXOffset = -50;
            s.horseDirection = 1; // Turn right
          } else if (s.horseXOffset > 25) {
            s.horseXOffset = 25;
            s.horseDirection = -1; // Turn left
          }
        } else if (currentConfig.horseState === "alert") {
          // Alert state: remain standing, slowly ease back to the original spot
          s.horseXOffset += (0 - s.horseXOffset) * 0.03;
        }

        // Handle drinking cycle timeline
        if (s.isHorseDrinking) {
          s.horseTimer += 1;
          
          if (s.horseTimer < 90) { 
            // Phase 1: Lowering neck (Takes 1.5 seconds at 60fps)
            s.horseNeckAngle += (1.0 - s.horseNeckAngle) * 0.05;
          } else if (s.horseTimer < 210) { 
            // Phase 2: Active drinking (Takes 2 seconds)
            s.horseNeckAngle = 1.0;
            
            // Continuous water ripples centered on horse muzzle!
            if (s.horseTimer % 35 === 0) { 
              const rippleX = (width * 0.81 + s.horseXOffset) + 19 * 1.15;
              const rippleY = horizonY + 12;
              s.ripples.push({
                x: rippleX,
                y: rippleY,
                radius: 1,
                maxRadius: 40 + Math.random() * 45,
                alpha: 0.6,
                speed: 1.0 + Math.random() * 0.5,
              });
              
              if (currentConfig.soundscapesEnabled) {
                shanshuiSynth.playWaterSplash();
              }
            }
          } else if (s.horseTimer < 300) { 
            // Phase 3: Lifting neck
            s.horseNeckAngle += (0.0 - s.horseNeckAngle) * 0.05;
          } else {
            // Finished sequence
            s.horseNeckAngle = 0.0;
            s.isHorseDrinking = false;
            s.horseTimer = 0;
          }
        } else {
          // Standing alert or idle grazing cycles
          const baseGrazingSway = Math.sin(s.time * 0.45) * 0.03;
          s.horseNeckAngle = Math.max(0, 0.02 + baseGrazingSway);
          
          // Randomly trigger drinking cycle occasionally to keep it alive
          if (Math.random() < 0.001) {
            triggerHorseDrinking();
          }
        }
      };

      runHorsePhysics();

      const drawHorse = (hx: number, hy: number, scale: number, isReflected = false) => {
         ctx.save();
         
         if (isReflected) {
           // Flip horse scale below waterline
           ctx.globalAlpha = isNight ? 0.15 : 0.28;
           ctx.translate(hx, hy + (horizonY - hy) * 2 - 2);
           ctx.scale(1, -1);
           // Wave reflection horizontal jitter
           const distort = getReflectionDistortionAt(hx, 15);
           ctx.translate(distort * 0.5, 0);
         } else {
           ctx.translate(hx, hy);
         }

         ctx.scale(scale, scale);

         // Dynamic leg swinging when walking (grazing state)
         let backLeftLegSwing = 0;
         let backRightLegSwing = 0;
         let frontLeftLegSwing = 0;
         let frontRightLegSwing = 0;
         
         if (currentConfig.horseState === "grazing" && !s.isHorseDrinking) {
           // Generate alternating swing angles for the 4 legs base walking animation
           const swingPhase = s.time * 7.5; 
           const swingAmp = 7.0; 
           backLeftLegSwing = Math.sin(swingPhase) * swingAmp;
           backRightLegSwing = -Math.sin(swingPhase) * swingAmp;
           frontLeftLegSwing = -Math.cos(swingPhase) * swingAmp;
           frontRightLegSwing = Math.cos(swingPhase) * swingAmp;
         }

         // Dynamic joint bone rigs offsets
         // Lower the neck base joint slightly and use a larger overall angle factor for a deeper bend
         const jointYShift = s.horseNeckAngle * 10;
         const jointXShift = s.horseNeckAngle * 2.5;
         const neckAngle = s.horseNeckAngle * 1.25; 
         const tailWag = Math.sin(s.time * 2.2) * 0.12 * (1.1 - currentConfig.windSpeed * 0.4);

         // Canvas Ink stroke stylings for the white horse
         ctx.strokeStyle = "rgba(40, 48, 55, 0.75)"; // Outlines
         ctx.fillStyle = isReflected ? "rgba(220, 225, 230, 0.58)" : "rgba(253, 253, 254, 0.98)";   // Soft porcelain white body
         ctx.lineWidth = 1.5;
         ctx.lineJoin = "round";
         ctx.lineCap = "round";

         // Draw body silhouette with subtle drop shadow wash
         if (!isReflected) {
           ctx.shadowColor = "rgba(50, 60, 70, 0.08)";
           ctx.shadowBlur = 8;
         }

         ctx.beginPath();
         
         // 1. HORSE LEG ANCHORS
         // Back Left Leg
         ctx.moveTo(-16, 2);
         ctx.quadraticCurveTo(-14 + backLeftLegSwing * 0.5, 15, -13 + backLeftLegSwing, 28);
         ctx.lineTo(-11 + backLeftLegSwing, 28);
         ctx.quadraticCurveTo(-12 + backLeftLegSwing * 0.5, 14, -10, 2);

         // Back Right Leg
         ctx.moveTo(-24, 2);
         ctx.quadraticCurveTo(-23 + backRightLegSwing * 0.5, 16, -21 + backRightLegSwing, 28);
         ctx.lineTo(-19 + backRightLegSwing, 28);
         ctx.quadraticCurveTo(-21 + backRightLegSwing * 0.5, 15, -17, 2);

         // Front Left Leg
         ctx.moveTo(12, 1);
         ctx.quadraticCurveTo(11 + frontLeftLegSwing * 0.5, 15, 13 + frontLeftLegSwing, 28);
         ctx.lineTo(15 + frontLeftLegSwing, 28);
         ctx.quadraticCurveTo(13 + frontLeftLegSwing * 0.5, 14, 16, 1);

         // Front Right Leg
         ctx.moveTo(4, 1);
         ctx.quadraticCurveTo(5 + frontRightLegSwing * 0.5, 16, 6 + frontRightLegSwing, 28);
         ctx.lineTo(8 + frontRightLegSwing, 28);
         ctx.quadraticCurveTo(7 + frontRightLegSwing * 0.5, 15, 9, 1);
         ctx.stroke();

         // 2. HORSE TORSO/BODY
         ctx.beginPath();
         ctx.moveTo(-24, -3); // Rear
         ctx.quadraticCurveTo(-26, -16, -18, -18); // Rump curve
         ctx.quadraticCurveTo(2, -19, 12, -14);    // Back ridge
         ctx.quadraticCurveTo(14, -5, 12, 2);      // Shoulder joint
         ctx.quadraticCurveTo(0, 4, -14, 3);       // Underbelly
         ctx.quadraticCurveTo(-25, 3, -24, -3);    // Flank
         ctx.closePath();
         ctx.fill();
         ctx.stroke();

         // 3. MOVABLE NECK AND HEAD (Rigged by neckAngle pivot!)
         ctx.save();
         ctx.translate(10 + jointXShift, -14 + jointYShift); // Joint coordinate anchor base sliding
         ctx.rotate(neckAngle);

        ctx.beginPath();
        ctx.moveTo(3, 4); // Throat latch
        // Bends organic long neck stroke
        ctx.quadraticCurveTo(10, -2, 17, -19); // Back of neck
        ctx.quadraticCurveTo(24, -22, 29, -21); // Forehead / poll line
        ctx.quadraticCurveTo(25, -13, 20, -11); // Muzzle end
        ctx.quadraticCurveTo(12, -7, 10, 4);    // Neck front
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Draw cute little traditional ink triangle ears which perk forward/back
        ctx.beginPath();
        ctx.moveTo(15, -19);
        ctx.lineTo(16, -24);
        ctx.lineTo(19, -21);
        ctx.closePath();
        ctx.fillStyle = isNight ? "#111827" : "#374151";
        ctx.fill();

        // Ink wash Mane
        ctx.beginPath();
        ctx.moveTo(3, -2);
        ctx.quadraticCurveTo(10, -8, 14, -17);
        ctx.strokeStyle = "rgba(100, 108, 115, 0.5)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();

        // 4. TAIL (Wags in the breeze!)
        ctx.save();
        ctx.translate(-24, -12);
        ctx.rotate(tailWag);
        ctx.strokeStyle = "rgba(110, 118, 125, 0.45)";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-10, 5, -8, 22);
        ctx.stroke();
        ctx.restore();

        ctx.restore();
      };

      // Draw Horse standing on right spit spit shore
      const horseXPos = width * 0.81 + s.horseXOffset;
      const horseYPos = horizonY - 14;
      
      // Mirror water reflection first, so body overrides reflected base beautifully
      drawHorse(horseXPos, horseYPos, 1.15, true);
      drawHorse(horseXPos, horseYPos, 1.15, false);

      // --- 8. SPRING LIGHT RAIN / MIST ATMOSPHERE (春雨蒙蒙) ---
      if (currentConfig.rainIntensity > 0) {
        ctx.save();
        ctx.strokeStyle = isNight ? "rgba(224, 231, 255, 0.38)" : "rgba(30, 41, 59, 0.28)";
        ctx.lineWidth = 1.1;
        
        // Influence dynamic rain stroke tilting angle based on wind
        const currentWindForce = currentConfig.windSpeed * cosWindAngle;
        const rainTilt = currentWindForce * 15;

        const rainCount = Math.floor(180 * currentConfig.rainIntensity);
        for (let r = 0; r < rainCount; r++) {
          // Pseudo-random rain coordinate grids
          const rx = (Math.sin(r * 45.2) * 0.5 + 0.5) * width;
          const ry = ((s.time * 550 + r * 31.7) % height);
          
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - rainTilt, ry + 22);
          ctx.stroke();
        }
        ctx.restore();
      }

      // --- 9. ANIMATE INTERACTIVE RIPPLE WAVES (水华涟漪) ---
      ctx.save();
      ctx.lineWidth = 1.0;
      for (let idx = s.ripples.length - 1; idx >= 0; idx--) {
        const rp = s.ripples[idx];
        // Expand wave radius
        rp.radius += rp.speed;
        // Fade alpha with distance decay
        rp.alpha = (1.0 - rp.radius / rp.maxRadius) * 0.45;

        if (rp.radius >= rp.maxRadius) {
          s.ripples.splice(idx, 1);
          continue;
        }

        // Draw elegant thin concentric ellipsis waves (perspectively squished!)
        ctx.strokeStyle = isNight 
          ? `rgba(255, 255, 255, ${rp.alpha})` 
          : `rgba(40, 50, 60, ${rp.alpha * 0.6})`;
        
        ctx.beginPath();
        // 3:1 aspect ratio mapping coordinates squishing for flat perspective of the lake!
        ctx.ellipse(rp.x, rp.y, rp.radius, rp.radius * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // --- 10. BRUSHWORK WRITING AND INK PAINT DRAWINGS (挥毫泼墨) ---
      // Draw users custom calligraphy strokes in real-time, fading them out with rice paper absorption
      ctx.save();
      for (let strokeIdx = inkStrokes.length - 1; strokeIdx >= 0; strokeIdx--) {
        const stroke = inkStrokes[strokeIdx];
        if (stroke.points.length < 2) continue;

        // Animate bleed diffusion over time to blend into rice paper
        stroke.alpha -= 0.0006 * (2.1 - currentConfig.mistDensity); // Vanishes slowly
        stroke.width += 0.015; // Ink spread

        if (stroke.alpha <= 0.01) {
          // Remove dead strokes
          inkStrokes.splice(strokeIdx, 1);
          continue;
        }

        ctx.strokeStyle = stroke.color;
        ctx.globalAlpha = stroke.alpha;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";

        // Paint calligraphy ink with organic pressure sensitivity!
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        
        for (let p = 1; p < stroke.points.length; p++) {
          const pt = stroke.points[p];
          ctx.lineWidth = stroke.width * pt.pressure;
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
        }
      }

      // Render active stroke drag in progress
      if (s.activeDrawing && s.activeDrawing.points.length >= 2) {
        ctx.strokeStyle = s.activeDrawing.color;
        ctx.globalAlpha = 1.0;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        
        ctx.beginPath();
        ctx.moveTo(s.activeDrawing.points[0].x, s.activeDrawing.points[0].y);
        for (let p = 1; p < s.activeDrawing.points.length; p++) {
          const pt = s.activeDrawing.points[p];
          ctx.lineWidth = s.activeDrawing.width * pt.pressure;
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
        }
      }
      ctx.restore();

      // --- 11. RED CALLIGRAPHY STAMP ACCENT (落款朱印) ---
      // Adds a highly immersive, beautiful visual red stamp signature in client-view margins
      ctx.save();
      ctx.globalAlpha = isNight ? 0.22 : 0.75;
      const stampX = width * 0.94;
      const stampY = height * 0.12;
      ctx.fillStyle = "#dc2626"; // Vermillion stamp red
      ctx.fillRect(stampX, stampY, 16, 22);
      ctx.strokeStyle = isNight ? "rgba(0,0,0,0.5)" : "#f5f5f4";
      ctx.lineWidth = 1.0;
      ctx.strokeRect(stampX + 1, stampY + 1, 14, 20);

      // Tiny white ancient seal script indicator dots
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 6px serif";
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.fillText("墨", stampX + 8, stampY + 6);
      ctx.fillText("境", stampX + 8, stampY + 14);
      ctx.restore();

      // Call next cycle
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [dimensions, paintMode, brushColor, brushSize, inkStrokes]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[460px] cursor-crosshair overflow-hidden rounded-xl bg-stone-100 shadow-xl border border-stone-200"
      id="shanshui-canvas-container"
    >
      <canvas
        ref={canvasRef}
        width={dimensions.width}
        height={dimensions.height}
        id="shanshui-canvas-element"
        className="block w-full h-full transition-all duration-300 pointer-events-auto"
        onMouseDown={(e) => handleCanvasInteraction(e, true, false, false)}
        onMouseMove={(e) => handleCanvasInteraction(e, false, false, true)}
        onMouseUp={(e) => handleCanvasInteraction(e, false, true, false)}
        onMouseLeave={(e) => handleCanvasInteraction(e, false, true, false)}
        onTouchStart={(e) => handleCanvasInteraction(e, true, false, false)}
        onTouchMove={(e) => handleCanvasInteraction(e, false, false, true)}
        onTouchEnd={(e) => handleCanvasInteraction(e, false, true, false)}
      />
    </div>
  );
};
