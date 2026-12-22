import { Vector } from './Vector.js';

export class CenteredRotatedEllipseProblem {
    constructor(points) {
        this.points = points;
        this.maxR2 = 0.0;
        for (const p of points) {
            this.maxR2 = Math.max(this.maxR2, p.x * p.x + p.y * p.y);
        }
    }

    isValid() {
        if (this.points.length < 2 || this.maxR2 < 1e-12) return false;
        const p0 = this.points[0];
        for (let i = 1; i < this.points.length; i++) {
            const cross = Math.abs(p0.x * this.points[i].y - p0.y * this.points[i].x);
            if (cross > 1e-9) return true; // Не все точки на одной прямой через (0,0)
        }
        return false;
    }

    getDimension() { return 3; } // [B11, B12, B22]

    getInitialEllipsoid(center, shapeMatrix) {
        const R = Math.sqrt(this.maxR2);
        const b0 = 1.0 / (R * R);
        center.set(0, b0);
        center.set(1, 0.0);
        center.set(2, b0);

        const rMin = R * 0.1;
        const boundB = 2.0 / (rMin * rMin);
        const radSq = 3.0 * boundB * boundB;
        for (let i = 0; i < 3; i++) shapeMatrix.set(i, i, radSq);
    }

    evaluateOracle(beta) {
        const B11 = beta.get(0);
        const B12 = beta.get(1);
        const B22 = beta.get(2);

        if (B11 <= 1e-12) {
            const g = new Vector(3, 0.0); g.set(0, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        const detB = B11 * B22 - B12 * B12;
        if (detB <= 1e-12) {
            const g = new Vector(3, 0.0);
            g.set(0, -B22); g.set(1, 2.0 * B12); g.set(2, -B11);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        let maxViolation = 0.0;
        let violatedIdx = -1;
        for (let i = 0; i < this.points.length; i++) {
            const x = this.points[i].x, y = this.points[i].y;
            const val = x * x * B11 + 2.0 * x * y * B12 + y * y * B22 - 1.0;
            if (val > maxViolation) { maxViolation = val; violatedIdx = i; }
        }

        if (violatedIdx !== -1) {
            const x = this.points[violatedIdx].x, y = this.points[violatedIdx].y;
            const g = new Vector(3, 0.0);
            g.set(0, x * x); g.set(1, 2.0 * x * y); g.set(2, y * y);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        // При b = 0 формула (1.4) сводится к максимизации det(B)
        const g = new Vector(3, 0.0);
        g.set(0, -B22);
        g.set(1, 2.0 * B12);
        g.set(2, -B11);

        return { isFeasible: true, objectiveValue: detB, cutNormal: g };
    }

    decodeSolution(beta) {
        if (!beta) return null;
        const B11 = beta.get(0), B12 = beta.get(1), B22 = beta.get(2);
        const detB = B11 * B22 - B12 * B12;
        if (B11 <= 1e-12 || detB <= 1e-12) return null;

        const trace = B11 + B22;
        const disc = Math.sqrt(Math.max(0.0, (B11 - B22) * (B11 - B22) + 4.0 * B12 * B12));
        const lambdaMin = 0.5 * (trace - disc);
        const lambdaMax = 0.5 * (trace + disc);
        if (lambdaMin <= 1e-12 || lambdaMax <= 1e-12) return null;

        const a = 1.0 / Math.sqrt(lambdaMin);
        const b = 1.0 / Math.sqrt(lambdaMax);
//        const angleRad = 0.5 * Math.atan2(2.0 * B12, B11 - B22);
        // Угол именно БОЛЬШОЙ полуоси (собственного вектора для lambdaMin):
        let angleRad;
        if (Math.abs(B12) > 1e-13) {
            angleRad = Math.atan2(lambdaMin - B11, B12);
        } else {
            angleRad = (B11 <= B22) ? 0.0 : Math.PI / 2;
        }

        return {
            centerX: 0.0,
            centerY: 0.0,
            semiAxisA: a,
            semiAxisB: b,
            angleRad: angleRad,
            angleDeg: angleRad * 180.0 / Math.PI,
            area: Math.PI * a * b
        };
    }

        projectToBoundary(beta) {
        const raw = this.decodeSolution(beta);
        if (!raw) return null;

        const cosA = Math.cos(raw.angleRad);
        const sinA = Math.sin(raw.angleRad);
        const a2 = raw.semiAxisA * raw.semiAxisA;
        const b2 = raw.semiAxisB * raw.semiAxisB;

        let maxNormSq = 0.0;
        for (const p of this.points) {
            const u = p.x * cosA + p.y * sinA;
            const v = -p.x * sinA + p.y * cosA;
            const dSq = (u * u) / a2 + (v * v) / b2;
            if (dSq > maxNormSq) maxNormSq = dSq;
        }

        if (maxNormSq <= 1e-12) return null;
        const s = Math.sqrt(maxNormSq);
        const a = raw.semiAxisA * s;
        const b = raw.semiAxisB * s;

        return {
            centerX: 0.0,
            centerY: 0.0,
            semiAxisA: a,
            semiAxisB: b,
            angleRad: raw.angleRad,
            angleDeg: raw.angleDeg,
            area: Math.PI * a * b
        };
    }

}
