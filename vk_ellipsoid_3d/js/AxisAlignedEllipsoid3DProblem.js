import { Vector } from './Vector.js';

export class AxisAlignedEllipsoid3DProblem {
    constructor(points) {
        this.rawPoints = points;
        this.maxX2 = 0.0;
        this.maxY2 = 0.0;
        this.maxZ2 = 0.0;

        for (const p of points) {
            this.maxX2 = Math.max(this.maxX2, p.x * p.x);
            this.maxY2 = Math.max(this.maxY2, p.y * p.y);
            this.maxZ2 = Math.max(this.maxZ2, p.z * p.z);
        }
    }

    isValid() {
        return this.rawPoints.length >= 3 &&
               this.maxX2 > 1e-12 &&
               this.maxY2 > 1e-12 &&
               this.maxZ2 > 1e-12;
    }

    getDimension() {
        return 3; // q = 3: [1/a^2, 1/b^2, 1/c^2]
    }

    getInitialEllipsoid(center, shapeMatrix) {
        const u1 = 1.0 / this.maxX2;
        const u2 = 1.0 / this.maxY2;
        const u3 = 1.0 / this.maxZ2;

        center.set(0, 0.5 * u1);
        center.set(1, 0.5 * u2);
        center.set(2, 0.5 * u3);

        const r1 = 0.5 * u1;
        const r2 = 0.5 * u2;
        const r3 = 0.5 * u3;

        // Коэффициент 3.0 гарантирует накрытие 3D-параллелепипеда [0, u1] x [0, u2] x [0, u3]
        shapeMatrix.set(0, 0, 3.0 * r1 * r1);
        shapeMatrix.set(1, 1, 3.0 * r2 * r2);
        shapeMatrix.set(2, 2, 3.0 * r3 * r3);
    }

    evaluateOracle(beta) {
        const b1 = beta.get(0);
        const b2 = beta.get(1);
        const b3 = beta.get(2);

        if (b1 <= 1e-14) {
            const g = new Vector(3, 0.0); g.set(0, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }
        if (b2 <= 1e-14) {
            const g = new Vector(3, 0.0); g.set(1, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }
        if (b3 <= 1e-14) {
            const g = new Vector(3, 0.0); g.set(2, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        let maxViolation = 0.0;
        let violatedIdx = -1;

        for (let i = 0; i < this.rawPoints.length; i++) {
            const p = this.rawPoints[i];
            const val = p.x * p.x * b1 + p.y * p.y * b2 + p.z * p.z * b3 - 1.0;
            if (val > maxViolation) {
                maxViolation = val;
                violatedIdx = i;
            }
        }

        if (violatedIdx !== -1) {
            const p = this.rawPoints[violatedIdx];
            const g = new Vector(3, 0.0);
            g.set(0, p.x * p.x);
            g.set(1, p.y * p.y);
            g.set(2, p.z * p.z);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        const phi = b1 * b2 * b3;
        const g = new Vector(3, 0.0);
        g.set(0, -(b2 * b3));
        g.set(1, -(b1 * b3));
        g.set(2, -(b1 * b2));

        return { isFeasible: true, objectiveValue: phi, cutNormal: g };
    }

    projectToBoundary(beta) {
        const raw = this.decodeSolution(beta);
        if (!raw) return null;

        const a2 = raw.semiAxisA * raw.semiAxisA;
        const b2 = raw.semiAxisB * raw.semiAxisB;
        const c2 = raw.semiAxisC * raw.semiAxisC;

        let maxNormSq = 0.0;
        for (const p of this.rawPoints) {
            const dSq = (p.x * p.x) / a2 + (p.y * p.y) / b2 + (p.z * p.z) / c2;
            if (dSq > maxNormSq) maxNormSq = dSq;
        }
        if (maxNormSq <= 1e-12) return null;

        const s = Math.sqrt(maxNormSq);
        const a = raw.semiAxisA * s;
        const b = raw.semiAxisB * s;
        const c = raw.semiAxisC * s;

        return {
            center: { x: 0.0, y: 0.0, z: 0.0 },
            semiAxisA: a,
            semiAxisB: b,
            semiAxisC: c,
            axes: raw.axes,
            volume: (4.0 / 3.0) * Math.PI * a * b * c
        };
    }

    decodeSolution(beta) {
        if (!beta || beta.get(0) <= 1e-14 || beta.get(1) <= 1e-14 || beta.get(2) <= 1e-14) {
            return null;
        }
        const a = 1.0 / Math.sqrt(beta.get(0));
        const b = 1.0 / Math.sqrt(beta.get(1));
        const c = 1.0 / Math.sqrt(beta.get(2));

        return {
            center: { x: 0.0, y: 0.0, z: 0.0 },
            semiAxisA: a,
            semiAxisB: b,
            semiAxisC: c,
            axes: [
                [1.0, 0.0, 0.0],
                [0.0, 1.0, 0.0],
                [0.0, 0.0, 1.0]
            ],
            volume: (4.0 / 3.0) * Math.PI * a * b * c
        };
    }
}
