import { Vector } from './Vector.js';

export class ShiftedAxisEllipsoid3DProblem {
    constructor(points) {
        this.rawPoints = points;
        this.centroid = { x: 0.0, y: 0.0, z: 0.0 };
        this.scaleR = 1.0;
        this.points = [];

        if (points.length > 0) {
            let sx = 0.0, sy = 0.0, sz = 0.0;
            for (const p of points) {
                sx += p.x;
                sy += p.y;
                sz += p.z;
            }
            this.centroid = {
                x: sx / points.length,
                y: sy / points.length,
                z: sz / points.length
            };

            let maxR = 0.0;
            for (const p of points) {
                const dx = p.x - this.centroid.x;
                const dy = p.y - this.centroid.y;
                const dz = p.z - this.centroid.z;
                maxR = Math.max(maxR, Math.hypot(dx, dy, dz));
            }
            this.scaleR = maxR > 1e-12 ? maxR : 1.0;

            for (const p of points) {
                this.points.push({
                    x: (p.x - this.centroid.x) / this.scaleR,
                    y: (p.y - this.centroid.y) / this.scaleR,
                    z: (p.z - this.centroid.z) / this.scaleR
                });
            }
        }
    }

    isValid() {
        let spanX = false, spanY = false, spanZ = false;
        for (const p of this.points) {
            if (Math.abs(p.x) > 1e-9) spanX = true;
            if (Math.abs(p.y) > 1e-9) spanY = true;
            if (Math.abs(p.z) > 1e-9) spanZ = true;
        }
        return this.points.length >= 3 && spanX && spanY && spanZ;
    }

    getDimension() {
        return 6; // [B11, B22, B33, b1, b2, b3]
    }

    getInitialEllipsoid(center, shapeMatrix) {
        center.set(0, 1.0);
        center.set(1, 1.0);
        center.set(2, 1.0);
        center.set(3, 0.0);
        center.set(4, 0.0);
        center.set(5, 0.0);

        const boundB = 25.0;
        const boundb = 5.0;
        const radSq = 3.0 * boundB * boundB + 3.0 * boundb * boundb;
        for (let i = 0; i < 6; i++) {
            shapeMatrix.set(i, i, radSq);
        }
    }

    evaluateOracle(beta) {
        const B11 = beta.get(0), B22 = beta.get(1), B33 = beta.get(2);
        const b1  = beta.get(3), b2  = beta.get(4), b3  = beta.get(5);

        if (B11 <= 1e-12) {
            const g = new Vector(6, 0.0); g.set(0, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }
        if (B22 <= 1e-12) {
            const g = new Vector(6, 0.0); g.set(1, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }
        if (B33 <= 1e-12) {
            const g = new Vector(6, 0.0); g.set(2, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        let maxViolation = 0.0;
        let violatedIdx = -1;
        for (let i = 0; i < this.points.length; i++) {
            const x = this.points[i].x, y = this.points[i].y, z = this.points[i].z;
            const val = x * x * B11 + y * y * B22 + z * z * B33 +
                        2.0 * x * b1 + 2.0 * y * b2 + 2.0 * z * b3 - 1.0;
            if (val > maxViolation) {
                maxViolation = val;
                violatedIdx = i;
            }
        }

        if (violatedIdx !== -1) {
            const x = this.points[violatedIdx].x;
            const y = this.points[violatedIdx].y;
            const z = this.points[violatedIdx].z;
            const g = new Vector(6, 0.0);
            g.set(0, x * x); g.set(1, y * y); g.set(2, z * z);
            g.set(3, 2.0 * x); g.set(4, 2.0 * y); g.set(5, 2.0 * z);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        const detB = B11 * B22 * B33;
        const D = detB + b1 * b1 * B22 * B33 + b2 * b2 * B11 * B33 + b3 * b3 * B11 * B22;

        if (D <= 1e-14) {
            const g = new Vector(6, 0.0); g.set(0, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        // Формула (1.4) для n = 3: phi = (det B)^4 / D^3
        const phi = Math.pow(detB, 4) / Math.pow(D, 3);

        const dDet = [B22 * B33, B11 * B33, B11 * B22, 0.0, 0.0, 0.0];
        const dD = [
            B22 * B33 + b2 * b2 * B33 + b3 * b3 * B22,
            B11 * B33 + b1 * b1 * B33 + b3 * b3 * B11,
            B11 * B22 + b1 * b1 * B22 + b2 * b2 * B11,
            2.0 * b1 * B22 * B33,
            2.0 * b2 * B11 * B33,
            2.0 * b3 * B11 * B22
        ];

        const g = new Vector(6, 0.0);
        for (let k = 0; k < 6; k++) {
            const grad_k = 4.0 * D * dDet[k] - 3.0 * detB * dD[k];
            g.set(k, -grad_k);
        }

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
            const dx = p.x - raw.center.x;
            const dy = p.y - raw.center.y;
            const dz = p.z - raw.center.z;
            const dSq = (dx * dx) / a2 + (dy * dy) / b2 + (dz * dz) / c2;
            if (dSq > maxNormSq) maxNormSq = dSq;
        }

        if (maxNormSq <= 1e-12) return null;
        const s = Math.sqrt(maxNormSq);
        const a = raw.semiAxisA * s;
        const b = raw.semiAxisB * s;
        const c = raw.semiAxisC * s;

        return {
            center: raw.center,
            semiAxisA: a,
            semiAxisB: b,
            semiAxisC: c,
            axes: raw.axes,
            volume: (4.0 / 3.0) * Math.PI * a * b * c
        };
    }

    decodeSolution(beta) {
        if (!beta) return null;
        const B11 = beta.get(0), B22 = beta.get(1), B33 = beta.get(2);
        const b1  = beta.get(3), b2  = beta.get(4), b3  = beta.get(5);
        if (B11 <= 1e-12 || B22 <= 1e-12 || B33 <= 1e-12) return null;

        const ax = -b1 / B11;
        const ay = -b2 / B22;
        const az = -b3 / B33;

        const k = 1.0 + (b1 * b1) / B11 + (b2 * b2) / B22 + (b3 * b3) / B33;
        if (k <= 1e-12) return null;

        const a = Math.sqrt(k / B11) * this.scaleR;
        const b = Math.sqrt(k / B22) * this.scaleR;
        const c = Math.sqrt(k / B33) * this.scaleR;

        return {
            center: {
                x: ax * this.scaleR + this.centroid.x,
                y: ay * this.scaleR + this.centroid.y,
                z: az * this.scaleR + this.centroid.z
            },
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
