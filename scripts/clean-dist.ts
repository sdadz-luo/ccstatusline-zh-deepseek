import { rmSync } from 'node:fs';

// bun build does not empty outdir; remove old hashed chunks so the shipped dist
// contains only this build's output.
rmSync('dist', { recursive: true, force: true });
