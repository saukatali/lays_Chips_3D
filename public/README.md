# Optional Production Assets

This folder accepts optimized production assets when available:

- `public/packs/<slug>.webp` (or `.jpg`): Unwrapped 1024x1536 Lay's packaging artwork mapped onto 3D bags.
- `public/models/<name>.glb`: Optimized GLTF/GLB ingredient & chip models (512px WebP + meshopt).
- `public/textures/<name>.webp`: Additional surface textures or HDR environment maps.
- `public/fonts/`: Local font overrides if needed.

When external files are absent, the application cleanly generates procedural Three.js geometries, textures, and studio PMREM lighting fallbacks.

