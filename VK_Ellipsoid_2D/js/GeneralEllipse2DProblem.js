import { Vector } from './Vector.js';

export class GeneralEllipse2DProblem {
    constructor(points) {
        this.rawPoints = points;
        this.centroid = { x: 0.0, y: 0.0 };
        this.scaleR = 1.0;
        this.points = [];

        if (points.length > 0) {
            let sx = 0.0, sy = 0.0;
            for (const p of points) {
                sx += p.x;
                sy += p.y;
            }
            this.centroid = { x: sx / points.length, y: sy / points.length };

            let maxR = 0.0;
            for (const p of points) {
                const dx = p.x - this.centroid.x;
                const dy = p.y - this.centroid.y;
                maxR = Math.max(maxR, Math.hypot(dx, dy));
            }
            this.scaleR = maxR > 1e-12 ? maxR : 1.0;

            for (const p of points) {
                this.points.push({
                    x: (p.x - this.centroid.x) / this.scaleR,
                    y: (p.y - this.centroid.y) / this.scaleR
                });
            }
        }
    }

    isValid() {
        if (this.points.length < 3 || this.scaleR < 1e-12) return false;
        const p0 = this.points[0];
        const p1 = this.points[1];
        for (let i = 2; i < this.points.length; i++) {
            const p2 = this.points[i];
            const area2 = Math.abs((p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x));
            if (area2 > 1e-9) return true;
        }
        return false;
    }

    getDimension() {
        return 5;
    }

    getInitialEllipsoid(center, shapeMatrix) {
        center.set(0, 1.0);
        center.set(1, 0.0);
        center.set(2, 1.0);
        center.set(3, 0.0);
        center.set(4, 0.0);

        const rMin = this.computeInnerRadiusEstimate();
        const boundB = 1.5 / (rMin * rMin);
        const boundb = 1.5 / rMin;
        const radSq = 2.0 * boundB * boundB + boundB * boundB + 2.0 * boundb * boundb;

        for (let i = 0; i < 5; i++) {
            shapeMatrix.set(i, i, radSq);
        }
    }

    computeInnerRadiusEstimate() {
        const pts = this.points;
        let minH = 1.0;
        for (let i = 0; i < pts.length; i++) {
            for (let j = i + 1; j < pts.length; j++) {
                const dx = pts[j].x - pts[i].x;
                const dy = pts[j].y - pts[i].y;
                const len = Math.hypot(dx, dy);
                if (len < 1e-9) continue;

                const nx = -dy / len;
                const ny = dx / len;
                const d = nx * pts[i].x + ny * pts[i].y;

                let allSameSide = true;
                for (let k = 0; k < pts.length; k++) {
                    const proj = nx * pts[k].x + ny * pts[k].y;
                    if (d >= 0 && proj > d + 1e-9) { allSameSide = false; break; }
                    if (d < 0 && proj < d - 1e-9) { allSameSide = false; break; }
                }
                if (allSameSide && Math.abs(d) > 1e-9) {
                    minH = Math.min(minH, Math.abs(d));
                }
            }
        }
        return Math.max(minH * 0.7, 0.15);
    }

    evaluateOracle(beta) {
        const B11 = beta.get(0);
        const B12 = beta.get(1);
        const B22 = beta.get(2);
        const b1  = beta.get(3);
        const b2  = beta.get(4);

        if (B11 <= 1e-12) {
            const g = new Vector(5, 0.0);
            g.set(0, -1.0);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        const detB = B11 * B22 - B12 * B12;
        if (detB <= 1e-12) {
            const g = new Vector(5, 0.0);
            g.set(0, -B22);
            g.set(1, 2.0 * B12);
            g.set(2, -B11);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        let maxViolation = 0.0;
        let violatedIdx = -1;

        for (let i = 0; i < this.points.length; i++) {
            const x = this.points[i].x;
            const y = this.points[i].y;
            const val = x * x * B11 + 2.0 * x * y * B12 + y * y * B22 + 2.0 * x * b1 + 2.0 * y * b2 - 1.0;
            if (val > maxViolation) {
                maxViolation = val;
                violatedIdx = i;
            }
        }

        if (violatedIdx !== -1) {
            const x = this.points[violatedIdx].x;
            const y = this.points[violatedIdx].y;
            const g = new Vector(5, 0.0);
            g.set(0, x * x);
            g.set(1, 2.0 * x * y);
            g.set(2, y * y);
            g.set(3, 2.0 * x);
            g.set(4, 2.0 * y);
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        const quadB = b1 * b1 * B22 - 2.0 * b1 * b2 * B12 + b2 * b2 * B11;
        const D = detB + quadB;

        if (D <= 1e-14) {
            const g = new Vector(5, 0.0);
            g.set(0, -(B22 + b2 * b2));
            return { isFeasible: false, objectiveValue: 0.0, cutNormal: g };
        }

        const phi = (detB * detB * detB) / (D * D);

        const dDet = [B22, -2.0 * B12, B11, 0.0, 0.0];
        const dD = [
            B22 + b2 * b2,
            -2.0 * (B12 + b1 * b2),
            B11 + b1 * b1,
            2.0 * (b1 * B22 - b2 * B12),
            2.0 * (b2 * B11 - b1 * B12)
        ];

        const g = new Vector(5, 0.0);
        for (let k = 0; k < 5; k++) {
            const grad_k = 3.0 * D * dDet[k] - 2.0 * detB * dD[k];
            g.set(k, -grad_k);
        }

        return { isFeasible: true, objectiveValue: phi, cutNormal: g };
    }

    projectToBoundary(beta) {
        // Сначала расшифровываем центр и оси из текущего вектора beta
        const rawEllipse = this.decodeSolution(beta);
        if (!rawEllipse) return null;

        const cosA = Math.cos(rawEllipse.angleRad);
        const sinA = Math.sin(rawEllipse.angleRad);
        const a2 = rawEllipse.semiAxisA * rawEllipse.semiAxisA;
        const b2 = rawEllipse.semiAxisB * rawEllipse.semiAxisB;

        // Ищем точку, которая сильнее всего вылезает за пределы этого эллипса
        let maxNormDistSq = 0.0;
        for (const p of this.rawPoints) {
            const dx = p.x - rawEllipse.centerX;
            const dy = p.y - rawEllipse.centerY;
            
            // Проецируем вектор (dx, dy) на повернутые главные оси эллипса
            const u =  dx * cosA + dy * sinA;
            const v = -dx * sinA + dy * cosA;
            
            const normDistSq = (u * u) / a2 + (v * v) / b2;
            if (normDistSq > maxNormDistSq) {
                maxNormDistSq = normDistSq;
            }
        }

        if (maxNormDistSq <= 1e-12) return null;

        // Увеличиваем обе полуоси в sqrt(maxNormDistSq) раз — 
        // теперь самая дальняя точка ляжет точно на границу эллипса!
        const scale = Math.sqrt(maxNormDistSq);
        const newA = rawEllipse.semiAxisA * scale;
        const newB = rawEllipse.semiAxisB * scale;

        return {
            centerX: rawEllipse.centerX,
            centerY: rawEllipse.centerY,
            semiAxisA: newA,
            semiAxisB: newB,
            angleRad: rawEllipse.angleRad,
            angleDeg: rawEllipse.angleDeg,
            area: Math.PI * newA * newB
        };
    }

    decodeSolution(beta) {
        if (!beta) return null;
        const B11 = beta.get(0);
        const B12 = beta.get(1);
        const B22 = beta.get(2);
        const b1  = beta.get(3);
        const b2  = beta.get(4);

        const detB = B11 * B22 - B12 * B12;
        if (B11 <= 1e-12 || detB <= 1e-12) return null;

        const inv00 =  B22 / detB;
        const inv01 = -B12 / detB;
        const inv11 =  B11 / detB;

        const ax = -(b1 * inv00 + b2 * inv01);
        const ay = -(b1 * inv01 + b2 * inv11);

        const k = 1.0 - (b1 * ax + b2 * ay);
        if (k <= 1e-12) return null;

        const A11 = B11 / k;
        const A12 = B12 / k;
        const A22 = B22 / k;

        const trace = A11 + A22;
        const disc = Math.sqrt(Math.max(0.0, (A11 - A22) * (A11 - A22) + 4.0 * A12 * A12));
        const lambdaMin = 0.5 * (trace - disc);
        const lambdaMax = 0.5 * (trace + disc);

        if (lambdaMin <= 1e-12 || lambdaMax <= 1e-12) return null;

        const a = (1.0 / Math.sqrt(lambdaMin)) * this.scaleR;
        const b = (1.0 / Math.sqrt(lambdaMax)) * this.scaleR;

        // Точный угол направления БОЛЬШОЙ полуоси (собственный вектор для lambdaMin)
        let angleRad = 0.0;
        if (Math.abs(A12) > 1e-12) {
            angleRad = Math.atan2(lambdaMin - A11, A12);
        } else {
            angleRad = (A11 <= A22) ? 0.0 : (Math.PI / 2.0);
        }

        return {
            centerX: ax * this.scaleR + this.centroid.x,
            centerY: ay * this.scaleR + this.centroid.y,
            semiAxisA: a,
            semiAxisB: b,
            angleRad: angleRad,
            angleDeg: angleRad * 180.0 / Math.PI,
            area: Math.PI * a * b
        };
    }
}
