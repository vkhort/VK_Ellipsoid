import { Vector } from './Vector.js';

export class ShiftedAxisEllipseProblem {
    constructor(points) {
        this.centroid = { x: 0.0, y: 0.0 };
        this.points = [];
        this.maxR2 = 0.0;

        if (points.length > 0) {
            let sx = 0.0, sy = 0.0;
            for (const p of points) { sx += p.x; sy += p.y; }
            this.centroid = { x: sx / points.length, y: sy / points.length };

            for (const p of points) {
                const dx = p.x - this.centroid.x;
                const dy = p.y - this.centroid.y;
                this.points.push({ x: dx, y: dy });
                this.maxR2 = Math.max(this.maxR2, dx * dx + dy * dy);
            }
        }
    }

    isValid() {
        let spanX = false, spanY = false;
        for (const p of this.points) {
            if (Math.abs(p.x) > 1e-9) spanX = true;
            if (Math.abs(p.y) > 1e-9) spanY = true;
        }
        return this.points.length >= 2 && spanX && spanY;
    }

    getDimension() { return 4; } // [B11, B22, b1, b2]

    getInitialEllipsoid(center, shapeMatrix) {
        const R = Math.sqrt(this.maxR2);
        const b0 = 1.0 / (R * R);
        center.set(0, b0);
        center.set(1, b0);
        center.set(2, 0.0);
        center.set(3, 0.0);

        const rMin = R * 0.1;
        const boundB = 2.0 / (rMin * rMin);
        const boundb = 2.0 / rMin;
        const radSq = 2.0 * boundB * boundB + 2.0 * boundb * boundb;

        for (let i = 0; i < 4; i++) shapeMatrix.set(i, i, radSq);
    }

    evaluateOracle(beta) {
        const B11 = beta.get(0);
        const B22 = beta.get(1);
        const b1  = beta.get(2);
        const b2  = beta.get(3);

        if (B11 <= 1e-12) {
            const g = new Vector(4, 0.0); g.set(0, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }
        if (B22 <= 1e-12) {
            const g = new Vector(4, 0.0); g.set(1, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        let maxViolation = 0.0;
        let violatedIdx = -1;
        for (let i = 0; i < this.points.length; i++) {
            const x = this.points[i].x, y = this.points[i].y;
            const val = x * x * B11 + y * y * B22 + 2.0 * x * b1 + 2.0 * y * b2 - 1.0;
            if (val > maxViolation) { maxViolation = val; violatedIdx = i; }
        }

        if (violatedIdx !== -1) {
            const x = this.points[violatedIdx].x, y = this.points[violatedIdx].y;
            const g = new Vector(4, 0.0);
            g.set(0, x * x); g.set(1, y * y); g.set(2, 2.0 * x); g.set(3, 2.0 * y);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        // Частный случай формулы (1.4) при B12 = 0:
        // det(B) = B11*B22, D = B11*B22 + b1^2*B22 + b2^2*B11
        const detB = B11 * B22;
        const D = detB + b1 * b1 * B22 + b2 * b2 * B11;
        const phi = (detB * detB * detB) / (D * D);

        const dDet = [B22, B11, 0.0, 0.0];
        const dD = [B22 + b2 * b2, B11 + b1 * b1, 2.0 * b1 * B22, 2.0 * b2 * B11];

        const g = new Vector(4, 0.0);
        for (let k = 0; k < 4; k++) {
            g.set(k, -(3.0 * D * dDet[k] - 2.0 * detB * dD[k]));
        }
        return { isFeasible: true, objectiveValue: phi, cutNormal: g };
    }

    decodeSolution(beta) {
        if (!beta) return null;
        const B11 = beta.get(0), B22 = beta.get(1);
        const b1 = beta.get(2), b2 = beta.get(3);
        if (B11 <= 1e-12 || B22 <= 1e-12) return null;

        const ax = -b1 / B11;
        const ay = -b2 / B22;
        const k = 1.0 + (b1 * b1) / B11 + (b2 * b2) / B22;
        if (k <= 1e-12) return null;

        const a = Math.sqrt(k / B11);
        const b = Math.sqrt(k / B22);

        return {
            centerX: ax + this.centroid.x,
            centerY: ay + this.centroid.y,
            semiAxisA: a,
            semiAxisB: b,
            angleRad: 0.0,
            angleDeg: 0.0,
            area: Math.PI * a * b
        };
    }
}
