export class Vector {
    constructor(size = 0, initVal = 0.0) {
        this.data = new Float64Array(size);
        if (initVal !== 0.0) {
            this.data.fill(initVal);
        }
    }

    get size() {
        return this.data.length;
    }

    get(index) {
        return this.data[index];
    }

    set(index, value) {
        this.data[index] = value;
    }

    clone() {
        const copy = new Vector(this.size);
        copy.data.set(this.data);
        return copy;
    }

    dot(other) {
        let sum = 0.0;
        for (let i = 0; i < this.size; i++) {
            sum += this.data[i] * other.data[i];
        }
        return sum;
    }

    add(other) {
        const res = new Vector(this.size);
        for (let i = 0; i < this.size; i++) {
            res.data[i] = this.data[i] + other.data[i];
        }
        return res;
    }

    sub(other) {
        const res = new Vector(this.size);
        for (let i = 0; i < this.size; i++) {
            res.data[i] = this.data[i] - other.data[i];
        }
        return res;
    }

    scale(scalar) {
        const res = new Vector(this.size);
        for (let i = 0; i < this.size; i++) {
            res.data[i] = this.data[i] * scalar;
        }
        return res;
    }
}
