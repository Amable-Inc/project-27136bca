'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

const BLOCK_SIZE = 1;
const WORLD_WIDTH = 32;
const WORLD_DEPTH = 32;
const RENDER_DISTANCE = 16;

interface Block {
  type: 'grass' | 'dirt' | 'stone' | 'wood' | 'leaves';
  x: number;
  y: number;
  z: number;
}

export default function MinecraftGame() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const [selectedBlock, setSelectedBlock] = useState<'grass' | 'dirt' | 'stone' | 'wood' | 'leaves'>('grass');

  useEffect(() => {
    if (!containerRef.current) return;

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.Fog(0x87ceeb, 0, RENDER_DISTANCE * 2);

    const camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    camera.position.set(WORLD_WIDTH / 2, 20, WORLD_DEPTH / 2);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    containerRef.current.appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(50, 100, 50);
    directionalLight.castShadow = true;
    directionalLight.shadow.camera.left = -50;
    directionalLight.shadow.camera.right = 50;
    directionalLight.shadow.camera.top = 50;
    directionalLight.shadow.camera.bottom = -50;
    scene.add(directionalLight);

    // Block materials
    const materials = {
      grass: new THREE.MeshLambertMaterial({ color: 0x5cb85c }),
      dirt: new THREE.MeshLambertMaterial({ color: 0x8b4513 }),
      stone: new THREE.MeshLambertMaterial({ color: 0x808080 }),
      wood: new THREE.MeshLambertMaterial({ color: 0xdeb887 }),
      leaves: new THREE.MeshLambertMaterial({ color: 0x228b22 }),
    };

    // World data
    const world: Map<string, Block> = new Map();
    const blockMeshes: Map<string, THREE.Mesh> = new Map();

    // Generate terrain using Perlin-like noise
    function generateHeight(x: number, z: number): number {
      const scale = 0.1;
      const height = Math.sin(x * scale) * Math.cos(z * scale) * 5 + 10;
      return Math.floor(height);
    }

    function getBlockKey(x: number, y: number, z: number): string {
      return `${x},${y},${z}`;
    }

    function addBlock(x: number, y: number, z: number, type: Block['type']) {
      const key = getBlockKey(x, y, z);
      if (world.has(key)) return;

      const geometry = new THREE.BoxGeometry(BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE);
      const mesh = new THREE.Mesh(geometry, materials[type]);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);

      world.set(key, { type, x, y, z });
      blockMeshes.set(key, mesh);
    }

    function removeBlock(x: number, y: number, z: number) {
      const key = getBlockKey(x, y, z);
      const mesh = blockMeshes.get(key);
      if (mesh) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        blockMeshes.delete(key);
        world.delete(key);
      }
    }

    // Generate initial terrain
    for (let x = 0; x < WORLD_WIDTH; x++) {
      for (let z = 0; z < WORLD_DEPTH; z++) {
        const height = generateHeight(x, z);
        
        // Top layer - grass
        addBlock(x, height, z, 'grass');
        
        // Dirt layers
        for (let y = height - 1; y >= height - 3 && y >= 0; y--) {
          addBlock(x, y, z, 'dirt');
        }
        
        // Stone layers
        for (let y = height - 4; y >= 0; y--) {
          addBlock(x, y, z, 'stone');
        }

        // Random trees
        if (Math.random() > 0.98 && height > 8) {
          // Tree trunk
          for (let y = height + 1; y <= height + 4; y++) {
            addBlock(x, y, z, 'wood');
          }
          // Tree leaves
          for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
              for (let dy = 0; dy <= 2; dy++) {
                if (x + dx >= 0 && x + dx < WORLD_WIDTH && z + dz >= 0 && z + dz < WORLD_DEPTH) {
                  addBlock(x + dx, height + 4 + dy, z + dz, 'leaves');
                }
              }
            }
          }
        }
      }
    }

    // Camera controls
    let moveForward = false;
    let moveBackward = false;
    let moveLeft = false;
    let moveRight = false;
    let canJump = false;

    const velocity = new THREE.Vector3();
    const direction = new THREE.Vector3();
    const euler = new THREE.Euler(0, 0, 0, 'YXZ');

    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    // Pointer lock
    const pointerLockChange = () => {
      setIsPointerLocked(document.pointerLockElement === renderer.domElement);
    };

    document.addEventListener('pointerlockchange', pointerLockChange);
    
    renderer.domElement.addEventListener('click', () => {
      renderer.domElement.requestPointerLock();
    });

    const onMouseMove = (event: MouseEvent) => {
      if (document.pointerLockElement !== renderer.domElement) return;

      const movementX = event.movementX || 0;
      const movementY = event.movementY || 0;

      euler.setFromQuaternion(camera.quaternion);
      euler.y -= movementX * 0.002;
      euler.x -= movementY * 0.002;
      euler.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, euler.x));
      camera.quaternion.setFromEuler(euler);
    };

    const onMouseDown = (event: MouseEvent) => {
      if (document.pointerLockElement !== renderer.domElement) return;

      raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
      const intersects = raycaster.intersectObjects(Array.from(blockMeshes.values()));

      if (intersects.length > 0) {
        const intersect = intersects[0];
        const blockPos = intersect.object.position;

        if (event.button === 0) {
          // Left click - remove block
          removeBlock(blockPos.x, blockPos.y, blockPos.z);
        } else if (event.button === 2) {
          // Right click - place block
          const normal = intersect.face?.normal;
          if (normal) {
            const newPos = blockPos.clone().add(normal);
            addBlock(newPos.x, newPos.y, newPos.z, selectedBlock);
          }
        }
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      switch (event.code) {
        case 'KeyW':
          moveForward = true;
          break;
        case 'KeyS':
          moveBackward = true;
          break;
        case 'KeyA':
          moveLeft = true;
          break;
        case 'KeyD':
          moveRight = true;
          break;
        case 'Space':
          if (canJump) velocity.y += 10;
          canJump = false;
          break;
        case 'Digit1':
          setSelectedBlock('grass');
          break;
        case 'Digit2':
          setSelectedBlock('dirt');
          break;
        case 'Digit3':
          setSelectedBlock('stone');
          break;
        case 'Digit4':
          setSelectedBlock('wood');
          break;
        case 'Digit5':
          setSelectedBlock('leaves');
          break;
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      switch (event.code) {
        case 'KeyW':
          moveForward = false;
          break;
        case 'KeyS':
          moveBackward = false;
          break;
        case 'KeyA':
          moveLeft = false;
          break;
        case 'KeyD':
          moveRight = false;
          break;
      }
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('contextmenu', (e) => e.preventDefault());

    // Animation loop
    const clock = new THREE.Clock();

    function animate() {
      requestAnimationFrame(animate);

      const delta = clock.getDelta();

      if (document.pointerLockElement === renderer.domElement) {
        velocity.x -= velocity.x * 10.0 * delta;
        velocity.z -= velocity.z * 10.0 * delta;
        velocity.y -= 25.0 * delta; // Gravity

        direction.z = Number(moveForward) - Number(moveBackward);
        direction.x = Number(moveRight) - Number(moveLeft);
        direction.normalize();

        if (moveForward || moveBackward) velocity.z -= direction.z * 50.0 * delta;
        if (moveLeft || moveRight) velocity.x -= direction.x * 50.0 * delta;

        // Simple collision detection
        const nextPos = camera.position.clone();
        camera.getWorldDirection(direction);
        const forward = new THREE.Vector3(direction.x, 0, direction.z).normalize();
        const right = new THREE.Vector3().crossVectors(camera.up, forward).normalize();

        nextPos.add(forward.multiplyScalar(-velocity.z * delta));
        nextPos.add(right.multiplyScalar(-velocity.x * delta));
        nextPos.y += velocity.y * delta;

        // Check if on ground
        const groundKey = getBlockKey(
          Math.floor(camera.position.x),
          Math.floor(camera.position.y - 2),
          Math.floor(camera.position.z)
        );

        if (world.has(groundKey) || camera.position.y <= 1) {
          velocity.y = 0;
          nextPos.y = Math.max(nextPos.y, camera.position.y);
          canJump = true;
        }

        camera.position.copy(nextPos);

        // Keep camera above ground
        if (camera.position.y < 2) {
          camera.position.y = 2;
          velocity.y = 0;
          canJump = true;
        }
      }

      renderer.render(scene, camera);
    }

    animate();

    // Handle window resize
    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    window.addEventListener('resize', handleResize);

    // Cleanup
    return () => {
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('pointerlockchange', pointerLockChange);
      containerRef.current?.removeChild(renderer.domElement);
      renderer.dispose();
    };
  }, [selectedBlock]);

  return (
    <div ref={containerRef} className="relative w-full h-full">
      {!isPointerLocked && (
        <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 text-white pointer-events-none">
          <div className="text-center bg-black bg-opacity-75 p-8 rounded-lg">
            <h1 className="text-4xl font-bold mb-4">Minecraft Clone</h1>
            <p className="text-xl mb-2">Click to play</p>
            <div className="text-sm mt-4 space-y-1">
              <p>WASD - Move</p>
              <p>Space - Jump</p>
              <p>Mouse - Look around</p>
              <p>Left Click - Break block</p>
              <p>Right Click - Place block</p>
              <p>1-5 - Select block type</p>
            </div>
          </div>
        </div>
      )}
      {isPointerLocked && (
        <div className="absolute top-4 left-4 bg-black bg-opacity-75 text-white p-4 rounded">
          <p className="font-bold mb-2">Selected Block:</p>
          <div className="flex gap-2">
            {(['grass', 'dirt', 'stone', 'wood', 'leaves'] as const).map((type, i) => (
              <div
                key={type}
                className={`w-12 h-12 border-2 flex items-center justify-center ${
                  selectedBlock === type ? 'border-white' : 'border-gray-600'
                }`}
                style={{
                  backgroundColor:
                    type === 'grass'
                      ? '#5cb85c'
                      : type === 'dirt'
                      ? '#8b4513'
                      : type === 'stone'
                      ? '#808080'
                      : type === 'wood'
                      ? '#deb887'
                      : '#228b22',
                }}
              >
                <span className="text-xs">{i + 1}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {isPointerLocked && (
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
          <div className="w-4 h-4 border-2 border-white"></div>
        </div>
      )}
    </div>
  );
}
