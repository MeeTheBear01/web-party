"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const PREFERRED_ORDER = [
  "Idle",
  "Fish_Idle",
  "Fish_Cast",
  "Fish_Bite",
  "Fish_Reel",
  "Fish_Catch",
  "Celebrate",
  "Walk",
  "Run",
  "Jump",
  "Wave",
];

const CAMERA_PRESETS: Record<string, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  threeQuarter: { pos: [1.5, 1.15, 1.9], target: [0, 0.78, 0], label: "3/4 หน้า" },
  front: { pos: [0, 0.95, 2.3], target: [0, 0.78, 0], label: "ด้านหน้า" },
  back: { pos: [0, 1.05, -2.2], target: [0, 0.78, 0], label: "ด้านหลัง (เช็กแขน/เสื้อกั๊ก)" },
  left: { pos: [-2.2, 0.95, 0], target: [0, 0.78, 0], label: "ด้านซ้าย" },
  right: { pos: [2.2, 0.95, 0], target: [0, 0.78, 0], label: "ด้านขวา" },
  closeupVest: { pos: [-0.35, 0.92, -1.05], target: [0, 0.72, 0], label: "ซูมหลัง/แขน" },
  closeupHands: { pos: [0.65, 0.88, 0.95], target: [0, 0.68, 0.12], label: "ซูมมือ/อก" },
  closeupFace: { pos: [0.15, 1.18, 0.88], target: [0, 1.12, 0.05], label: "ซูมใบหน้า" },
};

type JointMarker = {
  name: string;
  isCustom: boolean;
  bone?: THREE.Object3D;
  dot: THREE.Mesh;
};

function mirrorName(name: string): string | null {
  if (name.startsWith("Right")) return "Left" + name.slice(5);
  if (name.startsWith("Left")) return "Right" + name.slice(4);
  return null;
}

function gltfToBlender(v: THREE.Vector3): [number, number, number] {
  // glTF is Y-up (X right, Y up, Z forward) -> Blender is Z-up (X right, Y -forward, Z up)
  return [
    Number(v.x.toFixed(4)),
    Number((-v.z).toFixed(4)),
    Number(v.y.toFixed(4)),
  ];
}

export default function AnimViewerPage() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map());
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const tControlsRef = useRef<TransformControls | null>(null);
  const skeletonHelperRef = useRef<THREE.SkeletonHelper | null>(null);
  const jointMarkersRef = useRef<JointMarker[]>([]);
  const morphMeshesRef = useRef<THREE.Mesh[]>([]);
  const playingRef = useRef<boolean>(true);
  const speedRef = useRef<number>(1.0);
  const editModeRef = useRef<boolean>(false);
  const mirrorRef = useRef<boolean>(true);
  const selectedNameRef = useRef<string>("");

  const [status, setStatus] = useState<string>("กำลังโหลดโมเดลตัวละคร 3D...");
  const [clips, setClips] = useState<string[]>([]);
  const [activeClip, setActiveClip] = useState<string>("");
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1.0);
  const [progress, setProgress] = useState<number>(0);
  const [duration, setDuration] = useState<number>(1);
  const [showSkeleton, setShowSkeleton] = useState<boolean>(false);
  const [editMode, setEditMode] = useState<boolean>(false);
  const [mirrorLR, setMirrorLR] = useState<boolean>(true);
  const [selectedJoint, setSelectedJoint] = useState<string>("");
  const [selectedPos, setSelectedPos] = useState<[number, number, number] | null>(null);
  const [customName, setCustomName] = useState<string>("Custom_Joint_1");
  const [customCount, setCustomCount] = useState<number>(0);
  const [saveMsg, setSaveMsg] = useState<string>("");
  const [morphNames, setMorphNames] = useState<string[]>([]);
  const [morphValues, setMorphValues] = useState<Record<string, number>>({});

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    editModeRef.current = editMode;
    if (editMode) {
      setShowSkeleton(true);
      setIsPlaying(false);
    } else if (tControlsRef.current) {
      tControlsRef.current.detach();
      setSelectedJoint("");
      setSelectedPos(null);
    }
  }, [editMode]);

  useEffect(() => {
    mirrorRef.current = mirrorLR;
  }, [mirrorLR]);

  useEffect(() => {
    const visible = showSkeleton || editMode;
    if (skeletonHelperRef.current) {
      skeletonHelperRef.current.visible = visible;
    }
    for (const j of jointMarkersRef.current) {
      j.dot.visible = visible;
    }
  }, [showSkeleton, editMode]);

  const playClip = (name: string) => {
    const action = actionsRef.current.get(name);
    if (!action || !mixerRef.current) return;
    if (currentActionRef.current && currentActionRef.current !== action) {
      currentActionRef.current.stop();
    }
    action.reset();
    action.enabled = true;
    action.paused = false;
    action.setEffectiveWeight(1.0);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.play();
    mixerRef.current.update(0.01);
    currentActionRef.current = action;
    setActiveClip(name);
    setDuration(action.getClip().duration || 1);
    setProgress(0);
    setIsPlaying(true);
  };

  const setPreset = (key: string) => {
    const p = CAMERA_PRESETS[key];
    if (!p || !cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(...p.pos);
    controlsRef.current.target.set(...p.target);
    controlsRef.current.update();
  };

  const handleScrub = (val: number) => {
    setProgress(val);
    const action = currentActionRef.current;
    if (!action || !mixerRef.current) return;
    action.paused = false;
    action.time = val;
    mixerRef.current.update(0);
    setIsPlaying(false);
  };

  const handleMorphChange = (name: string, value: number) => {
    setMorphValues((prev) => ({ ...prev, [name]: value }));
    for (const m of morphMeshesRef.current) {
      const dict = m.morphTargetDictionary;
      const infl = m.morphTargetInfluences;
      if (dict && infl && dict[name] !== undefined) {
        infl[dict[name]] = value;
      }
    }
  };

  const handleAddCustomJoint = () => {
    const scene = sceneRef.current;
    const tc = tControlsRef.current;
    if (!scene || !tc) return;
    const label = (customName || `Custom_Joint_${customCount + 1}`).trim();
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.020, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xe879f9, depthTest: false, transparent: true, opacity: 0.95 })
    );
    dot.renderOrder = 1000;
    dot.position.set(0.0, 0.85, 0.05);
    dot.userData = { jointName: label, isCustom: true };
    scene.add(dot);
    jointMarkersRef.current.push({ name: label, isCustom: true, dot });
    setCustomCount((c) => c + 1);
    setCustomName(`Custom_Joint_${customCount + 2}`);
    setEditMode(true);
    setShowSkeleton(true);
    setIsPlaying(false);
    selectedNameRef.current = label;
    setSelectedJoint(label);
    setSelectedPos(gltfToBlender(dot.position));
    tc.attach(dot);
    setSaveMsg(`เพิ่มจุด "${label}" แล้ว — ลากแกน XYZ เพื่อจัดตำแหน่ง`);
  };

  const handleSaveToBlender = async () => {
    const joints: Record<string, [number, number, number]> = {};
    const customPoints: Array<{ name: string; blenderPos: [number, number, number] }> = [];
    for (const m of jointMarkersRef.current) {
      const bpos = gltfToBlender(m.dot.position);
      if (m.isCustom) {
        customPoints.push({ name: m.name, blenderPos: bpos });
      } else {
        joints[m.name] = bpos;
      }
    }
    try {
      setSaveMsg("กำลังบันทึก...");
      const res = await fetch("/api/rig-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ joints, customPoints }),
      });
      const data = await res.json();
      if (data.ok) {
        setSaveMsg(`✅ บันทึกแล้ว (${Object.keys(joints).length} ข้อ + ${customPoints.length} จุดใหม่) บอก AI ว่า "เสร็จแล้ว" ได้เลย!`);
      } else {
        setSaveMsg(`❌ บันทึกไม่สำเร็จ: ${data.error}`);
      }
    } catch (e) {
      setSaveMsg(`❌ Error: ${String(e)}`);
    }
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0f172a");
    sceneRef.current = scene;

    const width = container.clientWidth || window.innerWidth - 360;
    const height = container.clientHeight || window.innerHeight;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.05, 50);
    camera.position.set(1.5, 1.15, 1.9);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.78, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.35;
    controls.maxDistance = 8.0;
    controls.update();
    controlsRef.current = controls;

    // 3D TransformControls gizmo for dragging joints
    const tControls = new TransformControls(camera, renderer.domElement);
    tControls.setSize(0.55);
    tControls.setMode("translate");
    tControls.addEventListener("dragging-changed", (event) => {
      controls.enabled = !event.value;
    });
    tControls.addEventListener("objectChange", () => {
      const obj = tControls.object as THREE.Mesh | undefined;
      if (!obj) return;
      const name = selectedNameRef.current;
      setSelectedPos(gltfToBlender(obj.position));
      if (mirrorRef.current && name) {
        const mName = mirrorName(name);
        if (mName) {
          const other = jointMarkersRef.current.find((j) => j.name === mName);
          if (other) {
            other.dot.position.set(-obj.position.x, obj.position.y, obj.position.z);
          }
        }
      }
    });
    scene.add(tControls.getHelper());
    tControlsRef.current = tControls;

    // Bright clean studio lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x334155, 1.35);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(2.5, 4.0, 3.0);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.1);
    rimLight.position.set(-2.5, 2.5, -3.0);
    scene.add(rimLight);

    const grid = new THREE.GridHelper(6, 24, 0x475569, 0x1e293b);
    scene.add(grid);

    // Raycaster for clicking joint spheres in Edit Rig Mode
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (!editModeRef.current) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(
        jointMarkersRef.current.map((j) => j.dot),
        false
      );
      if (hits.length > 0) {
        const hitObj = hits[0].object as THREE.Mesh;
        const jName = hitObj.userData?.jointName as string;
        if (jName) {
          selectedNameRef.current = jName;
          setSelectedJoint(jName);
          setSelectedPos(gltfToBlender(hitObj.position));
          tControls.attach(hitObj);
        }
      }
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);

    const loader = new GLTFLoader();
    loader.load(
      "/models/character_rebuilt.glb?v=13",
      (gltf) => {
        const root = gltf.scene;
        scene.add(root);

        const skelHelper = new THREE.SkeletonHelper(root);
        skelHelper.visible = false;
        scene.add(skelHelper);
        skeletonHelperRef.current = skelHelper;

        const keyJoints: Array<{ match: string; color: number; radius: number }> = [
          { match: "UpperArm", color: 0xef4444, radius: 0.020 }, // Shoulder (red)
          { match: "LowerArm", color: 0xfacc15, radius: 0.018 }, // Elbow (yellow)
          { match: "Hand", color: 0x22d3ee, radius: 0.014 },     // Wrist (cyan)
          { match: "Shoulder", color: 0xf97316, radius: 0.016 }, // Clavicle root (orange)
          { match: "UpperLeg", color: 0x4ade80, radius: 0.016 }, // Hip
          { match: "LowerLeg", color: 0x4ade80, radius: 0.015 }, // Knee
          { match: "Foot", color: 0x4ade80, radius: 0.013 },     // Ankle
        ];
        const markers: JointMarker[] = [];
        root.traverse((obj) => {
          if ((obj as THREE.Bone).isBone) {
            const spec = keyJoints.find(
              (k) =>
                obj.name.endsWith(k.match) &&
                !obj.name.includes("Thumb") &&
                !obj.name.includes("Index") &&
                !obj.name.includes("Middle") &&
                !obj.name.includes("Ring") &&
                !obj.name.includes("Little")
            );
            if (spec) {
              const dot = new THREE.Mesh(
                new THREE.SphereGeometry(spec.radius, 12, 12),
                new THREE.MeshBasicMaterial({
                  color: spec.color,
                  depthTest: false,
                  transparent: true,
                  opacity: 0.94,
                })
              );
              dot.renderOrder = 999;
              dot.visible = false;
              dot.userData = { jointName: obj.name, isCustom: false };
              obj.getWorldPosition(dot.position);
              scene.add(dot);
              markers.push({ name: obj.name, isCustom: false, bone: obj, dot });
            }
          }
        });
        jointMarkersRef.current = markers;

        const mMeshes: THREE.Mesh[] = [];
        const mNames = new Set<string>();
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
              mMeshes.push(mesh);
              Object.keys(mesh.morphTargetDictionary).forEach((k) => mNames.add(k));
            }
          }
        });
        morphMeshesRef.current = mMeshes;
        const sortedMorphs = Array.from(mNames);
        setMorphNames(sortedMorphs);
        const initMorphs: Record<string, number> = {};
        sortedMorphs.forEach((n) => (initMorphs[n] = 0));
        setMorphValues(initMorphs);

        const mixer = new THREE.AnimationMixer(root);
        mixerRef.current = mixer;

        const map = new Map<string, THREE.AnimationAction>();
        const foundNames: string[] = [];
        for (const clip of gltf.animations) {
          const action = mixer.clipAction(clip);
          map.set(clip.name, action);
          foundNames.push(clip.name);
        }
        actionsRef.current = map;

        foundNames.sort((a, b) => {
          const ia = PREFERRED_ORDER.indexOf(a);
          const ib = PREFERRED_ORDER.indexOf(b);
          if (ia !== -1 && ib !== -1) return ia - ib;
          if (ia !== -1) return -1;
          if (ib !== -1) return 1;
          return a.localeCompare(b);
        });
        setClips(foundNames);

        const defaultClip = foundNames.includes("Idle") ? "Idle" : foundNames[0];
        if (defaultClip) {
          playClip(defaultClip);
          setStatus(`โหลดสำเร็จ (${foundNames.length} ท่า | ${markers.length} จุดกระดูก)`);
        }
      },
      undefined,
      (err) => {
        console.error(err);
        setStatus(`โหลดไม่สำเร็จ: ${String(err)}`);
      }
    );

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    const clock = new THREE.Clock();
    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = clock.getDelta();
      if (mixerRef.current && playingRef.current && currentActionRef.current) {
        mixerRef.current.update(dt * speedRef.current);
        const dur = currentActionRef.current.getClip().duration || 1;
        setProgress(currentActionRef.current.time % dur);
      }
      // Only auto-sync dots to animated bones when NOT in Edit Rig Mode
      if (!editModeRef.current && skeletonHelperRef.current?.visible) {
        for (const j of jointMarkersRef.current) {
          if (!j.isCustom && j.bone) {
            j.bone.getWorldPosition(j.dot.position);
          }
        }
      }
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      tControls.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div style={{ display: "flex", width: "100vw", height: "100vh", background: "#0b1120", color: "#f1f5f9", fontFamily: "system-ui, sans-serif", overflow: "hidden" }}>
      {/* Left 3D Viewport */}
      <div style={{ flex: 1, position: "relative", minWidth: 0 }}>
        <div ref={mountRef} style={{ width: "100%", height: "100%" }} />
        <div style={{ position: "absolute", top: 14, left: 16, background: "rgba(15,23,42,0.85)", padding: "8px 14px", borderRadius: 10, border: "1px solid rgba(148,163,184,0.25)", fontSize: 13 }}>
          <div style={{ fontWeight: 700, color: "#fbbf24" }}>3D Animation & Rig Editor</div>
          <div style={{ color: "#cbd5e1", fontSize: 12, marginTop: 2 }}>{status}</div>
          <div style={{ color: "#94a3b8", fontSize: 11, marginTop: 2 }}>
            {editMode ? "คลิกจุดสีแล้วลากแกน XYZ เพื่อย้ายตำแหน่งกระดูก" : "ลากเมาส์หมุน 360° • เลื่อนลูกกลิ้งซูม • คลิกขวาเลื่อนมุม"}
          </div>
        </div>
        <div style={{ position: "absolute", top: 14, right: 16 }}>
          <a href="/game" style={{ background: "rgba(30,41,59,0.9)", color: "#e2e8f0", padding: "8px 14px", borderRadius: 8, textDecoration: "none", fontSize: 13, border: "1px solid rgba(148,163,184,0.3)" }}>
            ← กลับไปหน้าเกม
          </a>
        </div>
      </div>

      {/* Right Control Panel */}
      <aside style={{ width: 355, height: "100vh", overflowY: "auto", background: "#111827", borderLeft: "1px solid #1f2937", padding: 16, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 14 }}>
        {/* Interactive Bone Editor Section */}
        <section style={{ background: "#172033", padding: 12, borderRadius: 10, border: editMode ? "1px solid #fbbf24" : "1px solid #334155" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#fbbf24", marginBottom: 8 }}>แก้ไขจุดกระดูกเอง (ส่งกลับ Blender)</div>
          <button
            onClick={() => {
              const next = !editMode;
              setEditMode(next);
              if (next) {
                playClip("Idle");
                setIsPlaying(false);
              }
            }}
            style={{ width: "100%", padding: "8px 10px", borderRadius: 6, border: "none", background: editMode ? "#f59e0b" : "#334155", color: editMode ? "#111827" : "#f8fafc", fontWeight: 700, fontSize: 12, cursor: "pointer", marginBottom: 8 }}
          >
            {editMode ? "✏️ กำลังเปิดโหมดแก้จุดกระดูก" : "✏️ เปิดโหมดแก้จุดกระดูก"}
          </button>

          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#cbd5e1", marginBottom: 8, cursor: "pointer" }}>
            <input type="checkbox" checked={mirrorLR} onChange={(e) => setMirrorLR(e.target.checked)} />
            สมมาตรซ้าย–ขวา (Mirror L/R)
          </label>

          {selectedJoint && selectedPos && (
            <div style={{ fontSize: 11, background: "#0f172a", padding: 8, borderRadius: 6, marginBottom: 8, color: "#e2e8f0" }}>
              <div style={{ fontWeight: 700, color: "#38bdf8" }}>{selectedJoint}</div>
              <div>Blender Z-up: ({selectedPos[0].toFixed(3)}, {selectedPos[1].toFixed(3)}, {selectedPos[2].toFixed(3)})</div>
            </div>
          )}

          <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="ชื่อจุดใหม่"
              style={{ flex: 1, padding: "6px 8px", borderRadius: 6, border: "1px solid #475569", background: "#0f172a", color: "#f8fafc", fontSize: 11 }}
            />
            <button
              onClick={handleAddCustomJoint}
              style={{ padding: "6px 10px", borderRadius: 6, border: "none", background: "#a855f7", color: "#fff", fontWeight: 700, fontSize: 11, cursor: "pointer", whiteSpace: "nowrap" }}
            >
              + เพิ่มจุด
            </button>
          </div>

          <button
            onClick={handleSaveToBlender}
            style={{ width: "100%", padding: "8px 10px", borderRadius: 6, border: "none", background: "#16a34a", color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer" }}
          >
            💾 บันทึกพิกัดให้ Blender
          </button>

          {saveMsg && <div style={{ fontSize: 11, color: "#fde68a", marginTop: 6 }}>{saveMsg}</div>}
          <div style={{ fontSize: 10, color: "#94a3b8", marginTop: 6 }}>
            สีจุด: <span style={{ color: "#f97316" }}>● ไหปลาร้า</span> <span style={{ color: "#ef4444" }}>● ไหล่</span> <span style={{ color: "#facc15" }}>● ศอก</span> <span style={{ color: "#22d3ee" }}>● ข้อมือ</span> <span style={{ color: "#e879f9" }}>● จุดเพิ่มเอง</span>
          </div>
        </section>

        {/* Animation Selector */}
        <section>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#93c5fd", marginBottom: 8 }}>เลือกท่าทาง (Animations)</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {clips.map((c) => (
              <button
                key={c}
                onClick={() => playClip(c)}
                style={{
                  padding: "7px 8px",
                  borderRadius: 6,
                  border: activeClip === c ? "1px solid #fbbf24" : "1px solid #334155",
                  background: activeClip === c ? "#1e3a8a" : "#1e293b",
                  color: activeClip === c ? "#fef3c7" : "#e2e8f0",
                  fontSize: 12,
                  cursor: "pointer",
                  textAlign: "left",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {c}
              </button>
            ))}
          </div>
        </section>

        {/* Playback Controls */}
        <section style={{ background: "#1e293b", padding: 12, borderRadius: 10 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <button
              onClick={() => setIsPlaying((p) => !p)}
              style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: "none", background: isPlaying ? "#dc2626" : "#16a34a", color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer" }}
            >
              {isPlaying ? "⏸ หยุด (Pause)" : "▶ เล่น (Play)"}
            </button>
            <button
              onClick={() => setShowSkeleton((s) => !s)}
              style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid #475569", background: showSkeleton ? "#0284c7" : "#0f172a", color: "#fff", fontSize: 12, cursor: "pointer" }}
            >
              {showSkeleton ? "ซ่อนกระดูก" : "ดูกระดูก"}
            </button>
          </div>

          <div style={{ fontSize: 11, color: "#cbd5e1", display: "flex", justifyContent: "space-between", marginBottom: 2 }}>
            <span>ไทม์ไลน์ (Scrub)</span>
            <span>{progress.toFixed(2)}s / {duration.toFixed(2)}s</span>
          </div>
          <input type="range" min={0} max={Math.max(duration, 0.01)} step={0.01} value={Math.min(progress, duration)} onChange={(e) => handleScrub(parseFloat(e.target.value))} style={{ width: "100%", marginBottom: 8 }} />

          <div style={{ fontSize: 11, color: "#cbd5e1", display: "flex", justifyContent: "space-between", marginBottom: 2 }}>
            <span>ความเร็ว (Speed)</span>
            <span>{speed.toFixed(1)}x</span>
          </div>
          <input type="range" min={0.1} max={2.0} step={0.1} value={speed} onChange={(e) => setSpeed(parseFloat(e.target.value))} style={{ width: "100%" }} />
        </section>

        {/* Camera Presets */}
        <section>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#93c5fd", marginBottom: 8 }}>มุมกล้องสำเร็จรูป (Camera Presets)</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {Object.entries(CAMERA_PRESETS).map(([key, p]) => (
              <button key={key} onClick={() => setPreset(key)} style={{ padding: "7px 8px", borderRadius: 6, border: "1px solid #334155", background: "#1e293b", color: "#e2e8f0", fontSize: 11, cursor: "pointer" }}>
                {p.label}
              </button>
            ))}
          </div>
        </section>

        {/* Facial Morph Targets */}
        {morphNames.length > 0 && (
          <section>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#93c5fd", marginBottom: 8 }}>ทดสอบสีหน้า (Morph Targets)</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {morphNames.map((n) => (
                <div key={n}>
                  <div style={{ fontSize: 11, color: "#cbd5e1", display: "flex", justifyContent: "space-between" }}>
                    <span>{n}</span>
                    <span>{(morphValues[n] ?? 0).toFixed(2)}</span>
                  </div>
                  <input type="range" min={0} max={1} step={0.05} value={morphValues[n] ?? 0} onChange={(e) => handleMorphChange(n, parseFloat(e.target.value))} style={{ width: "100%" }} />
                </div>
              ))}
            </div>
          </section>
        )}
      </aside>
    </div>
  );
}
