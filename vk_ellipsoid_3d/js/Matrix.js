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

    // Определитель симметричной матрицы 3x3: [[a00, a01, a02], [a01, a11, a12], [a02, a12, a22]]
    static detSym3(a00, a01, a02, a11, a12, a22) {
        return a00 * (a11 * a22 - a12 * a12) -
               a01 * (a01 * a22 - a12 * a02) +
               a02 * (a01 * a12 - a11 * a02);
    }

    // Обращение симметричной матрицы 3x3 (возвращает массив из 6 элементов [i00, i01, i02, i11, i12, i22] или null)
    static invSym3(a00, a01, a02, a11, a12, a22) {
        const c00 = a11 * a22 - a12 * a12;
        const c01 = -(a01 * a22 - a12 * a02);
        const c02 = a01 * a12 - a11 * a02;
        const det = a00 * c00 + a01 * c01 + a02 * c02;

        if (Math.abs(det) < 1e-14) return null;
        const invDet = 1.0 / det;

        const c11 = a00 * a22 - a02 * a02;
        const c12 = -(a00 * a12 - a01 * a02);
        const c22 = a00 * a11 - a01 * a01;

        return [
            c00 * invDet, c01 * invDet, c02 * invDet,
            c11 * invDet, c12 * invDet, c22 * invDet
        ];
    }

    // Метод вращений Якоби для симметричной матрицы 3x3:
    // возвращает собственные значения values[3] и ортонормированные столбцы-оси vectors[3][3]
    static eigenSym3(a00, a01, a02, a11, a12, a22) {
        const A = [
            [a00, a01, a02],
            [a01, a11, a12],
            [a02, a12, a22]
        ];
        const V = [
            [1.0, 0.0, 0.0],
            [0.0, 1.0, 0.0],
            [0.0, 0.0, 1.0]
        ];

        for (let iter = 0; iter < 50; iter++) {
            // Ищем максимальный внедиагональный элемент
            let p = 0, q = 1;
            let maxVal = Math.abs(A[0][1]);
            if (Math.abs(A[0][2]) > maxVal) { maxVal = Math.abs(A[0][2]); p = 0; q = 2; }
            if (Math.abs(A[1][2]) > maxVal) { maxVal = Math.abs(A[1][2]); p = 1; q = 2; }

            if (maxVal < 1e-13) break;

            const app = A[p][p];
            const aqq = A[q][q];
            const apq = A[p][q];

            const tau = (aqq - app) / (2.0 * apq);
            const t = (tau >= 0.0)
                ? 1.0 / (tau + Math.sqrt(1.0 + tau * tau))
                : -1.0 / (-tau + Math.sqrt(1.0 + tau * tau));

            const c = 1.0 / Math.sqrt(1.0 + t * t);
            const s = t * c;

            A[p][p] = app - t * apq;
            A[q][q] = aqq + t * apq;
            A[p][q] = A[q][p] = 0.0;

            for (let r = 0; r < 3; r++) {
                if (r !== p && r !== q) {
                    const arp = A[r][p];
                    const arq = A[r][q];
                    A[r][p] = A[p][r] = c * arp - s * arq;
                    A[r][q] = A[q][r] = s * arp + c * arq;
                }
                const vrp = V[r][p];
                const vrq = V[r][q];
                V[r][p] = c * vrp - s * vrq;
                V[r][q] = s * vrp + c * vrq;
            }
        }

        // Упорядочиваем по возрастанию собственных значений (меньшее lambda -> большая полуось)
        const idx = [0, 1, 2];
        idx.sort((i, j) => A[i][i] - A[j][j]);

        return {
            values: [A[idx[0]][idx[0]], A[idx[1]][idx[1]], A[idx[2]][idx[2]]],
            // Оси как 3 единичных вектора-столбца: axis[0], axis[1], axis[2]
            axes: [
                [V[0][idx[0]], V[1][idx[0]], V[2][idx[0]]],
                [V[0][idx[1]], V[1][idx[1]], V[2][idx[1]]],
                [V[0][idx[2]], V[1][idx[2]], V[2][idx[2]]]
            ]
        };
    }
}
