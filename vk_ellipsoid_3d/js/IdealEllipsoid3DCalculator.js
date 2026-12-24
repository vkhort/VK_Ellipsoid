import { Matrix } from './Matrix.js';

export class IdealEllipsoid3DCalculator {
    static compute(mode, allPoints, targetEllipsoid) {
        if (!targetEllipsoid || !allPoints || allPoints.length === 0) {
            return { ready: false, required: 0, found: 0 };
        }

        const required = (mode === 'axis_centered') ? 1
                       : (mode === 'axis_shifted') ? 2
                       : (mode === 'rot_centered') ? 3
                       : 4;

        const a2 = targetEllipsoid.semiAxisA * targetEllipsoid.semiAxisA;
        const b2 = targetEllipsoid.semiAxisB * targetEllipsoid.semiAxisB;
        const c2 = targetEllipsoid.semiAxisC * targetEllipsoid.semiAxisC;
       const e1 = targetEllipsoid.axes[0];
        const e2 = targetEllipsoid.axes[1];
        const e3 = targetEllipsoid.axes[2];

        const scored = [];
        for (const p of allPoints) {
            const dx = p.x - targetEllipsoid.center.x;
            const dy = p.y - targetEllipsoid.center.y;
            const dz = p.z - targetEllipsoid.center.z;

            const u = dx * e1[0] + dy * e1[1] + dz * e1[2];
            const v = dx * e2[0] + dy * e2[1] + dz * e2[2];
            const w = dx * e3[0] + dy * e3[1] + dz * e3[2];

            const normSq = (u * u) / a2 + (v * v) / b2 + (w * w) / c2;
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
        } else if (mode === 'axis_shifted') {
            return this.solveAxisShifted(activePts);
        } else if (mode === 'rot_centered') {
            return this.solveRotCentered(activePts);
        } else {
            return this.solveGeneralSteiner3D(activePts);
        }
    }

    // Задача 1 (q = 3): 1 опорная точка (максимум |x * y * z|)
    static solveAxisCentered(pts) {
        let bestP = pts[0];
        let bestScore = -1.0;
        for (const p of pts) {
            const score = Math.abs(p.x * p.y * p.z) + 1e-6 * Math.hypot(p.x, p.y, p.z);
            if (score > bestScore) {
                bestScore = score;
                bestP = p;
            }
        }
        const s3 = Math.sqrt(3.0);
        const a = s3 * Math.abs(bestP.x);
        const b = s3 * Math.abs(bestP.y);
        const c = s3 * Math.abs(bestP.z);
        if (a <= 1e-9 || b <= 1e-9 || c <= 1e-9) {
            return { ready: false, required: 1, found: pts.length };
        }

        return {
            ready: true,
            supportPoints: [bestP],
            ellipsoid: {
                center: { x: 0.0, y: 0.0, z: 0.0 },
                semiAxisA: a,
                semiAxisB: b,
                semiAxisC: c,
                axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
                volume: (4.0 / 3.0) * Math.PI * a * b * c
            }
        };
    }

    // Задача 3 (q = 6): 2 опорные точки с максимальным разбросом |dx * dy * dz|
    static solveAxisShifted(pts) {
        let bestPair = null;
        let bestScore = 1e-9;

        for (let i = 0; i < pts.length; i++) {
            for (let j = i + 1; j < pts.length; j++) {
                const dx = Math.abs(pts[i].x - pts[j].x);
                const dy = Math.abs(pts[i].y - pts[j].y);
                const dz = Math.abs(pts[i].z - pts[j].z);
                const score = dx * dy * dz;
                if (score > bestScore) {
                    bestScore = score;
                    bestPair = [pts[i], pts[j]];
                }
            }
        }
        if (!bestPair) return { ready: false, required: 2, found: pts.length };

        const p1 = bestPair[0], p2 = bestPair[1];
        const halfS3 = 0.5 * Math.sqrt(3.0);
        const a = halfS3 * Math.abs(p2.x - p1.x);
        const b = halfS3 * Math.abs(p2.y - p1.y);
        const c = halfS3 * Math.abs(p2.z - p1.z);

        return {
            ready: true,
            supportPoints: bestPair,
            ellipsoid: {
                center: {
                    x: 0.5 * (p1.x + p2.x),
                    y: 0.5 * (p1.y + p2.y),
                    z: 0.5 * (p1.z + p2.z)
                },
                semiAxisA: a,
                semiAxisB: b,
                semiAxisC: c,
                axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
                volume: (4.0 / 3.0) * Math.PI * a * b * c
            }
        };
    }

    // Задача 2 (q = 6): 3 опорные точки с максимальным объёмом тетраэдра O-P1-P2-P3
    static solveRotCentered(pts) {
        let bestTri = null;
        let maxDet = 1e-8;

        for (let i = 0; i < pts.length; i++) {
            for (let j = i + 1; j < pts.length; j++) {
                for (let k = j + 1; k < pts.length; k++) {
                    const p1 = pts[i], p2 = pts[j], p3 = pts[k];
                    const det = Math.abs(
                        p1.x * (p2.y * p3.z - p2.z * p3.y) -
                        p1.y * (p2.x * p3.z - p2.z * p3.x) +
                        p1.z * (p2.x * p3.y - p2.y * p3.x)
                    );
                    if (det > maxDet) {
                        maxDet = det;
                        bestTri = [p1, p2, p3];
                    }
                }
            }
        }
        if (!bestTri) return { ready: false, required: 3, found: pts.length };

        const S = new Matrix(3, 3, 0.0);
        for (const p of bestTri) {
            const v = [p.x, p.y, p.z];
            for (let r = 0; r < 3; r++) {
                for (let c = 0; c < 3; c++) {
                    S.set(r, c, S.at(r, c) + v[r] * v[c]);
                }
            }
        }

        const ell = this.decodeCovMatrix3D({ x: 0.0, y: 0.0, z: 0.0 }, S);
        return ell ? { ready: true, supportPoints: bestTri, ellipsoid: ell }
                   : { ready: false, required: 3, found: pts.length };
    }

    // Задача 4 (q = 9): 4 опорные точки с максимальным объёмом тетраэдра (3D-эллипсоид Штейнера)
    static solveGeneralSteiner3D(pts) {
        let bestTet = null;
        let maxSixVol = 1e-8;

        for (let i = 0; i < pts.length; i++) {
            for (let j = i + 1; j < pts.length; j++) {
                for (let k = j + 1; k < pts.length; k++) {
                    for (let m = k + 1; m < pts.length; m++) {
                        const p1 = pts[i], p2 = pts[j], p3 = pts[k], p4 = pts[m];
                        const ax = p2.x - p1.x, ay = p2.y - p1.y, az = p2.z - p1.z;
                        const bx = p3.x - p1.x, by = p3.y - p1.y, bz = p3.z - p1.z;
                        const cx = p4.x - p1.x, cy = p4.y - p1.y, cz = p4.z - p1.z;

                        const sixVol = Math.abs(
                            ax * (by * cz - bz * cy) -
                            ay * (bx * cz - bz * cx) +
                            az * (bx * cy - by * cx)
                        );
                        if (sixVol > maxSixVol) {
                            maxSixVol = sixVol;
                            bestTet = [p1, p2, p3, p4];
                        }
                    }
                }
            }
        }
        if (!bestTet) return { ready: false, required: 4, found: pts.length };

        const center = {
            x: 0.25 * (bestTet[0].x + bestTet[1].x + bestTet[2].x + bestTet[3].x),
            y: 0.25 * (bestTet[0].y + bestTet[1].y + bestTet[2].y + bestTet[3].y),
            z: 0.25 * (bestTet[0].z + bestTet[1].z + bestTet[2].z + bestTet[3].z)
        };

        // Ковариационная матрица Sigma = (3/4) * sum(v_r * v_r^T)
        const S = new Matrix(3, 3, 0.0);
        for (const p of bestTet) {
            const v = [p.x - center.x, p.y - center.y, p.z - center.z];
            for (let r = 0; r < 3; r++) {
                for (let c = 0; c < 3; c++) {
                    S.set(r, c, S.at(r, c) + 0.75 * v[r] * v[c]);
                }
            }
        }

        const ell = this.decodeCovMatrix3D(center, S);
        return ell ? { ready: true, supportPoints: bestTet, ellipsoid: ell }
                   : { ready: false, required: 4, found: pts.length };
    }

    // Преобразует матрицу Sigma = A^(-1) (3x3) в полуоси и ортонормированные оси
    static decodeCovMatrix3D(center, S) {
        // Встроенный метод Якоби для симметричной матрицы 3x3 (не зависит от Matrix.js)
        const a = [
            [S.at(0, 0), S.at(0, 1), S.at(0, 2)],
            [S.at(1, 0), S.at(1, 1), S.at(1, 2)],
            [S.at(2, 0), S.at(2, 1), S.at(2, 2)]
        ];
        const v = new Array(3);
        v[0] =[1, 0, 0];
        v[1] =[0, 1, 0];
        v[2] =[0, 0, 1];

        for (let iter = 0; iter < 50; iter++) {
            let p = 0, q = 1;
            let maxVal = Math.abs(a[0][1]);
            if (Math.abs(a[0][2]) > maxVal) { maxVal = Math.abs(a[0][2]); p = 0; q = 2; }
            if (Math.abs(a[1][2]) > maxVal) { maxVal = Math.abs(a[1][2]); p = 1; q = 2; }
            if (maxVal < 1e-13) break;

            const app = a[p][p], aqq = a[q][q], apq = a[p][q];
            const phi = 0.5 * Math.atan2(2.0 * apq, aqq - app);
            const c = Math.cos(phi), s = Math.sin(phi);

            a[p][p] = c * c * app - 2.0 * s * c * apq + s * s * aqq;
            a[q][q] = s * s * app + 2.0 * s * c * apq + c * c * aqq;
            a[p][q] = a[q][p] = 0.0;

            const r = 3 - p - q;
            const arp = a[r][p], arq = a[r][q];
            a[r][p] = a[p][r] = c * arp - s * arq;
            a[r][q] = a[q][r] = s * arp + c * arq;

            for (let i = 0; i < 3; i++) {
                const vip = v[i][p], viq = v[i][q];
                v[i][p] = c * vip - s * viq;
                v[i][q] = s * vip + c * viq;
            }
        }

        const items = [
            { val: a[0][0], vec: [v[0][0], v[1][0], v[2][0]] },
            { val: a[1][1], vec: [v[0][1], v[1][1], v[2][1]] },
            { val: a[2][2], vec: [v[0][2], v[1][2], v[2][2]] }
        ];
        items.sort((x, y) => y.val - x.val);

        if (items[0].val <= 1e-13 || items[1].val <= 1e-13 || items[2].val <= 1e-13) {
            return null;
        }

        const sa = Math.sqrt(items[0].val);
        const sb = Math.sqrt(items[1].val);
        const sc = Math.sqrt(items[2].val);

        return {
            center,
            semiAxisA: sa,
            semiAxisB: sb,
            semiAxisC: sc,
            axes: [items[0].vec, items[1].vec, items[2].vec],
            volume: (4.0 / 3.0) * Math.PI * sa * sb * sc
        };
    }
}
