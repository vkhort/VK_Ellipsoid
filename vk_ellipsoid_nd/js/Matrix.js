import { Vector } from './Vector.js';

export class Matrix {
    constructor(rows, cols, initVal = 0.0) {
        this.rows = rows;
        this.cols = cols;
        this.data = new Float64Array(rows * cols);
        if (initVal !== 0.0) {
            this.data.fill(initVal);
        }
    }

    at(r, c) {
        return this.data[r * this.cols + c];
    }

    set(r, c, val) {
        this.data[r * this.cols + c] = val;
    }

    multiply(v) {
        const res = new Vector(this.rows, 0.0);
        for (let r = 0; r < this.rows; r++) {
            let sum = 0.0;
            const rowOffset = r * this.cols;
            for (let c = 0; c < this.cols; c++) {
                sum += this.data[rowOffset + c] * v.data[c];
            }
            res.data[r] = sum;
        }
        return res;
    }

    rankOneUpdate(alpha, u) {
        for (let r = 0; r < this.rows; r++) {
            const rowOffset = r * this.cols;
            const ur = alpha * u.data[r];
            for (let c = 0; c < this.cols; c++) {
                this.data[rowOffset + c] += ur * u.data[c];
            }
        }
    }

    scale(factor) {
        for (let i = 0; i < this.data.length; i++) {
            this.data[i] *= factor;
        }
    }

    // Разложение Холецкого B = L * L^T для симметричной матрицы n x n.
    // Возвращает { det, inv: Matrix, failedIndex } (если matrix не положительно определена, det = 0).
    static choleskyAnalysis(B) {
        const n = B.rows;
        const L = new Matrix(n, n, 0.0);

        for (let i = 0; i < n; i++) {
            for (let j = 0; j <= i; j++) {
                let sum = B.at(i, j);
                for (let k = 0; k < j; k++) {
                    sum -= L.at(i, k) * L.at(j, k);
                }
                if (i === j) {
                    if (sum <= 1e-13) {
                        return { isSPD: false, det: 0.0, inv: null, failedIndex: i };
                    }
                    L.set(i, j, Math.sqrt(sum));
                } else {
                    L.set(i, j, sum / L.at(j, j));
                }
            }
        }

        // Определитель det(B) = (prod L_ii)^2
        let det = 1.0;
        for (let i = 0; i < n; i++) {
            const d = L.at(i, i);
            det *= d * d;
        }

        // Вычисляем обратную матрицу B^(-1) через решение L * L^T * X = I
        const inv = new Matrix(n, n, 0.0);
        const y = new Float64Array(n);
        const x = new Float64Array(n);

        for (let col = 0; col < n; col++) {
            // Прямой ход: L * y = e_col
            for (let i = 0; i < n; i++) {
                let sum = (i === col) ? 1.0 : 0.0;
                for (let k = 0; k < i; k++) {
                    sum -= L.at(i, k) * y[k];
                }
                y[i] = sum / L.at(i, i);
            }
            // Обратный ход: L^T * x = y
            for (let i = n - 1; i >= 0; i--) {
                let sum = y[i];
                for (let k = i + 1; k < n; k++) {
                    sum -= L.at(k, i) * x[k];
                }
                x[i] = sum / L.at(i, i);
                inv.set(i, col, x[i]);
            }
        }

        return { isSPD: true, det, inv, failedIndex: -1 };
    }

    // Обобщённый метод вращений Якоби для симметричной матрицы n x n.
    // Возвращает отсортированные по возрастанию собственные значения values[n] и матрицу собственных векторов V (n x n).
    static eigenSymN(M) {
        const n = M.rows;
        const A = new Matrix(n, n, 0.0);
        A.data.set(M.data);

        const V = new Matrix(n, n, 0.0);
        for (let i = 0; i < n; i++) V.set(i, i, 1.0);

        const maxSweeps = 60 * n;
        for (let iter = 0; iter < maxSweeps; iter++) {
            let p = 0, q = 1;
            let maxVal = 0.0;
            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    const v = Math.abs(A.at(i, j));
                    if (v > maxVal) {
                        maxVal = v;
                        p = i;
                        q = j;
                    }
                }
            }

            if (maxVal < 1e-13) break;

            const app = A.at(p, p);
            const aqq = A.at(q, q);
            const apq = A.at(p, q);

            const tau = (aqq - app) / (2.0 * apq);
            const t = (tau >= 0.0)
                ? 1.0 / (tau + Math.sqrt(1.0 + tau * tau))
                : -1.0 / (-tau + Math.sqrt(1.0 + tau * tau));

            const c = 1.0 / Math.sqrt(1.0 + t * t);
            const s = t * c;

            A.set(p, p, app - t * apq);
            A.set(q, q, aqq + t * apq);
            A.set(p, q, 0.0);
            A.set(q, p, 0.0);

            for (let r = 0; r < n; r++) {
                if (r !== p && r !== q) {
                    const arp = A.at(r, p);
                    const arq = A.at(r, q);
                    A.set(r, p, c * arp - s * arq);
                    A.set(p, r, A.at(r, p));
                    A.set(r, q, s * arp + c * arq);
                    A.set(q, r, A.at(r, q));
                }
                const vrp = V.at(r, p);
                const vrq = V.at(r, q);
                V.set(r, p, c * vrp - s * vrq);
                V.set(r, q, s * vrp + c * vrq);
            }
        }

        const idx = Array.from({ length: n }, (_, i) => i);
        idx.sort((i, j) => A.at(i, i) - A.at(j, j));

        const values = new Float64Array(n);
        const sortedV = new Matrix(n, n, 0.0);
        for (let col = 0; col < n; col++) {
            const origCol = idx[col];
            values[col] = A.at(origCol, origCol);
            for (let row = 0; row < n; row++) {
                sortedV.set(row, col, V.at(row, origCol));
            }
        }

        return { values, vectors: sortedV };
    }

    // Объём n-мерного единичного шара: pi^(n/2) / Gamma(n/2 + 1)
    static unitBallVolume(n) {
        let logGamma = 0.0;
        const x = 0.5 * n + 1.0;
        // Точное рекуррентное вычисление Gamma(n/2 + 1)
        let val = 1.0;
        let cur = x;
        while (cur > 1.5) {
            cur -= 1.0;
            val *= cur;
        }
        if (Math.abs(cur - 0.5) < 1e-9) {
            val *= Math.sqrt(Math.PI);
        }
        return Math.pow(Math.PI, 0.5 * n) / val;
    }
}
