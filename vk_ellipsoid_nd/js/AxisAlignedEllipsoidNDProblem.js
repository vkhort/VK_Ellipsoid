import { Vector } from './Vector.js';
import { Matrix } from './Matrix.js';

export class AxisAlignedEllipsoidNDProblem {
    constructor(n, points) {
        this.n = n;
        this.rawPoints = points; // массив массивов длины n: [[x1, x2, ...], ...]
        this.maxCoordSq = new Float64Array(n);

        for (const p of points) {
            for (let k = 0; k < n; k++) {
                this.maxCoordSq[k] = Math.max(this.maxCoordSq[k], p[k] * p[k]);
            }
        }
    }

    isValid() {
        if (this.rawPoints.length < this.n) return false;
        for (let k = 0; k < this.n; k++) {
            if (this.maxCoordSq[k] <= 1e-12) return false;
        }
        return true;
    }

    getDimension() {
        return this.n; // q = n
    }

    getInitialEllipsoid(center, shapeMatrix) {
        for (let k = 0; k < this.n; k++) {
            const u = 1.0 / this.maxCoordSq[k];
            const r = 0.5 * u;
            center.set(k, r);
            // Множитель n гарантирует накрытие n-мерного гиперпрямоугольника
            shapeMatrix.set(k, k, this.n * r * r);
        }
    }

    evaluateOracle(beta) {
        for (let k = 0; k < this.n; k++) {
            if (beta.get(k) <= 1e-14) {
                const g = new Vector(this.n, 0.0);
                g.set(k, -1.0);
                return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
            }
        }

        let maxViolation = 0.0;
        let violatedIdx = -1;

        for (let i = 0; i < this.rawPoints.length; i++) {
            const p = this.rawPoints[i];
            let val = -1.0;
            for (let k = 0; k < this.n; k++) {
                val += p[k] * p[k] * beta.get(k);
            }
            if (val > maxViolation) {
                maxViolation = val;
                violatedIdx = i;
            }
        }

        if (violatedIdx !== -1) {
            const p = this.rawPoints[violatedIdx];
            const g = new Vector(this.n, 0.0);
            for (let k = 0; k < this.n; k++) {
                g.set(k, p[k] * p[k]);
            }
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        // Целевая функция phi = prod(beta_k), градиент d(phi)/d(beta_k) = phi / beta_k
        let phi = 1.0;
        for (let k = 0; k < this.n; k++) {
            phi *= beta.get(k);
        }

        const g = new Vector(this.n, 0.0);
        for (let k = 0; k < this.n; k++) {
            g.set(k, -(phi / beta.get(k)));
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
                const a = raw.semiAxes[k];
                dSq += (p[k] * p[k]) / (a * a);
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
            center: new Float64Array(this.n), // все нули
            semiAxes,
            covMatrix: cov, // Sigma = A^(-1) для построения 2D-проекций
            volume: Matrix.unitBallVolume(this.n) * prodAxes
        };
    }

    decodeSolution(beta) {
        if (!beta) return null;
        const semiAxes = new Float64Array(this.n);
        const cov = new Matrix(this.n, this.n, 0.0);
        let prodAxes = 1.0;

        for (let k = 0; k < this.n; k++) {
            if (beta.get(k) <= 1e-14) return null;
            const a = 1.0 / Math.sqrt(beta.get(k));
            semiAxes[k] = a;
            cov.set(k, k, a * a);
            prodAxes *= a;
        }

        return {
            n: this.n,
            center: new Float64Array(this.n),
            semiAxes,
            covMatrix: cov,
            volume: Matrix.unitBallVolume(this.n) * prodAxes
        };
    }
}
