import { Vector } from './Vector.js';

export class AxisAlignedEllipseProblem {
    constructor(points) {
        this.points = points;
        this.maxX2 = 0.0;
        this.maxY2 = 0.0;

        for (const p of this.points) {
            this.maxX2 = Math.max(this.maxX2, p.x * p.x);
            this.maxY2 = Math.max(this.maxY2, p.y * p.y);
        }
    }

    isValid() {
        return this.points.length >= 2 && this.maxX2 > 1e-12 && this.maxY2 > 1e-12;
    }

    getDimension() {
        return 2;
    }

    getInitialEllipsoid(center, shapeMatrix) {
        const upper1 = 1.0 / this.maxX2;
        const upper2 = 1.0 / this.maxY2;

        center.set(0, 0.5 * upper1);
        center.set(1, 0.5 * upper2);

        const r1 = 0.5 * upper1;
        const r2 = 0.5 * upper2;

        shapeMatrix.set(0, 0, 2.0 * r1 * r1);
        shapeMatrix.set(1, 1, 2.0 * r2 * r2);
    }

    evaluateOracle(beta) {
        const b1 = beta.get(0);
        const b2 = beta.get(1);

        if (b1 <= 1e-14) {
            const g = new Vector(2, 0.0);
            g.set(0, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }
        if (b2 <= 1e-14) {
            const g = new Vector(2, 0.0);
            g.set(1, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        let maxViolation = 0.0;
        let violatedIdx = -1;

        for (let i = 0; i < this.points.length; i++) {
            const p = this.points[i];
            const val = p.x * p.x * b1 + p.y * p.y * b2 - 1.0;
            if (val > maxViolation) {
                maxViolation = val;
                violatedIdx = i;
            }
        }

        if (violatedIdx !== -1) {
            const p = this.points[violatedIdx];
            const g = new Vector(2, 0.0);
            g.set(0, p.x * p.x);
            g.set(1, p.y * p.y);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        const phi = b1 * b2;
        const g = new Vector(2, 0.0);
        g.set(0, -b2);
        g.set(1, -b1);

        return { isFeasible: true, objectiveValue: phi, cutNormal: g };
    }

    decodeSolution(beta) {
        if (!beta || beta.get(0) <= 0 || beta.get(1) <= 0) {
            return null;
        }
        const a = 1.0 / Math.sqrt(beta.get(0));
        const b = 1.0 / Math.sqrt(beta.get(1));
        return {
            centerX: 0.0,
            centerY: 0.0,
            semiAxisA: a,
            semiAxisB: b,
            angleRad: 0.0,
            angleDeg: 0.0,
            area: Math.PI * a * b
        };
    }
}
