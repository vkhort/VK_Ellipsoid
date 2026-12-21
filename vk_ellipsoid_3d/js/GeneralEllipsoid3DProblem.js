import { Vector } from './Vector.js';
import { Matrix } from './Matrix.js';

export class GeneralEllipsoid3DProblem {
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
        // Нужны минимум 4 точки, не лежащие в одной плоскости
        if (this.points.length < 4 || this.scaleR < 1e-12) return false;
        const p0 = this.points[0];
        for (let i = 1; i < this.points.length; i++) {
            const v1x = this.points[i].x - p0.x;
            const v1y = this.points[i].y - p0.y;
            const v1z = this.points[i].z - p0.z;
            for (let j = i + 1; j < this.points.length; j++) {
                const v2x = this.points[j].x - p0.x;
                const v2y = this.points[j].y - p0.y;
                const v2z = this.points[j].z - p0.z;
                const cx = v1y * v2z - v1z * v2y;
                const cy = v1z * v2x - v1x * v2z;
                const cz = v1x * v2y - v1y * v2x;
                for (let k = j + 1; k < this.points.length; k++) {
                    const v3x = this.points[k].x - p0.x;
                    const v3y = this.points[k].y - p0.y;
                    const v3z = this.points[k].z - p0.z;
                    if (Math.abs(cx * v3x + cy * v3y + cz * v3z) > 1e-7) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    getDimension() {
        return 9; // [B11, B12, B13, B22, B23, B33, b1, b2, b3]
    }

    getInitialEllipsoid(center, shapeMatrix) {
        // Стартовый шар в R^9 вокруг единичной сферы B = I, b = 0
        center.set(0, 1.0);
        center.set(1, 0.0);
        center.set(2, 0.0);
        center.set(3, 1.0);
        center.set(4, 0.0);
        center.set(5, 1.0);
        center.set(6, 0.0);
        center.set(7, 0.0);
        center.set(8, 0.0);

        const boundB = 25.0;
        const boundb = 5.0;
        const radSq = 6.0 * boundB * boundB + 3.0 * boundb * boundb;
        for (let i = 0; i < 9; i++) {
            shapeMatrix.set(i, i, radSq);
        }
    }

    evaluateOracle(beta) {
        const B11 = beta.get(0), B12 = beta.get(1), B13 = beta.get(2);
        const B22 = beta.get(3), B23 = beta.get(4), B33 = beta.get(5);
        const b1  = beta.get(6), b2  = beta.get(7), b3  = beta.get(8);

        // 1. Первый главный минор B11 > 0
        if (B11 <= 1e-12) {
            const g = new Vector(9, 0.0); g.set(0, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        // 2. Второй главный минор m2 > 0
        const m2 = B11 * B22 - B12 * B12;
        if (m2 <= 1e-12) {
            const g = new Vector(9, 0.0);
            g.set(0, -B22); g.set(1, 2.0 * B12); g.set(3, -B11);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        // 3. Третий главный минор det(B) > 0
        const C11 = B22 * B33 - B23 * B23;
        const C12 = -(B12 * B33 - B23 * B13);
        const C13 = B12 * B23 - B22 * B13;
        const detB = B11 * C11 + B12 * C12 + B13 * C13;

        const C22 = B11 * B33 - B13 * B13;
        const C23 = -(B11 * B23 - B12 * B13);
        const C33 = m2;

        if (detB <= 1e-12) {
            const g = new Vector(9, 0.0);
            g.set(0, -C11); g.set(1, -2.0 * C12); g.set(2, -2.0 * C13);
            g.set(3, -C22); g.set(4, -2.0 * C23); g.set(5, -C33);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }
        // 4. Проверка точек многогранника: x*B*x^T + 2*x*b^T <= 1
        let maxViolation = 0.0;
        let violatedIdx = -1;

        for (let i = 0; i < this.points.length; i++) {
            const x = this.points[i].x, y = this.points[i].y, z = this.points[i].z;
            const val = x * x * B11 + 2.0 * x * y * B12 + 2.0 * x * z * B13 +
                        y * y * B22 + 2.0 * y * z * B23 + z * z * B33 +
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
            const g = new Vector(9, 0.0);
            g.set(0, x * x); g.set(1, 2.0 * x * y); g.set(2, 2.0 * x * z);
            g.set(3, y * y); g.set(4, 2.0 * y * z); g.set(5, z * z);
            g.set(6, 2.0 * x); g.set(7, 2.0 * y); g.set(8, 2.0 * z);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        // 5. Точка допустима: максимизируем phi(B, b) = (det B)^4 / (-det B_tilde)^3
        // где D = -det(B_tilde) = detB + b * adj(B) * b^T
        const bAdjB = b1 * b1 * C11 + b2 * b2 * C22 + b3 * b3 * C33 +
                      2.0 * (b1 * b2 * C12 + b1 * b3 * C13 + b2 * b3 * C23);
        const D = detB + bAdjB;

        if (D <= 1e-14) {
            const g = new Vector(9, 0.0); g.set(0, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        const phi = Math.pow(detB, 4) / Math.pow(D, 3);

        // Производные det(B) по 9 координатам
        const dDet = [C11, 2.0 * C12, 2.0 * C13, C22, 2.0 * C23, C33, 0.0, 0.0, 0.0];

        // Производные D = detB + b * adj(B) * b^T по 9 координатам
        const dD = [
            C11 + b2 * b2 * B33 + b3 * b3 * B22 - 2.0 * b2 * b3 * B23,
            2.0 * (C12 - b1 * b2 * B33 + b1 * b3 * B23 + b2 * b3 * B13 - b3 * b3 * B12),
            2.0 * (C13 + b1 * b2 * B23 - b1 * b3 * B22 - b2 * b2 * B13 + b2 * b3 * B12),
            C22 + b1 * b1 * B33 + b3 * b3 * B11 - 2.0 * b1 * b3 * B13,
            2.0 * (C23 - b1 * b1 * B23 + b1 * b2 * B13 + b1 * b3 * B12 - b2 * b3 * B11),
            C33 + b1 * b1 * B22 + b2 * b2 * B11 - 2.0 * b1 * b2 * B12,
            2.0 * (b1 * C11 + b2 * C12 + b3 * C13),
            2.0 * (b1 * C12 + b2 * C22 + b3 * C23),
            2.0 * (b1 * C13 + b2 * C23 + b3 * C33)
        ];

        const g = new Vector(9, 0.0);
        for (let k = 0; k < 9; k++) {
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
        const e0 = raw.axes[0], e1 = raw.axes[1], e2 = raw.axes[2];

        let maxNormSq = 0.0;
        for (const p of this.rawPoints) {
            const dx = p.x - raw.center.x;
            const dy = p.y - raw.center.y;
            const dz = p.z - raw.center.z;

            const u = dx * e0[0] + dy * e0[1] + dz * e0[2];
            const v = dx * e1[0] + dy * e1[1] + dz * e1[2];
            const w = dx * e2[0] + dy * e2[1] + dz * e2[2];

            const dSq = (u * u) / a2 + (v * v) / b2 + (w * w) / c2;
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
        const B11 = beta.get(0), B12 = beta.get(1), B13 = beta.get(2);
        const B22 = beta.get(3), B23 = beta.get(4), B33 = beta.get(5);
        const b1  = beta.get(6), b2  = beta.get(7), b3  = beta.get(8);

        const invB = Matrix.invSym3(B11, B12, B13, B22, B23, B33);
        if (!invB) return null;

        // Сдвиг центра a_local = -b * B^(-1)
        const ax = -(b1 * invB[0] + b2 * invB[1] + b3 * invB[2]);
        const ay = -(b1 * invB[1] + b2 * invB[3] + b3 * invB[4]);
        const az = -(b1 * invB[2] + b2 * invB[4] + b3 * invB[5]);

        const k = 1.0 - (b1 * ax + b2 * ay + b3 * az);
        if (k <= 1e-12) return null;

        // Матрица формы исходного эллипсоида A = B / k
        const eig = Matrix.eigenSym3(
            B11 / k, B12 / k, B13 / k,
            B22 / k, B23 / k, B33 / k
        );
        if (eig.values[0] <= 1e-12 || eig.values[1] <= 1e-12 || eig.values[2] <= 1e-12) {
            return null;
        }

        const a = (1.0 / Math.sqrt(eig.values[0])) * this.scaleR;
        const b = (1.0 / Math.sqrt(eig.values[1])) * this.scaleR;
        const c = (1.0 / Math.sqrt(eig.values[2])) * this.scaleR;

        return {
            center: {
                x: ax * this.scaleR + this.centroid.x,
                y: ay * this.scaleR + this.centroid.y,
                z: az * this.scaleR + this.centroid.z
            },
            semiAxisA: a,
            semiAxisB: b,
            semiAxisC: c,
            axes: eig.axes,
            volume: (4.0 / 3.0) * Math.PI * a * b * c
        };
    }
}
