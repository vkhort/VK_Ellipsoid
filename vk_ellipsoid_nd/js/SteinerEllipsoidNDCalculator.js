export class SteinerEllipsoidNDCalculator {
    static compute(n, mode, allPoints, targetEllipsoid) {
        if (!targetEllipsoid || !allPoints || allPoints.length === 0) {
            return { ready: false, required: 0, found: 0 };
        }

        const required = (mode === 'axis_centered') ? 1
                       : (mode === 'axis_shifted') ? 2
                       : (mode === 'rot_centered') ? n
                       : (n + 1);

        let axes = targetEllipsoid.axes;
        if (!axes && targetEllipsoid.covMatrix) {
            const C = Array.from({ length: n }, (_, r) =>
                Array.from({ length: n }, (_, c) => targetEllipsoid.covMatrix.at(r, c))
            );
            const dec = this.decodeCovMatrixND(n, targetEllipsoid.center, C);
            axes = dec ? dec.axes : null;
        }
        if (!axes) return { ready: false, required, found: 0 };
        const semiAxes = targetEllipsoid.semiAxes;
        const center = targetEllipsoid.center;

        const scored = [];
        for (let idx = 0; idx < allPoints.length; idx++) {
            const p = allPoints[idx];
            let normSq = 0.0;
            for (let k = 0; k < n; k++) {
                let proj = 0.0;
                const ek = axes[k];
                for (let d = 0; d < n; d++) {
                    proj += (p[d] - center[d]) * ek[d];
                }
                const ak = semiAxes[k];
                normSq += (proj * proj) / (ak * ak);
            }
            scored.push({ p, normSq, index: idx + 1 });
        }

        scored.sort((a, b) => b.normSq - a.normSq);
        if (scored.length < required) {
            return { ready: false, required, found: scored.length };
        }

        const strictBoundary = scored.filter(item => item.normSq >= 0.995);
        const poolSize = (strictBoundary.length >= required)
            ? Math.min(strictBoundary.length, n + 4)
            : required;
        const activeItems = scored.slice(0, poolSize);

        if (mode === 'axis_centered') {
            return this.solveAxisCentered(n, activeItems);
        } else if (mode === 'axis_shifted') {
            return this.solveAxisShifted(n, activeItems);
        } else if (mode === 'rot_centered') {
            return this.solveRotCentered(n, activeItems);
        } else {
            return this.solveGeneralSteinerND(n, activeItems);
        }
    }

    static solveAxisCentered(n, items) {
        let best = items[0];
        let bestScore = -1.0;
        for (const it of items) {
            let prod = 1.0, norm = 0.0;
            for (let d = 0; d < n; d++) {
                prod *= Math.abs(it.p[d]);
                norm += it.p[d] * it.p[d];
            }
            const score = prod + 1e-6 * Math.sqrt(norm);
            if (score > bestScore) {
                bestScore = score;
                best = it;
            }
        }

        const sn = Math.sqrt(n);
        const semi = new Array(n);
        for (let d = 0; d < n; d++) {
            semi[d] = sn * Math.abs(best.p[d]);
            if (semi[d] <= 1e-9) return { ready: false, required: 1, found: items.length };
        }

        return {
            ready: true,
            supportItems: [best],
            ellipsoid: this.buildAxisEllipsoid(n, new Array(n).fill(0.0), semi)
        };
    }

    static solveAxisShifted(n, items) {
        let bestPair = null;
        let bestScore = 1e-12;

        for (let i = 0; i < items.length; i++) {
            for (let j = i + 1; j < items.length; j++) {
                let prod = 1.0;
                for (let d = 0; d < n; d++) {
                    prod *= Math.abs(items[j].p[d] - items[i].p[d]);
                }
                if (prod > bestScore) {
                    bestScore = prod;
                    bestPair = [items[i], items[j]];
                }
            }
        }
        if (!bestPair) return { ready: false, required: 2, found: items.length };

        const halfSn = 0.5 * Math.sqrt(n);
        const center = new Array(n);
        const semi = new Array(n);
        for (let d = 0; d < n; d++) {
            center[d] = 0.5 * (bestPair[0].p[d] + bestPair[1].p[d]);
            semi[d] = halfSn * Math.abs(bestPair[1].p[d] - bestPair[0].p[d]);
        }

        return {
            ready: true,
            supportItems: bestPair,
            ellipsoid: this.buildAxisEllipsoid(n, center, semi)
        };
    }

    static solveRotCentered(n, items) {
        const combos = this.combinations(items, n);
        let bestCombo = null;
        let maxDet = 1e-10;

        for (const cmb of combos) {
            const mat = cmb.map(it => [...it.p]);
            const det = this.absDet(mat, n);
            if (det > maxDet) {
                maxDet = det;
                bestCombo = cmb;
            }
        }
        if (!bestCombo) return { ready: false, required: n, found: items.length };

        const S = Array.from({ length: n }, () => new Array(n).fill(0.0));
        for (const it of bestCombo) {
            for (let r = 0; r < n; r++) {
                for (let c = 0; c < n; c++) {
                    S[r][c] += it.p[r] * it.p[c];
                }
            }
        }

        const ell = this.decodeCovMatrixND(n, new Array(n).fill(0.0), S);
        return ell ? { ready: true, supportItems: bestCombo, ellipsoid: ell }
                   : { ready: false, required: n, found: items.length };
    }
    static solveGeneralSteinerND(n, items) {
        const combos = this.combinations(items, n + 1);
        let bestCombo = null;
        let maxDet = 1e-10;

        for (const cmb of combos) {
            const p0 = cmb[0].p;
            const diffs = [];
            for (let m = 1; m <= n; m++) {
                const row = new Array(n);
                for (let d = 0; d < n; d++) row[d] = cmb[m].p[d] - p0[d];
                diffs.push(row);
            }
            const det = this.absDet(diffs, n);
            if (det > maxDet) {
                maxDet = det;
                bestCombo = cmb;
            }
        }
        if (!bestCombo) return { ready: false, required: n + 1, found: items.length };

        const center = new Array(n).fill(0.0);
        for (const it of bestCombo) {
            for (let d = 0; d < n; d++) center[d] += it.p[d];
        }
        for (let d = 0; d < n; d++) center[d] /= (n + 1);

        const factor = n / (n + 1);
        const S = Array.from({ length: n }, () => new Array(n).fill(0.0));
        for (const it of bestCombo) {
            for (let r = 0; r < n; r++) {
                const vr = it.p[r] - center[r];
                for (let c = 0; c < n; c++) {
                    S[r][c] += factor * vr * (it.p[c] - center[c]);
                }
            }
        }

        const ell = this.decodeCovMatrixND(n, center, S);
        return ell ? { ready: true, supportItems: bestCombo, ellipsoid: ell }
                   : { ready: false, required: n + 1, found: items.length };
    }

    static combinations(arr, k) {
        const res = [];
        const cur = [];
        const dfs = (start) => {
            if (cur.length === k) {
                res.push([...cur]);
                return;
            }
            for (let i = start; i <= arr.length - (k - cur.length); i++) {
                cur.push(arr[i]);
                dfs(i + 1);
                cur.pop();
            }
        };
        dfs(0);
        return res;
    }

    static absDet(mat, n) {
        const a = mat.map(r => [...r]);
        let det = 1.0;
        for (let i = 0; i < n; i++) {
            let pivot = i;
            for (let r = i + 1; r < n; r++) {
                if (Math.abs(a[r][i]) > Math.abs(a[pivot][i])) pivot = r;
            }
            if (Math.abs(a[pivot][i]) < 1e-13) return 0.0;
            if (pivot !== i) {
                const tmp = a[i]; a[i] = a[pivot]; a[pivot] = tmp;
            }
            det *= a[i][i];
            for (let r = i + 1; r < n; r++) {
                const f = a[r][i] / a[i][i];
                for (let c = i + 1; c < n; c++) a[r][c] -= f * a[i][c];
            }
        }
        return Math.abs(det);
    }

    static buildAxisEllipsoid(n, center, semi) {
        const S = Array.from({ length: n }, () => new Array(n).fill(0.0));
        for (let i = 0; i < n; i++) {
            S[i][i] = semi[i] * semi[i];
        }

        const pairs = semi.map((val, idx) => {
            const vec = new Array(n).fill(0.0);
            vec[idx] = 1.0;
            return { val, vec };
        });
        pairs.sort((a, b) => b.val - a.val);
        const sortedSemi = pairs.map(p => p.val);
        const sortedAxes = pairs.map(p => p.vec);
        return {
            n,
            center,
            semiAxes: sortedSemi,
            axes: sortedAxes,
            covMatrix: { at: (r, c) => S[r][c] },
            volume: this.computeVolumeND(n, sortedSemi)
        };
    }

    static decodeCovMatrixND(n, center, S) {
        const a = S.map(r => [...r]);
        const v = Array.from({ length: n }, (_, i) => {
            const row = new Array(n).fill(0.0);
            row[i] = 1.0;
            return row;
        });

        for (let iter = 0; iter < 120; iter++) {
            let p = 0, q = 1, maxVal = 0.0;
            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    if (Math.abs(a[i][j]) > maxVal) {
                        maxVal = Math.abs(a[i][j]);
                        p = i; q = j;
                    }
                }
            }
            if (maxVal < 1e-13) break;

            const app = a[p][p], aqq = a[q][q], apq = a[p][q];
            const phi = 0.5 * Math.atan2(2.0 * apq, aqq - app);
            const c = Math.cos(phi), s = Math.sin(phi);

            a[p][p] = c * c * app - 2.0 * s * c * apq + s * s * aqq;
            a[q][q] = s * s * app + 2.0 * s * c * apq + c * c * aqq;
            a[p][q] = a[q][p] = 0.0;

            for (let r = 0; r < n; r++) {
                if (r !== p && r !== q) {
                    const arp = a[r][p], arq = a[r][q];
                    a[r][p] = a[p][r] = c * arp - s * arq;
                    a[r][q] = a[q][r] = s * arp + c * arq;
                }
            }
            for (let i = 0; i < n; i++) {
                const vip = v[i][p], viq = v[i][q];
                v[i][p] = c * vip - s * viq;
                v[i][q] = s * vip + c * viq;
            }
        }

        const eigen = new Array();
        for (let i = 0; i < n; i++) {
            if (a[i][i] <= 1e-13) return null;
            const vec = new Array(n);
            for (let r = 0; r < n; r++) vec[r] = v[r][i];
            eigen.push({ val: Math.sqrt(a[i][i]), vec });
        }
        eigen.sort((x, y) => y.val - x.val);

        const semiAxes = eigen.map(e => e.val);
        const axes = eigen.map(e => e.vec);

        return {
            n,
            center,
            semiAxes,
            axes,
            covMatrix: { at: (r, c) => S[r][c] },
            volume: this.computeVolumeND(n, semiAxes)
        };
    }

    static computeVolumeND(n, semiAxes) {
        const unitBallVol = {
            2: Math.PI,
            3: (4.0 / 3.0) * Math.PI,
            4: 0.5 * Math.PI * Math.PI,
            5: (8.0 / 15.0) * Math.PI * Math.PI,
            6: (1.0 / 6.0) * Math.PI * Math.PI * Math.PI
        }[n] || 1.0;

        let prod = 1.0;
        for (const a of semiAxes) prod *= a;
        return unitBallVol * prod;
    }
}
