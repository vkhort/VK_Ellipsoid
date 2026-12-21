import { Vector } from './Vector.js';
import { Matrix } from './Matrix.js';

export class GeneralEllipsoidNDProblem {
    constructor(n, points) {
        this.n = n;
        this.qSym = (n * (n + 1)) / 2;
        this.q = this.qSym + n;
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
        // Для невырожденного n-мерного симплекса нужно минимум n + 1 точек
        return this.points.length >= this.n + 1 && this.scaleR > 1e-12;
    }

    getDimension() {
        return this.q; // n(n+1)/2 + n (например, 14 для n = 4)
    }

    unpackB(beta) {
        const B = new Matrix(this.n, this.n, 0.0);
        let idx = 0;
        for (let i = 0; i < this.n; i++) {
            for (let j = i; j < this.n; j++) {
                const val = beta.get(idx++);
                B.set(i, j, val);
                B.set(j, i, val);
            }
        }
        return B;
    }

    packCut(GMat, gVec, sign = 1.0) {
        const g = new Vector(this.q, 0.0);
        let idx = 0;
        for (let i = 0; i < this.n; i++) {
            for (let j = i; j < this.n; j++) {
                const factor = (i === j) ? 1.0 : 2.0;
                g.set(idx++, sign * factor * GMat.at(i, j));
            }
        }
        if (gVec) {
            for (let k = 0; k < this.n; k++) {
                g.set(this.qSym + k, sign * gVec[k]);
            }
        }
        return g;
    }

    getInitialEllipsoid(center, shapeMatrix) {
        let idx = 0;
        for (let i = 0; i < this.n; i++) {
            for (let j = i; j < this.n; j++) {
                center.set(idx++, (i === j) ? 1.0 : 0.0);
            }
        }
        for (let k = 0; k < this.n; k++) {
            center.set(this.qSym + k, 0.0);
        }

        const boundB = 25.0;
        const boundb = 5.0;
        const radSq = this.qSym * boundB * boundB + this.n * boundb * boundb;
        for (let i = 0; i < this.q; i++) {
            shapeMatrix.set(i, i, radSq);
        }
    }

    buildSPDViolationCut(B, m) {
        const G = new Matrix(this.n, this.n, 0.0);
        if (m === 0) {
            G.set(0, 0, -1.0);
            return this.packCut(G, null, 1.0);
        }
        const sub = new Matrix(m + 1, m + 1, 0.0);
        for (let i = 0; i <= m; i++) {
            for (let j = 0; j <= m; j++) sub.set(i, j, B.at(i, j));
        }
        const eig = Matrix.eigenSymN(sub);
        for (let i = 0; i <= m; i++) {
            for (let j = 0; j <= m; j++) {
                G.set(i, j, -eig.vectors.at(i, 0) * eig.vectors.at(j, 0));
            }
        }
        return this.packCut(G, null, 1.0);
    }
    evaluateOracle(beta) {
        const B = this.unpackB(beta);
        const chol = Matrix.choleskyAnalysis(B);

        if (!chol.isSPD) {
            return {
                isFeasible: false,
                objectiveValue: 0.0,
                cutNormal: this.buildSPDViolationCut(B, chol.failedIndex)
            };
        }

        // Проверка линейных неравенств многогранника: x^T * B * x + 2 * b^T * x <= 1
        let maxViolation = 0.0;
        let violatedIdx = -1;

        for (let pIdx = 0; pIdx < this.points.length; pIdx++) {
            const p = this.points[pIdx];
            let val = -1.0;
            for (let i = 0; i < this.n; i++) {
                const pi = p[i];
                val += 2.0 * beta.get(this.qSym + i) * pi;
                for (let j = 0; j < this.n; j++) {
                    val += pi * B.at(i, j) * p[j];
                }
            }
            if (val > maxViolation) {
                maxViolation = val;
                violatedIdx = pIdx;
            }
        }

        if (violatedIdx !== -1) {
            const p = this.points[violatedIdx];
            const G = new Matrix(this.n, this.n, 0.0);
            const gVec = new Float64Array(this.n);
            for (let i = 0; i < this.n; i++) {
                gVec[i] = 2.0 * p[i];
                for (let j = 0; j < this.n; j++) {
                    G.set(i, j, p[i] * p[j]);
                }
            }
            return {
                isFeasible: false,
                objectiveValue: 0.0,
                cutNormal: this.packCut(G, gVec, 1.0)
            };
        }

        // Вычисляем w = B^(-1) * b и S = 1 + b^T * B^(-1) * b
        const bVec = new Vector(this.n, 0.0);
        for (let i = 0; i < this.n; i++) {
            bVec.set(i, beta.get(this.qSym + i));
        }
        const w = chol.inv.multiply(bVec);
        const S = 1.0 + bVec.dot(w);

        if (S <= 1e-14) {
            const G = new Matrix(this.n, this.n, 0.0);
            G.set(0, 0, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: this.packCut(G, null, 1.0) };
        }

        const phi = chol.det / Math.pow(S, this.n);

        // Антиградиент -grad(ln phi):
        // d(ln phi)/dB = B^(-1) + (n / S) * (w * w^T)
        // d(ln phi)/db = -(2n / S) * w
        const gradB = new Matrix(this.n, this.n, 0.0);
        const coeff = this.n / S;
        for (let i = 0; i < this.n; i++) {
            for (let j = 0; j < this.n; j++) {
                gradB.set(i, j, chol.inv.at(i, j) + coeff * w.get(i) * w.get(j));
            }
        }

        const gradb = new Float64Array(this.n);
        const coeffB = -(2.0 * this.n) / S;
        for (let i = 0; i < this.n; i++) {
            gradb[i] = coeffB * w.get(i);
        }

        return {
            isFeasible: true,
            objectiveValue: phi,
            cutNormal: this.packCut(gradB, gradb, -1.0)
        };
    }

    projectToBoundary(beta) {
        const raw = this.decodeSolution(beta);
        if (!raw) return null;

        let maxNormSq = 0.0;
        const diff = new Float64Array(this.n);

        for (const p of this.rawPoints) {
            for (let k = 0; k < this.n; k++) diff[k] = p[k] - raw.center[k];
            let dSq = 0.0;
            for (let i = 0; i < this.n; i++) {
                for (let j = 0; j < this.n; j++) {
                    dSq += diff[i] * raw.formMatrix.at(i, j) * diff[j];
                }
            }
            if (dSq > maxNormSq) maxNormSq = dSq;
        }

        if (maxNormSq <= 1e-12) return null;
        const s = Math.sqrt(maxNormSq);
        const s2 = s * s;

        const semiAxes = new Float64Array(this.n);
        let prodAxes = 1.0;
        for (let k = 0; k < this.n; k++) {
            semiAxes[k] = raw.semiAxes[k] * s;
            prodAxes *= semiAxes[k];
        }

        const cov = new Matrix(this.n, this.n, 0.0);
        cov.data.set(raw.covMatrix.data);
        cov.scale(s2);

        return {
            n: this.n,
            center: raw.center,
            semiAxes,
            covMatrix: cov, // Sigma = A^(-1) для 2D-проекций
            volume: Matrix.unitBallVolume(this.n) * prodAxes
        };
    }

    decodeSolution(beta) {
        if (!beta) return null;
        const B = this.unpackB(beta);
        const chol = Matrix.choleskyAnalysis(B);
        if (!chol.isSPD) return null;

        const bVec = new Vector(this.n, 0.0);
        for (let i = 0; i < this.n; i++) {
            bVec.set(i, beta.get(this.qSym + i));
        }

        // a_local = -B^(-1) * b
        const w = chol.inv.multiply(bVec);
        const kScale = 1.0 + bVec.dot(w);
        if (kScale <= 1e-12) return null;

        const center = new Float64Array(this.n);
        for (let i = 0; i < this.n; i++) {
            center[i] = -w.get(i) * this.scaleR + this.centroid[i];
        }

        // Матрица формы в исходных координатах: A = B / (kScale * scaleR^2)
        const formMatrix = new Matrix(this.n, this.n, 0.0);
        formMatrix.data.set(B.data);
        formMatrix.scale(1.0 / (kScale * this.scaleR * this.scaleR));

        // Обратная матрица формы (ковариация): Sigma = A^(-1) = B^(-1) * (kScale * scaleR^2)
        const covMatrix = new Matrix(this.n, this.n, 0.0);
        covMatrix.data.set(chol.inv.data);
        covMatrix.scale(kScale * this.scaleR * this.scaleR);

        const eig = Matrix.eigenSymN(formMatrix);
        const semiAxes = new Float64Array(this.n);
        let prodAxes = 1.0;

        for (let k = 0; k < this.n; k++) {
            if (eig.values[k] <= 1e-13) return null;
            const a = 1.0 / Math.sqrt(eig.values[k]);
            semiAxes[k] = a;
            prodAxes *= a;
        }

        return {
            n: this.n,
            center,
            semiAxes,
            formMatrix,
            covMatrix,
            volume: Matrix.unitBallVolume(this.n) * prodAxes
        };
    }
}
