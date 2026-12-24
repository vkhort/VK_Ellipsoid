export class IdealEllipseCalculator {
    static compute(mode, allPoints, targetEllipsoid) {
        if (!targetEllipsoid || !allPoints || allPoints.length === 0) {
            return { ready: false, required: 0, found: 0 };
        }

        const required = (mode === 'axis_centered') ? 1 : (mode === 'general' ? 3 : 2);

        const cosA = Math.cos(targetEllipsoid.angleRad);
        const sinA = Math.sin(targetEllipsoid.angleRad);
        const a2 = targetEllipsoid.semiAxisA * targetEllipsoid.semiAxisA;
        const b2 = targetEllipsoid.semiAxisB * targetEllipsoid.semiAxisB;

        const scored = [];
        for (const p of allPoints) {
            const dx = p.x - targetEllipsoid.centerX;
            const dy = p.y - targetEllipsoid.centerY;
            const u = dx * cosA + dy * sinA;
            const v = -dx * sinA + dy * cosA;
            const normSq = (u * u) / a2 + (v * v) / b2;
            scored.push({ p, normSq });
        }

        scored.sort((a, b) => b.normSq - a.normSq);
        if (scored.length < required) {
            return { ready: false, required, found: scored.length };
        }

        const strictBoundary = scored.filter(item => item.normSq >= 0.995).map(item => item.p);
        const activePts = (strictBoundary.length >= required)
            ? strictBoundary
            : scored.slice(0, required).map(item => item.p);

        if (mode === 'axis_centered') {
            return this.solveAxisCentered(activePts);
        } else if (mode === 'rot_centered') {
            return this.solveRotCentered(activePts);
        } else if (mode === 'axis_shifted') {
            return this.solveAxisShifted(activePts);
        } else {
            return this.solveGeneralSteiner(activePts);
        }
    }

    // Задача 1 (q = 2): 1 опорная точка (максимальный разброс |x * y|)
    static solveAxisCentered(pts) {
        let bestP = pts[0];
        let bestScore = -1.0;
        for (const p of pts) {
            const score = Math.abs(p.x * p.y) + 1e-6 * Math.hypot(p.x, p.y);
            if (score > bestScore) {
                bestScore = score;
                bestP = p;
            }
        }
        const a = Math.SQRT2 * Math.abs(bestP.x);
        const b = Math.SQRT2 * Math.abs(bestP.y);
        if (a <= 1e-9 || b <= 1e-9) return { ready: false, required: 1, found: pts.length };

        return {
            ready: true,
            supportPoints: [bestP],
            ellipse: this.formatAxisEllipse(0.0, 0.0, a, b)
        };
    }

    // Задача 2 (q = 3): 2 опорные точки с максимальной площадью треугольника O-P1-P2
    static solveRotCentered(pts) {
        let bestPair = null;
        let maxArea2 = 1e-9;

        for (let i = 0; i < pts.length; i++) {
            for (let j = i + 1; j < pts.length; j++) {
                const det = Math.abs(pts[i].x * pts[j].y - pts[i].y * pts[j].x);
                if (det > maxArea2) {
                    maxArea2 = det;
                    bestPair = [pts[i], pts[j]];
                }
            }
        }
        if (!bestPair) return { ready: false, required: 2, found: pts.length };

        const p1 = bestPair[0], p2 = bestPair[1];
        const s11 = p1.x * p1.x + p2.x * p2.x;
        const s12 = p1.x * p1.y + p2.x * p2.y;
        const s22 = p1.y * p1.y + p2.y * p2.y;

        const detS = s11 * s22 - s12 * s12;
        if (detS <= 1e-12) return { ready: false, required: 2, found: pts.length };

        const ell = this.decodeMatrixEllipse(0.0, 0.0, s22 / detS, -s12 / detS, s11 / detS);
        return ell ? { ready: true, supportPoints: bestPair, ellipse: ell }
                   : { ready: false, required: 2, found: pts.length };
    }

    // Задача 3 (q = 4): 2 опорные точки с максимальным разбросом |dx * dy|
    static solveAxisShifted(pts) {
        let bestPair = null;
        let bestScore = 1e-9;

        for (let i = 0; i < pts.length; i++) {
            for (let j = i + 1; j < pts.length; j++) {
                const dx = Math.abs(pts[i].x - pts[j].x);
                const dy = Math.abs(pts[i].y - pts[j].y);
                const score = dx * dy;
                if (score > bestScore) {
                    bestScore = score;
                    bestPair = [pts[i], pts[j]];
                }
            }
        }
        if (!bestPair) return { ready: false, required: 2, found: pts.length };

        const p1 = bestPair[0], p2 = bestPair[1];
        const cx = 0.5 * (p1.x + p2.x);
        const cy = 0.5 * (p1.y + p2.y);
        const a = (Math.SQRT2 * 0.5) * Math.abs(p2.x - p1.x);
        const b = (Math.SQRT2 * 0.5) * Math.abs(p2.y - p1.y);

        return {
            ready: true,
            supportPoints: bestPair,
            ellipse: this.formatAxisEllipse(cx, cy, a, b)
        };
    }

    // Задача 4 (q = 5): 3 опорные точки с максимальной площадью треугольника (Эллипс Штейнера)
    static solveGeneralSteiner(pts) {
        let bestTri = null;
        let maxTwiceArea = 1e-8;

        for (let i = 0; i < pts.length; i++) {
            for (let j = i + 1; j < pts.length; j++) {
                for (let k = j + 1; k < pts.length; k++) {
                    const p1 = pts[i], p2 = pts[j], p3 = pts[k];
                    const twiceArea = Math.abs(
                        (p2.x - p1.x) * (p3.y - p1.y) - (p3.x - p1.x) * (p2.y - p1.y)
                    );
                    if (twiceArea > maxTwiceArea) {
                        maxTwiceArea = twiceArea;
                        bestTri = [p1, p2, p3];
                    }
                }
            }
        }
        if (!bestTri) return { ready: false, required: 3, found: pts.length };

        const p1 = bestTri[0], p2 = bestTri[1], p3 = bestTri[2];
        const cx = (p1.x + p2.x + p3.x) / 3.0;
        const cy = (p1.y + p2.y + p3.y) / 3.0;

        let s11 = 0.0, s12 = 0.0, s22 = 0.0;
        for (const p of bestTri) {
            const vx = p.x - cx;
            const vy = p.y - cy;
            s11 += vx * vx;
            s12 += vx * vy;
            s22 += vy * vy;
        }
        s11 *= (2.0 / 3.0);
        s12 *= (2.0 / 3.0);
        s22 *= (2.0 / 3.0);

        const detS = s11 * s22 - s12 * s12;
        if (detS <= 1e-12) return { ready: false, required: 3, found: pts.length };

        const ell = this.decodeMatrixEllipse(cx, cy, s22 / detS, -s12 / detS, s11 / detS);
        return ell ? { ready: true, supportPoints: bestTri, ellipse: ell }
                   : { ready: false, required: 3, found: pts.length };
    }

    static formatAxisEllipse(cx, cy, a, b) {
        if (a >= b) {
            return { centerX: cx, centerY: cy, semiAxisA: a, semiAxisB: b, angleRad: 0.0, angleDeg: 0.0, area: Math.PI * a * b };
        }
        return { centerX: cx, centerY: cy, semiAxisA: b, semiAxisB: a, angleRad: Math.PI / 2, angleDeg: 90.0, area: Math.PI * a * b };
    }

    static decodeMatrixEllipse(cx, cy, A11, A12, A22) {
        const trace = A11 + A22;
        const disc = Math.sqrt(Math.max(0.0, (A11 - A22) * (A11 - A22) + 4.0 * A12 * A12));
        const lMax = 0.5 * (trace + disc);
        const lMin = 0.5 * (trace - disc);
        if (lMax <= 1e-13 || lMin <= 1e-13) return null;

        const a = 1.0 / Math.sqrt(lMin);
        const b = 1.0 / Math.sqrt(lMax);
        const angleRad = Math.abs(A12) > 1e-13
            ? Math.atan2(lMin - A11, A12)
            : (A11 <= A22 ? 0.0 : Math.PI / 2);

        let angleDeg = (angleRad * 180.0) / Math.PI;
        if (angleDeg <= -90.0) angleDeg += 180.0;
        if (angleDeg > 90.0) angleDeg -= 180.0;

        return { centerX: cx, centerY: cy, semiAxisA: a, semiAxisB: b, angleRad, angleDeg, area: Math.PI * a * b };
    }
}
