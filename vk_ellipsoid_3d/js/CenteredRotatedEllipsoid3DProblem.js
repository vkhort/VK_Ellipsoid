import { Vector } from './Vector.js';
import { Matrix } from './Matrix.js';

export class CenteredRotatedEllipsoid3DProblem {
    constructor(points) {
        this.rawPoints = points;
        this.scaleR = 1.0;
        this.points = [];

        if (points.length > 0) {
            let maxR = 0.0;
            for (const p of points) {
                maxR = Math.max(maxR, Math.hypot(p.x, p.y, p.z));
            }
            this.scaleR = maxR > 1e-12 ? maxR : 1.0;

            for (const p of points) {
                this.points.push({
                    x: p.x / this.scaleR,
                    y: p.y / this.scaleR,
                    z: p.z / this.scaleR
                });
            }
        }
    }

    isValid() {
        // Нужны минимум 3 точки, не лежащие в одной плоскости, проходящей через (0,0,0)
        if (this.points.length < 3 || this.scaleR < 1e-12) return false;
        for (let i = 0; i < this.points.length; i++) {
            for (let j = i + 1; j < this.points.length; j++) {
                for (let k = j + 1; k < this.points.length; k++) {
                    const p1 = this.points[i], p2 = this.points[j], p3 = this.points[k];
                    const det = Matrix.detSym3(
                        p1.x, p2.x, p3.x,
                        p2.x, p2.y, p3.y,
                        p3.x, p3.y, p3.z
                    );
                    // Проверяем смешанное произведение векторов (p1, p2, p3)
                    const triple = p1.x * (p2.y * p3.z - p2.z * p3.y) -
                                   p1.y * (p2.x * p3.z - p2.z * p3.x) +
                                   p1.z * (p2.x * p3.y - p2.y * p3.x);
                    if (Math.abs(triple) > 1e-7) return true;
                }
            }
        }
        return false;
    }

    getDimension() {
        return 6; // [B11, B12, B13, B22, B23, B33]
    }

    getInitialEllipsoid(center, shapeMatrix) {
        // Стартовый единичный шар B = I
        center.set(0, 1.0);
        center.set(1, 0.0);
        center.set(2, 0.0);
        center.set(3, 1.0);
        center.set(4, 0.0);
        center.set(5, 1.0);

        const bound = 25.0;
        const radSq = 6.0 * bound * bound;
        for (let i = 0; i < 6; i++) {
            shapeMatrix.set(i, i, radSq);
        }
    }

    evaluateOracle(beta) {
        const B11 = beta.get(0), B12 = beta.get(1), B13 = beta.get(2);
        const B22 = beta.get(3), B23 = beta.get(4), B33 = beta.get(5);

        // 1. Первый главный минор: B11 > 0
        if (B11 <= 1e-12) {
            const g = new Vector(6, 0.0);
            g.set(0, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        // 2. Второй главный минор: B11*B22 - B12^2 > 0
        const m2 = B11 * B22 - B12 * B12;
        if (m2 <= 1e-12) {
            const g = new Vector(6, 0.0);
            g.set(0, -B22);
            g.set(1, 2.0 * B12);
            g.set(3, -B11);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        // 3. Третий главный минор: det(B) > 0 (с алгебраическими дополнениями C_ij)
        const C11 = B22 * B33 - B23 * B23;
        const C12 = -(B12 * B33 - B23 * B13);
        const C13 = B12 * B23 - B22 * B13;
        const detB = B11 * C11 + B12 * C12 + B13 * C13;

        if (detB <= 1e-12) {
            const C22 = B11 * B33 - B13 * B13;
            const C23 = -(B11 * B23 - B12 * B13);
            const C33 = m2;
            const g = new Vector(6, 0.0);
            g.set(0, -C11);
            g.set(1, -2.0 * C12);
            g.set(2, -2.0 * C13);
            g.set(3, -C22);
            g.set(4, -2.0 * C23);
            g.set(5, -C33);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        // 4. Проверка точек многогранника: x * B * x^T <= 1
        let maxViolation = 0.0;
        let violatedIdx = -1;

        for (let i = 0; i < this.points.length; i++) {
            const x = this.points[i].x, y = this.points[i].y, z = this.points[i].z;
            const val = x * x * B11 + 2.0 * x * y * B12 + 2.0 * x * z * B13 +
                        y * y * B22 + 2.0 * y * z * B23 + z * z * B33 - 1.0;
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
            g.set(0, x * x);
            g.set(1, 2.0 * x * y);
            g.set(2, 2.0 * x * z);
            g.set(3, y * y);
            g.set(4, 2.0 * y * z);
            g.set(5, z * z);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        // 5. Точка допустима: максимизируем phi(B) = det(B)
        const C22 = B11 * B33 - B13 * B13;
        const C23 = -(B11 * B23 - B12 * B13);
        const C33 = m2;

        const g = new Vector(6, 0.0);
        g.set(0, -C11);
        g.set(1, -2.0 * C12);
        g.set(2, -2.0 * C13);
        g.set(3, -C22);
        g.set(4, -2.0 * C23);
        g.set(5, -C33);

        return { isFeasible: true, objectiveValue: detB, cutNormal: g };
    }

    projectToBoundary(beta) {
        const raw = this.decodeSolution(beta);
        if (!raw) return null;

        const a2 = raw.semiAxisA * raw.semiAxisA;
        const b2 = raw.semiAxisB * raw.semiAxisB;
        const c2 = raw.semiAxisC * raw.semiAxisC;
        const e0 = raw.axes[0], e1 = raw.axes[1], e2 = raw.axes[2];

        let maxNormSq = 0.0;
        for (const p of this.rawPoints) {
            const u = p.x * e0[0] + p.y * e0[1] + p.z * e0[2];
            const v = p.x * e1[0] + p.y * e1[1] + p.z * e1[2];
            const w = p.x * e2[0] + p.y * e2[1] + p.z * e2[2];
            const dSq = (u * u) / a2 + (v * v) / b2 + (w * w) / c2;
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
        if (!beta) return null;
        const B11 = beta.get(0), B12 = beta.get(1), B13 = beta.get(2);
        const B22 = beta.get(3), B23 = beta.get(4), B33 = beta.get(5);

        const m2 = B11 * B22 - B12 * B12;
        const detB = Matrix.detSym3(B11, B12, B13, B22, B23, B33);
        if (B11 <= 1e-12 || m2 <= 1e-12 || detB <= 1e-12) return null;

        const eig = Matrix.eigenSym3(B11, B12, B13, B22, B23, B33);
        if (eig.values[0] <= 1e-12 || eig.values[1] <= 1e-12 || eig.values[2] <= 1e-12) {
            return null;
        }

        const a = (1.0 / Math.sqrt(eig.values[0])) * this.scaleR;
        const b = (1.0 / Math.sqrt(eig.values[1])) * this.scaleR;
        const c = (1.0 / Math.sqrt(eig.values[2])) * this.scaleR;

        return {
            center: { x: 0.0, y: 0.0, z: 0.0 },
            semiAxisA: a,
            semiAxisB: b,
            semiAxisC: c,
            axes: eig.axes,
            volume: (4.0 / 3.0) * Math.PI * a * b * c
        };
    }
}
