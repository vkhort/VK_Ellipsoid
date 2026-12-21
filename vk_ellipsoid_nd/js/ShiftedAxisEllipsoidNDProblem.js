import { Vector } from './Vector.js';
import { Matrix } from './Matrix.js';

export class ShiftedAxisEllipsoidNDProblem {
    constructor(n, points) {
        this.n = n;
        this.q = 2 * n;
        this.rawPoints = points;
        this.centroid = new Float64Array(n);
        this.scaleR = 1.0;
        this.points = [];

        if (points.length > 0) {
            for (const p of points) {
                for (let k = 0; k < n; k++) this.centroid[k] += p[k];
            }
            for (let k = 0; k < n; k++) this.centroid[k] /= points.length;

            let maxR = 0.0;
            for (const p of points) {
                let r2 = 0.0;
                for (let k = 0; k < n; k++) {
                    const d = p[k] - this.centroid[k];
                    r2 += d * d;
                }
                maxR = Math.max(maxR, Math.sqrt(r2));
            }
            this.scaleR = maxR > 1e-12 ? maxR : 1.0;

            for (const p of points) {
                const scaled = new Float64Array(n);
                for (let k = 0; k < n; k++) {
                    scaled[k] = (p[k] - this.centroid[k]) / this.scaleR;
                }
                this.points.push(scaled);
            }
        }
    }

    isValid() {
        if (this.points.length < this.n || this.scaleR <= 1e-12) return false;
        for (let k = 0; k < this.n; k++) {
            let hasSpan = false;
            for (const p of this.points) {
                if (Math.abs(p[k]) > 1e-9) { hasSpan = true; break; }
            }
            if (!hasSpan) return false;
        }
        return true;
    }

    getDimension() {
        return this.q; // 2n: [B_0..B_{n-1}, b_0..b_{n-1}]
    }

    getInitialEllipsoid(center, shapeMatrix) {
        for (let k = 0; k < this.n; k++) {
            center.set(k, 1.0);
            center.set(this.n + k, 0.0);
        }
        const boundB = 25.0;
        const boundb = 5.0;
        const radSq = this.n * (boundB * boundB + boundb * boundb);
        for (let i = 0; i < this.q; i++) {
            shapeMatrix.set(i, i, radSq);
        }
    }

    evaluateOracle(beta) {
        for (let k = 0; k < this.n; k++) {
            if (beta.get(k) <= 1e-12) {
                const g = new Vector(this.q, 0.0);
                g.set(k, -1.0);
                return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
            }
        }

        // Проверка ограничений многогранника: sum(B_k * x_k^2 + 2 * b_k * x_k) <= 1
        let maxViolation = 0.0;
        let violatedIdx = -1;

        for (let pIdx = 0; pIdx < this.points.length; pIdx++) {
            const p = this.points[pIdx];
            let val = -1.0;
            for (let k = 0; k < this.n; k++) {
                val += beta.get(k) * p[k] * p[k] + 2.0 * beta.get(this.n + k) * p[k];
            }
            if (val > maxViolation) {
                maxViolation = val;
                violatedIdx = pIdx;
            }
        }

        if (violatedIdx !== -1) {
            const p = this.points[violatedIdx];
            const g = new Vector(this.q, 0.0);
            for (let k = 0; k < this.n; k++) {
                g.set(k, p[k] * p[k]);
                g.set(this.n + k, 2.0 * p[k]);
            }
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        // Целевая функция: phi = (prod B_k) / S^n, где S = 1 + sum(b_k^2 / B_k)
        let detB = 1.0;
        let S = 1.0;
        for (let k = 0; k < this.n; k++) {
            const Bk = beta.get(k);
            const bk = beta.get(this.n + k);
            detB *= Bk;
            S += (bk * bk) / Bk;
        }

        const phi = detB / Math.pow(S, this.n);

        // Нормированный антиградиент: -grad(ln phi) = -d(ln detB) + n * d(ln S)
        const g = new Vector(this.q, 0.0);
        for (let k = 0; k < this.n; k++) {
            const Bk = beta.get(k);
            const bk = beta.get(this.n + k);
            // d(ln phi)/dBk = 1/Bk - n * (-bk^2 / Bk^2) / S = 1/Bk + n * bk^2 / (S * Bk^2)
            const dLogPhi_dB = (1.0 / Bk) + (this.n * bk * bk) / (S * Bk * Bk);
            // d(ln phi)/dbk = -n * (2 * bk / Bk) / S
            const dLogPhi_db = -(2.0 * this.n * bk) / (S * Bk);

            g.set(k, -dLogPhi_dB);
            g.set(this.n + k, -dLogPhi_db);
        }

        return { isFeasible: true, objectiveValue: phi, cutNormal: g };
    }

    projectToBoundary(beta) {
        const raw = this.decodeSolution(beta);
        if (!raw) return null;

        let maxNormSq = 0.0;
        for (const p of this.rawPoints) {
            let dSq = 0.0;
            for (let k = 0; k < this.n; k++) {
                const diff = p[k] - raw.center[k];
                const a = raw.semiAxes[k];
                dSq += (diff * diff) / (a * a);
            }
            if (dSq > maxNormSq) maxNormSq = dSq;
        }

        if (maxNormSq <= 1e-12) return null;
        const s = Math.sqrt(maxNormSq);

        const semiAxes = new Float64Array(this.n);
        const cov = new Matrix(this.n, this.n, 0.0);
        let prodAxes = 1.0;

        for (let k = 0; k < this.n; k++) {
            semiAxes[k] = raw.semiAxes[k] * s;
            cov.set(k, k, semiAxes[k] * semiAxes[k]);
            prodAxes *= semiAxes[k];
        }

        return {
            n: this.n,
            center: raw.center,
            semiAxes,
            covMatrix: cov,
            volume: Matrix.unitBallVolume(this.n) * prodAxes
        };
    }

    decodeSolution(beta) {
        if (!beta) return null;
        let S = 1.0;
        for (let k = 0; k < this.n; k++) {
            const Bk = beta.get(k);
            const bk = beta.get(this.n + k);
            if (Bk <= 1e-12) return null;
            S += (bk * bk) / Bk;
        }
        if (S <= 1e-12) return null;

        const center = new Float64Array(this.n);
        const semiAxes = new Float64Array(this.n);
        const cov = new Matrix(this.n, this.n, 0.0);
        let prodAxes = 1.0;

        for (let k = 0; k < this.n; k++) {
            const Bk = beta.get(k);
            const bk = beta.get(this.n + k);
            const akLocal = -bk / Bk;
            center[k] = akLocal * this.scaleR + this.centroid[k];

            const a = Math.sqrt(S / Bk) * this.scaleR;
            semiAxes[k] = a;
            cov.set(k, k, a * a);
            prodAxes *= a;
        }

        return {
            n: this.n,
            center,
            semiAxes,
            covMatrix: cov,
            volume: Matrix.unitBallVolume(this.n) * prodAxes
        };
    }
}
