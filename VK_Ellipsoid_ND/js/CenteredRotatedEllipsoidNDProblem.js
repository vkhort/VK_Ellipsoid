import { Vector } from './Vector.js';
import { Matrix } from './Matrix.js';

export class CenteredRotatedEllipsoidNDProblem {
    constructor(n, points) {
        this.n = n;
        this.q = (n * (n + 1)) / 2;
        this.rawPoints = points;
        this.scaleR = 1.0;
        this.points = [];

        if (points.length > 0) {
            let maxR = 0.0;
            for (const p of points) {
                let r2 = 0.0;
                for (let k = 0; k < n; k++) r2 += p[k] * p[k];
                maxR = Math.max(maxR, Math.sqrt(r2));
            }
            this.scaleR = maxR > 1e-12 ? maxR : 1.0;

            for (const p of points) {
                const scaled = new Float64Array(n);
                for (let k = 0; k < n; k++) scaled[k] = p[k] / this.scaleR;
                this.points.push(scaled);
            }
        }
    }

    isValid() {
        return this.points.length >= this.n && this.scaleR > 1e-12;
    }

    getDimension() {
        return this.q;
    }

    // Упаковка/распаковка верхнего треугольника симметричной матрицы B (n x n) в вектор beta длины q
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

    packSymmetricGrad(GMat, sign = 1.0) {
        const g = new Vector(this.q, 0.0);
        let idx = 0;
        for (let i = 0; i < this.n; i++) {
            for (let j = i; j < this.n; j++) {
                const factor = (i === j) ? 1.0 : 2.0;
                g.set(idx++, sign * factor * GMat.at(i, j));
            }
        }
        return g;
    }

    getInitialEllipsoid(center, shapeMatrix) {
        // Стартовый шар вокруг единичной гиперсферы B = I
        let idx = 0;
        for (let i = 0; i < this.n; i++) {
            for (let j = i; j < this.n; j++) {
                center.set(idx++, (i === j) ? 1.0 : 0.0);
            }
        }

        const boundB = 25.0;
        const radSq = this.q * boundB * boundB;
        for (let k = 0; k < this.q; k++) {
            shapeMatrix.set(k, k, radSq);
        }
    }

    // Строит вектор отсечения при нарушении положительной определённости B на индексе m
    buildSPDViolationCut(B, m) {
        const G = new Matrix(this.n, this.n, 0.0);
        if (m === 0) {
            G.set(0, 0, -1.0);
            return this.packSymmetricGrad(G, 1.0);
        }
        // Находим собственный вектор с минимальным собственным значением подматрицы (m+1) x (m+1)
        const sub = new Matrix(m + 1, m + 1, 0.0);
        for (let i = 0; i <= m; i++) {
            for (let j = 0; j <= m; j++) sub.set(i, j, B.at(i, j));
        }
        const eig = Matrix.eigenSymN(sub);
        // Минимальный собственный вектор — столбец 0
        for (let i = 0; i <= m; i++) {
            for (let j = 0; j <= m; j++) {
                G.set(i, j, -eig.vectors.at(i, 0) * eig.vectors.at(j, 0));
            }
        }
        return this.packSymmetricGrad(G, 1.0);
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

        // Проверка точек многогранника: x^T * B * x <= 1
        let maxViolation = 0.0;
        let violatedIdx = -1;

        for (let pIdx = 0; pIdx < this.points.length; pIdx++) {
            const p = this.points[pIdx];
            let val = -1.0;
            for (let i = 0; i < this.n; i++) {
                const pi = p[i];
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
            for (let i = 0; i < this.n; i++) {
                for (let j = 0; j < this.n; j++) {
                    G.set(i, j, p[i] * p[j]);
                }
            }
            return {
                isFeasible: false,
                objectiveValue: 0.0,
                cutNormal: this.packSymmetricGrad(G, 1.0)
            };
        }

        // Точка допустима: максимизируем det(B), градиент пропорционален B^(-1)
        return {
            isFeasible: true,
            objectiveValue: chol.det,
            cutNormal: this.packSymmetricGrad(chol.inv, -1.0)
        };
    }

    projectToBoundary(beta) {
        const raw = this.decodeSolution(beta);
        if (!raw) return null;

        let maxNormSq = 0.0;
        for (const p of this.rawPoints) {
            let dSq = 0.0;
            for (let i = 0; i < this.n; i++) {
                for (let j = 0; j < this.n; j++) {
                    dSq += p[i] * raw.formMatrix.at(i, j) * p[j];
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
            center: new Float64Array(this.n),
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

        const eig = Matrix.eigenSymN(B);
        const semiAxes = new Float64Array(this.n);
        let prodAxes = 1.0;

        for (let k = 0; k < this.n; k++) {
            if (eig.values[k] <= 1e-13) return null;
            const a = (1.0 / Math.sqrt(eig.values[k])) * this.scaleR;
            semiAxes[k] = a;
            prodAxes *= a;
        }

        // В исходных координатах A = B / scaleR^2, значит Sigma = A^(-1) = B^(-1) * scaleR^2
        const formMatrix = new Matrix(this.n, this.n, 0.0);
        formMatrix.data.set(B.data);
        formMatrix.scale(1.0 / (this.scaleR * this.scaleR));

        const covMatrix = new Matrix(this.n, this.n, 0.0);
        covMatrix.data.set(chol.inv.data);
        covMatrix.scale(this.scaleR * this.scaleR);

        return {
            n: this.n,
            center: new Float64Array(this.n),
            semiAxes,
            formMatrix,
            covMatrix,
            volume: Matrix.unitBallVolume(this.n) * prodAxes
        };
    }
}
