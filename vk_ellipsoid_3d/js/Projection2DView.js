export class Projection2DView {
    constructor(canvas, axisI, axisJ, labelI, labelJ, maxBound = 10) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.axisI = axisI; // 0=X, 1=Y, 2=Z
        this.axisJ = axisJ;
        this.labelI = labelI;
        this.labelJ = labelJ;
        this.maxBound = maxBound;
        this.padding = 18;
    }

    get scale() {
        const minSide = Math.min(this.canvas.width, this.canvas.height);
        return (minSide / 2 - this.padding) / this.maxBound;
    }

    toScreen(x, y) {
        return {
            px: this.canvas.width / 2 + x * this.scale,
            py: this.canvas.height / 2 - y * this.scale
        };
    }

    // Ковариационная матрица Sigma = sum_{k=0..2} a_k^2 * e_k * e_k^T
    projectEllipsoid(ell) {
        if (!ell) return null;
        const a = [ell.semiAxisA, ell.semiAxisB, ell.semiAxisC];
        const i = this.axisI, j = this.axisJ;

        let s11 = 0.0, s12 = 0.0, s22 = 0.0;
        for (let k = 0; k < 3; k++) {
            const ak2 = a[k] * a[k];
            const ek = ell.axes[k];
            s11 += ak2 * ek[i] * ek[i];
            s12 += ak2 * ek[i] * ek[j];
            s22 += ak2 * ek[j] * ek[j];
        }

        const trace = s11 + s22;
        const disc = Math.sqrt(Math.max(0.0, (s11 - s22) * (s11 - s22) + 4.0 * s12 * s12));
        const lMax = 0.5 * (trace + disc);
        const lMin = 0.5 * (trace - disc);
        if (lMax <= 1e-13 || lMin <= 1e-13) return null;

        const cArr = [ell.center.x, ell.center.y, ell.center.z];
        return {
            cx: cArr[i],
            cy: cArr[j],
            rA: Math.sqrt(lMax),
            rB: Math.sqrt(lMin),
            angle: 0.5 * Math.atan2(2.0 * s12, s11 - s22)
        };
    }

    render(points, currentEll, bestEll, selectedEll, idealEll = null) {
        const ctx = this.ctx;
        const w = this.canvas.width, h = this.canvas.height;
        const cx = w / 2, cy = h / 2;

        ctx.clearRect(0, 0, w, h);

        // Сетка (шаг 5)
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 1;
        for (let k = -this.maxBound; k <= this.maxBound; k += 5) {
            const p = this.toScreen(k, k);
            ctx.beginPath(); ctx.moveTo(p.px, this.padding); ctx.lineTo(p.px, h - this.padding); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(this.padding, p.py); ctx.lineTo(w - this.padding, p.py); ctx.stroke();
        }

        // Оси
        ctx.strokeStyle = '#6b7280';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(this.padding - 4, cy); ctx.lineTo(w - this.padding + 4, cy);
        ctx.moveTo(cx, this.padding - 4); ctx.lineTo(cx, h - this.padding + 4);
        ctx.stroke();

        ctx.fillStyle = '#1d4ed8';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(this.labelI, w - this.padding + 5, cy + 3);
        ctx.fillText(this.labelJ, cx + 4, this.padding - 5);

        this.drawEll(this.projectEllipsoid(currentEll), '#f97316', 1.4, [4, 3]);
        this.drawEll(this.projectEllipsoid(bestEll), '#059669', 2.0, []);
        this.drawEll(this.projectEllipsoid(selectedEll), '#2563eb', 2.0, []);
        this.drawEll(this.projectEllipsoid(idealEll), '#7c3aed', 1.8, [5, 3]);

        for (const p of points) {
            const arr = [p.x, p.y, p.z];
            const scr = this.toScreen(arr[this.axisI], arr[this.axisJ]);
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.arc(scr.px, scr.py, 3, 0, 2 * Math.PI);
            ctx.fill();
        }
    }

    drawEll(proj, color, width, dash) {
        if (!proj) return;
        const ctx = this.ctx;
        const scr = this.toScreen(proj.cx, proj.cy);
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.setLineDash(dash);
        ctx.beginPath();
        ctx.ellipse(scr.px, scr.py, proj.rA * this.scale, proj.rB * this.scale, -proj.angle, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.restore();
    }
}
