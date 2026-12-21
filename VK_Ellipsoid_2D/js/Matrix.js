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

    // M = M + alpha * (u * u^T)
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
}
