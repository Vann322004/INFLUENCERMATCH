import { useEffect, useRef, useState } from 'react';

const POND_VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261104_160514_d8369d6e-d8ba-4532-9751-b32e0c8aaf75.mp4';
const KOI_GLB_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261104_151843_47d87652-1c40-465c-b0d6-cd94c22a9d3e.glb';

interface KoiSceneCanvasProps {
  active?: boolean;
}

interface Pose {
  ratio: number;
  x: number;
  y: number;
  s: number;
  yaw: number;
  pitch: number;
  roll: number;
}

const DESKTOP_POSES: Pose[] = [
  { ratio: 0.0, x: 0.24, y: 0.08, s: 0.68, yaw: 0.18, pitch: -0.82, roll: 0.05 },
  { ratio: 0.22, x: -0.68, y: 0.06, s: 0.42, yaw: 0.48, pitch: 0.18, roll: -0.08 },
  { ratio: 0.48, x: 0.62, y: -0.46, s: 0.36, yaw: -0.35, pitch: 0.28, roll: 0.08 },
  { ratio: 0.72, x: 0.72, y: -0.58, s: 0.28, yaw: 0.2, pitch: -0.1, roll: 0.04 },
  { ratio: 1.0, x: -0.66, y: 0.48, s: 0.42, yaw: 0.3, pitch: -0.14, roll: 0.05 },
];

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function interpolatePose(ratio: number): Omit<Pose, 'ratio'> {
  const r = clamp(ratio, 0, 1);
  for (let i = 0; i < DESKTOP_POSES.length - 1; i++) {
    const a = DESKTOP_POSES[i];
    const b = DESKTOP_POSES[i + 1];
    if (r >= a.ratio && r <= b.ratio) {
      const span = Math.max(0.0001, b.ratio - a.ratio);
      const t = easeInOutCubic((r - a.ratio) / span);
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        s: a.s + (b.s - a.s) * t,
        yaw: a.yaw + (b.yaw - a.yaw) * t,
        pitch: a.pitch + (b.pitch - a.pitch) * t,
        roll: a.roll + (b.roll - a.roll) * t,
      };
    }
  }
  return DESKTOP_POSES[DESKTOP_POSES.length - 1];
}

export default function KoiSceneCanvas({ active = true }: KoiSceneCanvasProps) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [enableDesktopMedia, setEnableDesktopMedia] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const desktop = window.innerWidth >= 768;
    if (!reduced && desktop && active) {
      setEnableDesktopMedia(true);
    }
  }, [active]);

  // Pause pond video and fade Koi canvas out outside the first Hero screen
  useEffect(() => {
    const syncHeroMedia = () => {
      const hidden = document.hidden;
      const pastHero = window.scrollY > window.innerHeight * 1.35;
      const video = videoRef.current;
      if (video && enableDesktopMedia) {
        if (hidden || pastHero) {
          video.pause();
        } else {
          video.play().catch(() => {});
        }
      }
      const canvasEl = canvasRef.current;
      if (canvasEl) {
        const fadeStart = window.innerHeight * 0.35;
        const fadeRange = Math.max(1, window.innerHeight * 0.55);
        const fade = clamp(1 - Math.max(0, window.scrollY - fadeStart) / fadeRange, 0, 1);
        canvasEl.style.opacity = String(fade);
        canvasEl.style.visibility = fade <= 0.01 ? 'hidden' : 'visible';
      }
    };

    syncHeroMedia();
    window.addEventListener('scroll', syncHeroMedia, { passive: true });
    window.addEventListener('resize', syncHeroMedia, { passive: true });
    document.addEventListener('visibilitychange', syncHeroMedia);
    return () => {
      window.removeEventListener('scroll', syncHeroMedia);
      window.removeEventListener('resize', syncHeroMedia);
      document.removeEventListener('visibilitychange', syncHeroMedia);
    };
  }, [enableDesktopMedia]);

  // Lazy Three.js Crystal Koi (desktop only, paused when hidden or scrolled to footer)
  useEffect(() => {
    if (!enableDesktopMedia) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let rafId = 0;
    let renderer: any = null;
    const blobUrls: string[] = [];

    const startKoi = async () => {
      try {
        const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
        const importEsm = (url: string): Promise<any> => import(/* @vite-ignore */ url);

        const loadAddonWithThree = async (
          url: string,
          extraReplacements: Record<string, string> = {}
        ): Promise<any> => {
          const res = await fetch(url);
          let code = await res.text();
          code = code.replace(/from\s+['"]three['"]/g, `from '${THREE_URL}'`);
          Object.entries(extraReplacements).forEach(([k, v]) => {
            code = code.split(k).join(v);
          });
          const blobUrl = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
          blobUrls.push(blobUrl);
          return importEsm(blobUrl);
        };

        const THREE: any = await importEsm(THREE_URL);
        if (disposed) return;

        const bufGeomRes = await fetch(
          'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/BufferGeometryUtils.js'
        );
        const bufGeomCode = (await bufGeomRes.text()).replace(
          /from\s+['"]three['"]/g,
          `from '${THREE_URL}'`
        );
        const bufGeomBlobUrl = URL.createObjectURL(
          new Blob([bufGeomCode], { type: 'text/javascript' })
        );
        blobUrls.push(bufGeomBlobUrl);

        const [{ GLTFLoader }, { RoomEnvironment }] = await Promise.all([
          loadAddonWithThree(
            'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js',
            { '../utils/BufferGeometryUtils.js': bufGeomBlobUrl }
          ),
          loadAddonWithThree(
            'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js'
          ),
        ]);

        if (disposed) return;

        renderer = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.95;

        const scene = new THREE.Scene();
        const pmrem = new THREE.PMREMGenerator(renderer);
        scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

        scene.add(new THREE.HemisphereLight(0xc6b2ff, 0x2a1c80, 0.7));
        const keyLight = new THREE.DirectionalLight(0xffc8f0, 1.6);
        keyLight.position.set(3, 5, 6);
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(0x8c7bff, 2.8);
        rimLight.position.set(-5, -1, -4);
        scene.add(rimLight);

        const camera = new THREE.PerspectiveCamera(
          30,
          window.innerWidth / window.innerHeight,
          0.1,
          100
        );
        camera.position.set(0, 0, 10);

        const rig = new THREE.Group();
        const body = new THREE.Group();
        rig.add(body);
        scene.add(rig);

        const swimUniforms = {
          uTime: { value: 0 },
          uFreq: { value: 5.2 },
          uSpeed: { value: 6.5 },
          uAmp: { value: 0.075 },
        };

        const loader = new GLTFLoader();
        loader.load(
          KOI_GLB_URL,
          (gltf: any) => {
            if (disposed) return;
            const root = gltf.scene;
            root.updateMatrixWorld(true);
            const meshes: any[] = [];
            let baseTex: any = null;
            root.traverse((node: any) => {
              if (node.isMesh && node.geometry) {
                const geom = node.geometry.clone();
                geom.applyMatrix4(node.matrixWorld);
                if (!baseTex && node.material?.map) baseTex = node.material.map;
                meshes.push(geom);
              }
            });
            if (meshes.length === 0) return;

            const geom = meshes[0];
            geom.computeBoundingBox();
            const size = new THREE.Vector3();
            geom.boundingBox.getSize(size);
            if (size.z >= size.x && size.z >= size.y) geom.rotateY(Math.PI / 2);
            else if (size.y >= size.x && size.y >= size.z) geom.rotateZ(-Math.PI / 2);
            geom.rotateY(Math.PI);
            geom.computeBoundingBox();

            const center = new THREE.Vector3();
            geom.boundingBox.getCenter(center);
            geom.translate(-center.x, -center.y, -center.z);

            const finalSize = new THREE.Vector3();
            geom.boundingBox.getSize(finalSize);
            const len = Math.max(finalSize.x, 0.0001);
            geom.scale(1 / len, 1 / len, 1 / len);
            geom.computeVertexNormals();

            const mat = new THREE.MeshPhysicalMaterial({
              color: baseTex ? 0xc9b4ff : 0xb8a4ff,
              map: baseTex || null,
              emissiveMap: baseTex || null,
              roughness: 0.18,
              metalness: 0.15,
              clearcoat: 1,
              clearcoatRoughness: 0.1,
              iridescence: 0.85,
              iridescenceIOR: 1.4,
              iridescenceThicknessRange: [260, 700],
              emissive: new THREE.Color(0x7a46ff),
              emissiveIntensity: 0.55,
              sheen: 0.25,
              sheenColor: new THREE.Color(0xff9ce6),
              transparent: true,
              opacity: 0.94,
              envMapIntensity: 0.75,
              side: THREE.DoubleSide,
            });

            mat.onBeforeCompile = (shader: any) => {
              shader.uniforms.uTime = swimUniforms.uTime;
              shader.uniforms.uFreq = swimUniforms.uFreq;
              shader.uniforms.uSpeed = swimUniforms.uSpeed;
              shader.uniforms.uAmp = swimUniforms.uAmp;
              shader.vertexShader =
                `uniform float uTime;\nuniform float uFreq;\nuniform float uSpeed;\nuniform float uAmp;\n` +
                shader.vertexShader;
              shader.vertexShader = shader.vertexShader.replace(
                '#include <begin_vertex>',
                `
                vec3 transformed = vec3( position );
                float tail = clamp((0.32 - transformed.x) / 0.82, 0.0, 1.0);
                transformed.z += sin(transformed.x * uFreq - uTime * uSpeed) * uAmp * (0.15 + 1.6 * tail * tail);
                transformed.y += cos(transformed.x * uFreq * 0.5 - uTime * uSpeed * 0.5) * uAmp * 0.12 * tail;
                `
              );
            };

            body.add(new THREE.Mesh(geom, mat));
          },
          undefined,
          () => {}
        );

        const cur = { ...interpolatePose(0) };
        let lastTime = performance.now();
        let elapsed = 0;
        const fh = 2 * Math.tan((15 * Math.PI) / 180) * 10;

        const shouldRender = () => {
          if (disposed || document.hidden) return false;
          const rect = sceneRef.current?.getBoundingClientRect();
          if (rect && (rect.bottom < 0 || rect.top > window.innerHeight)) return false;
          return window.scrollY <= window.innerHeight * 0.95;
        };

        const tick = (now: number) => {
          rafId = 0;
          if (!shouldRender()) return;
          const dt = Math.min((now - lastTime) / 1000, 0.05);
          lastTime = now;
          elapsed += dt;

          const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
          const ratio = clamp(window.scrollY / maxScroll, 0, 1);
          const tgt = interpolatePose(ratio);
          const k = 1 - Math.exp(-5.5 * dt);
          cur.x += (tgt.x - cur.x) * k;
          cur.y += (tgt.y - cur.y) * k;
          cur.s += (tgt.s - cur.s) * k;
          cur.yaw += (tgt.yaw - cur.yaw) * k;
          cur.pitch += (tgt.pitch - cur.pitch) * k;
          cur.roll += (tgt.roll - cur.roll) * k;

          const aspect = window.innerWidth / Math.max(1, window.innerHeight);
          const fw = fh * aspect;
          rig.position.set(
            cur.x * fw * 0.5,
            cur.y * fh * 0.5 + Math.sin(elapsed * 1.1) * 0.08,
            0
          );
          const scale = cur.s * fh * 0.6;
          rig.scale.set(scale, scale, scale);
          rig.rotation.set(cur.pitch, cur.yaw, cur.roll);
          swimUniforms.uTime.value = elapsed;

          renderer.render(scene, camera);
          rafId = requestAnimationFrame(tick);
        };

        const ensureLoop = () => {
          if (!rafId && shouldRender()) {
            lastTime = performance.now();
            rafId = requestAnimationFrame(tick);
          }
        };

        const handleResize = () => {
          if (disposed || !renderer) return;
          camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
          camera.updateProjectionMatrix();
          renderer.setSize(window.innerWidth, window.innerHeight);
        };

        window.addEventListener('scroll', ensureLoop, { passive: true });
        window.addEventListener('resize', handleResize, { passive: true });
        document.addEventListener('visibilitychange', ensureLoop);
        ensureLoop();

        return () => {
          window.removeEventListener('scroll', ensureLoop);
          window.removeEventListener('resize', handleResize);
          document.removeEventListener('visibilitychange', ensureLoop);
        };
      } catch {
        // Fallback gracefully to static lotus pond backdrop
      }
    };

    let cleanupListeners: (() => void) | undefined;
    const win = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId = 0;
    let timeoutId = 0;

    const boot = () => {
      startKoi().then((cleanup) => {
        cleanupListeners = cleanup;
      });
    };

    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(boot, { timeout: 600 });
    } else {
      timeoutId = window.setTimeout(boot, 220);
    }

    return () => {
      disposed = true;
      if (idleId && win.cancelIdleCallback) win.cancelIdleCallback(idleId);
      if (timeoutId) clearTimeout(timeoutId);
      if (rafId) cancelAnimationFrame(rafId);
      cleanupListeners?.();
      renderer?.dispose?.();
      blobUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [enableDesktopMedia]);

  return (
    <div ref={sceneRef} className="im-cin-scene" aria-hidden="true">
      <div className="im-cin-pond-backdrop" />
      {enableDesktopMedia && (
        <>
          <video
            ref={videoRef}
            className="im-cin-pond-video"
            src={POND_VIDEO_URL}
            poster="/auth-video-poster.webp"
            muted
            loop
            playsInline
            preload="metadata"
            crossOrigin="anonymous"
          />
          <canvas ref={canvasRef} className="im-cin-koi-canvas" />
        </>
      )}
    </div>
  );
}
